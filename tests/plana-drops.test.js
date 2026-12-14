// Tests for the words and the shuffled bag behind Plana's dropped messages (plana/embed/drops.js). No browser: only the collection and Drops.next().
// Run: node --test tests/plana-drops.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../plana/embed/drops.js');
const make = async () => {
  const { Drops, LINES } = await load();
  const d = new Drops({ talk: {}, stage: {}, world: {}, director: {}, music: null });
  d.state = { used: [], last: -1, cat: '' }; d.count = 1;
  return { d, LINES };
};
const catOf = (LINES, text) => LINES.find(l => l[1] === text)[0];

test('the collection: six categories, plenty of lines, no duplicates, all short', async () => {
  const { LINES } = await load();
  const cats = new Set(LINES.map(l => l[0]));
  assert.deepEqual([...cats].sort(), ['casual', 'curious', 'music', 'playful', 'teasing', 'unexpected']);
  assert.ok(LINES.length >= 100, 'at least 100 lines, got ' + LINES.length);
  const texts = LINES.map(l => l[1]);
  assert.equal(new Set(texts).size, texts.length, 'no line twice');
  for (const t of texts) { assert.ok(t.length <= 40, 'short enough for a small chip: ' + t); assert.equal(t, t.toLowerCase(), 'lower case, her voice: ' + t); }
  for (const c of cats) assert.ok(LINES.filter(l => l[0] === c).length >= 10, c + ' has enough lines');
});

test('the ten example messages are in the collection', async () => {
  const { LINES } = await load();
  const texts = LINES.map(l => l[1]);
  for (const t of ['how are you bbg', 'how was your day?', 'tired of scrolling?', 'still here?', 'what are we listening to?', 'taking a little break?', 'found anything interesting?', "don't scroll too fast", 'enjoying your stay?', "it's quiet here today"]) assert.ok(texts.includes(t), t);
});

test('a shuffled bag: every line once before any twice, never the same one or the same category twice in a row', async () => {
  const { d, LINES } = await make();
  const seq = [];
  for (let i = 0; i < LINES.length; i++) seq.push(d.next('browse'));
  assert.equal(new Set(seq).size, LINES.length, 'all lines used exactly once');
  for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i], seq[i - 1]);
  const cats = seq.map(t => catOf(LINES, t));
  for (let i = 1; i < 60; i++) assert.notEqual(cats[i], cats[i - 1], 'same category twice at ' + i);
  const after = d.next('browse');
  assert.notEqual(after, seq[seq.length - 1], 'a refilled bag does not start with the last line');
});

test('the unexpected ones are rare and never the first', async () => {
  const { d, LINES } = await make();
  d.count = 0;
  const first = d.next('browse');
  assert.notEqual(catOf(LINES, first), 'unexpected');
  let unexpected = 0, n = 0;
  for (let round = 0; round < 30; round++) {
    d.state = { used: [], last: -1, cat: '' }; d.count = 1;
    for (let i = 0; i < 30; i++) { if (catOf(LINES, d.next('browse')) === 'unexpected') unexpected++; n++; }
  }
  assert.ok(unexpected / n < 0.2, 'unexpected share ' + unexpected / n);
  assert.ok(unexpected > 0, 'but they do come');
});

test('lines written for a moment are only used in that moment', async () => {
  const { d, LINES } = await make();
  for (const activity of ['music', 'scroll', 'idle', 'tab:images', 'tab:notes', 'tab:music']) {
    d.state = { used: [], last: -1, cat: '' };
    const got = [];
    for (let i = 0; i < 12; i++) { const text = d.next(activity); got.push(LINES.find(l => l[1] === text)); }
    for (const l of got) assert.ok(!l[2] || l[2].includes(activity), `${activity}: "${l[1]}" is for ${l[2]}`);
    assert.ok(got.filter(l => l[2] && l[2].includes(activity)).length >= 3, `${activity}: its own lines do come`);
  }
});

test('the bag is remembered for the session when sessionStorage exists', async () => {
  const store = {};
  global.sessionStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  try {
    const { Drops, LINES } = await load();
    const a = new Drops({ talk: {}, stage: {}, world: {}, director: {}, music: null });
    a.count = 1;
    const seen = [a.next('browse'), a.next('browse'), a.next('browse')];
    const b = new Drops({ talk: {}, stage: {}, world: {}, director: {}, music: null });      // a reload: a new object, the same session
    b.count = 1;
    for (let i = 0; i < LINES.length - 3; i++) assert.ok(!seen.includes(b.next('browse')), 'a line from before the reload came again');
  } finally { delete global.sessionStorage; }
});

test('local memory prevents the same dropped lines returning across separate sessions', async () => {
  const store = {};
  global.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  global.sessionStorage = { getItem: () => null, setItem: () => {} };
  try {
    const { Drops, LINES } = await load();
    const a = new Drops({ talk: {}, stage: {}, world: {}, director: {}, music: null });
    a.count = 1;
    const first = Array.from({ length: 8 }, () => a.next('browse'));
    const b = new Drops({ talk: {}, stage: {}, world: {}, director: {}, music: null });
    b.count = 1;
    const second = Array.from({ length: 8 }, () => b.next('browse'));
    assert.ok(second.every(line => !first.includes(line)), 'recent messages should be avoided on a new instance');
    assert.ok(LINES.length >= 100);
  } finally { delete global.localStorage; delete global.sessionStorage; }
});
