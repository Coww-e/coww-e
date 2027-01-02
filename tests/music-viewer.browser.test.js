// Browser regression tests for the 3D music viewer (assets/vinyl-room.js).
// They need Playwright and a local copy of the Three.js build the page imports, so they skip themselves when either is missing:
//   THREE_BUILD_DIR=/path/to/three@0.180.0/build node --test tests/music-viewer.browser.test.js
// Everything else (Supabase, Clerk, images, audio) is faked, so no network and no account are used.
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
function tone(seconds = 60, rate = 8000) {
  const n = seconds * rate, b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(30 * Math.sin(i * 2 * Math.PI * 440 / rate));
  return b;
}
const COLOURS = { 'red.png': [220, 30, 30], 'green.png': [30, 200, 60], 'blue.png': [40, 70, 230] };
const IMAGES = Object.fromEntries(Object.entries(COLOURS).map(([name, rgb]) => [name, solidPng(96, 64, rgb)])); // not square on purpose
const AUDIO = tone();
const rows = [
  ['m0', 'music', 'Red song', 'red.png'], ['m1', 'music', 'Green song', 'green.png'], ['m2', 'music', 'Blue song', 'blue.png'],
  ['n0', 'note', 'A note', null], ['i0', 'image', 'A picture', 'red.png']
].map(([id, kind, title, image], i) => ({
  id, kind, title, body: kind === 'note' ? 'Some words for the note.' : null, artist_name: kind === 'music' ? 'Artist ' + id : null,
  image_path: image, audio_path: kind === 'music' ? 't.wav' : null, tags: [], created_at: new Date(2026, 10, 30 - i).toISOString(),
  show_date: true, show_kind: false, show_watermark: false, watermark: '', card_style: 'glass', published: true
}));

/* ---------- page helpers ---------- */
let browser;
test.before(async () => {
  if (skip) return;
  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
});
test.after(async () => { if (browser) await browser.close(); });

async function boot(options = {}) {
  const { profileRow = null, profileDown = false, viewport = { width: 390, height: 844 }, noThree = false, threeDelay = 0, imageDelay = {}, scriptDelay = {}, reducedMotion = 'no-preference', noWebGL = false, extraTracks = 0, entrance = false } = options;
  const data = extraTracks ? rows.concat(Array.from({ length: extraTracks }, (_, i) => ({ ...rows[0], id: 'x' + i, title: 'Extra ' + i, artist_name: i % 5 ? 'Extra artist' : null, created_at: new Date(2026, 9, 1 + (i % 28)).toISOString() }))) : rows;
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: true, reducedMotion });
  // the first entrance (black screen, once per browser session) is left out unless the test is about it
  if (!entrance) await context.addInitScript(() => { try { sessionStorage.setItem('navone-entered', '1'); } catch (_) { /* private mode */ } });
  if (profileDown) await context.addInitScript(() => { window.__profileDown = true; });
  if (profileRow) await context.addInitScript(row => { window.__profileRow = row; }, profileRow);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (/Failed to load resource|ResizeObserver loop|GPU stall|client fault/.test(text)) return; // unrelated to the viewer
    errors.push('console: ' + text.slice(0, 200));
  });
  const supabase = `(()=>{const rows=${JSON.stringify(data)};const q=()=>{const o=new Proxy({},{get:(t,k)=>k==='then'?(res=>res({data:rows,error:null,count:rows.length})):()=>o});return o};
    window.supabase={createClient:()=>({rpc:async(n,a)=>(window.__rpc&&n!=='archive_owner_status')?window.__rpc(n,a):{data:${Boolean(options.owner)},error:null},from:t=>{if(t==='archive_profiles'&&window.__profileDown){const o=new Proxy({},{get:(_,k)=>k==='then'?(res=>{window.__profileReads=(window.__profileReads||0)+1;setTimeout(()=>res({data:null,error:{message:'down'}}),window.__profileDelay||0)}):()=>o});return o}if(t==='archive_profiles'&&window.__profileRow){const o=new Proxy({},{get:(_,k)=>k==='then'?(res=>res({data:window.__profileRow,error:null})):()=>o});return o}return q()},storage:{from:()=>({upload:async p=>{(window.__uploads=window.__uploads||[]).push(p);return{error:null}},remove:async l=>{(window.__removed=window.__removed||[]).push(...l);return{data:l,error:null}},getPublicUrl:p=>({data:{publicUrl:'https://site.test/'+p}})})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}})}})();`;
  const signedIn = options.owner ? '{id:"owner-1"}' : 'null';
  const clerk = 'window.__auth=[];window.Clerk={async load(){},user:' + signedIn + ',session:null,addListener(f){window.__auth.push(f);f({user:this.user})},mountSignIn(){},unmountSignIn(){}};';
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const cors = { 'access-control-allow-origin': '*' };
    if (url.host === 'site.test') {
      const name = path.basename(url.pathname);
      if (IMAGES[name]) { if (imageDelay[name]) await sleep(imageDelay[name]); return route.fulfill({ body: IMAGES[name], contentType: 'image/png', headers: cors }); }
      if (scriptDelay[name]) await sleep(scriptDelay[name]);
      if (name === 't.wav') return route.fulfill({ body: AUDIO, contentType: 'audio/wav', headers: { ...cors, 'accept-ranges': 'bytes' } });
      const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname);
      if (file.startsWith(ROOT) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file, headers: { 'cache-control': 'no-store' } });
      return route.fulfill({ status: 404, body: '' });
    }
    if (url.host === 'cdn.jsdelivr.net' && url.pathname.startsWith('/npm/three@0.180.0/build/')) {
      if (noThree) return route.abort();
      if (threeDelay) await sleep(threeDelay);
      return route.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, path.basename(url.pathname))), contentType: 'application/javascript', headers: cors });
    }
    if (url.href.includes('clerk')) return route.fulfill({ contentType: 'application/javascript', body: clerk });
    if (url.href.includes('supabase-js')) return route.fulfill({ contentType: 'application/javascript', body: supabase });
    return route.fulfill({ body: '' });
  });
  await page.addInitScript(({ noWebGL }) => {
    // What the first entrance looked like when the page was parsed, and when it opened.
    addEventListener('DOMContentLoaded', () => { const b = document.getElementById('entrance'), r = b && b.getBoundingClientRect(), logo = document.querySelector('.hm-logo'); window.__first = { on: document.documentElement.classList.contains('entrance-on'), covers: Boolean(r) && r.width >= innerWidth && r.height >= innerHeight, words: b ? [...b.querySelectorAll('.en-fixed,.en-reel>span')].map(s => s.textContent || s.querySelector('img').alt).join('|') : '', logoOpacity: logo ? getComputedStyle(logo).opacity : null }; });
    addEventListener('navone:entered', () => { window.__enteredAt = performance.now(); });
    // A deterministic Media Session surface lets the suite verify lock-screen metadata without relying on host support.
    window.__mediaSession = { metadata: null, playbackState: 'none', handlers: {}, positionState: null,
      setActionHandler(action, handler) { this.handlers[action] = handler; },
      setPositionState(state) { this.positionState = state; }
    };
    Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: window.__mediaSession });
    window.MediaMetadata = class { constructor(init) { Object.assign(this, init); } };
    // Instrumentation: WebGL contexts, animation frames and audio elements created by the page.
    window.__gl = { created: 0, canvases: new Set() };
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (noWebGL && /webgl/.test(type)) return null;
      const context = getContext.call(this, type, ...rest);
      if (context && /webgl/.test(type) && !window.__gl.canvases.has(this)) { window.__gl.created++; window.__gl.canvases.add(this); }
      return context;
    };
    window.__raf = new Set();
    const raf = window.requestAnimationFrame, caf = window.cancelAnimationFrame;
    window.requestAnimationFrame = fn => { const id = raf(time => { window.__raf.delete(id); fn(time); }); window.__raf.add(id); return id; };
    window.cancelAnimationFrame = id => { window.__raf.delete(id); return caf(id); };
    window.__audioElements = 0;
    const NativeAudio = window.Audio;
    window.Audio = function (...a) { window.__audioElements++; return new NativeAudio(...a); };
    const create = document.createElement;
    document.createElement = function (tag, ...a) { if (String(tag).toLowerCase() === 'audio') window.__audioElements++; return create.call(this, tag, ...a); };
  }, { noWebGL });
  await page.goto('https://site.test/?plana=0');   // these tests are about the record viewer alone: the Plana layer (own canvas, own loop) is left out, see tests/plana-layer in plana/embed
  await page.waitForSelector('.tab');
  return { page, context, errors };
}

const openMusic = async (page, id = 'm0') => {
  await page.evaluate(() => document.getElementById('tab-music').click());
  await page.waitForSelector(`[data-open-entry="${id}"]`);
  await page.evaluate(entry => document.querySelector(`[data-open-entry="${entry}"]`).click(), id);
};
const waitReady = page => page.waitForSelector('#vinylStage[data-view=ready]', { timeout: 10000 });
// After a song change the 3D picture stays up showing the old cover, so "ready" is not enough: wait for the new cover to be on the sleeve.
async function waitCover(page, colour) {
  const end = Date.now() + 8000;
  let seen = '';
  while (Date.now() < end) { seen = dominant((await scene(page)).left); if (seen === colour) return; await sleep(150); }
  assert.strictEqual(seen, colour, 'the sleeve ends on the ' + colour + ' cover');
}
const closeViewer = page => page.evaluate(() => document.getElementById('closeViewer').click());
const liveFrames = page => page.evaluate(() => window.__raf.size);
const liveContexts = page => page.evaluate(() => [...window.__gl.canvases].filter(canvas => {
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  return gl && !gl.isContextLost();
}).length);

// Compares two PNG screenshots inside the page: returns the box of pixels that differ and the mean colour of those in the left third.
async function compare(page, a, b) {
  return page.evaluate(async ([x, y]) => {
    const decode = async text => {
      const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d'); context.drawImage(bitmap, 0, 0);
      return context.getImageData(0, 0, bitmap.width, bitmap.height);
    };
    const A = await decode(x), B = await decode(y);
    let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1, count = 0;
    const hits = [];
    for (let i = 0; i < A.data.length; i += 4) {
      if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 36) {
        const px = (i / 4) % A.width, py = Math.floor(i / 4 / A.width);
        count++; minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py);
        hits.push([px, py, A.data[i], A.data[i + 1], A.data[i + 2]]);
      }
    }
    const left = hits.filter(h => h[0] < minX + (maxX - minX) / 3);
    const mean = k => left.length ? left.reduce((s, h) => s + h[k], 0) / left.length : 0;
    return { width: A.width, height: A.height, count, box: count ? [minX, minY, maxX, maxY] : null, left: [mean(2), mean(3), mean(4)] };
  }, [a.toString('base64'), b.toString('base64')]);
}
const stageShot = page => page.locator('#vinylStage').screenshot();
// The scene alone: the stage with the canvas shown, compared against the stage with the canvas hidden.
async function scene(page) {
  const withScene = await stageShot(page);
  const style = await page.addStyleTag({ content: '#vinylCanvas{visibility:hidden!important}' });
  const without = await stageShot(page);
  await style.evaluate(node => node.remove());
  return compare(page, withScene, without);
}
const dominant = ([r, g, b]) => (r > g + 60 && r > b + 60 ? 'red' : g > r + 60 && g > b + 60 ? 'green' : b > r + 60 && b > g + 60 ? 'blue' : 'mixed');

/* ---------- tests ---------- */

test('the dialog fits phone, landscape and desktop screens, with the close button and controls reachable', { skip }, async () => {
  for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
    const { page, context, errors } = await boot({ viewport });
    await openMusic(page); await waitReady(page);
    const m = await page.evaluate(() => {
      const box = id => { const r = document.getElementById(id).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      const dialog = document.getElementById('entryViewer'), d = dialog.getBoundingClientRect(), close = box('closeViewer');
      const stray = [...dialog.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > d.right + 1 || r.left < d.left - 1); }).map(e => e.id || e.className);
      const hit = (x, y) => document.elementFromPoint(x, y) === document.getElementById('closeViewer');
      const cx = (close.l + close.r) / 2, cy = (close.t + close.b) / 2;
      return {
        dialog: { l: d.left, t: d.top, r: d.right, b: d.bottom, h: d.height }, vw: innerWidth, vh: innerHeight, close, stray,
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        closeHit: [hit(cx - 20, cy - 20), hit(cx + 20, cy + 20), hit(cx - 20, cy + 20), hit(cx + 20, cy - 20)],
        controls: ['viewerPrev', 'viewerPlay', 'viewerNext'].map(id => box(id)),
        stage: box('vinylStage')
      };
    });
    const label = viewport.width + 'x' + viewport.height;
    assert.ok(m.dialog.l >= 0 && m.dialog.t >= 0 && m.dialog.r <= m.vw && m.dialog.b <= m.vh, label + ': dialog is inside the screen');
    assert.ok(m.dialog.h > 300, label + ': dialog is not squashed (was 202-232px tall), got ' + m.dialog.h);
    assert.ok(m.close.l >= m.dialog.l && m.close.r <= m.dialog.r && m.close.t >= m.dialog.t && m.close.b <= m.dialog.b, label + ': close button is inside the dialog');
    assert.deepStrictEqual(m.closeHit, [true, true, true, true], label + ': close button has a 44px touch area');
    // Landscape and desktop layouts are deliberately untouched by the phone alignment fix and still carry their old 3% nudge on the controls.
    assert.deepStrictEqual(viewport.width >= 600 ? m.stray.filter(name => name !== 'controls') : m.stray, [], label + ': nothing sticks out sideways');
    assert.strictEqual(m.pageOverflow, 0, label + ': no horizontal page scroll');
    for (const c of m.controls) assert.ok(c.w >= 44 && c.h >= 44, label + ': controls are at least 44px, got ' + c.w + 'x' + c.h);
    assert.ok(m.stage.w > 150 && m.stage.h > 120, label + ': the 3D stage has a real size');
    assert.deepStrictEqual(errors, [], label);
    await context.close();
  }
});

