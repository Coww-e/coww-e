// Browser regression tests for Plana's behaviour in the archive (plana/embed/*): the welcome, taps, drags, pointing / tapping / punching, the FAQ, section remarks,
// the music listener, popups and small screens, reduced motion and a hidden page. They load the real model and the real page.
// They need Playwright and a local copy of the Three.js build the page imports, so they skip themselves when either is missing:
//   THREE_BUILD_DIR=/path/to/three@0.180.0/build node --test tests/plana-behaviour.browser.test.js
// Supabase, Clerk, images and audio are faked, so no network and no account are used. This is desktop Chromium (software WebGL), not a phone:
// it says nothing about real Android speed.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }
const THREE_DIR = process.env.THREE_BUILD_DIR || '';
const skip = !chromium ? 'Playwright is not installed'
  : !fs.existsSync(path.join(THREE_DIR, 'three.module.js')) ? 'set THREE_BUILD_DIR to a three@0.180.0 build folder' : false;
const ROOT = path.join(__dirname, '..');
const THREE_ROOT = path.dirname(THREE_DIR);              // .../three  (build/ and examples/jsm/ live under it)
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/* ---------- fake assets ---------- */
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = buf => { let c = 0xffffffff; for (const x of buf) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}
function solidPng(w, h, [r, g, b]) {
  const row = Buffer.alloc(1 + w * 3);
  for (let i = 0; i < w; i++) { row[1 + i * 3] = r; row[2 + i * 3] = g; row[3 + i * 3] = b; }
  const header = Buffer.alloc(13); header.writeUInt32BE(w, 0); header.writeUInt32BE(h, 4); header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
}
function silence(seconds = 60, rate = 8000) {
  const n = seconds * rate, b = Buffer.alloc(44 + n, 128);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  return b;
}
const IMAGES = { 'a.png': solidPng(240, 320, [120, 90, 70]), 'b.png': solidPng(320, 240, [70, 100, 130]), 'c.png': solidPng(300, 300, [90, 120, 80]) };
const AUDIO = silence();
const KINDS = ['image', 'music', 'note', 'image', 'music', 'image', 'note', 'music'];
const rows = Array.from({ length: 16 }, (_, i) => ({
  id: 'e' + i, kind: KINDS[i % 8], title: KINDS[i % 8] + ' ' + i, body: KINDS[i % 8] === 'note' ? 'Some words for the note. '.repeat(6) : null,
  artist_name: KINDS[i % 8] === 'music' ? 'Artist e' + i : null, image_path: ['a.png', 'b.png', 'c.png'][i % 3], audio_path: KINDS[i % 8] === 'music' ? 't.wav' : null, tags: [],
  created_at: new Date(2026, 10, 30 - i).toISOString(), show_date: true, show_kind: false, show_watermark: false, watermark: '', card_style: 'glass', published: true
}));
const supabase = `(()=>{const rows=${JSON.stringify(rows)};const q=()=>{const o=new Proxy({},{get:(t,k)=>k==='then'?(res=>res({data:rows,error:null,count:rows.length})):()=>o});return o};window.supabase={createClient:()=>({from:q,auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},storage:{from:()=>({getPublicUrl:p=>({data:{publicUrl:'https://site.test/'+p}})})}})}})();`;
const clerk = 'window.Clerk={async load(){},user:null,session:null,addListener(f){f({user:null})},mountSignIn(){},unmountSignIn(){}};';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.woff': 'font/woff', '.woff2': 'font/woff2', '.mp4': 'video/mp4' };

/* ---------- page helpers ---------- */
let browser;
test.before(async () => {
  if (skip) return;
  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
});
test.after(async () => { if (browser) await browser.close(); });

const PHONE = { width: 390, height: 844 }, DESKTOP = { width: 1280, height: 800 };

