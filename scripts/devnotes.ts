import { randomUUID } from 'node:crypto';
import { lstat, mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const limit = 6 * 1024 * 1024;
const signature = Buffer.from('89504e470d0a1a0a', 'hex');

export async function notesFolder(root: string) {
  const folder = join(root, '.devnotes');
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const stat = await lstat(folder);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Invalid notes directory');
  return folder;
}

// Only accept bounded, non-interlaced RGB(A) browser PNGs. Never decode images on the server.
export function isScreenshot(png: Buffer) {
  if (!png.subarray(0, 8).equals(signature)) return false;
  let frames = 0;
  for (let i = 8; i + 12 <= png.length;) {
    const size = png.readUInt32BE(i);
    const end = i + size + 8;
    if (end + 4 > png.length || crc32(png.subarray(i + 4, end)) !== png.readUInt32BE(end)) return false;
    const type = png.toString('latin1', i + 4, i + 8);
    if (i === 8) {
      if (type !== 'IHDR' || size !== 13) return false;
      const width = png.readUInt32BE(i + 8);
      const height = png.readUInt32BE(i + 12);
      if (!width || !height || width > 2560 || height > 2560 || png[i + 16] !== 8 ||
          ![2, 6].includes(png[i + 17]) || png[i + 20] !== 0) return false;
    } else if (type === 'IEND') return size === 0 && end + 4 === png.length && frames > 0;
    else if (type === 'IDAT' && size) frames++;
    else if (!['sRGB', 'gAMA', 'cHRM', 'pHYs', 'sBIT'].includes(type)) return false;
    i = end + 4;
  }
  return false;
}

function clean(value: unknown, length: number) {
  if (typeof value !== 'string' || value.length > length || /[\p{Cc}\p{Cf}]/u.test(value)) throw new Error('Invalid text');
  return value.trim();
}

export async function saveNote(root: string, data: Record<string, unknown>) {
  const note = clean(data.note, 500);
  const scene = clean(data.scene, 60);
  const context = clean(data.context, 160);
  const viewport = clean(data.viewport, 20);
  const state: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(data.state ?? {})) {
    if (['phase', 'team', 'question', 'status', 'drawingPhase'].includes(key) && value != null) state[key] = clean(value, 120);
    if (['round', 'seconds', 'count', 'bid'].includes(key) && typeof value === 'number' && Number.isSafeInteger(value)) state[key] = value;
  }
  if (!note || !scene || !Array.isArray(data.errors) || data.errors.length > 5) throw new Error('Invalid data');
  const errors = data.errors.map((error) => clean(error, 200));
  const prefix = 'data:image/png;base64,';
  if (typeof data.image !== 'string' || data.image.length > limit || !data.image.startsWith(prefix)) throw new Error('Missing capture');
  const png = Buffer.from(data.image.slice(prefix.length), 'base64');
  if (!isScreenshot(png)) throw new Error('Invalid image');
  const folder = await notesFolder(root);
  const createdAt = new Date().toISOString();
  const id = createdAt.replaceAll(':', '-') + '-' + randomUUID();
  const file = join(folder, id);
  const record = { id, createdAt, status: 'pending', note, scene, state, context, viewport, errors, screenshot: id + '.png' };
  const options = { flag: 'wx', mode: 0o600 };
  await writeFile(file + '.png', png, options);
  await writeFile(file + '.tmp', JSON.stringify(record, null, 2) + '\n', options);
  // Publishing the JSON is the only signal the agent watches.
  await rename(file + '.tmp', file + '.json');
  return id;
}

export function accepts(req: IncomingMessage) {
  const host = req.headers.host ?? '';
  return req.method === 'POST' && /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host)
    && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
    && req.headers.origin === 'http:' + '//' + host && req.headers['content-type'] === 'application/json'
    && req.headers['x-bet-buddy'] === 'note' && !req.headers['x-forwarded-for'];
}

export function devNotes(): Plugin {
  return {
    name: 'bet-buddy-local-notes',
    apply: 'serve',
    configureServer(server) {
      let lastWrite = 0;
      const recent = new Map<string, string>();
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        if (req.url !== server.config.base + '__devnotes') return next();
        function reply(code: number, id?: string) {
          res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ id }));
        }
        if (!accepts(req)) return reply(403);
        if (Date.now() - lastWrite < 1000) return reply(429);
        if (Number(req.headers['content-length']) > limit) return reply(413);
        lastWrite = Date.now();
        const chunks: Buffer[] = [];
        let size = 0;
        try {
          for await (const chunk of req) {
            size += chunk.length;
            if (size > limit) return reply(413);
            chunks.push(chunk);
          }
          const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const key = clean(data.requestId, 36);
          if (!/^[\da-f-]{36}$/.test(key)) return reply(400);
          // A lost response must not enqueue the same report twice on retry.
          if (recent.has(key)) return reply(201, recent.get(key));
          const id = await saveNote(server.config.root, data);
          recent.set(key, id);
          if (recent.size > 100) recent.delete(recent.keys().next().value!);
          reply(201, id);
        } catch { reply(400); }
      });
    },
  };
}
