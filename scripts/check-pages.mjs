import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Vite also copies arbitrary files from public/. Check the actual upload tree,
// including nested files, after the PWA plugin finishes writing it.
const staticFiles = new Set([
  '.nojekyll', 'favicon.svg', 'icons/buddy-mark-192.png', 'icons/buddy-mark-512.png',
  'sounds/Measured_Breath.mp3', 'sounds/bid.mp3', 'sounds/challenge-fail.mp3', 'sounds/challenge-success.mp3',
  'challenges/cards/credits.html',
  ...'at be bg ch cz de dk ee fi fr gr hu ie is it lt lu lv nl no pl ro se ua'.split(' ')
    .map(code => 'challenges/cards/flags/' + code + '.svg'),
  ...[
    'buch-balancieren', 'ein-bein-augen-zu', 'hampelmaenner', 'kniebeugen', 'liegestuetze',
    'loeffel-nase', 'luftballon-atem', 'muenzturm', 'superman-hold', 'unterarmstuetz',
    'wand-sitzposition', 'wasserflasche-arm', 'wurfgegenstand-korb',
  ].map(name => 'challenges/physical/' + name + '.png'),
]);

const generated = [
  /^index\.html$/, /^manifest\.webmanifest$/, /^registerSW\.js$/, /^sw\.js$/,
  /^workbox-[\da-f]+\.js$/, /^assets\/index-[\w-]+\.js$/, /^assets\/index-[\w-]+\.css$/,
];

export function checkPagesFile(path, contents) {
  if (!staticFiles.has(path) && !generated.some(pattern => pattern.test(path))) {
    throw new Error('Unapproved Pages file');
  }
  if (/\.(mp3|png)$/.test(path)) return;
  const text = contents.toString('utf8');
  if (/sourceMappingURL\s*=|__devnotes|\.devnotes|__BB_DEV__|html-to-image|Entwicklernotiz|dev-dialog|dev-bar|s25plus|127\.0\.0\.1|localhost\b/i.test(text)
    || /(?:[a-z]:[\\/]+Users[\\/]+|\/(?:Users|home)\/|-----BEGIN [\w ]*PRIVATE KEY-----)/i.test(text)) {
    throw new Error('Development or private content in Pages file');
  }
}

export function checkPages(root) {
  const files = [];
  function visit(path) {
    const file = join(root, path);
    const stat = lstatSync(file);
    if (stat.isDirectory()) {
      for (const name of readdirSync(file)) visit(path ? path + '/' + name : name);
      return;
    }
    if (!stat.isFile() || stat.nlink !== 1) throw new Error('Links and special files are not allowed in Pages');
    checkPagesFile(path, readFileSync(file));
    files.push(path);
  }
  visit('');
  if (![...staticFiles].every(file => files.includes(file)) ||
      !generated.every(pattern => files.filter(file => pattern.test(file)).length === 1)) {
    throw new Error('Missing or duplicate Pages assets');
  }
  return files.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Pages check passed for ' + checkPages('dist') + ' files.');
}