test('the scene is painted, sits fully inside the stage and stays that way after a resize', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 } });
  await openMusic(page); await waitReady(page);
  const check = async label => {
    const result = await scene(page);
    assert.ok(result.count > 2000, label + ': something is drawn');
    const [x0, y0, x1, y1] = result.box, margin = 0.015;
    assert.ok(x0 > result.width * margin && x1 < result.width * (1 - margin) && y0 > result.height * margin && y1 < result.height * (1 - margin), label + ': inside the stage, box ' + result.box + ' of ' + result.width + 'x' + result.height);
    const centre = (x0 + x1) / 2 / result.width;
    assert.ok(centre > 0.4 && centre < 0.6, label + ': centred, got ' + centre.toFixed(2));
  };
  await check('portrait');
  await page.setViewportSize({ width: 844, height: 390 }); await sleep(500); await check('landscape');
  await page.setViewportSize({ width: 360, height: 640 }); await sleep(500); await check('small portrait');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('the record turns only while the open track plays, and stops at once on pause', { skip }, async () => {
  const { page, context, errors } = await boot();
  await openMusic(page); await waitReady(page);
  assert.strictEqual(await liveFrames(page), 0, 'no frames are drawn while nothing plays');
  await sleep(300);
  assert.strictEqual((await compare(page, await stageShot(page), await stageShot(page))).count, 0, 'still picture when paused');
  await page.evaluate(() => document.getElementById('viewerPlay').click());
  await page.waitForFunction(() => document.getElementById('persistentAudio').currentTime > 0.3);
  assert.ok(await liveFrames(page) >= 1, 'a frame loop runs while playing');
  assert.strictEqual(await page.textContent('#vinylLiveState'), 'Playing');
  const first = await stageShot(page); await sleep(250);
  assert.ok((await compare(page, first, await stageShot(page))).count > 200, 'the record visibly turns');
  await page.evaluate(() => document.getElementById('viewerPlay').click()); // pause
  await sleep(80);
  assert.strictEqual(await liveFrames(page), 0, 'the loop stops as soon as the track pauses');
  const still = await stageShot(page); await sleep(250);
  assert.strictEqual((await compare(page, still, await stageShot(page))).count, 0, 'and the record stops');
  assert.strictEqual(await page.textContent('#vinylLiveState'), 'Paused');
  // end of track
  await page.evaluate(() => { const a = document.getElementById('persistentAudio'); a.loop = false; a.play(); });
  await page.waitForFunction(() => !document.getElementById('persistentAudio').paused && document.getElementById('persistentAudio').readyState >= 3);
  await page.evaluate(() => { const a = document.getElementById('persistentAudio'); a.currentTime = a.duration - 0.2; });
  await page.waitForFunction(() => document.getElementById('persistentAudio').ended || document.getElementById('entryViewer').dataset.entryId !== 'm0', null, { timeout: 5000 });
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('opening and closing five times leaves no GPU context and no animation loop behind', { skip }, async () => {
  const { page, context, errors } = await boot();
  for (let i = 1; i <= 5; i++) {
    await openMusic(page); await waitReady(page);
    assert.strictEqual(await liveContexts(page), 1, 'one live context while open (round ' + i + ')');
    assert.strictEqual((await scene(page)).count > 2000, true, 'drawn on every reopen, not blank (round ' + i + ')');
    await closeViewer(page); await sleep(150);
    assert.strictEqual(await liveContexts(page), 0, 'context handed back on close (round ' + i + ')');
    assert.strictEqual(await liveFrames(page), 0, 'no loop after close (round ' + i + ')');
  }
  assert.strictEqual(await page.evaluate(() => window.__gl.created), 5, 'exactly one renderer per open');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('choosing another track reuses the renderer and always ends on the right cover, even when downloads finish out of order', { skip }, async () => {
  const { page, context, errors } = await boot({ imageDelay: { 'red.png': 100, 'green.png': 700, 'blue.png': 50 } });
  await openMusic(page, 'm0'); await waitReady(page);
  assert.strictEqual(dominant((await scene(page)).left), 'red');
  await page.evaluate(() => document.querySelector('[data-queue-entry="m2"]').click());
  await waitCover(page, 'blue');
  assert.strictEqual(dominant((await scene(page)).left), 'blue', 'cover follows the chosen track');
  assert.strictEqual(await page.evaluate(() => window.__gl.created), 1, 'no second renderer on a track switch');
  // green is slow, blue is quick: pick green and then, before it arrives, blue again. The late green download must be ignored.
  await page.evaluate(() => document.querySelector('[data-queue-entry="m1"]').click());
  await sleep(100);
  await page.evaluate(() => document.querySelector('[data-queue-entry="m2"]').click());
  await sleep(1200); await waitCover(page, 'blue'); await sleep(500);
  assert.strictEqual(await page.evaluate(() => document.getElementById('entryViewer').dataset.entryId), 'm2');
  assert.strictEqual(dominant((await scene(page)).left), 'blue', 'a late download of an older cover is dropped');
  assert.strictEqual(await page.evaluate(() => window.__gl.created), 1);
  assert.strictEqual(await liveContexts(page), 1);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('the viewer never touches playback: one audio element, music carries on across close and reopen, another entry does not spin', { skip }, async () => {
  const { page, context, errors } = await boot();
  await openMusic(page, 'm0'); await waitReady(page);
  await page.evaluate(() => document.getElementById('viewerPlay').click());
  await page.waitForFunction(() => document.getElementById('persistentAudio').currentTime > 0.4);
  await closeViewer(page); await sleep(300);
  const during = await page.evaluate(() => { const a = document.getElementById('persistentAudio'); return { paused: a.paused, t: a.currentTime }; });
  assert.strictEqual(during.paused, false, 'still playing after the viewer closed');
  await openMusic(page, 'm0'); await waitReady(page);
  assert.ok(await liveFrames(page) >= 1, 'reopening the playing track spins the record again');
  assert.strictEqual(await page.getAttribute('#viewerPlay', 'data-state'), 'playing');
  await closeViewer(page); await sleep(200);
  await openMusic(page, 'm1'); await waitReady(page);
  assert.strictEqual(await liveFrames(page), 0, 'a track that is not playing does not spin');
  const after = await page.evaluate(() => { const a = document.getElementById('persistentAudio'); return { id: a.dataset.entryId, paused: a.paused, t: a.currentTime, audioElements: window.__audioElements, inDom: document.querySelectorAll('audio').length }; });
  assert.strictEqual(after.id, 'm0', 'the song that was playing keeps playing');
  assert.strictEqual(after.paused, false);
  assert.ok(after.t > during.t, 'time kept moving');
  assert.strictEqual(after.inDom, 1, 'a single audio element');
  assert.strictEqual(after.audioElements, 0, 'no audio element is created by scripts');
  // Switching the queue to the playing song spins it again and the old track stops spinning immediately.
  await page.evaluate(() => document.querySelector('[data-queue-entry="m0"]').click());
  await waitReady(page);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('the mini-player is docked on the right edge, a little above the bottom: flush with the right edge, round on the left only, with just play, title, artist and close', { skip }, async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 700 }, { width: 1280, height: 800 }]) {
    const { page, context, errors } = await boot({ viewport });
    await openMusic(page, 'm0'); await waitReady(page);
    await page.evaluate(() => document.getElementById('viewerPlay').click());
    await page.waitForFunction(() => document.getElementById('persistentAudio').currentTime > 0.3);
    await closeViewer(page);
    await page.waitForFunction(() => getComputedStyle(document.getElementById('persistentPlayer')).opacity === '1');
    const m = await page.evaluate(() => {
      const box = document.getElementById('persistentPlayer'), r = box.getBoundingClientRect(), cs = getComputedStyle(box);
      const rect = id => { const b = document.getElementById(id).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, r, hidden: box.hidden,
        radius: { tl: parseFloat(cs.borderTopLeftRadius), tr: parseFloat(cs.borderTopRightRadius), br: parseFloat(cs.borderBottomRightRadius), bl: parseFloat(cs.borderBottomLeftRadius) },
        position: cs.position, rightCss: cs.right, bottomCss: cs.bottom,
        parts: { toggle: rect('playerToggle'), title: rect('playerTrackTitle'), artist: rect('playerTrackArtist'), close: rect('closePlayer') },
        removed: ['playerSeek', 'playerMute', 'playerElapsed'].map(id => !!document.getElementById(id)),
        inputs: box.querySelectorAll('input').length, buttons: [...box.querySelectorAll('button')].map(b => b.id),
        title: document.getElementById('playerTrackTitle').textContent.trim(), text: box.innerText.replace(/\s+/g, ' ').trim(), state: box.dataset.state };
    });
    const label = viewport.width + 'x' + viewport.height;
    assert.strictEqual(m.hidden, false, label + ': the player is showing');
    assert.strictEqual(m.position, 'fixed');
    assert.strictEqual(m.r.right, m.vw, label + ': the right side meets the right edge of the screen (no gap)');
    assert.ok(m.vh - m.r.bottom >= 6 && m.vh - m.r.bottom <= 10, label + ': it floats a little above the bottom edge, gap ' + (m.vh - m.r.bottom));
    assert.ok(m.r.width >= 140 && m.r.width <= 300 && m.r.width > m.r.height * 2, label + ': it is one compact horizontal bar, width ' + m.r.width);
    if (m.vw <= 500) assert.ok(m.r.left >= m.vw * 0.55, label + ': on a phone it only fills the right side, the middle and the left stay empty (starts at ' + m.r.left + ')');
    assert.ok(m.r.height > 0 && m.r.height <= 64, label + ': it is a slim bar, height ' + m.r.height);
    assert.strictEqual(m.radius.tr, 0, label + ': top-right corner is square');
    assert.strictEqual(m.radius.br, 0, label + ': bottom-right corner is square, following the screen corner');
    assert.ok(m.radius.tl >= 20 && m.radius.bl >= 20, label + ': the left end stays round');
    assert.ok(m.scrollW <= m.vw, label + ': no sideways scrolling');
    assert.deepStrictEqual(m.removed, [false, false, false], label + ': no seek bar, no volume control, no time');
    assert.strictEqual(m.inputs, 0, label + ': nothing to drag');
    assert.deepStrictEqual(m.buttons, ['playerToggle', 'closePlayer'], label + ': only play/pause and close');
    assert.strictEqual(m.text, m.title + ' Artist m0', label + ': only the title and the artist are written');
    assert.ok(m.title.length > 0 && !/\d:\d\d/.test(m.text), label + ': there is a title and no clock');
    // no empty slot where the removed controls were: the close button hugs the right end, the words fill the space between
    const { toggle, title, artist, close } = m.parts;
    assert.ok(m.r.right - close.r >= 4 && m.r.right - close.r <= 16, label + ': the close button sits at the right end, ' + (m.r.right - close.r) + 'px in');
    assert.ok(close.l - Math.max(title.r, artist.r) >= 4, label + ': the words do not touch the close button');
    assert.ok(title.r - title.l >= 36, label + ': there is room for the beginning of the title, ' + (title.r - title.l) + 'px');
    assert.ok(title.l - toggle.r >= 4 && title.l - toggle.r <= 16, label + ': the title follows the play button closely');
    assert.ok(toggle.t >= m.r.top && close.b <= m.r.bottom, label + ': controls sit inside the bar');
    // the buttons still work
    const audioPaused = () => page.evaluate(() => document.getElementById('persistentAudio').paused);
    await page.evaluate(() => document.getElementById('playerToggle').click());
    assert.strictEqual(await audioPaused(), true, label + ': play/pause pauses');
    await page.evaluate(() => document.getElementById('playerToggle').click());
    await page.waitForFunction(() => !document.getElementById('persistentAudio').paused);
    await page.evaluate(() => document.getElementById('closePlayer').click());
    await page.waitForFunction(() => document.getElementById('persistentPlayer').hidden);
    assert.strictEqual(await audioPaused(), true, label + ': close stops the music and hides the bar');
    assert.deepStrictEqual(errors, [], label);
    await context.close();
  }
});

test('while the mini-player shows, the end of the page keeps only a small gap under the last line and the line stays clear of the player', { skip }, async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 700 }, { width: 1280, height: 800 }]) {
    const { page, context, errors } = await boot({ viewport });
    const below = () => page.evaluate(() => {
      scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
      const t = document.querySelector('footer span').getBoundingClientRect(), p = document.getElementById('persistentPlayer');
      return { vh: innerHeight, gap: innerHeight - t.bottom, playerTop: p.hidden ? null : p.getBoundingClientRect().top, textBottom: t.bottom, scrolls: document.documentElement.scrollHeight > innerHeight };
    });
    const label = viewport.width + 'x' + viewport.height;
    const idle = await below();
    await openMusic(page, 'm0'); await waitReady(page);
    await page.evaluate(() => document.getElementById('viewerPlay').click());
    await page.waitForFunction(() => document.getElementById('persistentAudio').currentTime > 0.3);
    await closeViewer(page);
    await page.waitForFunction(() => getComputedStyle(document.getElementById('persistentPlayer')).opacity === '1');
    await sleep(500);
    const playing = await below();
    assert.ok(playing.playerTop !== null, label + ': the player is showing');
    assert.ok(playing.gap <= 80, label + ': no big empty stretch under the last line while music plays: ' + Math.round(playing.gap) + 'px');
    assert.ok(playing.textBottom <= playing.playerTop, label + ': the last line is not under the player');
    assert.ok(playing.gap - idle.gap <= 32, label + ': the player adds only a little space (' + Math.round(idle.gap) + 'px -> ' + Math.round(playing.gap) + 'px)');
    assert.deepStrictEqual(errors, [], label);
    await context.close();
  }
});

