// The first entrance's picture, drawn in a worker so it stays smooth while the page is busy loading:
// a whirl of stars gathers into the name, it flashes solid, and at the end the camera dives through the O into the page.
// The page sends the canvas once, then 'dive'. This answers 'ready' after the first frame and 'done' when the page is clear.
const PATHS = [
  'M85 461 c0 -296 0 -368 1 -370 l1 -2 81 0 c45 0 82 0 83 1 1 0 1 45 1 222 0 246 0 228 6 220 2 -2 10 -12 18 -21 8 -10 24 -30 36 -45 12 -15 29 -35 38 -46 8 -11 18 -22 21 -26 3 -4 9 -11 13 -16 5 -6 12 -14 16 -19 8 -11 22 -28 32 -39 3 -5 8 -11 10 -13 3 -3 6 -8 9 -11 3 -3 9 -11 14 -17 5 -7 18 -22 27 -34 10 -12 28 -33 40 -48 28 -35 38 -47 50 -61 5 -6 12 -14 14 -18 3 -3 7 -8 10 -11 2 -3 6 -8 8 -10 6 -8 1 -8 76 -8 l68 0 1 2 c1 2 1 74 1 370 l0 367 -84 0 -84 0 0 -223 c0 -169 -1 -222 -2 -222 0 0 -7 7 -15 17 -7 9 -21 26 -31 38 -26 31 -42 52 -48 58 -2 4 -8 10 -12 15 -4 5 -12 15 -17 21 -5 7 -15 19 -22 28 -8 8 -15 18 -18 21 -2 3 -7 9 -11 14 -6 7 -36 43 -61 74 -5 6 -9 11 -10 13 -3 3 -38 46 -48 58 -6 7 -13 16 -16 19 -5 7 -14 17 -26 32 -4 5 -12 15 -18 22 -5 7 -10 13 -10 14 0 1 -10 1 -71 1 l-71 0 0 -367z',
  'M2185 729 c-19 -1 -34 -3 -41 -5 -3 0 -6 -1 -8 -1 -1 0 -6 -1 -10 -2 l-9 -3 -75 0 c-83 0 -81 0 -84 -6 -1 -3 -2 -7 -4 -10 -1 -3 -2 -5 -2 -6 0 -1 -1 -3 -2 -5 -1 -2 -2 -4 -2 -4 0 -1 -1 -4 -2 -6 -3 -6 -8 -16 -12 -26 -1 -4 -3 -8 -4 -11 -1 -2 -2 -4 -2 -5 0 -1 -1 -3 -2 -5 -1 -1 -2 -4 -2 -5 -1 -1 -2 -5 -3 -7 -2 -3 -4 -8 -5 -12 -2 -4 -4 -8 -5 -10 -1 -2 -2 -4 -2 -5 0 -1 -1 -4 -2 -6 -2 -3 -3 -6 -3 -7 0 0 -1 -2 -2 -4 -1 -2 -2 -5 -2 -6 -1 -1 -2 -5 -3 -7 -2 -3 -4 -8 -5 -12 -2 -4 -4 -8 -5 -10 -1 -2 -2 -4 -2 -5 0 -1 -1 -4 -2 -6 -2 -3 -3 -5 -3 -6 0 -1 -1 -3 -2 -5 -1 -2 -2 -5 -2 -6 -1 -1 -2 -5 -3 -7 -2 -3 -4 -8 -5 -12 -2 -4 -4 -9 -6 -12 -1 -2 -2 -5 -2 -6 0 0 -1 -2 -2 -4 -1 -2 -2 -4 -2 -5 0 -1 -1 -3 -2 -5 -1 -2 -2 -5 -2 -6 -1 -2 -3 -7 -9 -19 -1 -3 -2 -5 -2 -6 0 0 -1 -2 -2 -4 -1 -2 -2 -5 -2 -6 -1 -1 -2 -4 -3 -6 -1 -3 -3 -7 -4 -9 -4 -12 -8 -21 -10 -23 -1 -4 -7 -18 -10 -25 -1 -3 -3 -7 -4 -10 -1 -2 -3 -8 -5 -12 -2 -4 -4 -9 -4 -10 -3 -5 -8 -19 -11 -25 -1 -3 -3 -6 -4 -6 -1 -1 -1 -1 -5 11 -2 3 -4 8 -4 10 -1 1 -3 5 -4 8 -1 3 -3 6 -3 7 -1 0 -1 1 -1 2 0 1 -1 3 -2 5 -2 4 -3 8 -7 19 -1 3 -2 6 -3 6 0 1 -1 3 -2 6 -1 2 -2 4 -2 5 0 0 -2 3 -3 6 -1 3 -2 7 -3 8 -1 2 -6 14 -7 18 -1 2 -2 4 -3 5 0 2 -1 3 -1 4 0 1 -1 4 -3 7 -1 2 -2 5 -2 6 0 1 -4 10 -8 18 0 1 -1 4 -2 6 0 1 -2 6 -4 11 -2 5 -5 10 -5 13 -1 2 -2 5 -3 5 0 1 -1 3 -2 5 0 2 -2 7 -5 12 -4 10 -7 17 -9 23 -1 2 -2 6 -3 8 -1 1 -2 4 -2 4 0 1 -1 3 -2 6 -1 2 -2 5 -3 7 0 1 -2 6 -5 11 -4 11 -7 17 -9 24 -1 3 -3 6 -4 7 0 2 -1 3 -1 4 0 1 -1 4 -2 6 -1 2 -2 5 -3 7 -1 2 -3 7 -10 24 -2 4 -4 9 -5 12 0 2 -1 5 -2 6 -1 0 -2 2 -2 4 0 2 -2 7 -4 11 -8 18 -9 22 -11 26 0 2 -2 6 -3 8 -1 2 -2 4 -2 5 0 1 -1 2 -1 4 -1 1 -2 3 -3 5 0 2 -2 4 -3 5 -3 1 -179 1 -182 0 -2 -1 -3 -4 -1 -6 1 -1 3 -3 4 -6 0 -3 2 -7 3 -9 1 -1 2 -3 2 -4 0 -1 1 -3 2 -5 4 -9 7 -16 7 -17 0 -1 1 -4 2 -6 2 -3 5 -12 9 -19 3 -7 6 -15 7 -18 1 -2 2 -4 2 -5 0 -1 1 -3 2 -4 1 -2 2 -4 2 -5 0 -1 1 -3 2 -5 1 -2 2 -5 2 -6 1 -1 2 -4 3 -6 1 -3 4 -8 6 -13 2 -5 4 -10 5 -13 1 -2 2 -4 2 -5 0 -1 1 -3 2 -4 1 -2 2 -4 2 -5 0 -1 1 -4 2 -6 2 -3 3 -6 3 -7 0 -1 1 -3 2 -5 1 -2 3 -7 5 -11 2 -4 4 -9 5 -11 1 -3 2 -6 3 -7 0 -1 1 -4 2 -6 1 -2 2 -4 2 -5 0 -1 1 -3 2 -6 2 -2 3 -5 3 -6 0 -1 1 -3 2 -5 1 -2 3 -7 5 -11 2 -4 4 -10 6 -13 3 -7 5 -15 8 -21 6 -14 8 -20 11 -25 1 -2 2 -5 2 -5 0 -1 1 -3 2 -6 2 -3 4 -8 5 -10 1 -3 3 -8 4 -10 1 -3 3 -9 5 -13 2 -4 4 -10 6 -13 1 -3 2 -5 2 -6 0 0 1 -3 3 -5 1 -3 2 -6 2 -7 0 0 1 -2 2 -4 1 -2 2 -4 2 -5 0 -1 1 -3 2 -6 3 -7 6 -13 10 -23 2 -4 4 -9 5 -11 1 -2 2 -5 2 -5 0 -1 1 -4 3 -6 1 -3 2 -6 2 -7 0 -1 1 -3 2 -4 1 -2 2 -4 2 -5 0 -1 1 -3 2 -5 2 -4 5 -12 11 -26 1 -3 3 -8 5 -11 1 -3 2 -5 2 -6 0 -1 1 -3 2 -4 1 -2 2 -4 2 -5 0 -1 1 -3 2 -5 2 -4 7 -16 11 -26 1 -3 3 -8 5 -11 1 -3 2 -5 2 -6 0 -1 1 -3 2 -5 1 -2 2 -4 2 -4 0 -1 1 -4 2 -6 2 -3 3 -6 3 -7 0 0 1 -2 2 -4 1 -3 3 -6 4 -8 0 -2 3 -8 5 -14 l5 -11 93 -1 c87 0 93 0 94 2 2 1 4 7 8 17 0 2 2 5 3 7 0 1 2 6 4 10 4 9 8 18 10 24 4 8 7 15 7 16 0 1 1 3 2 6 2 3 4 8 5 11 7 16 9 22 11 24 0 2 1 3 1 4 0 1 1 3 2 5 1 1 2 4 2 7 2 5 4 5 8 0 16 -26 54 -65 78 -81 1 -1 6 -4 12 -8 14 -9 14 -10 27 -16 6 -3 12 -6 14 -7 4 -3 17 -8 18 -8 1 0 2 -1 3 -2 2 0 5 -2 8 -3 3 0 8 -2 11 -2 45 -15 95 -20 140 -12 8 1 11 2 28 5 9 3 25 8 33 11 3 1 7 2 7 2 2 0 26 11 36 16 29 16 69 46 85 64 27 31 54 74 64 101 7 18 8 23 11 36 6 26 8 33 9 45 1 6 2 15 2 19 2 18 0 62 -5 82 -6 29 -11 46 -19 63 -1 4 -3 8 -3 8 0 2 -11 24 -15 30 -19 30 -25 38 -43 57 -20 21 -43 39 -63 51 -22 13 -60 31 -66 31 -1 0 -4 1 -7 2 -20 8 -59 15 -97 17 -2 0 -10 0 -18 0z m51 -39 c151 -23 252 -142 247 -290 -1 -51 -13 -90 -42 -142 -11 -20 -38 -51 -59 -69 -27 -22 -42 -31 -68 -42 -4 -2 -9 -4 -10 -5 -2 0 -5 -2 -7 -2 -3 -1 -9 -3 -14 -5 -30 -11 -63 -14 -98 -12 -21 1 -54 7 -66 12 -3 1 -6 2 -7 2 -1 0 -21 8 -29 12 -3 1 -6 3 -8 3 -5 3 -17 9 -23 14 -4 2 -7 4 -9 5 -15 8 -50 41 -63 58 -3 4 -7 9 -9 12 -6 8 -15 22 -18 30 l-4 7 3 7 c2 4 4 9 4 11 1 1 2 4 3 7 1 2 3 7 5 11 2 4 4 9 5 11 1 2 2 4 2 5 0 1 1 4 2 6 2 3 4 8 5 11 6 14 7 18 10 25 2 3 4 8 5 10 1 2 2 5 2 5 0 1 1 4 2 6 2 3 4 8 5 11 5 13 12 30 15 36 1 2 2 4 2 5 0 0 1 3 3 6 1 2 2 5 2 6 0 1 1 3 2 5 1 2 3 6 4 9 3 8 9 21 11 26 1 2 2 4 2 5 0 0 1 3 3 6 1 2 2 5 2 6 0 1 1 3 2 5 1 1 2 3 2 4 0 1 1 3 2 5 1 3 4 8 6 13 1 5 4 10 5 13 1 2 2 4 2 5 0 0 1 3 3 6 1 2 2 5 2 6 0 1 1 3 2 5 1 1 2 3 2 4 0 1 1 3 2 6 2 3 4 8 5 11 1 3 4 8 5 12 2 3 3 6 3 7 0 0 1 3 3 6 1 2 2 5 2 6 0 1 1 3 2 5 1 1 2 3 2 4 0 1 1 3 2 6 2 3 4 8 5 11 1 3 4 8 5 12 2 3 3 6 3 7 0 5 8 9 19 11 4 1 11 3 16 3 30 6 58 7 86 3z',
  'M1052 725 c-7 0 -17 -1 -23 -2 -13 -1 -37 -5 -48 -8 -4 -1 -10 -2 -12 -3 -3 0 -8 -1 -11 -2 -3 -1 -6 -2 -7 -2 -2 0 -5 -1 -8 -2 -9 -3 -16 -5 -22 -7 -8 -2 -16 -6 -21 -8 -2 -1 -4 -2 -5 -2 -1 0 -4 -1 -7 -2 -3 -2 -8 -4 -11 -6 -3 -1 -6 -3 -7 -3 -1 -1 -3 -2 -4 -2 -3 -2 -18 -10 -23 -13 -13 -8 -15 -10 -15 -12 0 -2 4 -9 30 -60 8 -16 17 -35 21 -42 12 -24 12 -24 18 -19 1 2 11 8 16 11 1 0 4 2 6 3 12 7 35 18 44 20 2 1 7 3 10 3 2 1 7 3 11 4 44 14 109 17 147 5 4 -1 8 -2 8 -2 2 0 24 -11 30 -14 16 -11 29 -29 38 -50 5 -13 9 -43 7 -47 l-1 -2 -80 0 c-87 0 -118 -1 -142 -5 -25 -4 -45 -9 -65 -16 -11 -3 -43 -19 -47 -22 -1 -1 -2 -2 -2 -2 -4 0 -35 -28 -41 -37 -12 -18 -22 -39 -24 -48 0 -2 -1 -5 -2 -7 -7 -21 -7 -77 0 -95 1 -2 2 -5 2 -8 6 -28 37 -71 64 -89 14 -10 36 -23 41 -24 1 0 3 -1 4 -1 1 -1 13 -5 19 -7 2 -1 6 -2 10 -3 53 -16 140 -14 187 5 3 1 5 2 6 2 1 0 11 4 14 6 2 1 4 2 6 3 22 12 44 32 54 47 8 12 8 11 8 -28 0 -26 0 -35 1 -36 1 -1 164 -2 167 0 2 0 3 368 1 386 -1 5 -1 14 -2 21 0 6 -2 15 -3 22 -4 20 -8 34 -16 55 -2 6 -6 14 -7 16 0 1 -2 4 -4 7 -16 33 -52 68 -88 86 -3 1 -5 2 -6 3 -4 2 -12 6 -20 9 -5 2 -11 4 -13 5 -2 1 -6 2 -8 3 -2 0 -5 1 -6 2 -8 3 -47 11 -65 13 -8 0 -18 2 -23 2 -13 1 -67 1 -81 -1z m161 -371 c2 -1 2 -4 2 -32 l0 -30 -5 -11 c-12 -24 -31 -44 -48 -53 -2 -1 -4 -2 -5 -3 -31 -15 -82 -22 -110 -15 -18 5 -17 5 -30 12 -27 14 -44 49 -36 76 1 3 3 7 3 9 1 3 2 5 3 7 1 1 2 4 3 5 4 9 20 22 29 26 18 6 29 8 57 10 19 2 136 1 137 -1z',
  'M3225 718 c-8 0 -9 -1 -10 -3 -2 -5 -2 -615 0 -618 l2 -2 227 0 226 1 2 2 c3 3 3 37 1 41 -2 1 -5 1 -209 1 -191 0 -207 0 -209 1 l-3 2 0 124 c0 121 0 125 2 126 2 2 10 2 122 2 165 0 253 1 255 3 3 3 1 38 -2 39 0 0 -84 0 -187 1 -168 0 -187 0 -188 2 -3 2 -2 232 0 234 3 3 29 3 221 3 178 0 189 0 190 2 4 4 3 37 0 39 -2 1 -427 1 -440 0z',
  'M2579 716 c-2 -1 -2 -26 -2 -310 l0 -307 2 -2 c3 -2 22 -3 28 -1 4 1 20 20 46 56 5 6 10 13 13 16 8 9 36 46 42 55 6 9 10 13 25 32 4 6 11 15 16 22 13 19 30 41 41 55 5 7 14 18 18 24 12 18 14 15 12 -20 -1 -21 2 -39 6 -38 7 2 43 46 73 91 12 17 20 29 48 68 8 11 16 24 18 28 4 7 7 10 9 7 1 -1 1 -78 1 -198 0 -166 0 -196 1 -197 1 -2 8 -2 91 -2 l89 1 2 2 c2 3 2 66 0 91 -1 7 -1 45 -1 113 3 434 3 412 -3 412 -10 0 -125 0 -126 0 0 -1 -6 -8 -12 -16 -7 -8 -18 -23 -26 -33 -8 -10 -17 -21 -20 -25 -2 -3 -11 -14 -18 -24 -8 -9 -18 -22 -23 -29 -4 -6 -12 -16 -16 -21 -4 -5 -12 -16 -18 -23 -32 -44 -48 -64 -52 -69 -3 -4 -7 -9 -9 -11 -1 -3 -6 -10 -10 -16 -11 -14 -13 -22 -7 -33 5 -10 3 -15 -8 -20 -9 -4 -19 -15 -46 -49 -4 -5 -9 -11 -12 -13 -6 -7 -20 -24 -35 -43 -6 -8 -18 -23 -26 -33 -8 -10 -20 -26 -28 -36 -7 -10 -16 -21 -19 -25 -3 -4 -10 -13 -14 -19 -14 -18 -15 -20 -17 -15 0 1 0 126 0 278 1 249 1 276 -1 277 -2 3 -30 3 -32 0z'
]; // the NavOne wordmark, traced
const O = { x: 535, y: 105, r: 70 };            // the hole of the O, in the wordmark's 900 x 187 box
const FORM = 1.5, DIVE = 1.05, BG = '#050506';  // seconds
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
let ctx, W, H, unit, ox, oy, logo, still, parts, sky, t0 = null, diveAt = null, asked = false, said = false;

