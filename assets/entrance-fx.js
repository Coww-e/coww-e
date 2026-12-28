// The NavOne moment of the first entrance, drawn in a worker so it stays smooth while the page is busy loading:
// a dry brush sweeps the black, the name is painted on, the horse of the NavOne mark gallops in behind it, and then
// the strokes and the horse fade as the name glides to its place beside the line. The page sends the canvas and that
// place; this answers 'ready' after the first frame, 'settle' when the glide starts and 'done' when the name has arrived.
const LAND = 1.3, GLIDE = 1.7, END = 2.3; // seconds
// everything is laid out on the NavOne logo's own 1100 x 549 picture; the name sits in it at NAME
const NAME = { x: 50, y: 274, w: 1050, h: 218 };
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
const out = p => 1 - (1 - clamp(p)) ** 3;
const inOut = p => { p = clamp(p); return p < .5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2; };
const span = (t, from, to) => clamp((t - from) / (to - from));
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // the same strokes every time
let ctx, K, W, H, big, home, horse, name, strokes, paint, pen, wipe, drops, t0 = null, said = {};

// one sweep of a dry brush: many separate bristles along a curve, running out of paint towards the end
function stroke(curve, width, count, shade, from, to) {
  const [a, b, c, d] = curve, spine = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90, v = 1 - t;
    spine.push([0, 1].map(k => v * v * v * a[k] + 3 * v * v * t * b[k] + 3 * v * t * t * c[k] + t * t * t * d[k]));
  }
  const side = spine.map((p, i) => { const q = spine[Math.min(90, i + 1)], o = spine[Math.max(0, i - 1)], x = q[0] - o[0], y = q[1] - o[1], l = Math.hypot(x, y) || 1; return [-y / l, x / l]; });
  const press = spine.map((_, i) => Math.sin(Math.PI * (i / 90 * .86 + .07)) ** .45);
  const hairs = [];
  for (let n = 0; n < count; n++) {
    const raw = random() * 2 - 1, off = Math.sign(raw) * Math.abs(raw) ** .8, edge = Math.abs(off);
    const first = Math.floor(random() * 4 + edge * random() * 8), last = 90 - Math.floor(random() * 9 + edge * random() * 26);
    const at = spine.map((p, i) => [p[0] + side[i][0] * off * width * press[i], p[1] + side[i][1] * off * width * press[i]]);
    // gaps: more of them near the end of the sweep and at the edges, where the brush runs dry
    let gap = 0;
    const on = at.map((_, i) => { if (gap > 0) { gap--; return false; } if (random() < .012 + .09 * (i / 90) ** 3 * (.4 + edge)) { gap = 1 + Math.floor(random() * 4); return false; } return true; });
    const tone = Math.round(shade * (.55 + random() * .45));
    hairs.push({ at, on, first, last, width: (1.6 + random() * 5) * (1 - .35 * edge), lag: Math.floor(random() * 11 + edge * 9), done: first, color: `rgb(${tone},${tone},${tone})` });
  }
  return { hairs, from, to };
}

// only the part of each bristle that is new since the last frame is painted
function brush(t) {
  for (const s of strokes) {
    const reach = inOut(span(t, s.from, s.to)) * 112; // past the end, so the slowest bristles finish too
    for (const h of s.hairs) {
      const goal = Math.min(h.last, Math.round(reach) - h.lag);
      if (goal <= h.done) continue;
      pen.strokeStyle = h.color; pen.lineWidth = h.width; pen.beginPath();
      let drawing = false;
      for (let i = h.done + 1; i <= goal; i++) {
        if (!h.on[i]) { drawing = false; continue; }
        if (!drawing) pen.moveTo(h.at[i - 1][0], h.at[i - 1][1]);
        pen.lineTo(h.at[i][0], h.at[i][1]); drawing = true;
      }
      pen.stroke();
      h.done = goal;
    }
  }
}

// a picture with a soft black edge around it, so it reads clearly over the paint; painted once
function cut(image, w, h, k) {
  const pad = 24, c = new OffscreenCanvas(Math.ceil((w + pad * 2) * k), Math.ceil((h + pad * 2) * k)), g = c.getContext('2d');
  g.shadowColor = '#000'; g.shadowBlur = 16 * k;
  for (let i = 0; i < 3; i++) g.drawImage(image, pad * k, pad * k, w * k, h * k);
  return { canvas: c, w, h, pad };
}
const put = (s, x, y) => ctx.drawImage(s.canvas, x - s.pad, y - s.pad, s.w + s.pad * 2, s.h + s.pad * 2);

async function picture(url) {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(url);
  return createImageBitmap(await reply.blob());
}