test('a hidden tab stops drawing and a visible one resumes', { skip }, async () => {
  const { page, context, errors } = await boot();
  await openMusic(page); await waitReady(page);
  await page.evaluate(() => document.getElementById('viewerPlay').click());
  await page.waitForFunction(() => document.getElementById('persistentAudio').currentTime > 0.3);
  assert.ok(await liveFrames(page) >= 1);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(100);
  assert.strictEqual(await liveFrames(page), 0, 'no frames while hidden');
  assert.strictEqual(await page.evaluate(() => document.getElementById('persistentAudio').paused), false, 'audio is not affected');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(100);
  assert.ok(await liveFrames(page) >= 1, 'frames resume when visible');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('reduced motion: no animation loop and a still record while music plays', { skip }, async () => {
  const { page, context, errors } = await boot({ reducedMotion: 'reduce' });
  await openMusic(page); await waitReady(page);
  await page.evaluate(() => document.getElementById('viewerPlay').click());
  await page.waitForFunction(() => document.getElementById('persistentAudio').currentTime > 0.3);
  assert.strictEqual(await liveFrames(page), 0);
  const first = await stageShot(page); await sleep(300);
  assert.strictEqual((await compare(page, first, await stageShot(page))).count, 0);
  assert.strictEqual((await scene(page)).count > 2000, true, 'the scene is still drawn');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('without Three.js the flat picture stays and playback works', { skip }, async () => {
  const { page, context, errors } = await boot({ noThree: true });
  await openMusic(page); await page.waitForSelector('#vinylStage[data-view=static]', { timeout: 10000 });
  const state = await page.evaluate(() => ({ fallback: getComputedStyle(document.getElementById('vinylFallback')).display, canvas: getComputedStyle(document.getElementById('vinylCanvas')).display, img: !!document.querySelector('#vinylFallback img') }));
  assert.notStrictEqual(state.fallback, 'none'); assert.strictEqual(state.canvas, 'block'); assert.strictEqual(await page.locator('#vinylCanvas').evaluate(el => getComputedStyle(el).visibility), 'hidden'); assert.ok(state.img);
  await page.evaluate(() => document.getElementById('viewerPlay').click());
  await page.waitForFunction(() => document.getElementById('persistentAudio').currentTime > 0.3);
  assert.strictEqual(await liveFrames(page), 0);
  await page.evaluate(() => document.getElementById('viewerPlay').click());
  assert.strictEqual(await page.evaluate(() => document.getElementById('persistentAudio').paused), true);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('without WebGL the flat picture stays and nothing throws', { skip }, async () => {
  const { page, context, errors } = await boot({ noWebGL: true });
  // Three.js itself logs this one line when it cannot get a context; the viewer then falls back quietly.
  await openMusic(page); await page.waitForSelector('#vinylStage[data-view=static]', { timeout: 10000 });
  await page.evaluate(() => document.getElementById('viewerPlay').click());
  await page.waitForFunction(() => !document.getElementById('persistentAudio').paused);
  assert.deepStrictEqual(errors.filter(e => !/Error creating WebGL context/.test(e)), []);
  await context.close();
});

test('closing while Three.js is still downloading builds nothing and breaks nothing', { skip }, async () => {
  const { page, context, errors } = await boot({ threeDelay: 900 });
  await openMusic(page); await sleep(150);
  await closeViewer(page);
  await sleep(1500);
  assert.strictEqual(await page.evaluate(() => window.__gl.created), 0, 'no renderer was built for a closed viewer');
  assert.strictEqual(await liveFrames(page), 0);
  await openMusic(page); await waitReady(page); // and it works afterwards
  assert.strictEqual(await liveContexts(page), 1);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('a lost WebGL context shows the flat picture, then the scene comes back when it is restored', { skip }, async () => {
  const { page, context, errors } = await boot();
  await openMusic(page); await waitReady(page);
  await page.evaluate(() => document.getElementById('viewerPlay').click());
  await page.waitForFunction(() => document.getElementById('persistentAudio').currentTime > 0.3);
  await page.evaluate(() => { const c = document.getElementById('vinylCanvas'); window.__lose = (c.getContext('webgl2') || c.getContext('webgl')).getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
  await page.waitForSelector('#vinylStage[data-view=loading]');
  await sleep(100);
  assert.strictEqual(await liveFrames(page), 0, 'no drawing while the context is lost');
  assert.strictEqual(await page.evaluate(() => getComputedStyle(document.getElementById('vinylFallback')).display !== 'none'), true, 'flat picture shown meanwhile');
  assert.strictEqual(await page.evaluate(() => document.getElementById('persistentAudio').paused), false, 'audio carries on');
  await page.evaluate(() => window.__lose.restoreContext());
  await waitReady(page);
  assert.strictEqual((await scene(page)).count > 2000, true, 'scene is drawn again');
  assert.ok(await liveFrames(page) >= 1, 'and keeps turning because the track is still playing');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('the other viewers still look and behave as before (notes stay white, music state does not leak)', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 1280, height: 800 } });
  await openMusic(page); await waitReady(page); await closeViewer(page);
  await page.evaluate(() => document.getElementById('tab-notes').click());
  await page.waitForSelector('[data-open-entry="n0"]');
  await page.evaluate(() => document.querySelector('[data-open-entry="n0"]').click());
  await sleep(500);
  const note = await page.evaluate(() => {
    const d = document.getElementById('entryViewer'), s = getComputedStyle(d), r = d.getBoundingClientRect();
    return { open: d.open, music: d.classList.contains('music-view'), bg: s.backgroundColor, color: s.color, width: Math.round(r.width), vinyl: !!d.querySelector('.vinyl-experience'), title: getComputedStyle(d.querySelector('.viewer-title')).color };
  });
  assert.strictEqual(note.open, true); assert.strictEqual(note.music, false); assert.strictEqual(note.vinyl, false);
  assert.strictEqual(note.bg, 'rgb(255, 255, 255)'); assert.strictEqual(note.color, 'rgb(0, 0, 0)');
  assert.ok(note.title.match(/\d+/g).every(v => Number(v) < 40), 'note title stays dark ink, got ' + note.title);
  assert.ok(note.width <= 620 && note.width > 400, 'note dialog keeps its own width, got ' + note.width);
  assert.strictEqual(await liveContexts(page), 0, 'no GPU context for a note');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('the look follows the paper-and-keys reference: warm paper, no boxes or rules, a blank Play key with its legend below, icons on previous and next', { skip }, async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const { page, context, errors } = await boot({ viewport });
    await openMusic(page); await waitReady(page);
    const m = await page.evaluate(() => {
      const dialog = document.getElementById('entryViewer'), css = (el, prop) => getComputedStyle(el)[prop];
      const edges = el => ['Top', 'Right', 'Bottom', 'Left'].map(side => parseFloat(css(el, 'border' + side + 'Width')) || 0);
      const boxes = ['.viewer-head', '#viewerContent', '.plate', '.heading', '.ruler', '.controls', '.catalogue', '.vinyl-queue-head', '.vinyl-queue-item', '.viewer-progress'].map(sel => [sel, edges(dialog.querySelector(sel))]);
      const rect = el => el.getBoundingClientRect();
      const keys = ['viewerPlay', 'viewerPrev', 'viewerNext'].map(id => {
        const button = document.getElementById(id), cap = button.querySelector('.cap'), legend = button.querySelector('.legend');
        return { id, capText: cap.textContent.trim(), capBottom: rect(cap).bottom, legendDisplay: legend ? css(legend, 'display') : null, iconInside: !!cap.querySelector('svg'), left: rect(button).left, right: rect(button).right, w: rect(button).width, h: rect(button).height };
      });
      return {
        bg: css(dialog, 'backgroundColor'), title: css(dialog.querySelector('.viewer-title'), 'color'), titleSpacing: css(dialog.querySelector('.viewer-title'), 'fontFamily'),
        boxes, keys, radius: css(dialog, 'borderRadius'), shadow: css(dialog, 'boxShadow')
      };
    });
    const label = viewport.width + 'x' + viewport.height;
    assert.strictEqual(m.bg, 'rgb(240, 237, 232)', label + ': warm paper background');
    assert.strictEqual(m.title, 'rgb(51, 50, 46)', label + ': charcoal title');
    assert.ok(!/serif|Georgia|Palatino/i.test(m.titleSpacing.replace(/sans-serif/gi, '')), label + ': no serif display face, got ' + m.titleSpacing);
    for (const [sel, edges] of m.boxes) assert.deepStrictEqual(edges, [0, 0, 0, 0], label + ': ' + sel + ' has no borders or rules');
    assert.strictEqual(m.radius, '0px', label + ': no rounded glass card');
    assert.strictEqual(m.shadow, 'none', label + ': no card shadow');
    for (const key of m.keys) {
      assert.strictEqual(key.capText, '', label + ': ' + key.id + ' key cap has no text');
      if (key.id === 'viewerPlay') assert.ok(key.legendDisplay === 'none', label + ': the Play legend is visually hidden');
      else assert.ok(key.legendDisplay === null && key.iconInside, label + ': ' + key.id + ' carries its icon on the key and has no legend under it');
      assert.ok(key.w >= 44 && key.h >= 44, label + ': ' + key.id + ' touch target at least 44px, got ' + key.w + 'x' + key.h);
    }
    const [play, prev, next] = m.keys;
    assert.ok(prev.right < play.left && play.right < next.left, label + ': previous, play and next are ordered left to right');
    assert.deepStrictEqual(errors, [], label);
    await context.close();
  }
});

test('the play key latches while playing, the legend says what a press will do, and the ruler seeks', { skip }, async () => {
  const { page, context, errors } = await boot();
  await openMusic(page); await waitReady(page);
  const state = () => page.evaluate(() => {
    const cap = id => getComputedStyle(document.querySelector('#' + id + ' .cap')).boxShadow;
    const visible = sel => [...document.querySelectorAll(sel)].some(el => el.offsetParent !== null && getComputedStyle(el).display !== 'none');
    return { play: cap('viewerPlay'), prev: cap('viewerPrev'), playState: document.getElementById('viewerPlay').dataset.state, playLabel: document.getElementById('viewerPlay').getAttribute('aria-label') };
  });
  await page.mouse.move(5, 5); // keep hover styling out of the pressed-state measurement
  const before = await state();
  assert.strictEqual(before.playState, 'paused'); assert.strictEqual(before.playLabel, 'Play');
  await page.evaluate(() => document.getElementById('viewerPlay').click());
  await page.waitForFunction(() => document.getElementById('persistentAudio').currentTime > 0.3);
  await page.mouse.move(5, 5);
  await sleep(150);
  const playing = await state();
  assert.strictEqual(playing.playState, 'playing', 'the key state follows playback'); assert.strictEqual(playing.playLabel, 'Pause', 'the accessible label says what the next press does');
  assert.notStrictEqual(playing.play, before.play, 'the play key sits down while the track plays');
  assert.strictEqual(playing.prev, before.prev, 'a key that is not latched stays raised');
  // Seeking: moving the ruler to the middle moves the audio there (the test tone is 60 seconds long).
  await page.evaluate(() => { const slider = document.getElementById('viewerProgress'); slider.value = '500'; slider.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(200);
  const at = await page.evaluate(() => ({ t: document.getElementById('persistentAudio').currentTime, shown: document.getElementById('viewerElapsed').textContent, p: document.getElementById('viewerProgress').style.getPropertyValue('--p') }));
  assert.ok(at.t > 29 && at.t < 33, 'audio jumped to about 0:30, got ' + at.t);
  assert.match(at.shown, /^0:(29|3[0-3])$/, 'the elapsed time follows, got ' + at.shown);
  assert.ok(parseFloat(at.p) > 45 && parseFloat(at.p) < 56, 'the filled part of the ruler follows, got ' + at.p);
  await page.evaluate(() => document.getElementById('viewerPlay').click()); await sleep(150);
  assert.strictEqual((await state()).playLabel, 'Play', 'pausing restores the Play accessible label');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('a long track list: every row is the same height, the open track is only a touch heavier and smaller, and is centred in the scroller', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 1280, height: 800 }, extraTracks: 150 });
  await openMusic(page); await waitReady(page);
  await page.evaluate(() => document.querySelector('[data-queue-entry="x70"]').click());
  await page.waitForFunction(() => document.querySelector('[data-queue-entry="x70"]').getAttribute('aria-current') === 'true');
  await page.waitForFunction(() => {
    const title = document.querySelector('#vinylTracklist [aria-current="true"] .vinyl-queue-copy strong');
    return document.getElementById('entryViewer').classList.contains('is-playing') && title && getComputedStyle(title).fontWeight === '500';
  }, { timeout: 5000 });
  const m = await page.evaluate(() => {
    const list = document.getElementById('vinylTracklist'), rows = [...list.children], now = list.querySelector('[aria-current="true"]');
    const heights = new Set(rows.map(row => Math.round(row.getBoundingClientRect().height)));
    const lr = list.getBoundingClientRect(), nr = now.getBoundingClientRect();
    const weight = el => getComputedStyle(el.querySelector('strong')).fontWeight, size = el => parseFloat(getComputedStyle(el.querySelector('strong')).fontSize);
    const other = rows.find(row => row !== now && row.querySelector('small'));
    return {
      count: rows.length, heights: [...heights], scrollable: list.scrollHeight > list.clientHeight, off: (nr.top + nr.height / 2) - (lr.top + lr.height / 2),
      nowId: now.dataset.queueEntry, nowWeight: weight(now), otherWeight: weight(other), nowSize: size(now), otherSize: size(other), listTop: list.scrollTop, count2: document.getElementById('vinylQueueCount').textContent,
      marker: getComputedStyle(now.querySelector('.vinyl-queue-index')).fontWeight, outline: getComputedStyle(now).backgroundColor
    };
  });
  assert.strictEqual(m.count, 153);
  assert.strictEqual(m.count2, '153');
  assert.deepStrictEqual(m.heights, [60], 'every row, drawn or not yet drawn, is 60px');
  assert.ok(m.scrollable);
  assert.ok(Math.abs(m.off) < 30, 'the open track sits in the middle of the list, off by ' + m.off);
  assert.ok(Number(m.nowWeight) === 500 && Number(m.otherWeight) === 400, 'the list is light (400) and the open track only a touch heavier (500), got ' + m.nowWeight + '/' + m.otherWeight);
  assert.ok(m.nowSize <= m.otherSize, 'and no bigger than the rest, got ' + m.nowSize + ' vs ' + m.otherSize);
  assert.strictEqual(m.outline, 'rgba(0, 0, 0, 0)', 'the open track is not marked with a filled card');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('tracks without a cover or artist, and very long names, still lay out cleanly', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 360, height: 640 } });
  await openMusic(page, 'm0'); await waitReady(page);
  await page.evaluate(() => {
    document.querySelector('.viewer-title').textContent = 'A very long title '.repeat(12) + 'Withoutspacesinaverylongwordthatmustnotstretchthepage'.repeat(2);
    document.querySelector('.viewer-music-artist').textContent = 'An equally long artist name '.repeat(8);
  });
  await sleep(100);
  const m = await page.evaluate(() => { const c = document.getElementById('viewerContent'); const q = [...document.querySelectorAll('.vinyl-queue-item')]; return { over: c.scrollWidth - c.clientWidth, keys: ['viewerPlay', 'viewerPrev', 'viewerNext'].every(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), q: q.length }; });
  assert.strictEqual(m.over, 0, 'no sideways scroll with long text');
  assert.ok(m.keys, 'all three keys stay on screen at 360px');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('no number beside the title, no repeat key, plain track numbers, and the title and the list share one left edge', { skip }, async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const { page, context, errors } = await boot({ viewport, extraTracks: 12 });
    await openMusic(page); await waitReady(page);
    const m = await page.evaluate(() => {
      const left = el => el.getBoundingClientRect().left;
      const title = document.querySelector('.viewer-title'), rows = [...document.querySelectorAll('.vinyl-queue-item')];
      return {
        numberBesideTitle: !!document.getElementById('vinylNumber') || !!document.querySelector('.heading-no'),
        repeat: !!document.getElementById('viewerRepeat') || !!document.querySelector('.viewer-repeat'),
        loop: document.getElementById('persistentAudio').loop,
        numbers: rows.map(row => row.querySelector('.vinyl-queue-index').textContent),
        titleLeft: left(title), listTitleLefts: rows.map(row => left(row.querySelector('strong'))), numberLeft: left(rows[0].querySelector('.vinyl-queue-index')),
        tracksLeft: (() => { const range = document.createRange(); range.selectNodeContents(document.querySelector('.vinyl-queue-head > span:first-child')); return range.getBoundingClientRect().left; })(),
        numberWidth: rows[0].querySelector('.vinyl-queue-index').getBoundingClientRect().width,
        padTitle: parseFloat(getComputedStyle(document.querySelector('.heading')).paddingLeft), gutter: parseFloat(getComputedStyle(document.getElementById('entryViewer')).getPropertyValue('--gutter')) || 0,
        headingText: document.querySelector('.heading').textContent.trim()
      };
    });
    const label = viewport.width + 'x' + viewport.height;
    assert.strictEqual(m.numberBesideTitle, false, label + ': no number next to the title');
    assert.ok(!/^\d+\s/.test(m.headingText), label + ': the heading does not start with a number, got ' + m.headingText);
    assert.strictEqual(m.repeat, false, label + ': no repeat key');
    assert.strictEqual(m.loop, false, label + ': nothing can leave the track looping');
    assert.ok(m.numbers.length >= 14 && m.numbers.every((n, i) => n === String(i + 1)), label + ': plain numbers 1, 2, 3 ... got ' + m.numbers.slice(0, 11).join(','));
    if (viewport.width < 900) {
      // phone: the Tracks heading and every song title start at one left edge, close to the screen edge
      for (const x of m.listTitleLefts) assert.ok(Math.abs(x - m.tracksLeft) < 0.6, label + ': song titles share the Tracks heading edge, ' + x + ' vs ' + m.tracksLeft);
      assert.ok(m.tracksLeft >= 10 && m.tracksLeft <= 17, label + ': the Tracks block starts near the screen edge, got ' + m.tracksLeft);
      assert.strictEqual(m.numberWidth, 0, label + ': the hidden number column no longer pushes the titles right');
    } else {
      for (const x of m.listTitleLefts) assert.ok(x > 0, label + ': desktop list is laid out');
      assert.ok(m.numberLeft < m.listTitleLefts[0] && m.numberWidth > 10, label + ': desktop keeps its number column');
    }
    assert.deepStrictEqual(errors, [], label);
    await context.close();
  }
});

// Reads the stage picture and measures the sleeve (solid red cover), the record (dark, to the right of the sleeve) and the rim.
async function measure(page) {
  const png = await stageShot(page);
  return page.evaluate(async text => {
    const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), context = canvas.getContext('2d'); context.drawImage(bitmap, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const at = (x, y) => { const i = (y * width + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
    const isRed = ([r, g, b]) => r > 150 && g < 110 && b < 110;
    const bg = at(2, 2), away = p => Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]);
    let sx0 = 1e9, sx1 = -1, sy0 = 1e9, sy1 = -1;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (isRed(at(x, y))) { sx0 = Math.min(sx0, x); sx1 = Math.max(sx1, x); sy0 = Math.min(sy0, y); sy1 = Math.max(sy1, y); }
    // straightness: every row (and column) of the sleeve starts and ends at the same place
    const rowsLeft = [], rowsRight = [], colsTop = [], colsBottom = [];
    const margin = Math.round((sy1 - sy0) * 0.1);
    for (let y = sy0 + margin; y <= sy1 - margin; y++) { let l = -1, r = -1; for (let x = sx0 - 3; x <= sx1 + 3; x++) if (isRed(at(x, y))) { if (l < 0) l = x; r = x; } rowsLeft.push(l); rowsRight.push(r); }
    for (let x = sx0 + margin; x <= sx1 - margin; x++) { let t = -1, b = -1; for (let y = sy0 - 3; y <= sy1 + 3; y++) if (isRed(at(x, y))) { if (t < 0) t = y; b = y; } colsTop.push(t); colsBottom.push(b); }
    const spread = list => Math.max(...list) - Math.min(...list);
    // the record: much darker than the paper (the shadow is lighter than this) and not red, right of the sleeve
    let rx0 = 1e9, rx1 = -1, ry0 = 1e9, ry1 = -1;
    for (let y = 0; y < height; y++) for (let x = sx1 + 2; x < width; x++) { const p = at(x, y); if (!isRed(p) && away(p) > 260) { rx0 = Math.min(rx0, x); rx1 = Math.max(rx1, x); ry0 = Math.min(ry0, y); ry1 = Math.max(ry1, y); } }
    // smooth rim: pixels that are only part dark (edge coverage), with paper on one side and record on the other
    let partial = 0, boundary = 0;
    for (let y = ry0 + 1; y < ry1; y++) for (let x = sx1 + 4; x < width - 1; x++) {
      const near = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].map(away), me = away(at(x, y));
      const touchesPaper = near.some(v => v < 30), touchesRecord = near.some(v => v > 420);
      if (touchesPaper && touchesRecord) { boundary++; if (me > 60 && me < 400) partial++; }
    }
    const gl = document.getElementById('vinylCanvas').getContext('webgl2') || document.getElementById('vinylCanvas').getContext('webgl');
    return {
      width, height, sleeve: [sx0, sy0, sx1, sy1], record: [rx0, ry0, rx1, ry1],
      sleeveSpread: { left: spread(rowsLeft), right: spread(rowsRight), top: spread(colsTop), bottom: spread(colsBottom) },
      sleeveW: sx1 - sx0 + 1, sleeveH: sy1 - sy0 + 1, sleeveMidY: (sy0 + sy1) / 2, recordMidY: (ry0 + ry1) / 2,
      marginLeft: sx0, marginRight: width - 1 - rx1, partial, boundary, antialias: gl && gl.getContextAttributes().antialias
    };
  }, png.toString('base64'));
}

test('the sleeve is perfectly straight, the record is centred on it, the rim is smooth and the shadow is soft', { skip }, async () => {
  for (const viewport of [{ width: 360, height: 800 }, { width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const { page, context, errors } = await boot({ viewport });
    await openMusic(page, 'm0'); await waitReady(page); await sleep(300);
    const m = await measure(page);
    const label = viewport.width + 'x' + viewport.height + ' ' + JSON.stringify({ sleeve: m.sleeve, record: m.record });
    assert.ok(m.sleeveW > 80 && m.sleeveH > 80, label + ': a sleeve is drawn');
    assert.ok(m.sleeveSpread.left <= 1 && m.sleeveSpread.right <= 1 && m.sleeveSpread.top <= 1 && m.sleeveSpread.bottom <= 1, label + ': the four edges are exactly vertical and horizontal ' + JSON.stringify(m.sleeveSpread));
    assert.ok(Math.abs(m.sleeveW - m.sleeveH) <= 2, label + ': the sleeve is square, not skewed (' + m.sleeveW + 'x' + m.sleeveH + ')');
    assert.ok(Math.abs(m.recordMidY - m.sleeveMidY) <= 1.5, label + ': the record is centred vertically on the sleeve, ' + m.recordMidY + ' vs ' + m.sleeveMidY);
    assert.ok(m.record[2] - m.sleeve[2] > m.sleeveW * 0.25, label + ': the record peeks out to the right of the sleeve');
    assert.ok(Math.abs(m.marginLeft - m.marginRight) <= 3, label + ': equal space left of the sleeve and right of the record, ' + m.marginLeft + ' vs ' + m.marginRight);
    if (viewport.width === 360) assert.ok(m.sleeveW / m.width > 0.515 && m.sleeveW / m.width < 0.545, label + ': the artwork is 6% larger than before (sleeve was 49.7% of the stage width, now about 52.7%), got ' + (m.sleeveW / m.width).toFixed(3));
    assert.strictEqual(m.antialias, true, label + ': multisampling is on');
    assert.ok(m.partial >= 20 && m.partial / m.boundary > 0.25, label + ': the rim is anti-aliased (a hard-edged render scores 0), ' + m.partial + ' of ' + m.boundary + ' edge pixels are partly covered');
    assert.deepStrictEqual(errors, [], label);
    await context.close();
  }
});

test('the shadow is soft and lies under both the sleeve and the record', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 } });
  await openMusic(page, 'm0'); await waitReady(page); await sleep(300);
  const m = await measure(page);
  const png = await stageShot(page);
  const result = await page.evaluate(async ([text, sleeve, record]) => {
    const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), context = canvas.getContext('2d'); context.drawImage(bitmap, 0, 0);
    const { data, width } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const lum = (x, y) => { const i = (y * width + x) * 4; return (data[i] + data[i + 1] + data[i + 2]) / 3; };
    const paper = lum(2, 2), sx = Math.round((sleeve[0] + sleeve[2]) / 2), rx = Math.round(record[0] + (record[2] - record[0]) * 0.55);
    const below = (x, from) => { const out = []; for (let d = 2; d < 70; d += 2) out.push(paper - lum(x, from + d)); return out; };
    return { paper, underSleeve: below(sx, sleeve[3]), underRecord: below(rx, Math.round(record[3])) };
  }, [png.toString('base64'), m.sleeve, m.record]);
  const darkest = list => Math.max(...list), darkestAt = list => list.indexOf(darkest(list));
  assert.ok(darkest(result.underSleeve) > 6, 'a shadow lies under the sleeve, darkest step ' + darkest(result.underSleeve));
  assert.ok(darkest(result.underRecord) > 3, 'a shadow also lies under the record, darkest step ' + darkest(result.underRecord));
  assert.ok(darkest(result.underSleeve) < 110, 'and it is soft, not a black band');
  const fade = result.underSleeve, jump = Math.max(...fade.slice(1).map((v, i) => Math.abs(v - fade[i])));
  assert.ok(jump < 30, 'the shadow fades gradually, biggest jump between steps ' + jump);
  assert.ok(darkestAt(result.underSleeve) < 12, 'the shadow is strongest close to the sleeve');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('previous and next are 5% smaller than Play, Play is untouched, and the Tracks block sits lower with song titles 8px nearer their numbers', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 }, extraTracks: 12 });
  await openMusic(page); await waitReady(page);
  const m = await page.evaluate(() => {
    const cap = id => { const r = document.querySelector('#' + id + ' .cap').getBoundingClientRect(); return { w: r.width, h: r.height }; };
    const button = id => { const r = document.getElementById(id).getBoundingClientRect(); return { w: r.width, h: r.height }; };
    const head = document.querySelector('.vinyl-queue-head'), row = document.querySelector('.vinyl-queue-item');
    const rowStyle = getComputedStyle(row);
    return {
      play: cap('viewerPlay'), prev: cap('viewerPrev'), next: cap('viewerNext'), closeButton: button('closeViewer'),
      close: (() => { const style = getComputedStyle(document.getElementById('closeViewer'), '::before'); return { w: parseFloat(style.width), h: parseFloat(style.height) }; })(),
      playLegend: getComputedStyle(document.querySelector('#viewerPlay .legend')).display !== 'none',
      buttons: ['viewerPrev', 'viewerNext'].map(button),
      headMargin: parseFloat(getComputedStyle(head).marginTop),
      numberLeft: row.querySelector('.vinyl-queue-index').getBoundingClientRect().left, rowPad: parseFloat(rowStyle.paddingLeft), rowLeft: row.getBoundingClientRect().left
    };
  });
  assert.ok(Math.abs(m.play.w - 72) < 0.5 && Math.abs(m.play.h - 72) < 0.5, 'the main play key stays 72px square, got ' + m.play.w + 'x' + m.play.h);
  for (const key of [m.prev, m.next]) assert.ok(Math.abs(key.w - 44) < 0.5 && Math.abs(key.h - 44) < 0.5, 'previous/next keys stay 44px square, got ' + key.w + 'x' + key.h);
  assert.ok(Math.abs(m.close.w - 38) < 0.5 && Math.abs(m.close.h - 22.8) < 0.5, 'the close key is 5% smaller too (38x22.8), got ' + m.close.w + 'x' + m.close.h);
  assert.strictEqual(m.playLegend, false, 'the current icon-only controls keep the legend visually hidden');
  for (const b of m.buttons) assert.ok(b.w >= 44 && b.h >= 44, 'the smaller keys still have a 44px touch area, got ' + b.w + 'x' + b.h);
  assert.strictEqual(m.headMargin, 14, 'the Tracks block starts 14px lower');
  assert.ok(Math.abs(m.numberLeft - (m.rowLeft + m.rowPad)) < 0.5 && m.rowPad > 10 && m.rowPad < 16, 'numbers stay where they were, 10px left of the page margin');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('on an upright phone only the track list scrolls: the picture, title and keys stay put; on a very short screen the page scrolls as before', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 }, extraTracks: 12 });
  await openMusic(page); await waitReady(page);
  const read = () => page.evaluate(() => {
    const top = sel => Math.round(document.querySelector(sel).getBoundingClientRect().top);
    const cat = document.querySelector('.vinyl-queue'), content = document.getElementById('viewerContent');
    return { stage: top('.vinyl-stage'), heading: top('.heading'), controls: top('.controls'), tracks: top('.vinyl-queue-head'), contentScroll: content.scrollTop, catScroll: cat.scrollTop, scrollable: cat.scrollHeight > cat.clientHeight, contentOverflow: getComputedStyle(content).overflowY };
  });
  await page.evaluate(() => { document.getElementById('vinylFacts').innerHTML = '<dt>Added</dt><dd>Today</dd><dt>Tags</dt><dd>one, two</dd>'; document.querySelector('.vinyl-queue').scrollTop = 0; });
  const before = await read();
  assert.ok(before.scrollable, 'the list is longer than its box');
  assert.strictEqual(before.contentOverflow, 'hidden');
  const box = await page.evaluate(() => { const r = document.querySelector('.vinyl-queue-item').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(box.x, box.y); await page.mouse.wheel(0, 400); await sleep(400);
  const after = await read();
  assert.ok(after.catScroll > 0, 'the list scrolled, ' + after.catScroll);
  assert.strictEqual(after.contentScroll, 0, 'the page itself did not scroll');
  assert.deepStrictEqual([after.stage, after.heading, after.controls, after.tracks], [before.stage, before.heading, before.controls, before.tracks], 'picture, title, keys and the Tracks heading did not move');
  const type = await page.evaluate(() => {
    const w = sel => Number(getComputedStyle(document.querySelector(sel)).fontWeight), s = sel => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize);
    return { title: w('.viewer-title'), row: w('.vinyl-queue-item:not([aria-current="true"]) strong'), artist: w('.vinyl-queue-item small'), titleSize: s('.viewer-title'), rowSize: s('.vinyl-queue-item strong') };
  });
  assert.ok(type.title >= 600 && type.row <= 400 && type.artist < type.row, 'title ' + type.title + ' > list title ' + type.row + ' > artist ' + type.artist);
  assert.ok(type.rowSize < type.titleSize);
  await page.setViewportSize({ width: 360, height: 600 }); await sleep(400);
  const short = await page.evaluate(() => getComputedStyle(document.getElementById('viewerContent')).overflowY);
  assert.strictEqual(short, 'auto', 'a very short screen keeps the old page scroll');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('the header name is the white Archive wordmark picture, sized to the old text: still named Archive for screen readers, lockup unchanged', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 } });
  await sleep(2600);   // the name rises in once at the start
  const r = await page.evaluate(() => {
    const title = document.querySelector('#brandTitle'), img = title.querySelector('img'), small = document.querySelector('.brand small');
    const canvas = document.createElement('canvas'); canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    const g = canvas.getContext('2d'); g.drawImage(img, 0, 0); const px = g.getImageData(0, 0, canvas.width, canvas.height).data;
    let solid = 0, dark = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) { solid++; if (px[i] < 240 || px[i + 1] < 240 || px[i + 2] < 240) dark++; }
    const box = img.getBoundingClientRect(), t = title.getBoundingClientRect();
    return { src: img.getAttribute('src'), loaded: img.complete && img.naturalWidth > 0, label: title.getAttribute('aria-label'), text: title.textContent.trim(), solid, dark, h: Math.round(box.height), w: Math.round(box.width), inside: box.top >= t.top - 4 && box.bottom <= t.bottom + 1, titleH: Math.round(t.height), smallTop: Math.round(small.getBoundingClientRect().top), opacity: getComputedStyle(img).opacity };
  });
  assert.ok(r.src.endsWith('assets/archive-wordmark.webp') && r.loaded, 'the wordmark picture is there and loaded');
  assert.strictEqual(r.label, 'Archive'); assert.strictEqual(r.text, '', 'no text is left in the name');
  assert.ok(r.solid > 500 && r.dark === 0, 'the wordmark is white: no dark pixel in it');
  assert.ok(r.h >= 20 && r.h <= 24 && r.w >= 78 && r.w <= 92 && r.inside && r.opacity === '1', 'it is about as big as the old name and fully shown');
  assert.deepStrictEqual([r.titleH, r.smallTop], [29, 44], 'the lockup keeps its old height, so the line under the name does not move');
  await context.close();
  assert.deepStrictEqual(errors, []);
});

