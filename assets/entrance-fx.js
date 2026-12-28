// The NavOne moment of the first entrance, drawn in a worker so it stays smooth while the page is busy loading:
// two points of light draw the horse of the NavOne mark, engraved lines fill it, long strands stream from its mane
// and tail, the name rises, and then the drawing fades as the name glides to its place beside the line. The page sends
// the canvas and that place; this answers 'ready' after the first frame, 'settle' when the glide starts and 'done' when
// the name has arrived.
const HORSE = [[528,4,523,6,515,14,509,25,504,29,499,23,495,4,492,1,486,6,481,14,477,29,477,44,473,48,459,52,429,68,416,72,397,72,395,74,406,84,417,88,420,91,417,96,408,99,377,100,367,104,356,114,358,116,365,116,375,119,394,129,404,131,408,135,403,141,398,143,361,140,350,144,342,151,346,154,355,156,373,174,380,177,391,178,394,181,394,183,389,188,383,191,362,193,360,195,369,204,379,207,393,207,397,211,389,220,382,224,354,225,316,216,300,214,277,216,266,222,262,222,247,213,226,205,190,199,158,199,137,201,109,207,81,208,61,203,46,195,43,198,44,206,50,214,59,220,59,222,56,225,37,225,19,218,3,203,0,206,1,220,5,232,14,246,24,254,42,260,50,260,71,255,80,255,89,262,92,262,99,269,113,261,123,248,134,237,145,236,149,240,148,246,137,255,139,257,155,253,191,233,206,228,233,228,243,231,249,236,248,240,243,245,236,248,229,255,227,261,227,270,234,293,233,308,236,332,250,360,253,370,252,378,238,394,217,408,200,425,180,453,167,476,165,482,165,491,167,495,158,503,156,509,152,513,142,511,139,514,138,541,141,547,148,547,156,543,175,525,186,510,194,492,191,486,199,477,207,463,225,438,238,425,284,393,292,384,297,373,301,369,326,374,342,374,346,378,348,393,323,417,320,424,320,432,322,436,329,441,352,442,363,438,369,433,374,439,399,497,400,509,406,512,438,510,440,508,439,498,436,495,433,496,429,492,412,456,404,434,402,425,402,410,405,386,404,378,399,368,403,364,418,357,438,352,442,356,445,381,452,388,465,396,467,394,450,355,454,350,480,352,485,357,489,365,490,376,484,391,473,406,463,416,455,420,449,420,445,423,445,444,447,446,476,446,485,439,483,428,497,399,509,380,520,367,525,364,528,367,533,379,536,396,541,411,552,429,584,469,587,475,587,483,590,488,594,508,598,515,606,523,610,536,614,540,639,541,644,540,648,537,644,527,622,494,622,485,581,429,563,399,559,370,569,346,544,321,543,310,533,291,532,275,523,241,517,183,510,141,512,139,515,139,535,149,550,167,558,168,566,165,571,159,574,151,574,138,569,123,553,91,547,67,529,41,528,29,530,6],[513,51,522,50,528,53,536,62,542,72,551,101,567,134,568,144,564,148,559,144,537,104,510,76,507,69,507,57]]; // the outline, then the eye, as x, y pairs
const GLIDE = 1.85, END = 2.6; // seconds
// everything is laid out on the NavOne logo's own 1100 x 549 picture; the name sits in it at NAME
const NAME = { x: 50, y: 274, w: 1050, h: 218 };
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
const out = p => 1 - (1 - clamp(p)) ** 3;
const inOut = p => .5 - Math.cos(Math.PI * clamp(p)) / 2;                       // soft start and stop
const glide = p => { p = clamp(p); return p * p * p * (p * (p * 6 - 15) + 10); }; // softer still, for the long move
const span = (t, from, to) => clamp((t - from) / (to - from));
let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // the same strands every time
let ctx, K, W, H, big, home, name, shape, outline, eye, gleam, engraving, strands, dust, t0 = null, said = {};

const bend = (c, t) => [0, 1].map(k => { const v = 1 - t; return v * v * v * c[0][k] + 3 * v * v * t * c[1][k] + 3 * v * t * t * c[2][k] + t * t * t * c[3][k]; });

// a closed line of points that can be drawn part of the way, starting from the highest one (the ear)
function line(flat) {
  const pts = [];
  for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
  const top = pts.reduce((best, p, i) => p[1] < pts[best][1] ? i : best, 0);
  const ring = [...pts.slice(top), ...pts.slice(0, top), pts[top]], run = [0];
  for (let i = 1; i < ring.length; i++) run.push(run[i - 1] + Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]));
  return { ring, run, length: run[run.length - 1], back: ring.slice().reverse(), backRun: run.map((_, i) => run[run.length - 1] - run[run.length - 1 - i]) };
}

// adds the first `goal` of the line to the current path and returns where it ends
function trace(pts, run, goal) {
  let [x, y] = pts[0];
  ctx.moveTo(x, y);
  for (let i = 1; i < pts.length; i++) {
    const [qx, qy] = pts[i];
    if (run[i] <= goal) { ctx.lineTo(qx, qy); x = qx; y = qy; continue; }
    const u = (goal - run[i - 1]) / (run[i] - run[i - 1] || 1);
    x += (qx - x) * u; y += (qy - y) * u; ctx.lineTo(x, y);
    break;
  }
  return [x, y];
}