async function newContext({ vp = PHONE, reduced = false, welcomed = true } = {}) {
  const touch = vp.width < 800;
  const ctx = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.route('**/*', async route => {
    const url = new URL(route.request().url()), cors = { 'access-control-allow-origin': '*' };
    if (url.host === 'site.test') {
      const name = path.basename(url.pathname);
      if (name === 't.wav') return route.fulfill({ body: AUDIO, contentType: 'audio/wav', headers: { 'accept-ranges': 'none', ...cors } });
      if (IMAGES[name]) return route.fulfill({ body: IMAGES[name], contentType: 'image/png', headers: cors });
      const file = path.join(ROOT, decodeURIComponent(url.pathname) === '/' ? 'index.html' : decodeURIComponent(url.pathname));
      if (file.startsWith(ROOT) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream', headers: { 'cache-control': 'no-store', ...cors } });
      }
      return route.fulfill({ status: 404, body: '' });
    }
    if (url.host === 'cdn.jsdelivr.net' && url.pathname.startsWith('/npm/three@0.180.0/')) {
      const f = path.join(THREE_ROOT, url.pathname.replace('/npm/three@0.180.0/', ''));
      return fs.existsSync(f) ? route.fulfill({ body: fs.readFileSync(f), contentType: 'application/javascript', headers: cors }) : route.abort();
    }
    if (url.href.includes('clerk')) return route.fulfill({ contentType: 'application/javascript', body: clerk });
    if (url.href.includes('supabase-js')) return route.fulfill({ contentType: 'application/javascript', body: supabase });
    return route.fulfill({ body: '' });
  });
  // `welcomed`: pretend the welcome was already given in this session, so the tests of other behaviour are not disturbed by her greeting wave
  // the first entrance (black screen, once per browser session) is not what these tests are about
  await ctx.addInitScript(() => { try { sessionStorage.setItem('navone-entered', '1'); } catch (_) { /* private mode */ } });
  await ctx.addInitScript(w => { try { if (w && !sessionStorage.getItem('plana.welcome')) sessionStorage.setItem('plana.welcome', '1'); } catch (_) { /* private mode */ } }, welcomed);
  return ctx;
}
async function open(options = {}) {
  const ctx = await newContext(options), page = await ctx.newPage(), problems = [];
  page.on('pageerror', e => problems.push(String(e)));
  await page.goto('https://site.test/' + (options.query || '?planaDebug&planaDropMs=0'));
  await page.waitForSelector('.item', { timeout: 30000 });
  await ready(page);
  return { ctx, page, problems };
}
async function ready(page) {
  await page.waitForFunction(() => window.planaLayer && window.planaLayer.stage && window.planaLayer.stage.visible, null, { timeout: 60000 });
  // record every gesture and every clip start from here on
  await page.evaluate(() => {
    const a = window.planaLayer.stage.animator, play = a.play.bind(a); window.__played = [];
    a.play = (name, params) => { const ok = play(name, params); if (ok) window.__played.push({ name, params: params || null }); return ok; };
  });
}
// her lines come in a few variants (memory.js picks one, preferring ones she has not said lately); the tests accept any of them
const WELCOMES = ['Welcome in. Make yourself at home.', 'Oh, you made it. Take a look around.', 'There you are. The archive is all yours.', 'A new visit. Make it a good one.', 'Come in. There is plenty to wander through.'];
const MUSIC_LINES = ['Nice track, huh?', 'This one has a mood.', 'A good place to pause and listen.', 'What a soundtrack for browsing.'];
const SUPPORT_LINES = ['Need a hand with something?', 'If you get stuck, I am nearby.', 'Looking for a way through?'];
const played = page => page.evaluate(() => window.__played.map(g => g.name));
const tipText = page => page.evaluate(() => [...document.querySelectorAll('.plana-tip')].map(e => e.textContent).join('|'));
const settle = async page => {                                    // let her stand still first (a walk cannot be turned into a gesture), then keep her from starting anything else
  await page.waitForFunction(() => { const st = window.planaLayer.stage; return !st.goal && st.animator.current === 'idle'; }, null, { timeout: 60000, polling: 150 });
  await page.evaluate(() => { const { director } = window.planaLayer; director.pending = null; director.state = 'rest'; director.wait = 9999; director.lastAttend = -1e9; director.attended = 0; window.__played.length = 0; });
};
async function until(page, fn, arg, ms = 30000) { await page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }); }
async function hitCentre(page) {
  return page.evaluate(() => { const r = window.planaLayer.stage.els.hit.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
}
// where the wrist is on the screen, from the skeleton (orthographic camera: exact)
const wrists = page => page.evaluate(() => {
  const { stage: st } = window.planaLayer, bones = st.animator.rig.bones, V = st.root.position.constructor, root = new V(); st.root.getWorldPosition(root);
  const at = n => { const v = new V(); bones[n].node.getWorldPosition(v); return { x: st.x + (v.x - root.x) * st.s, y: st.y - (v.y - root.y) * st.s }; };
  return { L: at('wristL'), R: at('wristR') };
});
const boxOf = (page, selector) => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; }, selector);
const near = (p, box, slack) => p.x >= box.left - slack && p.x <= box.right + slack && p.y >= box.top - slack && p.y <= box.bottom + slack;

/* ---------- archive layout performance regression ---------- */
test('archive card row spans preserve the exact layout formula on phone sizes', { skip, timeout: 60000 }, async () => {
  const ctx = await newContext({ vp: PHONE });
  const page = await ctx.newPage();
  try {
    await page.goto('https://site.test/?plana=0');
    await page.waitForSelector('#grid .item', { timeout: 30000 });
    const check = async () => page.evaluate(() => [...document.querySelectorAll('#grid .item')].map(item => {
      const expected = Math.ceil((item.offsetHeight + parseFloat(getComputedStyle(item).marginBottom)) / 4);
      const actual = Number((item.style.gridRowEnd || '').replace('span ', ''));
      return { id: item.dataset.entryId, expected, actual };
    }));
    for (const size of [PHONE, { width: 360, height: 800 }, { width: 412, height: 915 }]) {
      await page.setViewportSize(size);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const rows = await check();
      assert.ok(rows.length > 0, 'archive cards are rendered');
      assert.ok(rows.every(row => row.actual === row.expected), 'every card keeps its original measured masonry row span: ' + JSON.stringify(rows));
    }
  } finally {
    await ctx.close();
  }
});

/* ---------- the welcome ---------- */
test('welcome: one of her welcome lines, once per session, again in a new session, and dismissing it keeps it away', { skip, timeout: 120000 }, async () => {
  const first = await open({ welcomed: false });
  await until(first.page, w => [...document.querySelectorAll('.plana-tip')].some(e => w.includes(e.textContent)), WELCOMES);
  assert.strictEqual(await first.page.evaluate(() => sessionStorage.getItem('plana.welcome')), '1', 'the welcome is remembered for the session');
  assert.deepStrictEqual(await first.page.evaluate(() => Object.keys(localStorage).filter(k => /plana\.(hi|welcome)/.test(k))), ['plana.welcomeAt'], 'only one timestamp is kept on the device');
  assert.strictEqual((await played(first.page)).filter(n => n === 'wave').length, 1, 'the welcome comes with exactly one wave');
  // dismiss it with a tap on her, then come back to the page in the same session: no second welcome
  const c = await hitCentre(first.page);
  await first.page.mouse.click(c.x, c.y);
  await until(first.page, () => ![...document.querySelectorAll('.plana-tip')].some(e => e.textContent), null, 5000);
  await first.page.reload(); await first.page.waitForSelector('.item'); await ready(first.page);
  await sleep(9000);
  const now = await tipText(first.page);
  assert.ok(!WELCOMES.some(w => now.includes(w)), 'no second welcome in the same session');
  assert.strictEqual((await played(first.page)).filter(n => n === 'wave').length, 0, 'and no wave');
  await first.ctx.close();
  // a new browser session (a fresh context has fresh session storage) may greet again
  const second = await open({ welcomed: false });
  await until(second.page, w => [...document.querySelectorAll('.plana-tip')].some(e => w.includes(e.textContent)), WELCOMES);
  await second.ctx.close();
});