test('the header sheen is one soft band that crosses the black by transform only, starting and ending out of sight; the search icon sits nearer the menu', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 } });
  await sleep(2300);
  await page.waitForFunction(() => !document.querySelector('.top-sheen i').getAnimations().length, null, { timeout: 5000 });   // the arrival pass has finished
  const result = await page.evaluate(async () => {
    const sheen = document.querySelector('.top-sheen'), band = sheen.querySelector('i'), bar = sheen.getBoundingClientRect();
    const out = (r) => r.right <= bar.left + 1 || r.left >= bar.right - 1;
    const rest = out(band.getBoundingClientRect());
    headerSheen();
    const animation = band.getAnimations()[0]; animation.pause();
    const props = [...new Set(animation.effect.getKeyframes().flatMap(frame => Object.keys(frame)))].filter(key => !['offset', 'easing', 'composite', 'computedOffset'].includes(key));
    const at = (ms) => { animation.currentTime = ms; return band.getBoundingClientRect(); };
    const start = out(at(0)), end = out(at(1149.9)), mid = at(575), crosses = mid.left < bar.right && mid.right > bar.left;
    animation.cancel();
    const toggle = document.querySelector('.search-toggle').getBoundingClientRect(), glyph = document.querySelector('.search-toggle svg').getBoundingClientRect(), menu = document.querySelector('#menuBtn').getBoundingClientRect();
    return { rest, start, end, crosses, props, glyphInside: glyph.left >= toggle.left && glyph.right <= toggle.right, gap: Math.round(menu.left - glyph.right) };
  });
  assert.ok(result.rest && result.start && result.end, 'the band is out of sight before, at the start and at the end: ');
  assert.ok(result.crosses, 'the band crosses the header in between');
  assert.deepStrictEqual(result.props, ['transform'], 'only transform moves: no background-position repaint');
  assert.ok(result.glyphInside && result.gap <= 28, 'the search glyph stays inside its tap target and sits close to the menu: gap ' + result.gap);
  await context.close();
  assert.deepStrictEqual(errors, []);
});

test('the tab underline changes section by fading and growing (transform and opacity only, no layout) and always ends centred under the open tab', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 } });
  const geometry = () => page.evaluate(() => {
    const ink = document.querySelector('.tab-ink'), tab = document.querySelector('.tab.active'), a = ink.getBoundingClientRect(), b = tab.getBoundingClientRect();
    return { centre: Math.round(a.left + a.width / 2), tabCentre: Math.round(b.left + b.width / 2), width: Math.round(a.width), tabWidth: b.width, opacity: getComputedStyle(ink).opacity, name: tab.dataset.filter };
  });
  await sleep(500);
  const first = await geometry();
  assert.ok(Math.abs(first.centre - first.tabCentre) <= 1 && Math.abs(first.width - first.tabWidth * 1.2) <= 2, 'the underline starts centred under the open tab');
  const names = await page.$$eval('.tab', list => list.map(tab => tab.dataset.filter));
  const next = names.find(name => name !== first.name);
  await page.click('.tab[data-filter="' + next + '"]');
  const props = await page.evaluate(() => {
    const animation = document.querySelector('.tab-ink').getAnimations()[0];
    return animation ? [...new Set(animation.effect.getKeyframes().flatMap(frame => Object.keys(frame)))].filter(key => !['offset', 'easing', 'composite', 'computedOffset'].includes(key)) : null;
  });
  assert.ok(props && props.length, 'the underline has a running animation right after the tap');
  assert.deepStrictEqual(props.sort(), ['opacity', 'transform'], 'only the compositor properties animate: no left, width or height');
  await sleep(700);
  const after = await geometry();
  assert.strictEqual(after.name, next);
  assert.ok(Math.abs(after.centre - after.tabCentre) <= 1 && Math.abs(after.width - after.tabWidth * 1.2) <= 2 && after.opacity === '1', 'after the switch the underline is full and centred under the new tab');
  await context.close();
  assert.deepStrictEqual(errors, []);
});