// the engraving and the strands are painted once, then only uncovered, which costs a phone next to nothing per frame
const AREA = { x: -260, y: -60, w: 960, h: 660 };
function sheet(k, paint) {
  const c = new OffscreenCanvas(Math.ceil(AREA.w * k), Math.ceil(AREA.h * k)), g = c.getContext('2d');
  g.setTransform(k, 0, 0, k, -AREA.x * k, -AREA.y * k); g.strokeStyle = '#fff';
  if (paint) paint(g);
  return { canvas: c, g, k };
}

// fine curved lines across the inside of the horse, heavier where the light falls
function engrave(g) {
  g.clip(shape, 'evenodd'); g.lineCap = 'butt';
  const cx = -90, cy = 690;
  for (let r = 180; r < 960; r += 12.5)
    for (let a = -1.62; a < 0; a += .03) {
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, light = clamp(1 - Math.hypot(x - 520, y - 80) / 520);
      g.globalAlpha = .22 + light * .68; g.lineWidth = .7 + light * 5.6;
      g.beginPath(); g.arc(cx, cy, r, a, a + .033); g.stroke();
    }
}

// long strands that leave the mane and the tail and thin out to nothing
function comb(g) {
  g.lineCap = 'round';
  for (const s of strands) {
    let last = s.curve[0];
    for (let i = 1; i <= 40; i++) {
      const u = i / 40, q = bend(s.curve, u);
      g.globalAlpha = s.alpha * (1 - u) ** .7; g.lineWidth = s.width * (1 - u) + .3;
      g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(q[0], q[1]); g.stroke();
      last = q;
    }
  }
}

