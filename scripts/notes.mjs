import { execFileSync } from 'node:child_process';
import { lstat, open, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isScreenshot, notesFolder } from './devnotes.ts';

const validId = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z-[\da-f-]{36}$/;

async function regular(path, max) {
  const stat = await lstat(path);
  if (!stat.isFile() || stat.size > max) throw new Error('Unzulässige Datei');
  return readFile(path);
}

export async function queue(root, action, target, value, summary) {
  const folder = await notesFolder(root);
  const sha = action === 'finish' ? value : undefined;
  const reason = action === 'block' ? value : undefined;
  if (!['list', 'claim', 'message', 'finish', 'block'].includes(action)) throw new Error('list | claim [ID] | message ID | finish ID SHA "Kurzfassung" | block ID "Grund"');
  if (target && !validId.test(target)) throw new Error('Ungültige ID');
  if (action === 'message' && !target) throw new Error('Notiz-ID erforderlich');
  if (action === 'block' && (!target || !reason?.trim() || reason.length > 1000)) throw new Error('ID und Grund erforderlich');
  if (action === 'finish' && (!target || !/^[a-f0-9]{40}$/.test(sha) || !summary?.trim() || summary.length > 1000)) {
    throw new Error('ID, vollständiger Commit-Hash und Kurzfassung erforderlich');
  }
  const ids = target ? [target] : (await readdir(folder)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).filter(id => validId.test(id)).sort();
  const results = [];
  for (const id of ids) {
    const file = join(folder, id + '.json');
    const lock = file + '.lock';
    const handle = await open(lock, 'wx', 0o600).catch(err => {
      if (err.code !== 'EEXIST') throw err;
    });
    if (!handle) continue;
    try {
      const item = JSON.parse((await regular(file, 16384)).toString());
      if (item.id !== id || item.screenshot !== id + '.png') throw new Error('Inkonsistente Notiz');
      if (action === 'list') {
        results.push({ id, status: item.status, scene: item.scene, commit: item.commit });
        continue;
      }
      if (action === 'claim') {
        if (item.status !== 'pending') continue;
        if (!isScreenshot(await regular(join(folder, item.screenshot), 6 * 1024 * 1024))) throw new Error('PNG ungültig');
        item.status = 'processing';
        item.claimedAt = new Date().toISOString();
      } else if (action === 'message') {
        if (item.status !== 'processing') throw new Error('Notiz ist nicht in Bearbeitung');
        const path = join(folder, id + '.commit.txt');
        await writeFile(path, 'Bet Buddy · ' + item.scene + '\n\n' + item.note + '\n\nDevnote ' + id + '\n', { flag: 'wx', mode: 0o600 });
        return [path];
      } else if (action === 'block') {
        if (item.status !== 'processing') throw new Error('Notiz ist nicht in Bearbeitung');
        Object.assign(item, { status: 'blocked', reason: reason.trim() });
      } else {
        if (item.status !== 'processing') throw new Error('Notiz ist nicht in Bearbeitung');
        const message = execFileSync('git', ['show', '-s', '--format=%B', sha], { cwd: root, encoding: 'utf8' });
        if (!message.includes(item.note) || !message.includes(id)) throw new Error('Notiz und ID fehlen im Commit');
        Object.assign(item, { status: 'processed', commit: sha, resolution: summary.trim(), processedAt: new Date().toISOString() });
      }
      await writeFile(file + '.tmp', JSON.stringify(item, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      await rename(file + '.tmp', file);
      results.push(item);
      break;
    } finally {
      await handle.close();
      await unlink(lock);
    }
  }
  if (['finish', 'message', 'block'].includes(action) && !results.length) throw new Error('Notiz gesperrt');
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [action = 'list', ...args] = process.argv.slice(2);
  console.log(JSON.stringify(await queue(process.cwd(), action, ...args), null, 2));
}