test('the header keeps only the Archive wordmark (no Jaye turn), the hero says Ink House where Indic VOL. I was, the signature is smaller and nearer the right edge, and the tabs sit 2% higher', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 } });
  await sleep(8800);   // longer than the old turn (7s): the name must still be Archive
  const r = await page.evaluate(() => {
    const stage = document.querySelector('.archive-stage-space').getBoundingClientRect();
    const box = selector => { const q = document.querySelector(selector).getBoundingClientRect(); return { left: (q.left - stage.left) / stage.width * 100, right: (q.right - stage.left) / stage.width * 100, width: q.width / stage.width * 100 }; };
    const indic = document.querySelector('.hm-ink');
    return { label: document.querySelector('#brandTitle').getAttribute('aria-label'), src: document.querySelector('#brandTitle img').getAttribute('src'), indicLoaded: indic.complete && indic.naturalWidth === 704, indic: box('.hm-ink'), sig: box('.hm-signature'), oldIndia: Boolean(document.querySelector('.hm-india')), toolbarMargin: getComputedStyle(document.querySelector('.toolbar')).marginTop };
  });
  assert.deepStrictEqual([r.label, r.src], ['Archive', 'assets/archive-wordmark.webp'], 'the name is still the Archive wordmark after the old turn time');
  assert.ok(r.indicLoaded && !r.oldIndia, 'the Ink House picture replaced Indic VOL. I');
  assert.ok(Math.abs((r.indic.left + r.indic.right) / 2 - 75.97) < 0.6 && Math.abs(r.indic.width - 24) < 0.5, 'it is centred where Indic VOL. I was, a little wider');
  assert.ok(r.sig.width < 11.2 && r.sig.right > 96.5 && r.sig.right <= 98, 'the signature is smaller (' + r.sig.width.toFixed(1) + '% wide) and its right end is nearer the edge (' + r.sig.right.toFixed(1) + '%)');
  assert.strictEqual(r.toolbarMargin, '14px', 'the tabs row is back at its normal height: no extra 2% of the screen');
  await context.close();
  assert.deepStrictEqual(errors, []);
});

test('the home video keeps its size and its picture while the page scrolls: only the header condenses', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 } });
  const read = () => page.evaluate(() => { const s = document.querySelector('.archive-stage-space'), v = s.querySelector('video'), r = s.getBoundingClientRect(); return { w: r.width, h: r.height, stage: getComputedStyle(s).transform, video: getComputedStyle(v).transform, header: getComputedStyle(document.querySelector('.top')).getPropertyValue('--c') }; });
  await page.evaluate(() => { document.body.style.minHeight = '2400px'; });   // the test page has only a few entries: make it long enough to scroll
  const top = await read();
  await page.evaluate(() => scrollTo({ top: 140, behavior: 'instant' })); await sleep(400);
  const down = await read();
  assert.deepStrictEqual([down.w, down.h, down.stage, down.video], [top.w, top.h, 'none', 'none'], 'the video frame and its picture are not scaled or moved by the scroll');
  assert.notStrictEqual(down.header.trim(), top.header.trim(), 'the header still condenses');
  await context.close();
  assert.deepStrictEqual(errors, []);
});

test('the home picture is the looping video with a still statue over it: placed on the frame the same way on every screen, never taking a tap, fixed on the frame while the page scrolls', { skip }, async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const { page, context, errors } = await boot({ viewport });
    await page.waitForFunction(() => { const i = document.querySelector('.archive-stage-statue'); return i && i.complete && i.naturalWidth > 0; });
    const read = () => page.evaluate(() => {
      const stage = document.querySelector('.archive-stage-space'), img = stage.querySelector('.archive-stage-statue'), video = stage.querySelector('.archive-stage-video');
      const css = getComputedStyle(img), sr = stage.getBoundingClientRect(), ir = img.getBoundingClientRect(), m = new DOMMatrix(css.transform);
      const centre = [sr.left + sr.width * 0.12, sr.top + sr.height * 0.55];
      return {
        natural: [img.naturalWidth, img.naturalHeight], child: img.parentElement === stage, videoClipped: getComputedStyle(video.parentElement).overflow, videoFit: getComputedStyle(video).objectFit, videoStillThere: video.loop && video.muted && !!video.querySelector('source'),
        position: css.position, z: css.zIndex, events: css.pointerEvents, fit: css.objectFit, alt: img.getAttribute('alt'), angle: Math.atan2(m.b, m.a) * 180 / Math.PI,
        left: img.offsetLeft / stage.offsetWidth, top: img.offsetTop / stage.offsetWidth, width: img.offsetWidth / stage.offsetWidth, ratio: stage.offsetWidth / stage.offsetHeight,
        relative: [(ir.left - sr.left) / sr.width, (ir.top - sr.top) / sr.width, ir.width / sr.width, ir.height / sr.width], reachesBelowFrame: ir.bottom > sr.bottom,
        topmost: (document.elementFromPoint(centre[0], centre[1]) || {}).className, sideways: document.documentElement.scrollWidth - innerWidth,
      };
    });
    const at = await read();
    assert.deepStrictEqual(at.natural, [550, 700], 'the statue file is the one that was supplied');
    assert.ok(at.child && at.videoClipped === 'hidden' && at.videoFit === 'cover' && at.videoStillThere, 'the statue sits in the frame beside the video, which is still clipped to the frame, covering it, muted and looping');
    assert.ok(at.position === 'absolute' && Number(at.z) >= 1 && at.fit === 'contain' && at.alt === '', 'a plain decorative picture above the video');
    assert.strictEqual(at.events, 'none', 'it never takes a tap');
    assert.notStrictEqual(at.topmost, 'archive-stage-statue', 'a tap on the statue goes to what is under it');
    assert.ok(Math.abs(at.ratio - 16 / 9) < 0.01, 'the frame is 16:9');
    assert.ok(Math.abs(at.left + 0.0875) < 0.001 && Math.abs(at.top + 0.1044) < 0.001 && Math.abs(at.width - 0.6305) < 0.001 && Math.abs(at.angle - 2.956) < 0.01, 'placed where the design has it: ' + JSON.stringify([at.left, at.top, at.width, at.angle]));
    assert.ok(at.reachesBelowFrame, 'as in the design, her lower edge reaches a little past the frame');
    assert.ok(at.sideways <= 0, 'no sideways scrolling');
    const layout = await page.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect(); return { mark: q('.brand-mark').left, tabs: q('.toolbar .tabs').left, count: q('#count').left, grid: q('#grid').left, gridRight: q('#grid').right, lineRight: q('.toolbar').right, lineLeft: q('.toolbar').left, actionsRight: q('.toolbar .actions').right, wide: document.documentElement.clientWidth, gap: q('.toolbar').top - q('.archive-stage-space').bottom, screen: innerHeight }; });
    if (viewport.width <= 650) {
      assert.ok(Math.abs(layout.mark - (layout.tabs - 1)) < 0.6 && Math.abs(layout.grid - layout.tabs) < 0.6, 'on a phone the header avatar starts 9px and the tabs row and the picture grid 8px further left than before (1px apart): ' + JSON.stringify(layout));
      assert.ok(Math.abs(layout.grid - (layout.wide - layout.gridRight)) < 0.6, 'the grid has the same space on its left and on its right: ' + JSON.stringify(layout));
      assert.ok(Math.abs(layout.lineLeft - layout.grid) < 0.6 && Math.abs(layout.lineRight - layout.gridRight) < 0.6, 'the line under the tabs spans exactly the width of the grid: ' + JSON.stringify(layout));
      assert.ok(Math.abs(layout.actionsRight - (layout.lineRight - 8)) < 0.6, 'the buttons at the right end of the tabs row stay where they were: ' + JSON.stringify(layout));
      assert.ok(Math.abs(layout.count - (layout.tabs + 8)) < 0.6, 'the ENTRIES label keeps its place: ' + JSON.stringify(layout));
      assert.ok(Math.abs(layout.gap - (viewport.width <= 390 ? 14 : 17)) < 1.5, 'the tabs row sits at its normal height, no extra 2% of the screen: ' + JSON.stringify(layout));
    } else {
      assert.ok(Math.abs(layout.grid - layout.count) < 0.6 && Math.abs(layout.gap - 42) < 1, 'on wider screens the grid and the tabs row keep their place: ' + JSON.stringify(layout));
    }
    await page.evaluate(() => scrollTo({ top: 140, behavior: 'instant' })); await sleep(400);
    const later = await read();
    assert.deepStrictEqual(later.relative.map(n => Math.round(n * 1000)), at.relative.map(n => Math.round(n * 1000)), 'while the page scrolls the statue stays where it is on the frame');
    assert.deepStrictEqual(errors, []);
    await context.close();
  }
});

test('the first entrance (black screen, a line, one word rolling into the next) opens by itself, leaves the page working, and is not shown again in the same tab, on a link with a hash, or with reduced motion', { skip }, async () => {
  const { page, context, errors } = await boot({ entrance: true });
  const first = await page.evaluate(() => window.__first);
  assert.ok(first.on && first.covers, 'the entrance covers the whole screen when the page is first drawn');
  assert.strictEqual(first.words, 'NavOne|Notes & Letters|Ink House|Souvenirs|Archive');
  assert.strictEqual(first.logoOpacity, '0', 'the logo waits under the black');
  await page.waitForSelector('#entrance.nav-here', { state: 'attached', timeout: 5000 });   // the worker drew the name and it reached its place
  await page.waitForFunction(() => !document.getElementById('entrance'), null, { timeout: 9000 });
  const opened = await page.evaluate(() => ({ at: window.__enteredAt, on: document.documentElement.classList.contains('entrance-on'), flag: sessionStorage.getItem('navone-entered') }));
  assert.ok(opened.at > 1600 && opened.at < 6600, 'it opens by itself after the minimum time and well before the 6.5 second safety stop (opened at ' + Math.round(opened.at) + ' ms)');
  assert.strictEqual(opened.on, false);
  assert.strictEqual(opened.flag, '1');
  await page.waitForFunction(() => [...document.querySelectorAll('.archive-stage-marks>*')].every(e => getComputedStyle(e).opacity === '1'), null, { timeout: 6000 });
  await page.click('#tab-music');
  await page.waitForSelector('[data-open-entry="m0"]');
  await page.reload();
  await page.waitForSelector('.tab');
  assert.strictEqual(await page.evaluate(() => window.__first.on), false, 'the same tab does not see it twice');
  await page.evaluate(() => sessionStorage.removeItem('navone-entered'));
  await page.goto('https://site.test/?plana=0&visit=2#top');
  await page.waitForSelector('.tab');
  assert.strictEqual(await page.evaluate(() => window.__first.on), false, 'a link with a hash goes straight to the page');
  await page.goto('https://site.test/?plana=0&visit=3');
  await page.waitForSelector('.tab');
  assert.strictEqual(await page.evaluate(() => window.__first.on), true, 'a new session (no flag, no hash) sees it again');
  await context.close();
  assert.deepStrictEqual(errors, []);
  const calm = await boot({ entrance: true, reducedMotion: 'reduce' });
  assert.strictEqual(await calm.page.evaluate(() => window.__first.on), false, 'reduced motion skips it');
  assert.strictEqual(await calm.page.evaluate(() => getComputedStyle(document.querySelector('.hm-logo')).opacity), '1');
  await calm.context.close();
});

test('on a slow connection the first entrance still plays and opens in full while the page is still arriving', { skip }, async () => {
  const { page, context, errors } = await boot({ entrance: true, scriptDelay: { 'archive.js': 9000 } });   // boot returns once it has arrived
  const seen = await page.evaluate(() => ({ entered: window.__enteredAt, parsed: performance.getEntriesByType('navigation')[0].domContentLoadedEventStart, box: Boolean(document.getElementById('entrance')) }));
  assert.ok(seen.parsed > 8500, 'the page really was held back');
  assert.ok(seen.entered > 4000 && seen.entered < 8000, 'the whole entrance played, without waiting for the page (opened at ' + Math.round(seen.entered) + ' ms)');
  assert.strictEqual(seen.box, false);
  await page.click('#tab-music');   // and the page that arrived afterwards works
  await page.waitForSelector('[data-open-entry="m0"]');
  await context.close();
  assert.deepStrictEqual(errors, []);
});

test('a tap on the first entrance skips it', { skip }, async () => {
  const { page, context, errors } = await boot({ entrance: true });
  assert.ok(await page.evaluate(() => window.__first.on));
  await sleep(500);
  const tappedAt = await page.evaluate(() => performance.now());
  await page.touchscreen.tap(195, 420);
  await page.waitForFunction(() => !document.getElementById('entrance'), null, { timeout: 3000 });
  assert.ok(await page.evaluate(() => window.__enteredAt) - tappedAt < 900, 'it opened at the tap, not after the full time');
  assert.deepStrictEqual(page.workers().map(w => w.url()).filter(u => u.includes('entrance-fx')), [], 'a skipped entrance does not go on drawing unseen');
  await context.close();
  assert.deepStrictEqual(errors, []);
});

test('the wordmark (the NavOne horse logo, Ink House, the line of words and the signature) sits over the home video on the frame: same place on every screen, plain pictures that never take a tap', { skip }, async () => {
  const pieces = { 'hm-logo': { size: [1100, 549], at: [0.53638, 0.126, 0.43208] }, 'hm-ink': { size: [704, 148], at: [0.6397, 0.516, 0.24] }, 'hm-signature': { size: [358, 148], at: [0.867, 0.93107, 0.107] } };
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const { page, context, errors } = await boot({ viewport });
    await page.waitForFunction(() => { const all = [...document.querySelectorAll('.archive-stage-marks img')]; return all.length === 3 && all.every(i => i.complete && i.naturalWidth > 0); });
    await page.evaluate(() => document.fonts.ready);
    const read = () => page.evaluate(() => {
      const stage = document.querySelector('.archive-stage-space'), box = stage.querySelector('.archive-stage-marks'), sr = stage.getBoundingClientRect();
      const frac = el => { const r = el.getBoundingClientRect(); return [(r.left - sr.left) / sr.width, (r.top - sr.top) / sr.height, r.width / sr.width, r.height / r.width]; };
      const out = { child: box.parentElement === stage, z: getComputedStyle(box).zIndex, boxEvents: getComputedStyle(box).pointerEvents, parts: {}, sideways: document.documentElement.scrollWidth - innerWidth };
      for (const el of box.children) {
        const cs = getComputedStyle(el);
        out.parts[el.className] = { frac: frac(el), natural: el.naturalWidth ? [el.naturalWidth, el.naturalHeight] : null, alt: el.getAttribute('alt'), events: cs.pointerEvents, select: cs.userSelect || cs.webkitUserSelect, position: cs.position };
      }
      const tag = box.querySelector('.hm-tagline'), tcs = getComputedStyle(tag);
      out.tag = { text: tag.textContent, weight: tcs.fontWeight, size: parseFloat(tcs.fontSize) / sr.width, nowrap: tcs.whiteSpace };
      const cow = box.querySelector('.hm-logo').getBoundingClientRect();
      out.topmost = (document.elementFromPoint(cow.left + cow.width * 0.2, cow.top + cow.height * 0.5) || {}).className;
      return out;
    });
    const at = await read();
    assert.ok(at.child && Number(at.z) >= 1 && at.boxEvents === 'none', 'one layer on the frame, above the video, that never takes a tap');
    for (const [cls, want] of Object.entries(pieces)) {
      const got = at.parts[cls];
      assert.ok(got, cls + ' is there');
      assert.deepStrictEqual(got.natural, want.size, cls + ' is the file that was supplied');
      assert.strictEqual(got.alt, '', cls + ' is decorative');
      assert.ok(got.events === 'none' && got.position === 'absolute', cls + ' never takes a tap');
      assert.ok(Math.abs(got.frac[0] - want.at[0]) < 0.001 && Math.abs(got.frac[1] - want.at[1]) < 0.001 && Math.abs(got.frac[2] - want.at[2]) < 0.001, cls + ' is placed where the design has it: ' + JSON.stringify(got.frac));
      assert.ok(Math.abs(got.frac[3] - want.size[1] / want.size[0]) < 0.002, cls + ' keeps its shape');
    }
    const tagline = at.parts['hm-tagline'];
    assert.strictEqual(at.tag.text, 'Lieu des souvenirs');
    assert.ok(at.tag.weight === '300' && Math.abs(at.tag.size - 0.0378) < 0.0005 && at.tag.nowrap === 'nowrap', 'the line of words is light, one line, sized with the frame: ' + JSON.stringify(at.tag));
    assert.ok(Math.abs(tagline.frac[0] - 0.60509) < 0.002 && tagline.frac[2] > 0.28 && tagline.frac[2] < 0.34, 'and sits under Ink House: ' + JSON.stringify(tagline.frac));
    assert.ok(tagline.events === 'none' && tagline.select === 'none', 'it cannot be tapped or selected');
    assert.ok(at.parts['hm-dash'] && at.parts['hm-dash'].events === 'none', 'the little dash before the signature');
    assert.notStrictEqual(at.topmost, 'hm-logo', 'a tap on the logo goes to what is under it');
    assert.ok(at.sideways <= 0, 'no sideways scrolling');
    await page.evaluate(() => scrollTo({ top: 140, behavior: 'instant' })); await sleep(400);
    const later = await read();
    assert.deepStrictEqual(Object.values(later.parts).map(p => p.frac.map(n => Math.round(n * 1000))), Object.values(at.parts).map(p => p.frac.map(n => Math.round(n * 1000))), 'while the page scrolls everything stays where it is on the frame');
    assert.deepStrictEqual(errors, []);
    await context.close();
  }
});

