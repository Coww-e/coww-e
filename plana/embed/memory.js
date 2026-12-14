// Tiny, private, on-device memory for Plana's authored lines. No page text, identity, or network access.
const KEY = 'plana.local-memory.v1';
const LIMIT = 36;
const STOP = new Set(['the','a','an','and','or','to','of','in','on','is','it','i','you','your','we','me','my','are','this','that','here','there','for','with','just','do','did','so','up','at']);
const clean = value => String(value || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\\s+/g, ' ').trim();
const words = value => clean(value).split(' ').filter(w => w && !STOP.has(w));
const similar = (a, b) => {
  const x = words(a), y = words(b);
  if (!x.length || !y.length) return clean(a) === clean(b);
  if (clean(a) === clean(b)) return true;
  const xs = new Set(x), ys = new Set(y);
  let overlap = 0; for (const w of xs) if (ys.has(w)) overlap++;
  return overlap / Math.max(1, new Set([...xs, ...ys]).size) >= 0.62;
};
const read = () => {
  try {
    const raw = localStorage.getItem(KEY), data = raw ? JSON.parse(raw) : null;
    if (data && data.v === 1) return { drops: Array.isArray(data.drops) ? data.drops : [], hints: Array.isArray(data.hints) ? data.hints : [], welcome: Array.isArray(data.welcome) ? data.welcome : [] };
  } catch (_) { /* storage can be unavailable */ }
  return { drops: [], hints: [], welcome: [] };
};
const write = data => { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, drops: data.drops.slice(-LIMIT), hints: data.hints.slice(-18), welcome: data.welcome.slice(-8) })); } catch (_) { /* memory remains session-local */ } };
export function recent(kind) { return read()[kind] || []; }
export function remember(kind, line) {
  const data = read(), list = data[kind] || [];
  data[kind] = [...list.filter(item => item !== line), line];
  write(data);
}
export function choose(kind, candidates, rand = Math.random) {
  if (!candidates.length) return '';
  const history = recent(kind);
  const fresh = candidates.filter(line => !history.some(old => similar(old, line)));
  const pool = fresh.length ? fresh : candidates.filter(line => !history.includes(line));
  const chosen = (pool.length ? pool : candidates)[Math.floor(rand() * (pool.length ? pool : candidates).length)];
  return chosen;
}
export function isRecentlySimilar(kind, line) { return recent(kind).some(old => similar(old, line)); }