// shows as much of a painted sheet as the soft-edged wipe from (ax, ay) to (bx, by) has reached
const scratch = {};
function uncover(name_, from, p, [ax, ay], [bx, by], fade) {
  if (!p || !fade) return;
  let show = from;
  if (p < 1) {
    show = scratch[name_] || (scratch[name_] = sheet(from.k));
    const g = show.g, soft = .3, edge = p * (1 + soft);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, show.canvas.width, show.canvas.height); g.drawImage(from.canvas, 0, 0); g.restore();
    const fill = g.createLinearGradient(ax, ay, bx, by);
    fill.addColorStop(clamp(edge - soft), '#000'); fill.addColorStop(clamp(edge), 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = fill; g.fillRect(AREA.x, AREA.y, AREA.w, AREA.h); g.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = fade; ctx.drawImage(show.canvas, AREA.x, AREA.y, AREA.w, AREA.h);
}

// a point of light, painted once and stamped where it is wanted
function glow(x, y, r, alpha) {
  if (alpha <= 0) return;
  ctx.globalAlpha = clamp(alpha); ctx.drawImage(gleam, x - r, y - r, r * 2, r * 2);
}

// the outline: one point of light runs each way round from the ear until they meet
function draw(t, fade) {
  const p = inOut(span(t, .05, 1.2)), tips = [];
  if (!p) return;
  for (const [wide, alpha] of [[13, .07], [6, .16], [2.3, 1]]) {
    ctx.globalAlpha = fade * alpha; ctx.strokeStyle = '#fff'; ctx.lineWidth = wide; ctx.beginPath();
    tips.length = 0;
    tips.push(trace(outline.ring, outline.run, p * outline.length * .505), trace(outline.back, outline.backRun, p * outline.length * .505));
    trace(eye.ring, eye.run, inOut(span(t, .5, 1.15)) * eye.length);
    ctx.stroke();
  }
  // the points swell in as they set off and melt away where they meet
  const lit = span(t, .05, .2) * (1 - span(t, 1.05, 1.35));
  for (const [x, y] of tips) glow(x, y, 34, fade * lit);
  // once it is whole, a gleam runs round it
  const g = span(t, 1.2, 1.85);
  if (g > 0 && g < 1) { ctx.beginPath(); const [x, y] = trace(outline.ring, outline.run, inOut(g) * outline.length); ctx.beginPath(); glow(x, y, 46, fade * .85 * Math.sin(Math.PI * g)); }
}

// a picture with a black edge around it, so the name reads clearly over the drawing; painted once
function cut(image, w, h, k) {
  const pad = 24, c = new OffscreenCanvas(Math.ceil((w + pad * 2) * k), Math.ceil((h + pad * 2) * k)), g = c.getContext('2d');
  g.shadowColor = '#000'; g.shadowBlur = 13 * k;
  for (let i = 0; i < 4; i++) g.drawImage(image, pad * k, pad * k, w * k, h * k);
  return { canvas: c, w, h, pad };
}

async function start({ canvas, w, h, dpr, to }) {
  const reply = await fetch('navone-wordmark.webp');
  if (!reply.ok) throw new Error('no name');
  const picture = await createImageBitmap(await reply.blob());
  K = Math.min(dpr || 1, 2); W = w; H = h; canvas.width = Math.round(W * K); canvas.height = Math.round(H * K);
  ctx = canvas.getContext('2d');
  const wide = Math.min(W * .93, 640);
  big = { x: (W - wide) / 2, y: H / 2 - wide * 549 / 2200, unit: wide / 1100 }; home = to;
  name = cut(picture, NAME.w, NAME.h, K * big.unit);
  name.clean = picture;
  outline = line(HORSE[0]); eye = line(HORSE[1]);
  shape = new Path2D();
  for (const flat of HORSE) { shape.moveTo(flat[0], flat[1]); for (let i = 2; i < flat.length; i += 2) shape.lineTo(flat[i], flat[i + 1]); shape.closePath(); }
  // where the strands start on the mane and the tail, and where they drift to
  strands = [];
  for (const [x, y, ex, ey, lift] of [[455, 55, 130, 30, -40], [405, 74, 40, 112, -60], [362, 112, -40, 96, -30], [346, 148, 20, 190, -55], [362, 192, -70, 170, 45], [8, 204, -200, 150, -50], [44, 198, -150, 262, 40], [20, 228, -180, 300, 10], [98, 266, -90, 380, 30]])
    for (let n = 0, end = Math.max(ex, -ex * .1 - 25); n < 3; n++) { // they end on the screen, even a narrow one
      const dx = (random() - .5) * 60, dy = (random() - .5) * 46;
      strands.push({ curve: [[x, y], [x + (end - x) * .3, y + lift + dy], [x + (end - x) * .68, ey - lift * .7 + dy], [end + dx * .5, ey + dy]], at: .45 + random() * .4, width: n ? 1.4 : 3.6, alpha: n ? .38 : .75 });
    }
  const k = K * big.unit;
  engraving = sheet(k, engrave); strands.sheet = sheet(k, comb);
  gleam = new OffscreenCanvas(128, 128);
  const g = gleam.getContext('2d'), light = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  light.addColorStop(0, '#fff'); light.addColorStop(.2, 'rgba(255,255,255,.45)'); light.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = light; g.fillRect(0, 0, 128, 128);
  dust = Array.from({ length: 44 }, () => ({ x: -60 + random() * 640, y: 10 + random() * 420, r: .8 + random() ** 3 * 3.4, at: .4 + random() * .9, drift: 30 + random() * 90, p: random() * 6.28 }));
  requestAnimationFrame(frame);
}

function frame(now) {
  if (t0 === null) t0 = now;
  const t = (now - t0) / 1000, m = glide(span(t, GLIDE, END)), away = inOut(span(t, GLIDE, GLIDE + .55)), fade = 1 - away;
  const u = big.unit;
  // the whole picture creeps closer until it leaves, so nothing ever stands quite still
  const near = 1 + .045 * inOut(t / GLIDE), ux = u * near, bx = W / 2 + (big.x - W / 2) * near, by = H / 2 + (big.y - H / 2) * near;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(K * ux, 0, 0, K * ux, K * bx, K * by);
  ctx.lineCap = ctx.lineJoin = 'round';

  if (fade > 0) {
    uncover('strands', strands.sheet, out(span(t, .45, 1.6)), [520, 0], [-260, 0], fade);
    for (const d of dust) {
      const p = span(t, d.at, d.at + 1.1);
      if (p) glow(d.x - out(p) * d.drift, d.y, d.r * 2.4, fade * Math.sin(Math.PI * p) * (.75 + .25 * Math.sin(t * 3 + d.p)));
    }
    uncover('engraving', engraving, inOut(span(t, .45, 1.55)), [40, 560], [620, 0], fade);
    draw(t, fade);
    ctx.globalAlpha = 1;
  }

  // the name rises into view, then leaves for its place
  const risen = out(span(t, .7, 1.55));
  if (risen) {
    const unit = ux + (home.w / NAME.w - ux) * m;
    const x = bx + NAME.x * ux + (home.x - bx - NAME.x * ux) * m, y = by + NAME.y * ux + (home.y - by - NAME.y * ux) * m;
    ctx.setTransform(K * unit, 0, 0, K * unit, K * x, K * y);
    ctx.save();
    if (risen < 1) { ctx.beginPath(); ctx.rect(-30, -30, NAME.w + 60, NAME.h + 34); ctx.clip(); }
    const down = (1 - risen) * (NAME.h + 40);
    if (m < .5) { ctx.globalAlpha = 1 - m * 2; ctx.drawImage(name.canvas, -name.pad, down - name.pad, NAME.w + name.pad * 2, NAME.h + name.pad * 2); ctx.globalAlpha = 1; }
    ctx.drawImage(name.clean, 0, down, NAME.w, NAME.h);
    ctx.restore();
  }

  if (!said.ready) { said.ready = 1; postMessage('ready'); }
  // the line and words come when the name is nearly home, so they do not cross it
  if (!said.settle && t >= GLIDE + .32) { said.settle = 1; postMessage('settle'); }
  if (t < END) requestAnimationFrame(frame); else postMessage('done');
}
onmessage = e => { if (e.data && e.data.canvas) start(e.data).catch(() => postMessage('failed')); };