test('the home video is paused while a dialog (the music viewer) covers the page and plays again when it closes', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 } });
  await page.evaluate(() => {
    const v = document.querySelector('.archive-stage-video'); window.__v = { paused: false, calls: [] };
    Object.defineProperty(v, 'paused', { configurable: true, get: () => window.__v.paused });
    v.pause = () => { window.__v.paused = true; window.__v.calls.push('pause'); };
    v.play = () => { window.__v.paused = false; window.__v.calls.push('play'); return Promise.resolve(); };
  });
  await openMusic(page); await waitReady(page); await sleep(300);
  assert.deepStrictEqual(await page.evaluate(() => window.__v.calls), ['pause'], 'paused once the viewer is open');
  await page.evaluate(() => document.getElementById('closeViewer').click()); await sleep(400);
  assert.deepStrictEqual(await page.evaluate(() => window.__v.calls), ['pause', 'play'], 'and plays again after it closes');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('Play sits on the middle of the progress bar, previous and next are level with it and equally far away, and Tracks starts near the screen edge', { skip }, async () => {
  for (const width of [412, 390, 360, 320]) {
    const { page, context, errors } = await boot({ viewport: { width, height: 860 }, extraTracks: 6 });
    await openMusic(page); await waitReady(page);
    const m = await page.evaluate(() => {
      const box = el => el.getBoundingClientRect();
      const mid = id => { const r = box(document.getElementById(id)); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };
      const edge = el => { const range = document.createRange(); range.selectNodeContents(el); return range.getBoundingClientRect().left; };
      const bar = box(document.getElementById('viewerProgress')), dialog = box(document.getElementById('entryViewer')), controls = box(document.querySelector('.controls'));
      const rows = [...document.querySelectorAll('.vinyl-queue-item')];
      return {
        barMid: bar.left + bar.width / 2, prev: mid('viewerPrev'), play: mid('viewerPlay'), next: mid('viewerNext'),
        head: edge(document.querySelector('.vinyl-queue-head > span:first-child')), titles: rows.map(row => edge(row.querySelector('strong'))),
        artists: rows.map(row => row.querySelector('small')).filter(Boolean).map(edge),
        inside: controls.left >= dialog.left - 0.5 && controls.right <= dialog.right + 0.5,
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        contentOverflow: document.getElementById('viewerContent').scrollWidth - document.getElementById('viewerContent').clientWidth
      };
    });
    const label = width + 'px';
    assert.ok(Math.abs(m.play.x - m.barMid) < 0.6, label + ': Play is centred on the progress bar, off by ' + (m.play.x - m.barMid));
    assert.ok(Math.abs((m.play.x - m.prev.x) - (m.next.x - m.play.x)) < 0.6, label + ': previous and next are the same distance from Play, ' + (m.play.x - m.prev.x) + ' vs ' + (m.next.x - m.play.x));
    assert.ok(Math.abs(m.prev.y - m.play.y) < 0.3 && Math.abs(m.next.y - m.play.y) < 0.3, label + ': all three keys share one horizontal axis, ' + [m.prev.y, m.play.y, m.next.y].join(' / '));
    assert.ok(m.play.x - m.prev.x > 95 && m.play.x - m.prev.x < 130, label + ': the spacing is the one it had, got ' + (m.play.x - m.prev.x));
    assert.ok(m.prev.w === 52 && m.play.w === 84 && m.next.w === 52, label + ': the key sizes are untouched, got ' + [m.prev.w, m.play.w, m.next.w].join('/'));
    assert.ok(m.inside && m.pageOverflow === 0 && m.contentOverflow === 0, label + ': nothing sticks out sideways');
    for (const x of [...m.titles, ...m.artists]) assert.ok(Math.abs(x - m.head) < 0.6, label + ': Tracks, song titles and artists share one left edge, ' + x + ' vs ' + m.head);
    assert.ok(m.head >= 10 && m.head <= 17, label + ': the Tracks block sits near the screen edge, got ' + m.head);
    assert.deepStrictEqual(errors, [], label);
    await context.close();
  }
});

test('switching song is a hand-off: the 3D picture stays up, the words go out then in, and the keys and the list never move or double up', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 }, imageDelay: { 'green.png': 150 } });
  await openMusic(page, 'm0'); await waitReady(page);
  await waitCover(page, 'red');
  const samples = await page.evaluate(() => new Promise(resolve => {
    const out = [], t0 = performance.now();
    const opacity = el => el ? +getComputedStyle(el).opacity : 0;
    const read = () => {
      const stage = document.getElementById('vinylStage'), layer = document.querySelector('.track-transition-old');
      const controls = document.querySelector('.controls').getBoundingClientRect(), row = document.querySelector('.vinyl-queue-item').getBoundingClientRect();
      const fallback = stage.querySelector('.vinyl-stage-fallback'), canvas = document.getElementById('vinylCanvas');
      out.push({
        t: performance.now() - t0, view: stage.dataset.view, fallbackShown: fallback ? getComputedStyle(fallback).visibility !== 'hidden' && opacity(fallback) > 0.01 : false,
        canvas: opacity(canvas), canvasHidden: getComputedStyle(canvas).visibility === 'hidden',
        oldWords: opacity(layer && layer.querySelector('.heading')), oldText: layer ? layer.textContent : '', layerKids: layer ? layer.children.length : 0, layerHasIds: layer ? layer.querySelectorAll('[id]').length : 0,
        newWords: opacity(document.querySelector('.sheet .heading')), newText: document.querySelector('.sheet .viewer-title').textContent,
        controls: [controls.left, controls.top], row: [row.left, row.top]
      });
      if (performance.now() - t0 < 1400) requestAnimationFrame(read); else resolve(out);
    };
    document.getElementById('viewerNext').click();
    read();
  }));
  assert.ok(samples.length > 8, 'sampled the whole hand-off, got ' + samples.length);
  for (const s of samples) {
    assert.strictEqual(s.view, 'ready', 'the 3D picture stays on screen at ' + Math.round(s.t) + 'ms');
    assert.strictEqual(s.fallbackShown, false, 'the flat picture never flashes up at ' + Math.round(s.t) + 'ms');
    assert.ok(s.canvas > 0.99 && !s.canvasHidden, 'the canvas never blinks out at ' + Math.round(s.t) + 'ms');
    assert.ok(s.oldWords + s.newWords <= 1.05, 'the old and new words are never on screen together: ' + s.oldWords + ' + ' + s.newWords + ' at ' + Math.round(s.t) + 'ms');
    assert.ok(s.layerKids <= 1 && s.layerHasIds === 0, 'only the outgoing words are kept, without ids');
    assert.ok(Math.abs(s.controls[0] - samples[0].controls[0]) < 0.1 && Math.abs(s.controls[1] - samples[0].controls[1]) < 0.1, 'the keys never move');
    assert.ok(Math.abs(s.row[0] - samples[0].row[0]) < 0.1 && Math.abs(s.row[1] - samples[0].row[1]) < 0.1, 'the list never moves');
  }
  assert.ok(/Red song/.test(samples[0].oldText) && samples[0].oldWords > 0.9, 'the old title starts fully visible and leaves');
  assert.ok(samples.some(s => s.newWords === 0) && samples[samples.length - 1].newWords === 1, 'the new title starts hidden and ends fully visible');
  assert.strictEqual(samples[samples.length - 1].layerKids, 0, 'the outgoing words are removed when done');
  assert.ok(/Green song/.test(samples[samples.length - 1].newText));
  await waitCover(page, 'green');
  assert.strictEqual(await page.evaluate(() => window.__gl.created), 1, 'the same renderer carries on');
  assert.strictEqual(await liveContexts(page), 1);
  // Next carries on playing, so the record loop is legitimately running; pause it and the cover fade must not have left a frame loop behind.
  if (await page.evaluate(() => document.getElementById('entryViewer').classList.contains('is-playing'))) await page.evaluate(() => document.getElementById('viewerPlay').click());
  await sleep(800);
  assert.strictEqual(await liveFrames(page), 0, 'no animation frame is left running once the hand-off is over and the track is paused');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('lock-screen metadata uses the selected track and its own cover artwork', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 }, noWebGL: true });
  await openMusic(page, 'm0');
  await page.locator('#viewerPlay').click();
  await page.waitForFunction(() => window.__mediaSession.metadata?.title === 'Red song', null, { timeout: 5000 });
  const metadata = await page.evaluate(() => ({
    title: window.__mediaSession.metadata.title,
    artist: window.__mediaSession.metadata.artist,
    artwork: window.__mediaSession.metadata.artwork,
    playbackState: window.__mediaSession.playbackState,
    hasSeekPosition: Boolean(window.__mediaSession.positionState)
  }));
  assert.strictEqual(metadata.title, 'Red song');
  assert.strictEqual(metadata.artist, 'Artist m0');
  assert.ok(metadata.artwork[0].src.endsWith('/red.png'), 'uses the selected album cover, not the generic archive icon');
  assert.strictEqual(metadata.playbackState, 'playing');
  assert.ok(metadata.hasSeekPosition, 'publishes duration and current position to system media controls');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('profile card: "Visit in room" opens a full-screen Room page, pages come from the profile settings, and Back returns to the card', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 }, noWebGL: true });
  const room = () => page.evaluate(() => ({ open: !document.getElementById('jayeRoom').hidden, card: document.getElementById('jayeProfile').open, count: document.getElementById('roomCount').textContent, title: document.querySelector('#roomPage .jr-title')?.textContent || null, empty: Boolean(document.querySelector('.jr-empty')), media: document.querySelectorAll('#roomPage img, #roomPage video').length, markup: document.querySelectorAll('#roomPage script, #roomPage [onerror]').length }));
  await page.click('#menuBtn');
  await page.click('#jayeMenu .jn-row[data-go="profile"]');
  const button = page.locator('.jp-latest .jp-room');
  await button.waitFor({ state: 'visible', timeout: 5000 });
  assert.strictEqual((await button.textContent()).trim(), 'Visit in room');
  await page.evaluate(() => Promise.all(document.getElementById('jayeProfile').getAnimations().map(a => a.finished.catch(() => {}))));
  const profileFrame = await page.evaluate(() => { const d = document.getElementById('jayeProfile'), r = d.getBoundingClientRect(), c = getComputedStyle(d); return { box: [r.left, r.top, r.right, r.bottom], radius: c.borderRadius, shadow: c.boxShadow, border: c.borderTopWidth, screen: [innerWidth, innerHeight] }; });
  assert.deepStrictEqual(profileFrame, { box: [0, 0, 390, 844], radius: '0px', shadow: 'none', border: '0px', screen: [390, 844] }, 'the profile is a full page, not a framed popup');
  const placed = await page.evaluate(() => { const b = document.querySelector('.jp-room').getBoundingClientRect(), c = document.querySelector('.jp-card').getBoundingClientRect(), l = document.querySelector('.jp-latest-card').getBoundingClientRect(); return { below: b.top >= l.bottom, centred: Math.abs((b.left + b.right) / 2 - (c.left + c.right) / 2) < 2 }; });
  assert.deepStrictEqual(placed, { below: true, centred: true }, 'the button sits under Latest addition, in the middle');
  await button.click();
  await page.waitForFunction(() => !document.getElementById('jayeRoom').hidden && !document.getElementById('jayeProfile').open, null, { timeout: 5000 });
  await page.evaluate(() => Promise.all(document.getElementById('jayeRoom').getAnimations().map(a => a.finished.catch(() => {}))));
  const frame = await page.evaluate(() => { const r = document.getElementById('jayeRoom').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight]; });
  assert.deepStrictEqual(frame, [0, 0, 390, 844, 390, 844], 'the Room fills the whole screen');
  await page.waitForFunction(() => { const i = document.querySelector('#roomPage img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 });
  const sample = await room();
  assert.deepStrictEqual([sample.count, sample.title, sample.media], ['1/3', 'Welcome to the room', 1], 'the sample pages from assets/profile.js are in the room, picture loaded');
  await page.waitForFunction(() => { const i = document.querySelector('#jayeRoom img.jr-sign'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 });
  const overlay = await page.evaluate(() => { const bar = document.querySelector('#jayeRoom .jv-bar'), c = getComputedStyle(bar), body = document.querySelector('#jayeRoom .jr').getBoundingClientRect(), title = document.querySelector('#jayeRoom .jr-title').getBoundingClientRect(); return { bg: c.backgroundColor, line: c.borderBottomColor, blend: c.mixBlendMode, titleBelow: title.top >= 62 }; });
  assert.deepStrictEqual(overlay, { bg: 'rgba(0, 0, 0, 0)', line: 'rgba(0, 0, 0, 0)', blend: 'difference', titleBelow: true }, 'the Room has no header bar: the signature and the menu button float over the page');
  const chrome = await page.evaluate(() => { const b = document.querySelector('#jayeRoom [data-close]'), i = b.querySelector('img.jr-sign'), n = document.getElementById('roomPrev').getBoundingClientRect(); return { signature: !!i && i.complete && i.naturalWidth > 0, arrow: b.querySelector('svg') !== null, label: b.getAttribute('aria-label'), height: i ? Math.round(i.getBoundingClientRect().height) : 0, slide: Math.round(n.width), lowGap: innerHeight - n.bottom <= 10 }; });
  assert.deepStrictEqual(chrome, { signature: true, arrow: false, label: 'Back', height: 30, slide: 38, lowGap: true }, 'the Back button is the signature, and the slide buttons are small and low');
  await page.click('#jayeRoom [data-close]');
  await page.waitForFunction(() => document.getElementById('jayeProfile').open && document.getElementById('jayeRoom').hidden, null, { timeout: 5000 });
  await page.evaluate(() => { window.JAYE_PROFILE.room.pages = []; window.dispatchEvent(new Event('cowcos:archive-updated')); });
  await page.click('.jp-room');
  await page.waitForFunction(() => !document.getElementById('jayeRoom').hidden, null, { timeout: 5000 });
  assert.ok((await room()).empty, 'with no pages set it says so instead of showing nothing');
  await page.click('#jayeRoom [data-close]');
  await page.waitForFunction(() => document.getElementById('jayeProfile').open && document.getElementById('jayeRoom').hidden, null, { timeout: 5000 });
  // the owner's settings (assets/profile.js) decide what is in the room; unsafe addresses and markup never reach the page
  await page.evaluate(() => {
    window.JAYE_PROFILE.room.pages = [
      { title: 'First', image: location.origin + '/red.png', caption: 'a caption', text: 'One.\n\nTwo.' },
      { title: 'Second', text: 'Only words.' },
      { title: '<b>Third</b>', image: 'javascript:alert(1)', video: 'http://insecure.test/x.mp4', caption: '<img src=x onerror=alert(1)>' }
    ];
    window.dispatchEvent(new Event('cowcos:archive-updated'));
  });
  await page.click('.jp-room');
  // the Room is drawn a frame after the tap: the slide first takes its picture of the screen being left
  await page.waitForFunction(() => !document.getElementById('jayeRoom').hidden, null, { timeout: 5000 });
  await page.waitForFunction(() => document.getElementById('roomCount').textContent === '1/3', null, { timeout: 5000 });
  assert.strictEqual((await room()).media, 1, 'the page image is shown');
  await page.click('#roomNext');
  assert.strictEqual((await room()).title, 'Second');
  await page.click('#roomNext');
  const last = await room();
  assert.strictEqual(last.count, '3/3');
  assert.strictEqual(last.title, '<b>Third</b>', 'text is shown as text');
  assert.strictEqual(last.media + last.markup, 0, 'javascript:, plain-http addresses and markup in captions are dropped');
  assert.strictEqual(await page.evaluate(() => document.getElementById('roomNext').disabled), true, 'no page after the last one');
  await page.locator('#roomPrev').focus();
  await page.keyboard.press('ArrowLeft');
  assert.strictEqual((await room()).count, '3/3', 'arrow keys do not hijack focused Room controls');
  await page.locator('#roomPage').evaluate(el => el.setAttribute('tabindex', '-1'));
  await page.locator('#roomPage').focus();
  await page.keyboard.press('ArrowLeft');
  assert.strictEqual((await room()).count, '2/3', 'arrow keys still navigate when the Room content has focus');
  await page.click('#jayeRoom [data-close]');
  await page.waitForFunction(() => document.getElementById('jayeProfile').open, null, { timeout: 5000 });
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test("profile editor: Clerk refreshing the same sign-in leaves the editor open; signing out closes it", { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 }, noWebGL: true, owner: true });
  await page.click('#menuBtn');
  await page.click('#jayeMenu .jn-row[data-go="profile"]');
  await page.locator('[data-edit-profile]').click();
  const editorOpen = () => page.evaluate(() => [...document.querySelectorAll('dialog[open]')].some(d => d.querySelector('#jpRemoveAvatar')));
  assert.strictEqual(await editorOpen(), true);
  await page.locator('dialog[open] textarea').fill('half typed');
  await page.evaluate(async () => { for (let i = 0; i < 3; i++) window.__auth.forEach(f => f({ user: { id: 'owner-1' } })); window.__auth.forEach(f => f({ user: undefined })); await new Promise(r => setTimeout(r, 100)); });
  assert.strictEqual(await editorOpen(), true, 'the editor stays open through session refreshes');
  assert.strictEqual(await page.locator('dialog[open] textarea').inputValue(), 'half typed');
  await page.evaluate(async () => { window.__auth.forEach(f => f({ user: null })); await new Promise(r => setTimeout(r, 100)); });
  assert.strictEqual(await editorOpen(), false, 'signing out closes it');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('a large profile photo is scaled down before it is uploaded, and a refused upload says why', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 }, noWebGL: true, owner: true });
  await page.click('#menuBtn');
  await page.click('#jayeMenu .jn-row[data-go="profile"]');
  await page.locator('[data-edit-profile]').click();
  await page.evaluate(() => {
    window.__uploads = [];
    window.__refuse = false;
    client.storage.from = () => ({
      getPublicUrl: p => ({ data: { publicUrl: 'https://site.test/red.png' } }),
      upload: async (path, file) => { const bitmap = await createImageBitmap(file); window.__uploads.push({ path, type: file.type, width: bitmap.width, height: bitmap.height, size: file.size }); return { error: window.__refuse ? { message: 'new row violates row-level security policy' } : null }; },
      remove: async () => ({ data: [], error: null })
    });
    client.rpc = async (name, args) => ({ data: { display_name: args.p_display_name, avatar_path: args.p_avatar_path }, error: null });
  });
  const choose = (name, w, h) => page.setInputFiles('#jpAvatarFile', { name, mimeType: 'image/png', buffer: solidPng(w, h, [20, 120, 90]) });
  await choose('camera.png', 3000, 2000);
  await page.click('dialog[open] .jp-save');
  await page.waitForFunction(() => window.__uploads.length === 1 && !document.querySelector('#jpAvatarFile').closest('dialog').open, null, { timeout: 15000 });
  const sent = await page.evaluate(() => window.__uploads[0]);
  assert.deepStrictEqual([sent.width, sent.height, sent.type], [1024, 683, 'image/webp']);
  assert.match(sent.path, /^profile\/avatar-.+\.webp$/);

  await page.locator('[data-edit-profile]').click();
  await page.evaluate(() => { window.__refuse = true; });
  await choose('small.png', 96, 64);
  await page.click('dialog[open] .jp-save');
  await page.waitForFunction(() => !document.getElementById('jpEditorError').hidden, null, { timeout: 15000 });
  assert.match(await page.locator('#jpEditorError').textContent(), /not allowing photo uploads/);
  assert.strictEqual(await page.evaluate(() => window.__uploads[1].type), 'image/png', 'a small picture goes up as it is');
  assert.deepStrictEqual(errors.filter(e => !/Profile save failed/.test(e)), []);
  await context.close();
});