test('welcome: not again within 12 hours on the same device (a new session included), again after that', { skip, timeout: 120000 }, async () => {
  for (const [ago, expected] of [[3600 * 1000, false], [13 * 3600 * 1000, true]]) {
    const ctx = await newContext({ welcomed: false });
    await ctx.addInitScript(a => { try { if (!localStorage.getItem('plana.welcomeAt')) localStorage.setItem('plana.welcomeAt', String(Date.now() - a)); } catch (_) { /* private mode */ } }, ago);
    const page = await ctx.newPage();
    await page.goto('https://site.test/?planaDebug&planaDropMs=0'); await page.waitForSelector('.item', { timeout: 30000 }); await ready(page);
    if (expected) await until(page, w => [...document.querySelectorAll('.plana-tip')].some(e => w.includes(e.textContent)), WELCOMES); else await sleep(12000);
    const __t = await tipText(page), said = WELCOMES.some(w => __t.includes(w));
    assert.strictEqual(said, expected, expected ? 'greeted again after 13 hours' : 'no greeting 1 hour after the last one');
    assert.strictEqual((await played(page)).filter(n => n === 'wave').length, expected ? 1 : 0);
    await ctx.close();
  }
});

/* ---------- her look and her menu ---------- */
test('the ring above her head is black, and the rows of her menu sit close together', { skip, timeout: 120000 }, async () => {
  const { ctx, page, problems } = await open();
  await settle(page);
  const halo = await page.evaluate(() => { const h = window.planaLayer.stage.halo; return h ? { name: h.name, map: !!h.material.map, colour: h.material.color.getHex() } : null; });
  assert.ok(halo && /^Plana_halo/.test(halo.name), 'the halo mesh was found');
  assert.deepStrictEqual([halo.map, halo.colour], [false, 0], 'no texture and flat black');
  const c = await hitCentre(page); await page.mouse.click(c.x, c.y); await sleep(900);
  const rows = await page.evaluate(() => [...document.querySelectorAll('.plana-talk .pt-opt')].map(b => { const r = b.getBoundingClientRect(); return { top: r.top, height: r.height }; }));
  assert.ok(rows.length >= 2, 'the menu has its rows');
  assert.ok(rows.every(r => r.height <= 24), 'rows are at most 24px tall, got ' + rows.map(r => r.height));
  assert.ok(rows[1].top - rows[0].top <= 24, 'the next row follows at most 24px lower, got ' + (rows[1].top - rows[0].top));
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

/* ---------- taps and drags ---------- */
test('a tap opens her menu and she waves on two taps of five, never on every tap; no other gesture; a drag triggers none', { skip, timeout: 120000 }, async () => {
  const { ctx, page } = await open();
  await settle(page);
  const waveOn = [];
  for (let i = 0; i < 5; i++) {                                    // open, close, open, close, open: each tap alone (more than 450 ms apart)
    const c = await hitCentre(page), before = (await played(page)).filter(n => n === 'wave').length;
    await page.mouse.click(c.x, c.y); await sleep(900);
    assert.strictEqual(await page.evaluate(() => window.planaLayer.talk.open), i % 2 === 0, 'tap ' + (i + 1) + ' toggles her menu');
    waveOn.push((await played(page)).filter(n => n === 'wave').length - before);
    if (i === 1) await sleep(2500);                                // the wave from tap 2 finishes before the next taps
  }
  assert.deepStrictEqual(waveOn, [0, 1, 0, 0, 1], 'she waves on the 2nd and the 5th tap only');
  assert.deepStrictEqual((await played(page)).filter(n => ['point', 'fistbump'].includes(n)), [], 'no other gesture from tapping');
  await page.evaluate(() => window.planaLayer.talk.close()); await sleep(300);
  // an animation already in progress is not cut short by a tap
  await page.evaluate(() => window.planaLayer.stage.animator.play('lookAround'));
  const c = await hitCentre(page); await page.mouse.click(c.x, c.y); await sleep(300);
  assert.ok(await page.evaluate(() => !!window.planaLayer.stage.animator.gesture), 'the look-around goes on');
  await page.mouse.click(c.x, c.y); await sleep(500);
  await page.evaluate(() => window.planaLayer.talk.close());
  // drag her somewhere else and let go
  await sleep(6500); await page.evaluate(() => { window.__played.length = 0; });
  const from = await hitCentre(page), before = await page.evaluate(() => ({ x: window.planaLayer.stage.x, y: window.planaLayer.stage.y }));
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + 60, from.y - 40, { steps: 8 }); await page.mouse.move(from.x + 120, from.y - 60, { steps: 8 }); await page.mouse.up();
  await sleep(1200);
  const after = await page.evaluate(() => ({ x: window.planaLayer.stage.x, y: window.planaLayer.stage.y, state: window.planaLayer.director.state }));
  assert.ok(Math.hypot(after.x - before.x, after.y - before.y) > 40, 'she was moved');
  assert.deepStrictEqual((await played(page)).filter(n => ['wave', 'point', 'fistbump', 'lookAround'].includes(n)), [], 'letting go starts no gesture');
  await ctx.close();
});

/* ---------- pointing, tapping, punching ---------- */
test('she can point at, tap and punch a real control without pressing it or touching the music', { skip, timeout: 150000 }, async () => {
  // A punch or a tap needs free space beside the control; in the crowded archive grid she points instead. So the walking part is tried on a button of the test's own, placed in open space.
  const { ctx, page } = await open({ vp: { width: 1600, height: 900 } });
  await page.click('#tab-music'); await sleep(1200);
  await page.evaluate(() => { window.__clicks = 0; document.addEventListener('click', () => { window.__clicks++; }, true); window.__audio = []; const a = document.getElementById('persistentAudio'); for (const t of ['play', 'playing', 'pause', 'loadstart']) a.addEventListener(t, () => window.__audio.push(t)); });
  await page.evaluate(() => { const b = document.createElement('button'); b.id = 'planaTestTarget'; b.textContent = 'target'; b.style.cssText = 'position:fixed;left:1150px;top:330px;width:80px;height:38px;z-index:20'; document.body.append(b); });
  const target = '#planaTestTarget';
  const quiet = async mode => {                                     // wait for the whole sequence to end
    await settle(page);
    const key = mode === 'point' ? 'play' : null;                    // pointing is tried at the real control (a song's cover, where a song is opened today), the others at the test's button
    assert.ok(await page.evaluate(([m, k]) => window.planaLayer.director.attend(k || document.getElementById('planaTestTarget'), m), [mode, key]), mode + ' was accepted');
    await until(page, () => window.__played.length > 0, null, 40000);
    return sleep(mode === 'punch' ? 1000 : 1100);
  };
  // point: from where she stands
  await quiet('point');
  assert.deepStrictEqual(await played(page), ['point']);
  const dir = await page.evaluate(() => window.__played[0].params.dir);
  assert.ok(dir && typeof dir.x === 'number' && typeof dir.y === 'number', 'she is given a real direction, not the default');
  await until(page, () => { const d = window.planaLayer.director; return d.state === 'rest' && !window.planaLayer.stage.animator.gesture && !d.pending; }, null, 20000);
  // tap: she walks up beside it and her finger reaches it
  await quiet('tap');
  assert.deepStrictEqual(await played(page), ['point']);
  const w1 = await wrists(page), box1 = await boxOf(page, target);
  assert.ok(near(w1.L, box1, 22) || near(w1.R, box1, 22), 'the finger is at the control: ' + JSON.stringify({ w1, box1 }));
  await until(page, () => { const d = window.planaLayer.director; return d.state === 'rest' && !window.planaLayer.stage.animator.gesture && !d.pending; }, null, 20000);
  // punch: side-on, the fist reaches it
  await quiet('punch');
  assert.deepStrictEqual(await played(page), ['fistbump']);
  const w2 = await wrists(page), box2 = await boxOf(page, target);
  assert.ok(near(w2.R, box2, 26), 'the fist is at the control: ' + JSON.stringify({ w2, box2 }));
  // it was only a movement
  assert.strictEqual(await page.evaluate(() => window.__clicks), 0, 'nothing was clicked');
  assert.deepStrictEqual(await page.evaluate(() => window.__audio), [], 'the player was not touched');
  assert.strictEqual(await page.evaluate(() => document.getElementById('persistentAudio').paused), true);
  await ctx.close();
});

test('a FAQ answer that names a control shows where it is: she points, nothing is pressed', { skip, timeout: 120000 }, async () => {
  const { ctx, page } = await open({ vp: DESKTOP });
  await page.evaluate(() => { window.__clicks = 0; document.addEventListener('click', () => { window.__clicks++; }, true); });
  await settle(page);
  const c = await hitCentre(page); await page.mouse.click(c.x, c.y); await sleep(600);
  await page.evaluate(() => { window.__clicks = 0; });                  // (her own tap was the visitor's)
  await page.evaluate(async () => { const { FAQ } = await import('/plana/embed/faq.js'); window.planaLayer.talk.render('a' + FAQ.findIndex(f => f.q === 'How do I get around?')); });
  await until(page, () => window.__played.some(g => g.name === 'point'), null, 15000);
  assert.ok(await page.evaluate(() => !!window.__played.find(g => g.name === 'point').params.dir));
  assert.strictEqual(await page.evaluate(() => window.__clicks), 0);
  await ctx.close();
});

test('opening Music brings her remark and she shows where a song is started, without playing it', { skip, timeout: 120000 }, async () => {
  const { ctx, page } = await open({ vp: DESKTOP });
  await settle(page);
  await page.evaluate(() => { window.__audio = []; const a = document.getElementById('persistentAudio'); for (const t of ['play', 'playing', 'loadstart']) a.addEventListener(t, () => window.__audio.push(t)); });
  await page.click('#tab-music');
  await until(page, w => [...document.querySelectorAll('.plana-tip')].some(e => w.includes(e.textContent)), MUSIC_LINES, 20000);
  await until(page, () => window.__played.some(g => g.name === 'point'), null, 20000);
  assert.deepStrictEqual(await page.evaluate(() => window.__audio), [], 'nothing was played');
  await ctx.close();
});

/* ---------- sections ---------- */
test('she remarks on Support and Profile once each, by where the visitor is, and not a second time', { skip, timeout: 120000 }, async () => {
  const { ctx, page } = await open({ vp: DESKTOP });
  const resetQuietWindow = () => page.evaluate(() => {
    const h = window.planaLayer.hints, t = window.planaLayer.talk;
    h.last = -1e9; t.closedAt = -1e9;
  });
  const visit = async key => {
    // Closing a page opened over the menu returns to the still-open menu.
    // Only toggle the menu button when the menu is actually closed.
    const menuOpen = await page.evaluate(() => document.getElementById('jayeMenu').open);
    if (!menuOpen) await page.click('#menuBtn');
    await page.waitForSelector('#jayeMenu [data-go="' + key + '"]', { state: 'visible' });
    await page.click('#jayeMenu [data-go="' + key + '"]');
  };
  await resetQuietWindow();
  await visit('support');
  await until(page, w => [...document.querySelectorAll('.plana-tip')].some(e => w.includes(e.textContent)), SUPPORT_LINES, 20000);
  assert.ok(await page.evaluate(() => window.planaLayer.hints.shown.has('support')));
  assert.strictEqual(await page.evaluate(() => { const h = window.planaLayer.hints; h.last = -1e9; return h.say('support'); }), false, 'not twice in a session');
  await page.click('#jayeSupport [data-close]');
  await page.waitForFunction(() => document.getElementById('jayeSupport').hidden);
  await resetQuietWindow();
  await visit('profile');
  await page.waitForFunction(() => document.getElementById('jayeProfile').open);
  await page.waitForFunction(() => window.planaLayer.stage.visible, null, { timeout: 15000 });
  // She may still be crossing from where she stood to the gutter; the claim is about where she settles.
  await until(page, () => window.planaLayer.director.state !== 'walking', null, 30000);
  const profilePlacement = await page.evaluate(() => {
    const hit = document.querySelector('.plana-hit').getBoundingClientRect();
    const card = document.querySelector('.jp-card').getBoundingClientRect();
    return { overlaps: hit.left < card.right && hit.right > card.left && hit.top < card.bottom && hit.bottom > card.top, visible: window.planaLayer.stage.visible, card: [card.left, card.right], hit: [hit.left, hit.right] };
  });
  assert.strictEqual(profilePlacement.overlaps, false, 'on desktop Plana uses the empty side gutter and never covers the Profile column: ' + JSON.stringify(profilePlacement));
  const profileLines = [
    'That is Cvechz, who keeps it all.',
    'A little about the person behind this place.',
    'The curator of this little corner.'
  ];
  await page.waitForFunction(lines => {
    const tips = [...document.querySelectorAll('.plana-tip')].map(e => e.textContent.trim());
    return window.planaLayer.hints.shown.has('profile') && tips.some(t => lines.includes(t));
  }, profileLines, { timeout: 20000 });
  const profileTipCount = await page.evaluate(lines =>
    [...document.querySelectorAll('.plana-tip')].filter(e => lines.includes(e.textContent.trim())).length,
    profileLines
  );
  assert.strictEqual(profileTipCount, 1, 'the Profile remark is visible exactly once');
  assert.strictEqual(await page.evaluate(() => { const h = window.planaLayer.hints; h.last = -1e9; return h.say('profile'); }), false, 'Profile is not repeated in the same session');
  // A phone has no real side gutter: Plana must step away rather than overlap the full-width Profile column.
  await page.setViewportSize(PHONE);
  await until(page, () => !window.planaLayer.stage.visible, null, 15000);
  await page.setViewportSize(DESKTOP);
  await until(page, () => window.planaLayer.stage.visible, null, 15000);
  await until(page, () => !window.planaLayer.stage.goal, null, 20000);   // she may first appear where she stood and then walk out of the column
  const restored = await page.evaluate(() => {
    const hit = document.querySelector('.plana-hit').getBoundingClientRect();
    const card = document.querySelector('.jp-card').getBoundingClientRect();
    return hit.left < card.right && hit.right > card.left && hit.top < card.bottom && hit.bottom > card.top;
  });
  assert.strictEqual(restored, false, 'when desktop space returns Plana returns to a clear gutter, not over the Profile');
  await ctx.close();
});
test('the Agent chat has no Plana: she and her button are gone while it is open, and both are back when it closes', { skip, timeout: 120000 }, async () => {
  const { ctx, page } = await open({ vp: PHONE });
  await ready(page);
  const state = () => page.evaluate(() => ({ shown: window.planaLayer.stage.visible, button: getComputedStyle(document.getElementById('planaToggle')).display !== 'none' }));
  assert.deepStrictEqual(await state(), { shown: true, button: true });
  await page.click('#menuBtn'); await page.waitForSelector('#jayeMenu [data-go="agent"]', { state: 'visible' });
  await page.click('#jayeMenu [data-go="agent"]');
  await until(page, () => !window.planaLayer.stage.visible, null, 15000);
  assert.deepStrictEqual(await state(), { shown: false, button: false }, 'neither she nor her button is on the chat');
  await page.click('#jayeAgent [data-close]');
  await until(page, () => window.planaLayer.stage.visible, null, 20000);
  assert.deepStrictEqual(await state(), { shown: true, button: false }, 'she returns when the chat is closed; her button waits until the menu behind it is closed too');
  await page.click('#jayeMenu [data-close]');
  await until(page, () => getComputedStyle(document.getElementById('planaToggle')).display !== 'none', null, 10000);
  assert.deepStrictEqual(await state(), { shown: true, button: true }, 'both are back on the feed');
  await ctx.close();
});

test('the menu drawer covers her: she waits behind it and comes back on top when it closes', { skip, timeout: 120000 }, async () => {
  const { ctx, page, problems } = await open({ vp: PHONE });
  const layer = () => page.evaluate(() => { const l = document.querySelector('.plana-layer'); return { under: l.classList.contains('is-under'), top: l.matches(':popover-open') }; });
  assert.deepStrictEqual(await layer(), { under: false, top: true });
  await page.click('#menuBtn');
  await until(page, () => !document.querySelector('.plana-layer').matches(':popover-open'), null, 10000);
  assert.deepStrictEqual(await layer(), { under: true, top: false }, 'behind the drawer while it is open');
  await page.click('#jayeMenu [data-close]');
  await until(page, () => document.querySelector('.plana-layer').matches(':popover-open'), null, 10000);
  assert.deepStrictEqual(await layer(), { under: false, top: true }, 'on top again on the feed');
  await ctx.close();
  assert.deepStrictEqual(problems, []);
});

/* ---------- music ---------- */
test('while a track plays she sits on its card, follows a track change, and gets up some time after a pause; she never touches the player', { skip, timeout: 240000 }, async () => {
  const { ctx, page } = await open({ vp: DESKTOP });
  await page.click('#tab-music'); await sleep(1200);
  const cards = await page.evaluate(() => [...document.querySelectorAll('#grid .item[data-entry-kind="music"]')].map(e => e.dataset.entryId));
  assert.ok(cards.length >= 2);
  const sitsOn = id => page.evaluate(i => { const d = window.planaLayer.director, s = d.seat; return d.state === 'perched' && !!s && s.musicFor === i; }, id);
  const press = id => page.evaluate(i => document.querySelector(`#grid .item[data-entry-id="${i}"] [data-play-entry]`).click(), id);   // the card's play handler (its button may be hidden)
  await press(cards[0]);                                                                          // the visitor presses play
  await until(page, id => window.planaLayer.music.id === id && window.planaLayer.music.playing, cards[0], 20000);
  await until(page, id => { const d = window.planaLayer.director; return d.state === 'perched' && d.seat && d.seat.musicFor === id; }, cards[0], 45000);
  assert.ok(await sitsOn(cards[0]), 'she sits for the first track');
  await press(cards[1]);                                                                          // another track
  await until(page, id => window.planaLayer.music.id === id && window.planaLayer.music.playing, cards[1], 20000);
  await until(page, id => { const d = window.planaLayer.director; return d.state === 'perched' && d.seat && d.seat.musicFor === id; }, cards[1], 60000);
  assert.ok(await sitsOn(cards[1]), 'she moved to the new track');
  await page.evaluate(() => document.getElementById('persistentAudio').pause());               // (the test pauses it, like a visitor would)
  await until(page, () => window.planaLayer.director.state !== 'perched', null, 60000);
  assert.strictEqual(await page.evaluate(() => window.planaLayer.director.state === 'perched'), false, 'she got up after the pause');
  await page.evaluate(() => document.getElementById('persistentAudio').play().catch(() => {}));  // resume: she may sit again
  await until(page, id => window.planaLayer.music.playing && window.planaLayer.music.id === id, cards[1], 20000);
  await ctx.close();
});

test('her button and the mini-player leave the same space under them, a little off the bottom edge, and the player does not push the button around on a phone', { skip, timeout: 120000 }, async () => {
  const { ctx, page } = await open({ vp: PHONE });
  await page.waitForSelector('#planaToggle');
  const gap = sel => page.evaluate(s => { const b = document.querySelector(s).getBoundingClientRect(); return { gap: innerHeight - b.bottom, left: b.left, right: b.right }; }, sel);
  const before = await gap('#planaToggle');
  assert.ok(before.gap >= 6 && before.gap <= 10, 'her button is a little off the bottom edge, not stuck to it: ' + before.gap + 'px');
  await page.evaluate(() => startAudio(entries.find(e => e.kind === 'music')));
  await page.waitForFunction(() => { const b = document.getElementById('persistentPlayer'); return b && !b.hidden && getComputedStyle(b).opacity === '1'; });
  await sleep(600);
  const toggle = await gap('#planaToggle'), player = await gap('#persistentPlayer');
  assert.ok(player.gap >= 6 && player.gap <= 10, 'the mini-player is lifted a little off the bottom edge: ' + player.gap + 'px');
  assert.strictEqual(Math.round(toggle.gap), Math.round(player.gap), 'the same space under her button and under the mini-player');
  assert.strictEqual(toggle.gap, before.gap, 'on a phone the player is on the other side, so her button stays where it was');
  assert.ok(toggle.right < player.left, 'they do not overlap');
  await ctx.close();
});

test('on the album sleeve in the music popup she sits with her legs hanging in front of it, and her seat follows the picture when the screen changes size', { skip, timeout: 200000 }, async () => {
  const { ctx, page } = await open({ vp: PHONE });
  await page.click('#tab-music'); await sleep(1200);
  await page.evaluate(() => { const d = window.planaLayer.director; d.hold = 0; d.musicHold = -1e9; document.querySelector('#grid .item[data-entry-kind="music"] .music-card-open').click(); });
  await page.waitForSelector('#viewerPlay', { state: 'visible', timeout: 30000 }); await sleep(2500);
  await page.evaluate(() => document.getElementById('viewerPlay').click());
  await until(page, () => { const d = window.planaLayer.director; return d.state === 'perched' && d.seat && d.seat.el && d.seat.el.id === 'vinylStage'; }, null, 90000);
  await sleep(1500);
  const where = () => page.evaluate(() => {
    const { stage, director, world } = window.planaLayer, m = stage.seatBox(stage.sit.pose, stage.sit.yaw), sleeve = world.sleeve(document.getElementById('vinylStage'));
    return { pose: stage.sit.pose, yaw: stage.sit.yaw, y: stage.y, seatY: stage.y - m.oy, sleeveTop: sleeve.y, sleeveL: sleeve.x, sleeveR: sleeve.x + sleeve.w, seatX: stage.x + m.hipDx, vh: innerHeight, perched: director.state === 'perched' };
  });
  const first = await where();
  assert.strictEqual(first.pose, 'perch', 'legs hang in front of the sleeve, not cross-legged in the air');
  assert.ok(Math.abs(first.seatY - first.sleeveTop) < 2, 'she sits on the top edge of the sleeve: ' + JSON.stringify(first));
  // the address bar slides in: the screen is a little shorter, the picture is smaller and the sleeve moves; she goes with it
  await page.setViewportSize({ width: PHONE.width, height: PHONE.height - 110 });
  await until(page, y => Math.abs(window.planaLayer.stage.y - y) > 4, first.y, 15000);
  await sleep(800);
  const smaller = await where();
  assert.ok(smaller.perched, 'she stays sitting');
  assert.ok(Math.abs(smaller.seatY - smaller.sleeveTop) < 2.5, 'still on the top edge after the screen got shorter: ' + JSON.stringify(smaller));
  assert.ok(smaller.seatX >= smaller.sleeveL - 40 && smaller.seatX <= smaller.sleeveR + 40, 'and still over the sleeve');
  await page.setViewportSize({ width: PHONE.width, height: PHONE.height });
  await sleep(2500);
  const back = await where();
  assert.ok(Math.abs(back.seatY - back.sleeveTop) < 2.5, 'and back again after it grew: ' + JSON.stringify(back));
  await ctx.close();
});

test('her size stays the same while the browser bars slide in and out as the page scrolls (a phone), and follows a real change of the screen (turning it)', { skip, timeout: 120000 }, async () => {
  const { ctx, page, problems } = await open({ vp: PHONE });
  const size = () => page.evaluate(() => { const st = window.planaLayer.stage; return { char: st.charPx, canvas: st.els.canvas.style.width + 'x' + st.els.canvas.style.height, vh: innerHeight, touch: matchMedia('(pointer: coarse)').matches }; });
  const first = await size();
  assert.ok(first.touch, 'the phone is a touch screen here');
  // the address bar and the bottom bar slide in: the page gets a little shorter; they slide away: a little taller (about a tenth either way)
  for (const dy of [-110, 0, 110, -80, 80, 0]) {
    await page.setViewportSize({ width: PHONE.width, height: PHONE.height + dy }); await sleep(900);
    const now = await size();
    assert.strictEqual(now.vh, PHONE.height + dy);
    assert.strictEqual(now.canvas, first.canvas, 'her canvas keeps its size when the page height is ' + now.vh + ': ' + JSON.stringify({ first, now }));
    assert.ok(Math.abs(now.char - first.char) < 0.01, 'and so does she: ' + JSON.stringify({ first, now }));
  }
  // turning the phone is a real change: the width changes and she is sized for the new screen
  await page.setViewportSize({ width: PHONE.height, height: PHONE.width }); await sleep(1500);
  const turned = await size();
  assert.ok(turned.char < first.char - 10, 'she is smaller on the short, wide screen: ' + JSON.stringify({ first, turned }));
  await page.setViewportSize({ width: PHONE.width, height: PHONE.height }); await sleep(1500);
  const back = await size();
  assert.ok(Math.abs(back.char - first.char) < 0.01 && back.canvas === first.canvas, 'and the same as before when it is turned back: ' + JSON.stringify({ first, back }));
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('while she loads the page keeps answering (no long freeze, even on a slow processor), and drawing her piece by piece leaves nothing hidden or changed', { skip, timeout: 150000 }, async () => {
  const ctx = await newContext({ vp: PHONE }), page = await ctx.newPage();
  await ctx.addInitScript(() => { window.__long = []; try { new PerformanceObserver(list => { for (const e of list.getEntries()) window.__long.push({ start: Math.round(e.startTime), duration: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: true }); } catch (_) { /* no long-task support */ } });
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });   // four times slower than this computer: closer to a phone
  await page.goto('https://site.test/?planaDebug&planaDropMs=0');
  await page.waitForFunction(() => window.planaLayer && window.planaLayer.stage && window.planaLayer.stage.visible, null, { timeout: 120000 });
  const seen = await page.evaluate(() => {
    const meshes = []; window.planaLayer.stage.root.traverse(o => { if (o.isMesh) meshes.push({ name: o.name, visible: o.visible, boxKept: !!o.isSkinnedMesh && o.boundingBox !== null }); });
    return { long: window.__long, marks: performance.getEntriesByType('mark').filter(e => e.name.startsWith('plana:')).map(e => ({ name: e.name, at: Math.round(e.startTime) })), meshes };
  });
  assert.ok(seen.meshes.length > 20, 'the model is there');
  const worst = seen.long.reduce((a, b) => !a || b.duration > a.duration ? b : a, null);
  const phase = worst ? seen.marks.filter(m => m.at <= worst.start).at(-1)?.name || 'before first phase mark' : 'none';
  assert.ok(!worst || worst.duration < 1000, 'no single stretch of work longer than a second while she loads (the longest was ' + JSON.stringify(worst) + ' during ' + phase + '; marks: ' + JSON.stringify(seen.marks) + ')');
  assert.deepStrictEqual(seen.meshes.filter(m => !m.visible).map(m => m.name).filter(n => !/hair.*outline/i.test(n)), [], 'only the hair outlines (hidden on purpose) are off');
  assert.ok(seen.meshes.filter(m => /hair.*outline/i.test(m.name)).every(m => !m.visible), 'the hair outlines stay off');
  assert.strictEqual(seen.meshes.filter(m => m.boxKept).length, 0, 'her skinned meshes keep no fixed box (it is worked out from the bones when asked for)');
  await ctx.close();
});

test('what listens to the music and what points at things never calls the player', { skip: false }, () => {
  for (const file of ['music.js', 'point.js', 'drops.js']) {
    const src = fs.readFileSync(path.join(ROOT, 'plana/embed', file), 'utf8').replace(/\/\/.*$/gm, '');
    assert.ok(!/\.(play|pause|load)\(|\.click\(|\.focus\(|dispatchEvent/.test(src), file + ' does not press, focus, play or pause anything');
  }
});

/* ---------- popups and small screens ---------- */
for (const [name, vp] of [['320 wide', { width: 320, height: 640 }], ['360 wide', { width: 360, height: 740 }], ['phone landscape', { width: 740, height: 360 }]]) {
  test('she stays on the screen, also with a popup open and after a resize: ' + name, { skip, timeout: 120000 }, async () => {
    const { ctx, page } = await open({ vp });
    const inside = () => page.evaluate(() => {
      const { stage: st } = window.planaLayer; if (!st.visible) return { hidden: true };
      const r = st.els.hit.getBoundingClientRect(), fp = st.footprint;
      return { ok: st.x - fp.w / 2 >= -2 && st.x + fp.w / 2 <= innerWidth + 2 && st.y <= innerHeight + 2 && st.y - fp.h >= -fp.h * 0.1, x: st.x, y: st.y, w: innerWidth, h: innerHeight, hit: [r.left, r.top, r.right, r.bottom] };
    });
    const within = async (what, ms = 15000) => {                   // she may need a few seconds to walk back into view; she must be inside by the end
      let s = await inside();
      for (const t0 = Date.now(); !(s.hidden || s.ok) && Date.now() - t0 < ms;) { await sleep(400); s = await inside(); }
      assert.ok(s.hidden || s.ok, what + ': ' + JSON.stringify(s));
    };
    await sleep(3000); await within('on the page');
    await page.click('#menuBtn'); await sleep(2500);
    await within('with the menu open');
    await page.evaluate(() => { const m = document.getElementById('jayeMenu'); if (m && m.open && m.close) m.close(); }); await sleep(1000);
    await page.click('#tab-music'); await sleep(1500);
    // she is walking to the far edge when the phone turns: the walk must not end outside the new, narrower screen
    await page.evaluate(() => { const { stage: st, director: d } = window.planaLayer; d.state = 'walking'; st.walkTo(st.bounds().maxX, st.y, { run: true, onArrive: () => { d.state = 'rest'; d.wait = 2; } }); });
    await page.setViewportSize({ width: vp.height, height: vp.width }); await sleep(3000);      // turn the phone
    await within('after turning the screen', 4000);                 // the screen is clamped at once, so this is not left to the 15 s she may need to walk back
    await ctx.close();
  });
}

/* ---------- reduced motion and a hidden page ---------- */
test('reduced motion: no gesture clips, but she still looks and her menu opens; a hidden page stops all drawing', { skip, timeout: 120000 }, async () => {
  const { ctx, page } = await open({ vp: DESKTOP, reduced: true });
  await page.click('#tab-music'); await sleep(1200);
  await settle(page);
  assert.ok(await page.evaluate(() => window.planaLayer.director.attend('play', 'punch')), 'she answers the request (by looking)');
  const c = await hitCentre(page); await page.mouse.click(c.x, c.y); await sleep(700);
  assert.strictEqual(await page.evaluate(() => window.planaLayer.talk.open), true);
  assert.deepStrictEqual(await played(page), [], 'no gesture clip plays in reduced motion');
  await page.evaluate(() => window.planaLayer.talk.close());
  // a hidden page: the render loop and the animation updates stop, and resume when it is visible again
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(600);
  const a = await page.evaluate(() => ({ ...window.planaLayer.stage.counts }));
  await sleep(1500);
  const b = await page.evaluate(() => ({ ...window.planaLayer.stage.counts }));
  assert.strictEqual(b.renders, a.renders, 'nothing is drawn while the page is hidden');
  assert.strictEqual(b.updates, a.updates, 'and nothing is animated');
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await ctx.close();
});

test('her button is only on the feed (and in Learn, where it switches her guide): gone under the menu, the profile, the other pages and the Room, and gone while the page scrolls', { skip, timeout: 120000 }, async () => {
  const { ctx, page, problems } = await open({ vp: PHONE, query: '?planaDebug&planaDropMs=0' });
  await page.waitForSelector('#planaToggle');
  const shown = async (want) => { try { await page.waitForFunction(w => { const c = getComputedStyle(document.getElementById('planaToggle')); return (c.display !== 'none' && Number(c.opacity) > 0.5) === w; }, want, { timeout: 4000 }); return want; } catch { return !want; } };
  await until(page, () => { const c = getComputedStyle(document.getElementById('planaToggle')); return c.display !== 'none' && Number(c.opacity) > 0.5; }, null, 10000);
  assert.strictEqual(await shown(true), true, 'on the idle feed the button is there');
  // Keep the page moving while looking: she comes back 220 ms after the last scroll, so one jump leaves only a few frames
  // in which she is fully faded, and a slow machine can miss them all.
  await page.evaluate(() => { let down = false; window.__scrolling = setInterval(() => { down = !down; window.scrollTo(0, down ? 320 : 300); }, 60); });
  await page.waitForFunction(() => { const c = getComputedStyle(document.getElementById('planaToggle')); return Number(c.opacity) < 0.05 && c.pointerEvents === 'none'; }, null, { timeout: 5000 });
  await page.evaluate(() => clearInterval(window.__scrolling));
  await until(page, () => { const c = getComputedStyle(document.getElementById('planaToggle')); return c.display !== 'none' && Number(c.opacity) > 0.5; }, null, 10000);
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(500);
  await page.click('#menuBtn');
  await page.waitForFunction(() => document.getElementById('jayeMenu').open, null, { timeout: 5000 });
  assert.strictEqual(await shown(false), false, 'under the menu there is no button');
  for (const row of ['profile', 'studio', 'learn', 'support']) {
    await page.click('#jayeMenu .jn-row[data-go="' + row + '"]');
    await sleep(700);
    assert.strictEqual(await shown(row === 'learn'), row === 'learn', row === 'learn' ? 'Learn keeps the button: it switches her guide' : 'no button on ' + row);
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => document.getElementById('jayeMenu').open, null, { timeout: 5000 });
  }
  await page.click('#jayeMenu .jn-row[data-go="profile"]');
  await sleep(700);
  await page.click('.jp-room');
  await page.waitForFunction(() => !document.getElementById('jayeRoom').hidden, null, { timeout: 5000 });
  assert.strictEqual(await shown(false), false, 'no button on the Room');
  await ctx.close();
  assert.deepStrictEqual(problems, []);
});