function start({ canvas, w, h, dpr }) {
  const k = Math.min(dpr || 1, 2);
  W = w; H = h; canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
  ctx = canvas.getContext('2d'); ctx.setTransform(k, 0, 0, k, 0, 0); ctx.lineCap = 'round';
  const wide = Math.min(W * .88, 640); unit = wide / 900; ox = (W - wide) / 2; oy = H / 2 - 187 * unit / 2;
  logo = new Path2D();
  for (const d of PATHS) logo.addPath(new Path2D(d), new DOMMatrix([.25, 0, 0, -.25, -20, 207]));

  // where the stars have to land: points inside the letters
  const probe = new OffscreenCanvas(450, 94).getContext('2d', { willReadFrequently: true });
  probe.scale(.5, .5); probe.fill(logo);
  const px = probe.getImageData(0, 0, 450, 94).data, inside = [];
  for (let y = 0; y < 94; y++) for (let x = 0; x < 450; x++) if (px[(y * 450 + x) * 4 + 3] > 128) inside.push([x * 2, y * 2]);
  const count = Math.min(inside.length, W < 700 ? 2400 : 3400), cx = W / 2, cy = H / 2, reach = Math.hypot(W, H) / 2;
  parts = [];
  for (let i = 0; i < count; i++) {
    const [lx, ly] = inside[(Math.random() * inside.length) | 0];
    const tx = ox + lx * unit, ty = oy + ly * unit;
    const radius = Math.hypot(tx - cx, ty - cy), angle = Math.atan2(ty - cy, tx - cx);
    const far = reach * (.3 + Math.random() * .9);
    // three arms of a spiral, winding inwards
    const from = (i % 3) * 2.0944 + far * .011 + Math.random() * .55;
    let spin = angle - from; spin = ((spin % 6.2832) + 6.2832) % 6.2832 + 1.2;
    parts.push({ radius, angle, far, spin, wait: lx / 900 * .22 + Math.random() * .14, size: Math.random() < .08 ? 2.2 : Math.random() < .4 ? 1.5 : 1, x: null, y: null });
  }
  sky = Array.from({ length: 170 }, () => ({ x: Math.random() * W - cx, y: Math.random() * H - cy, a: .15 + Math.random() * .6, p: Math.random() * 6.28 }));

  // the solid name with its glow, painted once
  still = new OffscreenCanvas(canvas.width, canvas.height);
  const s = still.getContext('2d');
  s.setTransform(k * unit, 0, 0, k * unit, k * ox, k * oy);
  const silver = s.createLinearGradient(0, 0, 0, 187); silver.addColorStop(0, '#ffffff'); silver.addColorStop(1, '#c3c8d2');
  s.shadowColor = 'rgba(214,224,255,.55)'; s.shadowBlur = 26 * k; s.fillStyle = silver; s.fill(logo);
  requestAnimationFrame(frame);
}