test('room editor: photos are picked from the phone and uploaded; files no saved page uses are removed', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 }, noWebGL: true, owner: true });
  await page.click('#menuBtn');
  await page.click('#jayeMenu .jn-row[data-go="profile"]');
  await page.evaluate(() => {
    window.__files = []; window.__removed = []; window.__saved = null; window.__refuse = false;
    client.storage.from = () => ({
      getPublicUrl: p => ({ data: { publicUrl: 'https://site.test/media/' + p } }),
      upload: async (path, file) => { const bitmap = await createImageBitmap(file); window.__files.push({ path, width: bitmap.width }); return { error: window.__refuse ? { message: 'Failed to fetch' } : null }; },
      remove: async paths => { window.__removed.push(...paths); return { data: [], error: null }; }
    });
    client.rpc = async (name, args) => { window.__saved = args.p_room; return { data: args.p_room, error: null }; };
  });
  const editor = '#jayeRoomEditor';
  const added = editor + ' [data-room-page]:last-child';   // the page this test adds, after any the site ships with
  const pick = (w, h) => page.setInputFiles(added + ' [data-upload="image"]', { name: 'p.png', mimeType: 'image/png', buffer: solidPng(w, h, [20, 120, 90]) });
  const uploaded = n => page.waitForFunction(n => window.__files.length === n && !document.querySelector('#jayeRoomEditor .jp-save').disabled, n, { timeout: 15000 });
  const open = async () => { await page.locator('[data-edit-room]').click(); };

  // picked, then cancelled: the file goes away again
  await open();
  await page.click('#jrAddPage');
  assert.strictEqual(await page.locator(added + ' [data-clear-media]').isVisible(), false, 'nothing to remove on an empty page');
  await pick(2400, 1200);
  await uploaded(1);
  assert.strictEqual(await page.evaluate(() => window.__files[0].width), 1600, 'a large photo is scaled down');
  assert.strictEqual(await page.locator(added + ' [data-thumb] img').count(), 1);
  await page.click(editor + ' .jp-editor-close');
  await page.waitForFunction(() => window.__removed.length === 1);

  // picked and saved: the page carries the uploaded address
  await open();
  await page.click('#jrAddPage');
  await page.fill(added + ' [data-title]', 'First');
  await pick(96, 64);
  await uploaded(2);
  await page.click(editor + ' .jp-save');
  await page.waitForFunction(() => window.__saved && !document.getElementById('jayeRoomEditor').open);
  const [first, saved] = await page.evaluate(() => [window.__files[1].path, window.__saved.pages.at(-1).image]);
  assert.match(first, /^room\/.+\.png$/);
  assert.strictEqual(saved, 'https://site.test/media/' + first);
  assert.strictEqual(await page.evaluate(() => window.__removed.length), 1, 'the saved file stays');

  // replaced and saved: the old one is removed
  await open();
  await pick(64, 64);
  await uploaded(3);
  await page.click(editor + ' .jp-save');
  await page.waitForFunction(() => !document.getElementById('jayeRoomEditor').open);
  assert.strictEqual(await page.evaluate(() => window.__removed[1]), first);

  await open();
  assert.strictEqual(await page.locator(editor + ' [data-room-page][open]').count(), 0, 'with several pages, each starts as one line');
  await page.click(added + ' > summary');
  await page.click(added + ' [data-clear-media]');
  assert.strictEqual(await page.locator(added + ' [data-image]').inputValue(), '', 'Remove empties the page\'s picture');
  await page.evaluate(() => { window.__refuse = true; });
  await pick(64, 64);
  await page.waitForFunction(() => !document.getElementById('jrError').hidden, null, { timeout: 15000 });
  assert.match(await page.locator('#jrError').textContent(), /upload failed/);
  assert.deepStrictEqual(errors.filter(e => !/Room upload failed/.test(e)), []);
  await context.close();
});

