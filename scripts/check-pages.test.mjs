import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPagesFile } from './check-pages.mjs';

test('limits Pages output to known game assets and generated bundles', () => {
  for (const path of ['index.html', 'sw.js', 'assets/index-abC_d-12.js', 'challenges/cards/flags/de.svg']) {
    assert.doesNotThrow(() => checkPagesFile(path, ''));
  }
  for (const path of ['.env', '.devnotes/note.png', 'assets/index-AB.js.map', 'src/main.tsx',
    'docs/internal.html', 'challenges/physical/photo.png', 'assets/debug.js', 'test-results/report.zip']) {
    assert.throws(() => checkPagesFile(path, ''), /Unapproved/);
  }
});

test('rejects private markers even inside a legitimate output filename without logging them', () => {
  for (const marker of ['__devnotes', 'dev-dialog', 'device=s25plus', 'sourceMappingURL=data:', '/home/example/', 'C:\\Users\\example']) {
    assert.throws(() => checkPagesFile('sw.js', marker), { message: 'Development or private content in Pages file' });
  }
});
