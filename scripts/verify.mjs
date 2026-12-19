import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const root = process.cwd();
const read = (path) => readFileSync(join(root, path), 'utf8');
const failures = [];
const check = (name, fn) => {
  try { fn(); console.log('PASS', name); }
  catch (error) { failures.push({ name, message: error.message }); console.error('FAIL', name, error.message); }
};

const html = read('index.html');
const jsFiles = [
  'assets/archive.js',
  'assets/player.js',
  'assets/jaye.js',
  'assets/moment-card.js',
  'assets/profile-editor.js',
  'assets/profile.js',
  'assets/vinyl-room.js',
  'api/agent.js'
];

check('JavaScript assets parse', () => {
  for (const path of jsFiles) new vm.Script(read(path), { filename: path });
});

// an import map is JSON for the browser, not a script to parse
const inlineBlocks = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*\btype=["']importmap["'])[^>]*>([\s\S]*?)<\/script>/gi)];
check('Inline JavaScript parses', () => {
  if (!inlineBlocks.length) throw new Error('No inline script blocks found');
  inlineBlocks.forEach((match, index) => new vm.Script(match[1], { filename: 'index.html:inline-' + index }));
});

check('CDN scripts are pinned to an exact version', () => {
  const urls = [...html.matchAll(/https:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com|cdnjs\.cloudflare\.com\/ajax\/libs)\/[^"'<>\s)]+/g)].map((match) => match[0]);
  const loose = urls.filter((url) => !/@\d+\.\d+\.\d+(?:[/"'\s]|$)/.test(url) && /@/.test(url));
  if (loose.length) throw new Error('Unpinned CDN versions: ' + loose.join(', '));
});

check('Share preview image exists', () => {
  const tags = [...html.matchAll(/<meta[^>]+(?:og|twitter):image"[^>]+content="https?:\/\/[^/"]+\/([^"]+)"/g)].map((match) => match[1]);
  if (!tags.length) throw new Error('No og:image or twitter:image meta tag found');
  const missing = tags.filter((path) => !existsSync(join(root, path)));
  if (missing.length) throw new Error('Share preview image is missing from the repository: ' + missing.join(', '));
});

check('Linked PDF files exist', () => {
  const source = read('assets/jaye.js') + html;
  const links = [...source.matchAll(/href=["']([^"']+\.pdf)["']/gi)].map((match) => match[1]);
  const missing = links.filter((link) => !existsSync(join(root, link)));
  if (missing.length) throw new Error('Linked PDF is missing from the repository: ' + missing.join(', '));
});

check('No duplicate static HTML IDs', () => {
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicates.length) throw new Error('Duplicate IDs: ' + [...new Set(duplicates)].join(', '));
});

check('Application element references exist in static or generated markup', () => {
  const app = read('assets/archive.js');
  const navigation = read('assets/jaye.js');
  const markup = html + '\n' + app + '\n' + navigation;
  const ids = new Set([...markup.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]));
  const refs = [
    ...[...app.matchAll(/\$\(['"]([^'"]+)['"]\)/g)].map((match) => match[1]),
    ...[...navigation.matchAll(/byId\(['"]([^'"]+)['"]\)/g)].map((match) => match[1])
  ];
  const missing = [...new Set(refs.filter((id) => !ids.has(id)))];
  if (missing.length) throw new Error('Missing element IDs: ' + missing.join(', '));
});

check('Local script and stylesheet references exist', () => {
  const refs = [...html.matchAll(/(?:src|href)=["'](assets\/[^"'?#]+)/g)].map((match) => match[1]);
  const missing = refs.filter((path) => !existsSync(join(root, path)));
  if (missing.length) throw new Error('Missing local assets: ' + missing.join(', '));
});

if (failures.length) process.exitCode = 1;
else console.log('All Cowcos static checks passed.');