test('entry editor: the type buttons switch the fields, and display options open when an entry uses them', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 }, noWebGL: true, owner: true });
  const shown = () => page.evaluate(() => ['bodyField', 'fileField', 'audioField'].filter(id => document.getElementById(id).getClientRects().length));
  await page.evaluate(() => modal());
  assert.deepStrictEqual(await shown(), ['bodyField']);
  assert.strictEqual(await page.locator('#entryMore').getAttribute('open'), null);
  await page.click('.kind-tabs [data-kind="image"]');
  assert.deepStrictEqual(await shown(), ['fileField']);
  await page.click('.kind-tabs [data-kind="music"]');
  assert.deepStrictEqual(await shown(), ['fileField', 'audioField']);
  assert.strictEqual(await page.evaluate(() => document.getElementById('kind').value), 'music');
  await page.click('#cancelEntry');
  assert.strictEqual(await page.evaluate(() => document.getElementById('editor').open), false);
  await page.evaluate(() => modal({ id: 'x', kind: 'image', title: 'Old', show_date: true }));
  assert.strictEqual(await page.locator('.kind-tabs [aria-pressed="true"]').textContent(), 'Image');
  assert.strictEqual(await page.locator('#showDate').isVisible(), true);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('playback ticks leave a closed viewer alone and update the time in place while it is open', { skip }, async () => {
  const { page, context, errors } = await boot();
  await openMusic(page);
  await page.evaluate(() => document.getElementById('viewerPlay').click());
  await page.waitForFunction(() => document.getElementById('persistentAudio').currentTime > 0.3);
  const kept = await page.evaluate(async () => {
    const node = document.getElementById('viewerElapsed').firstChild;
    await new Promise(r => setTimeout(r, 1400));
    return { same: document.getElementById('viewerElapsed').firstChild === node, text: node.data };
  });
  assert.strictEqual(kept.same, true, 'the elapsed time is not rebuilt on every tick');
  assert.notStrictEqual(kept.text, '0:00', 'and it still counts');
  await page.locator('#entryViewer .viewer-head .close').click();
  const changes = await page.evaluate(async () => {
    let count = 0;
    const watch = new MutationObserver(list => { count += list.length; });
    watch.observe(document.getElementById('entryViewer'), { subtree: true, childList: true, attributes: true, characterData: true });
    await new Promise(r => setTimeout(r, 1500));
    watch.disconnect();
    return count;
  });
  assert.strictEqual(changes, 0, 'nothing in the closed viewer changes while the song plays on');
  await openMusic(page);
  assert.notStrictEqual(await page.locator('#viewerElapsed').textContent(), '0:00', 'reopening shows where the song is');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('switching to a shorter section keeps the tabs where they are', { skip }, async () => {
  const { page, context, errors } = await boot({ extraTracks: 9, viewport: { width: 390, height: 844 } });
  await page.waitForTimeout(500);
  const seen = await page.evaluate(async () => {
    const bar = () => Math.round(document.querySelector('.toolbar').getBoundingClientRect().top);
    document.getElementById('tab-all').click();
    await new Promise(r => setTimeout(r, 900));
    scrollTo({ top: 150, behavior: 'instant' });
    const before = bar();
    document.getElementById('tab-notes').click();
    await new Promise(r => setTimeout(r, 900));
    return { before, after: bar(), y: scrollY };
  });
  assert.strictEqual(seen.y, 150, 'the page does not jump back up');
  assert.strictEqual(seen.after, seen.before);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('pressing close twice in a hurry does not leave the site', { skip }, async () => {
  const { page, context, errors } = await boot();
  const url = page.url();
  await page.locator('#menuBtn').click();
  await page.locator('#jayeMenu[open]').waitFor();
  await page.evaluate(() => { const close = document.querySelector('#jayeMenu [data-close]'); close.click(); close.click(); });
  await page.waitForFunction(() => !document.querySelector('#jayeMenu[open]'));
  await page.waitForTimeout(400);
  assert.strictEqual(page.url(), url);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('menu rows arrive from the top down, and a page is solid from its first frame', { skip }, async () => {
  const { page, context, errors } = await boot();
  await page.locator('#menuBtn').click();
  await page.locator('#jayeMenu[open]').waitFor();
  const delays = await page.evaluate(() => [...document.querySelectorAll('#jayeMenu .jn-primary li')].map(li => parseFloat(getComputedStyle(li).animationDelay)));
  assert.ok(delays.length >= 6 && delays.every((d, i) => !i || d > delays[i - 1]), 'every row waits longer than the one above it: ' + delays);
  await page.locator('#jayeMenu [data-go="learn"]').click();
  assert.strictEqual(await page.evaluate(() => getComputedStyle(document.getElementById('jayeLearn')).animationName), 'none', 'the page itself never fades in over the feed');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('with a song in the mini-player, the chat box stays above it', { skip }, async () => {
  const { page, context, errors } = await boot();
  await page.locator('#tab-music').click();
  await page.locator('#grid .item[data-entry-kind="music"] .music-card-open').first().click();
  await page.locator('#viewerPlay').click();
  await page.keyboard.press('Escape');
  await page.locator('#persistentPlayer:not([hidden])').waitFor();
  await page.locator('#menuBtn').click();
  await page.locator('#jayeMenu [data-go="agent"]').click();
  await page.locator('#jayeAgent .ja-compose').waitFor();
  await page.waitForTimeout(700);
  const gap = await page.evaluate(() => document.getElementById('persistentPlayer').getBoundingClientRect().top - document.querySelector('.ja-compose').getBoundingClientRect().bottom);
  assert.ok(gap >= 0, 'the mini-player is below the message box, gap ' + gap);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('coming back from a section, the menu is just there; opened by its button it still animates in', { skip }, async () => {
  const { page, context, errors } = await boot();
  const running = () => page.evaluate(() => document.getElementById('jayeMenu').getAnimations({ subtree: true }).filter(a => /^(jn-row|jn-row-v2|jn-in|about-shade|cowcos-enter)/.test(a.animationName || '')).map(a => a.animationName));
  await page.locator('#menuBtn').click();
  await page.locator('#jayeMenu[open]').waitFor();
  assert.ok((await running()).length > 0, 'the button opens it with its animation');
  await page.locator('#jayeMenu [data-go="learn"]').click();
  await page.locator('#jayeMenu:not([open])').waitFor({ state: 'attached' });
  await page.goBack();
  await page.locator('#jayeMenu[open]').waitFor();
  assert.deepStrictEqual(await running(), [], 'nothing replays on the way back');
  await page.locator('#jayeMenu [data-close]').click();
  await page.locator('#jayeMenu:not([open])').waitFor({ state: 'attached' });
  await page.locator('#menuBtn').click();
  await page.locator('#jayeMenu[open]').waitFor();
  assert.ok((await running()).length > 0, 'and it animates again the next time it is opened');
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('the profile’s Latest addition shows a Spotify cover from its own address', { skip }, async () => {
  const { page, context } = await boot({ viewport: { width: 390, height: 844 }, noWebGL: true });
  await page.waitForFunction(() => typeof entries !== 'undefined' && entries.length > 0);
  await page.evaluate(() => {
    entries.unshift({ id: 'sp', kind: 'music', title: 'Linked song', audio_path: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC', image_path: 'https://i.scdn.co/image/abc', published: true, created_at: new Date(Date.now() + 86400000).toISOString() });
    location.hash = 'profile';
    window.dispatchEvent(new CustomEvent('cowcos:archive-updated', { detail: { entries } }));
  });
  const img = page.locator('.jp-latest-thumb img');
  await img.waitFor({ state: 'attached', timeout: 15000 });
  assert.strictEqual(await img.getAttribute('src'), 'https://i.scdn.co/image/abc');
  await context.close();
});

test('reads from the database give up after a while; saves and uploads are not cut off', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 }, noWebGL: true });
  const signals = await page.evaluate(async () => {
    const real = window.fetch, seen = [];
    window.fetch = async (input, init) => { seen.push(Boolean(init && init.signal)); return new Response('[]'); };
    await timedFetch('/a'); await timedFetch('/a', { method: 'HEAD' }); await timedFetch('/a', { method: 'POST' }); await timedFetch('/a', { method: 'DELETE' });
    window.fetch = real;
    return seen;
  });
  assert.deepStrictEqual(signals, [true, true, false, false]);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('a PNG photo is sent as a smaller WebP with a week of caching; a GIF goes up as it is', { skip }, async () => {
  const { page, context, errors } = await boot({ viewport: { width: 390, height: 844 }, noWebGL: true, owner: true });
  await page.waitForFunction(() => !document.getElementById('addBtn').hidden);
  const sent = await page.evaluate(async () => {
    const calls = [];
    client.storage.from = () => ({ upload: async (path, file, options) => { calls.push({ ext: path.split('.').pop(), type: file.type, size: file.size, sentAs: options.contentType, cache: options.cacheControl, side: file.type === 'image/gif' ? 0 : (await createImageBitmap(file)).width }); return { error: null }; } });
    const canvas = document.createElement('canvas'); canvas.width = 3200; canvas.height = 1600;
    const g = canvas.getContext('2d'), fill = g.createLinearGradient(0, 0, 3200, 1600); fill.addColorStop(0, '#c33'); fill.addColorStop(1, '#236'); g.fillStyle = fill; g.fillRect(0, 0, 3200, 1600);
    const png = await new Promise(done => canvas.toBlob(done, 'image/png'));
    await uploadImage(new File([png], 'a.png', { type: 'image/png' }));
    await uploadImage(new File([new Uint8Array([71, 73, 70, 56, 57, 97])], 'b.gif', { type: 'image/gif' }));
    return { calls, original: png.size };
  });
  const [photo, gif] = sent.calls;
  assert.deepStrictEqual([photo.ext, photo.type, photo.sentAs, photo.cache, photo.side], ['webp', 'image/webp', 'image/webp', '604800', 2560]);
  assert.ok(photo.size < sent.original, photo.size + ' < ' + sent.original);
  assert.deepStrictEqual([gif.ext, gif.type, gif.size], ['gif', 'image/gif', 6]);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('a music entry can be a Spotify link: saved without a file, shown like any song card with a small label, left out of the archive’s own player', { skip }, async () => {
  const { page, context, errors } = await boot({ noWebGL: true, owner: true });
  await page.route('https://i.scdn.co/**', route => route.fulfill({ body: IMAGES['red.png'], contentType: 'image/png' }));
  await page.route('https://open.spotify.com/**', route => route.fulfill(route.request().url().includes('/oembed')
    ? { contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"title":"Title from Spotify","thumbnail_url":"https://i.scdn.co/image/abc"}' }
    : { contentType: 'text/html', body: '<body>player</body>' }));
  await page.evaluate(() => {
    window.__saved = null; window.__removed = [];
    const from = client.from.bind(client);
    client.from = table => Object.assign(Object.create(from(table)), { insert: async row => { window.__saved = row; return { error: null }; } });
    client.storage.from = () => ({ getPublicUrl: p => ({ data: { publicUrl: 'https://site.test/' + p } }), remove: async paths => { window.__removed.push(...paths); return { data: paths, error: null }; } });
    modal();
  });
  await page.click('.kind-tabs [data-kind="music"]');
  await page.fill('#spotifyLink', 'not a link');
  await page.click('#entryForm button[type="submit"]').catch(() => {});
  assert.strictEqual(await page.evaluate(() => window.__saved), null);
  await page.fill('#spotifyLink', 'Listen: https://open.spotify.com/intl-de/track/4uLU6hMCjMI75M1A2tKUQC?si=abc');
  await page.waitForFunction(() => document.getElementById('title').value === 'Title from Spotify');
  assert.deepStrictEqual(await page.evaluate(() => ['fileField', 'audioField', 'cardStyleField'].filter(id => !document.getElementById(id).hidden)), ['fileField', 'cardStyleField']);
  await page.click('#entryForm button[type="submit"]');
  await page.waitForFunction(() => window.__saved && !document.getElementById('editor').open);
  assert.strictEqual(await page.evaluate(() => window.__saved.audio_path), 'spotify:track:4uLU6hMCjMI75M1A2tKUQC');

  assert.strictEqual(await page.evaluate(() => window.__saved.image_path), 'https://i.scdn.co/image/abc');
  await page.evaluate(() => { entries.unshift({ ...window.__saved, id: 'sp', created_at: new Date().toISOString() }); filter = 'music'; render(); });
  const card = page.locator('.item[data-entry-id="sp"]');
  assert.strictEqual(await card.locator('.music-source').innerText(), 'Spotify');
  assert.strictEqual(await card.locator('.music-card-art img').getAttribute('src'), 'https://i.scdn.co/image/abc');
  assert.strictEqual(await card.locator('iframe').count(), 0, 'nothing of Spotify loads until the card is opened');
  await card.locator('[data-open-entry]').click();
  assert.strictEqual(await page.locator('#viewerContent iframe').getAttribute('src'), 'https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC');
  assert.deepStrictEqual(await page.evaluate(() => { const box = document.getElementById('entryViewer').getBoundingClientRect(); return [box.width === innerWidth, box.height === innerHeight, document.querySelectorAll('#entryViewer canvas').length]; }), [true, true, 0], 'full screen, and no 3D');
  assert.deepStrictEqual(await page.evaluate(() => {
    const frame = document.querySelector('#viewerContent iframe').getBoundingClientRect(), link = document.querySelector('#viewerContent .spotify-open'), below = link.getBoundingClientRect();
    return [frame.height, frame.top > 100 && Math.abs((frame.top - 56) - (innerHeight - 56 - below.bottom)) < 80, below.bottom <= innerHeight, link.href, !document.getElementById('vinylStage')];
  }), [352, true, true, 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC', true], 'Spotify’s large player in the middle of a dark screen, with a way to open the song in Spotify');
  await page.click('#closeViewer');
  await page.waitForFunction(() => !document.querySelector('#viewerContent iframe'));
  await page.click('.item[data-entry-id="m0"] [data-open-entry]');
  assert.strictEqual(await page.locator('#viewerPlay').count(), 1, 'an uploaded song still opens with its own keys');
  assert.ok(await page.evaluate(() => { const stage = document.getElementById('vinylStage').getBoundingClientRect(), art = document.querySelector('#vinylFallback img').getBoundingClientRect(); return art.top >= stage.top && art.bottom <= stage.bottom; }), 'without WebGL the flat cover is inside the stage, not pushed out below the unused canvas');
  assert.strictEqual(await page.evaluate(() => document.getElementById('entryViewer').classList.contains('spotify-view')), false);
  await page.click('#closeViewer');
  const result = await page.evaluate(async () => {
    await removeMedia('spotify:track:4uLU6hMCjMI75M1A2tKUQC', 'https://i.scdn.co/image/abc', 'owner-1/a.mp3');
    return { removed: window.__removed, queued: entries.filter(playable).map(e => e.id) };
  });
  assert.deepStrictEqual(result.removed, ['owner-1/a.mp3']);
  assert.deepStrictEqual(result.queued, ['m0', 'm1', 'm2']);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('a profile that failed to load cannot be edited over', async () => {
  const { page, context, errors } = await boot({ noWebGL: true, owner: true, profileDown: true });
  const alerts = [];
  page.on('dialog', dialog => { alerts.push(dialog.message()); dialog.accept(); });
  const press = () => page.evaluate(() => document.querySelector('#jayeProfile [data-edit-profile]').click());
  const editorOpen = () => page.evaluate(() => document.getElementById('jayeProfileEditor').open);
  await page.waitForSelector('#jayeProfile [data-edit-profile]', { state: 'attached' });
  await page.waitForFunction(() => window.__profileReads === 1);
  // Slow and failing: taps and reconnects while a read is in flight share it.
  await page.evaluate(() => { window.__profileDelay = 600; document.getElementById('jayeProfile').showModal(); });
  await press();
  await press();
  await page.evaluate(() => { dispatchEvent(new Event('online')); dispatchEvent(new Event('online')); });
  assert.strictEqual(await page.evaluate(() => window.__profileReads), 2, 'one read in flight, however many ask');
  await sleep(1600);
  assert.strictEqual(await page.evaluate(() => window.__profileReads), 3, 'reconnecting during a failing read tries once more afterwards');
  assert.strictEqual(await editorOpen(), false, 'no editor on fallback values');
  assert.strictEqual(alerts.length, 1, 'one message, not one per tap');
  assert.match(alerts[0], /could not be loaded/);
  // Closed while waiting: the editor does not pop up on its own.
  await press();
  await page.evaluate(() => { window.__profileDown = false; document.getElementById('jayeProfile').close(); });
  await sleep(900);
  assert.strictEqual(await editorOpen(), false);
  await page.evaluate(() => document.getElementById('jayeProfile').showModal());
  await press();
  await page.waitForFunction(() => document.getElementById('jayeProfileEditor').open);
  assert.strictEqual(alerts.length, 1);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

const savedProfile = { display_name: 'Jay', bio: '', gender: 'none', language: '', avatar_path: null, social_links: [], use_avatar_as_logo: false, room: { enabled: true, label: 'My room', pages: [{ title: 'Page one', text: 'kept' }] } };
const openProfileEditor = async page => {
  await page.waitForSelector('#jayeProfile [data-edit-profile]:not([hidden])', { state: 'attached' });
  await page.evaluate(() => { document.getElementById('jayeProfile').showModal(); document.querySelector('#jayeProfile [data-edit-profile]').click(); });
  await page.waitForFunction(() => document.getElementById('jayeProfileEditor').open);
};

test('saving the profile keeps the Room pages', async () => {
  const { page, context, errors } = await boot({ noWebGL: true, owner: true, profileRow: savedProfile });
  await openProfileEditor(page);
  // The database answers a profile save without the Room.
  await page.evaluate(() => { window.__rpc = async () => ({ data: { display_name: 'Jay', bio: 'new', gender: 'none', language: '', avatar_path: null, social_links: [], use_avatar_as_logo: false }, error: null }); });
  await page.evaluate(() => document.querySelector('#jayeProfileEditor .jp-save').click());
  await page.waitForFunction(() => !document.getElementById('jayeProfileEditor').open);
  await page.evaluate(() => document.querySelector('#jayeProfile [data-edit-room]').click());
  assert.deepStrictEqual(await page.$$eval('[data-room-page] [data-title]', list => list.map(x => x.value)), ['Page one']);
  assert.deepStrictEqual(errors, []);
  await context.close();
});

test('a new photo is only removed when the save really failed', async () => {
  const { page, context } = await boot({ noWebGL: true, owner: true, profileRow: savedProfile });
  const photo = { name: 'me.png', mimeType: 'image/png', buffer: Object.values(IMAGES)[0] };
  const save = () => page.evaluate(() => document.querySelector('#jayeProfileEditor .jp-save').click());
  // Refused by the database: the upload is taken back.
  await openProfileEditor(page);
  await page.setInputFiles('#jpAvatarFile', photo);
  await page.evaluate(() => { window.__rpc = async () => ({ data: null, error: { message: 'refused', code: '23514' } }); });
  await save();
  await page.waitForFunction(() => !document.getElementById('jpEditorError').hidden);
  assert.deepStrictEqual(await page.evaluate(() => window.__removed), await page.evaluate(() => window.__uploads));
  // Saved, but the reply was lost: the photo stays and the editor closes.
  await page.evaluate(() => {
    window.__removed = []; window.__uploads = [];
    window.__rpc = async (name, args) => { window.__profileRow = { ...window.__profileRow, avatar_path: args.p_avatar_path }; return { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } }; };
  });
  await save();
  await page.waitForFunction(() => !document.getElementById('jayeProfileEditor').open);
  assert.deepStrictEqual(await page.evaluate(() => window.__removed), []);
  await context.close();
});

test('the queue passes over a file that will not play, but a song picked by hand stays put', async () => {
  const { page, context, errors } = await boot({ noWebGL: true });
  await openMusic(page, 'm0');
  await page.evaluate(() => { entries.find(x => x.id === 'm1').audio_path = 'gone.wav'; document.getElementById('viewerPlay').click(); });
  await page.waitForFunction(() => !persistentAudio.paused);
  await page.evaluate(() => persistentAudio.dispatchEvent(new Event('ended')));
  await page.waitForFunction(() => persistentAudio.dataset.entryId === 'm2' && !persistentAudio.paused);
  assert.strictEqual(await page.evaluate(() => document.getElementById('entryViewer').dataset.entryId), 'm2', 'the viewer moved along');
  await page.evaluate(() => startAudio(entries.find(x => x.id === 'm1')));
  await page.waitForFunction(() => /Couldn/.test(document.getElementById('playerTrackTitle').textContent));
  await sleep(400);
  assert.strictEqual(await page.evaluate(() => persistentAudio.dataset.entryId), 'm1');
  assert.deepStrictEqual(errors.filter(line => !/Audio playback failed/.test(line)), []);
  await context.close();
});

test('the first entrance holds the line and the words back until its script says so, however late that arrives', () => {
  // (without this the finished screen showed for a moment before the horse was drawn)
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), /<div class="entrance nav-draw" id="entrance"/);
});

test('on the live site a card asks for a lighter copy of an uploaded photo, and falls back to the original if that fails', { skip }, async () => {
  const { page, context, errors } = await boot();
  const seen = await page.evaluate(() => {
    window.imageUrl = p => 'https://vobfgcrkmsjbqkzhfdsu.supabase.co/storage/v1/object/public/archive-media/' + p;
    return { here: cardSource('u/a.png', 1200, 'site.test'), live: cardSource('u/a.png', 1200, 'coww-e.vercel.app') };
  });
  assert.ok(!seen.here.includes('/_vercel/image') && !seen.here.includes('data-full'), 'elsewhere the original is used');
  assert.ok(seen.live.startsWith('src="/_vercel/image?url=https%3A%2F%2Fvobf') && /&amp;w=1200&amp;q=85" data-full="https:\/\/vobf[^"]+u\/a\.png"$/.test(seen.live), seen.live);
  const after = await page.evaluate(async () => {
    const img = document.createElement('img'); img.dataset.full = 'https://site.test/assets/navone-wordmark.webp';
    document.body.append(img); img.src = 'https://site.test/not-there.png';
    await new Promise(done => { img.onload = done; setTimeout(done, 3000); });
    return img.src;
  });
  assert.strictEqual(after, 'https://site.test/assets/navone-wordmark.webp');
  await context.close();
});

test('two fingers on a picture zoom the page, and while zoomed a sideways drag does not change section', { skip }, async () => {
  const { page, context, errors } = await boot();
  const frame = await page.waitForSelector('.archive-frame');
  await frame.scrollIntoViewIfNeeded();
  const box = await frame.boundingBox();
  const cdp = await context.newCDPSession(page);
  // fingers are sent one by one: Chrome's own pinch gesture does not run in a headless browser
  const drag = async (from, to) => {
    const points = step => from.map((p, id) => ({ x: p[0] + (to[id][0] - p[0]) * step, y: p[1] + (to[id][1] - p[1]) * step, id }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0) });
    for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(i / 10) }); await sleep(25); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(500);
  };
  const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
  await drag([[x - 30, y], [x + 30, y]], [[x - 80, y], [x + 80, y]]);
  const zoomed = await page.evaluate(() => ({ scale: visualViewport.scale, x: visualViewport.offsetLeft, marked: document.documentElement.classList.contains('is-zoomed') }));
  assert.ok(zoomed.scale > 1.3 && zoomed.marked, 'the page zoomed (scale ' + zoomed.scale + ')');
  await drag([[x + 40, y]], [[x - 40, y]]);
  assert.strictEqual(await page.evaluate(() => document.querySelector('.tab.active').id), 'tab-images', 'the drag moved the zoomed page, not the section');
  assert.ok(await page.evaluate(() => visualViewport.offsetLeft) > zoomed.x, 'the zoomed page can be moved sideways over a picture');
  await context.close();
  assert.deepStrictEqual(errors, []);
});

test('the site can be put on the home screen as an app: a manifest with its name and icons of the sizes it claims', () => {
  const root = path.join(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  assert.match(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /<link rel="manifest" href="manifest.webmanifest">/);
  assert.strictEqual(manifest.short_name, 'NavOne');
  assert.strictEqual(manifest.display, 'standalone');
  assert.ok(manifest.icons.some(icon => icon.purpose === 'maskable'));
  for (const icon of manifest.icons) {
    const png = fs.readFileSync(path.join(root, icon.src));
    assert.strictEqual(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes, icon.src);
  }
});
