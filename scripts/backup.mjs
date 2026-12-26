// Copies everything a visitor can see (entries, profile and their files) into ./backup.
// It uses only the public key that is already in the page, reads, and changes nothing. Run weekly by .github/workflows/backup.yml.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const source = name => readFile(new URL('../assets/' + name, import.meta.url), 'utf8');
const page = await source('archive.js');
const url = process.env.BACKUP_URL || page.match(/SUPABASE_URL='([^']+)'/)[1];
const key = page.match(/SUPABASE_KEY='([^']+)'/)[1];
const out = path.resolve(process.env.BACKUP_DIR || 'backup');
const PUBLIC = '/storage/v1/object/public/archive-media/';

async function get(route) {
  const res = await fetch(url + route, { headers: { apikey: key }, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(route.split('?')[0] + ' answered ' + res.status);
  return res;
}
// the columns the public key may read (the owner's account id is not one of them)
const ENTRY = 'id,kind,title,body,tags,image_path,audio_path,artist_name,card_style,show_date,show_kind,show_watermark,watermark,published,created_at,updated_at';
const PROFILE = 'display_name,bio,gender,language,avatar_path,social_links,use_avatar_as_logo,room';
async function rows(table, select, order) {
  const all = [];
  for (;;) {
    const part = await (await get(`/rest/v1/${table}?select=${select}&order=${order}&limit=1000&offset=${all.length}`)).json();
    all.push(...part);
    if (part.length < 1000) return all;
  }
}

const data = { saved_at: new Date().toISOString(), archive_entries: await rows('archive_entries', ENTRY, 'created_at.desc,id.desc'), archive_profiles: await rows('archive_profiles', PROFILE, 'display_name') };
if (!data.archive_entries.length) throw new Error('No entries came back; not saving an empty backup.');

const files = new Set();
for (const entry of data.archive_entries) for (const file of [entry.image_path, entry.audio_path]) if (file && !/^(https:|spotify:)/.test(file)) files.add(file);
for (const profile of data.archive_profiles) if (profile.avatar_path) files.add(profile.avatar_path);
// files named by full address: the profile's photos and videos, and the ones the page itself points at
const text = JSON.stringify(data.archive_profiles) + await source('jaye.js');
for (const match of text.matchAll(/\/storage\/v1\/object\/public\/archive-media\/([^"'\\?\s<>)]+)/g)) files.add(decodeURIComponent(match[1]));

await mkdir(out, { recursive: true });
await writeFile(path.join(out, 'data.json'), JSON.stringify(data, null, 1));
const failed = [];
for (const file of files) {
  const target = path.resolve(out, 'media', file);
  try {
    if (!target.startsWith(path.join(out, 'media') + path.sep)) throw new Error('unsafe name');
    const body = Buffer.from(await (await get(PUBLIC + file.split('/').map(encodeURIComponent).join('/'))).arrayBuffer());
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, body);
  } catch (error) { failed.push(file + ': ' + error.message); }
}
console.log(`Saved ${data.archive_entries.length} entries, ${data.archive_profiles.length} profile(s), ${files.size - failed.length} of ${files.size} files.`);
if (failed.length) { console.error('Could not copy:\n' + failed.join('\n')); process.exitCode = 1; }