async function start({ canvas, w, h, dpr, to }) {
  const [horsePicture, namePicture] = await Promise.all([picture('entrance-horse.webp'), picture('navone-wordmark.webp')]);
  K = Math.min(dpr || 1, 2.5); W = w; H = h; canvas.width = Math.round(W * K); canvas.height = Math.round(H * K);
  ctx = canvas.getContext('2d');
  const wide = Math.min(W * .93, 640);
  big = { x: (W - wide) / 2, y: H / 2 - wide * 549 / 2200, unit: wide / 1100 }; home = to;
  const k = K * big.unit;
  horse = cut(horsePicture, 1100, 549, k);
  name = cut(namePicture, NAME.w, NAME.h, k);
  name.clean = namePicture;
  // the paint has its own sheet, a little wider than the logo so the strokes can run past it
  paint = new OffscreenCanvas(Math.ceil(1400 * k), Math.ceil(850 * k));
  pen = paint.getContext('2d'); pen.scale(k, k); pen.translate(150, 150); pen.lineCap = 'round';
  strokes = [
    stroke([[20, 190], [180, 120], [360, 170], [590, 185]], 66, 120, 140, 0, .6),
    stroke([[-60, 395], [140, 480], [300, 380], [470, 410]], 30, 55, 120, .15, .75),
    stroke([[90, 585], [430, 540], [820, 575], [1150, 425]], 34, 70, 165, .35, 1.05),
  ];
  drops = Array.from({ length: 46 }, () => ({ x: 120 + (random() - .5) * 250, y: 110 + (random() - .5) * 190, r: 1.5 + random() ** 4 * 11, at: random() * .5, a: .35 + random() * .55 }));
  wipe = Array.from({ length: 27 }, () => random() * 90); // the ragged front of the brush that paints the name
  requestAnimationFrame(frame);
}

function frame(now) {
  if (t0 === null) t0 = now;
  const t = (now - t0) / 1000, m = inOut(span(t, GLIDE, END)), away = span(t, GLIDE, GLIDE + .38);
  const u = big.unit;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(K * u, 0, 0, K * u, K * big.x, K * big.y);

  if (away < 1) {
    brush(t);
    ctx.globalAlpha = 1 - away; ctx.drawImage(paint, -150 + away * 60, -150, 1400, 850);
    ctx.fillStyle = '#fff';
    for (const d of drops) {
      const p = out(span(t, LAND - .35 + d.at * .5, LAND + d.at * .5));
      if (!p) continue;
      ctx.globalAlpha = d.a * p * (1 - away); ctx.beginPath(); ctx.arc(d.x - (1 - p) * 60, d.y, d.r * p, 0, 6.2832); ctx.fill();
    }
    // the horse comes in at a gallop from the left, rocking, with two faint echoes of itself while it is fast
    const run = span(t, .4, LAND);
    if (run) {
      const travel = -(big.x / u + 760);
      for (const [late, alpha] of [[.09, .16], [.045, .32], [0, 1]]) {
        const p = span(t - late, .4, LAND), x = travel * (1 - out(p)), left = 1 - p;
        if (late && p >= 1) continue;
        ctx.save(); ctx.globalAlpha = alpha * (1 - away) * clamp(run * 6);
        ctx.translate(330 + x + away * 90, 300 - Math.abs(Math.sin(p * Math.PI * 3)) * 52 * left);
        ctx.rotate(Math.sin(p * Math.PI * 6 + .6) * .085 * left);
        put(horse, -330, -300);
        ctx.restore();
      }
    }
  }

  // the name: painted on from the left, then it leaves for its place
  const painted = inOut(span(t, .2, .95));
  if (painted) {
    const home_ = { unit: home.w / NAME.w, x: home.x, y: home.y };
    const unit = u + (home_.unit - u) * m;
    const x = big.x + NAME.x * u + (home_.x - big.x - NAME.x * u) * m, y = big.y + NAME.y * u + (home_.y - big.y - NAME.y * u) * m;
    ctx.setTransform(K * unit, 0, 0, K * unit, K * x, K * y);
    ctx.save(); ctx.globalAlpha = 1;
    if (painted < 1) {
      const front = -100 + painted * (NAME.w + 220), rows = wipe.length, step = (NAME.h + 60) / rows;
      ctx.beginPath(); ctx.moveTo(-40, -30);
      for (let i = 0; i < rows; i++) { const edge = front - i * 3 + wipe[i]; ctx.lineTo(edge, -30 + i * step); ctx.lineTo(edge, -30 + (i + 1) * step); }
      ctx.lineTo(-40, NAME.h + 30); ctx.clip();
    }
    if (m < .5) { ctx.globalAlpha = 1 - m * 2; put(name, 0, 0); ctx.globalAlpha = 1; }
    ctx.drawImage(name.clean, 0, 0, NAME.w, NAME.h);
    ctx.restore();
  }

  if (!said.ready) { said.ready = 1; postMessage('ready'); }
  if (!said.settle && t >= GLIDE) { said.settle = 1; postMessage('settle'); }
  if (t < END) requestAnimationFrame(frame); else postMessage('done');
}
onmessage = e => { if (e.data && e.data.canvas) start(e.data).catch(() => postMessage('failed')); };