function stars(t, warp) {
  const cx = W / 2, cy = H / 2;
  ctx.strokeStyle = '#fff';
  for (const s of sky) {
    const near = 1 + warp * warp * 5, was = 1 + Math.max(0, warp - .09) ** 2 * 5;
    ctx.globalAlpha = s.a * (.65 + .35 * Math.sin(t * 3 + s.p));
    ctx.lineWidth = 1.2 + warp;
    ctx.beginPath(); ctx.moveTo(cx + s.x * was, cy + s.y * was); ctx.lineTo(cx + s.x * near + .1, cy + s.y * near); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function form(t) {
  // stars leave short trails while they whirl
  ctx.globalAlpha = t < FORM + .3 ? .42 : 1; ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  stars(t, 0);
  const cx = W / 2, cy = H / 2, fade = 1 - clamp((t - FORM + .1) / .45), solid = clamp((t - FORM + .15) / .22);
  if (fade > 0) {
    ctx.globalCompositeOperation = 'lighter';
    const paths = [new Path2D(), new Path2D(), new Path2D()];
    for (const p of parts) {
      const q = clamp((t - p.wait) / 1.12);
      const e = q < .5 ? 4 * q * q * q : 1 - (-2 * q + 2) ** 3 / 2;
      const r = p.radius + (p.far - p.radius) * (1 - e), a = p.angle - (1 - e) * p.spin + (1 - e) * t * .5;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * (1 - .22 * (1 - e));
      const path = paths[p.size > 2 ? 2 : p.size > 1.2 ? 1 : 0];
      path.moveTo(p.x === null ? x - .1 : p.x, p.y === null ? y : p.y); path.lineTo(x + .1, y);
      p.x = x; p.y = y;
    }
    ['#8f9bb8', '#dfe5f5', '#ffffff'].forEach((colour, i) => { ctx.globalAlpha = fade * (.5 + .17 * i); ctx.strokeStyle = colour; ctx.lineWidth = [1, 1.6, 2.5][i]; ctx.stroke(paths[i]); });
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  if (solid > 0) { ctx.globalAlpha = solid; ctx.drawImage(still, 0, 0, W, H); ctx.globalAlpha = 1; }
  // the moment it locks: a flash and two rings running out from it
  const since = t - FORM;
  if (since > 0 && since < .9) {
    const flash = Math.max(0, 1 - since / .35);
    if (flash) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * .7);
      g.addColorStop(0, 'rgba(255,255,255,' + .42 * flash + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    for (const lag of [0, .14]) {
      const s = since - lag; if (s <= 0) continue;
      ctx.globalAlpha = Math.max(0, .55 - s * .75); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(cx, cy, 30 + s * W * 1.15, (30 + s * W * 1.15) * .62, 0, 0, 6.2832); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // one glint of light across the letters
  const g = (t - FORM - .2) / .75;
  if (g > 0 && g < 1) {
    ctx.save(); ctx.setTransform(ctx.getTransform().multiply(new DOMMatrix([unit, 0, 0, unit, ox, oy]))); ctx.clip(logo);
    const at = -250 + g * 1400, band = ctx.createLinearGradient(at, 0, at + 190, 90);
    band.addColorStop(0, 'rgba(120,140,190,0)'); band.addColorStop(.35, 'rgba(96,112,160,.55)'); band.addColorStop(.55, 'rgba(255,255,255,1)'); band.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = band; ctx.fillRect(0, 0, 900, 187); ctx.restore();
  }
}

// through the O: the camera closes on it, the page shows inside, the letters fly past the edges
function dive(t, d) {
  const e = d ** 2.3, zoom = 34 ** e, m = clamp(d * 1.7), ease = m * m * (3 - 2 * m);
  const fx = ox + O.x * unit + (W / 2 - ox - O.x * unit) * ease, fy = H / 2 + (oy + O.y * unit - H / 2) * (1 - ease);
  const radius = O.r * unit * zoom;
  ctx.clearRect(0, 0, W, H); ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  stars(t, d);
  ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = clamp(d * 3.2);
  ctx.beginPath(); ctx.arc(fx, fy, radius, 0, 6.2832); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1 - clamp((d - .78) / .22);
  ctx.save(); ctx.translate(fx, fy); ctx.scale(unit * zoom, unit * zoom); ctx.translate(-O.x, -O.y);
  ctx.fillStyle = '#fff'; ctx.fill(logo); ctx.restore();
  ctx.strokeStyle = 'rgba(205,220,255,.7)'; ctx.lineWidth = 2 + 5 * e;
  ctx.beginPath(); ctx.arc(fx, fy, radius, 0, 6.2832); ctx.stroke();
  ctx.globalAlpha = 1;
}

function frame(now) {
  if (t0 === null) t0 = now;
  const t = (now - t0) / 1000;
  if (asked && diveAt === null) diveAt = t;
  if (diveAt === null) form(t);
  else {
    const d = clamp((t - diveAt) / DIVE);
    if (d >= 1) { ctx.clearRect(0, 0, W, H); postMessage('done'); return; }
    dive(t, d);
  }
  if (!said) { said = true; postMessage('ready'); }
  requestAnimationFrame(frame);
}

onmessage = event => { if (event.data === 'dive') asked = true; else start(event.data); };
