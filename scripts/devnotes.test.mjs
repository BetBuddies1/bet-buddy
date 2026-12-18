import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import { accepts, devNotes, isScreenshot, saveNote } from './devnotes.ts';
import { queue } from './notes.mjs';

function chunk(name, data) {
  const block = Buffer.alloc(12 + data.length);
  block.writeUInt32BE(data.length);
  block.write(name, 4);
  data.copy(block, 8);
  block.writeUInt32BE(crc32(block.subarray(4, -4)), block.length - 4);
  return block;
}
const png = Buffer.concat([
  Buffer.from('89504e470d0a1a0a', 'hex'),
  chunk('IHDR', Buffer.from('00000001000000010806000000', 'hex')),
  chunk('IDAT', deflateSync(Buffer.alloc(5))), chunk('IEND', Buffer.alloc(0)),
]);
const data = { note: 'Test', scene: 'tie', context: 'finished', viewport: '360×640', errors: [], image: 'data:image/png;base64,' + png.toString('base64') };

test('only accepts local, same-origin JSON posts to the dev server', () => {
  const headers = { host: '127.0.0.1:5173', origin: 'http:' + '//127.0.0.1:5173', 'content-type': 'application/json', 'x-bet-buddy': 'note' };
  const req = { headers, method: 'POST', socket: { remoteAddress: '127.0.0.1' } };
  assert.ok(accepts(req));
  assert.ok(!accepts({ ...req, method: 'GET' }));
  assert.ok(!accepts({ ...req, socket: { remoteAddress: '192.168.1.1' } }));
  for (const change of [{ host: 'evil' }, { origin: 'null' }, { 'content-type': 'text/plain' }, { 'x-bet-buddy': undefined }]) {
    assert.ok(!accepts({ ...req, headers: { ...headers, ...change } }));
  }
});

test('rejects broken captures, traversal and oversized notes before publishing files', async () => {
  assert.ok(isScreenshot(png));
  assert.ok(!isScreenshot(png.subarray(0, -1)));
  assert.ok(!isScreenshot(Buffer.concat([png, Buffer.alloc(1)])));
  const root = await mkdtemp(join(tmpdir(), 'bb-invalid-'));
  try {
    for (const change of [{ note: ' ' }, { note: 'x'.repeat(501) }, { errors: ['x'.repeat(500)] }, { image: 'data:image/png;base64,AAAA' }]) {
      await assert.rejects(saveNote(root, { ...data, ...change }));
    }
    assert.deepEqual(await readdir(root), []);
    await assert.rejects(queue(root, 'claim', '../src/App'));
  } finally { await rm(root, { recursive: true }); }
});

test('publishes the matched pair, ignores injected fields and grants one exclusive claim', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bb-note-'));
  try {
    const id = await saveNote(root, { ...data, status: 'processed', screenshot: '../abc.png' });
    assert.deepEqual((await readdir(join(root, '.devnotes'))).sort(), [id + '.json', id + '.png']);
    const results = (await Promise.all([queue(root, 'claim'), queue(root, 'claim')])).flat();
    assert.equal(results.length, 1);
    assert.equal(results[0].screenshot, id + '.png');
    assert.equal(results[0].status, 'processing');
    assert.deepEqual(await queue(root, 'claim'), []);
    await assert.rejects(queue(root, 'finish', id, 'HEAD', 'fix'));
    const [message] = await queue(root, 'message', id);
    const text = await readFile(message, 'utf8');
    assert.ok(text.includes(data.note) && text.includes(id));
    await queue(root, 'block', id, 'Rückfrage');
    assert.equal((await queue(root, 'list'))[0].status, 'blocked');
    assert.deepEqual(await queue(root, 'claim'), []);
  } finally { await rm(root, { recursive: true }); }
});

test('the development endpoint publishes only one pair for a retried submission', async t => {
  const root = await mkdtemp(join(tmpdir(), 'bb-endpoint-'));
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  let handler;
  devNotes().configureServer({ config: { root, base: '/game/' }, middlewares: { use: fn => { handler = fn; } } });
  async function submit() {
    const body = JSON.stringify({ ...data, requestId: '01234567-1234-41ab-a123-123456789abc' });
    const req = Object.assign(Readable.from([Buffer.from(body)]), {
      method: 'POST', url: '/game/__devnotes', socket: { remoteAddress: '127.0.0.1' },
      headers: { host: '127.0.0.1:5173', origin: 'http:' + '//127.0.0.1:5173', 'content-type': 'application/json', 'x-bet-buddy': 'note' },
    });
    let response;
    await handler(req, { writeHead(code) { assert.equal(code, 201); }, end(json) { response = JSON.parse(json); } });
    return response.id;
  }
  try {
    const first = await submit();
    t.mock.timers.tick(1500);
    assert.equal(await submit(), first);
    assert.equal((await queue(root, 'list')).length, 1);
  } finally { await rm(root, { recursive: true }); }
});
