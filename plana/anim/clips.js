// Plana's motion clips. Original, hand-authored as code on Plana's own rig (no mocap, no third-party animation data).
// Each clip is a function of time that fills a Pose; bakeClip() samples it at 30 Hz into plain AnimationClips (quaternion tracks) for one shared AnimationMixer.
import * as THREE from 'three';
import { Pose, GROUPS, groupOf } from './rig.js';

export const FPS = 30;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, rad = THREE.MathUtils.degToRad;
const clamp01 = t => Math.min(1, Math.max(0, t));
const sm = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => sm((t - a) / (b - a));       // 0 before a, 1 after b, smooth between
const SIDE = { L: 1, R: -1 };                         // sign of model x for each side
const lerpDir = (a, b, t) => a.clone().lerp(b, t).normalize();

// Piecewise keys [[time, value...], ...] with an ease on every segment (the motion rests at each key).
function keys(list, t) {
  if (t <= list[0][0]) return list[0].slice(1);
  for (let i = 1; i < list.length; i++) if (t <= list[i][0]) { const a = list[i - 1], b = list[i], k = sm((t - a[0]) / (b[0] - a[0])); return a.slice(1).map((v, j) => mix(v, b[j + 1], k)); }
  return list[list.length - 1].slice(1);
}

// ---------- building blocks ----------
// Hand shapes: curl in degrees for joints 1..3 of each finger, and thumb joints 0..2.
// `add` is how far the thumb is closed in towards the index finger (degrees): the model's T pose holds the thumb out at about 47 degrees.
export const HANDS = {
  relaxed: { index: [14, 20, 14], middle: [20, 26, 17], ring: [26, 31, 19], little: [32, 36, 21], thumb: [4, 9, 7], add: 30 },
  open: { index: [0, 0, 0], middle: [0, 0, 0], ring: [0, 0, 0], little: [0, 0, 0], thumb: [0, 0, 0], add: 13 },
  fist: { index: [75, 90, 65], middle: [80, 95, 68], ring: [82, 98, 70], little: [84, 100, 72], thumb: [14, 22, 18], add: 22 },
  point: { index: [0, 0, 0], middle: [80, 95, 68], ring: [82, 98, 70], little: [84, 100, 72], thumb: [10, 18, 14], add: 20 }
};
export function blendHand(a, b, t) {
  const out = { add: mix(HANDS[a].add, HANDS[b].add, t) };
  for (const k of ['index', 'middle', 'ring', 'little', 'thumb']) out[k] = HANDS[a][k].map((v, i) => mix(v, HANDS[b][k][i], t));
  return out;
}
export function hand(p, side, shape) {
  const h = typeof shape === 'string' ? HANDS[shape] : shape, sg = SIDE[side];
  for (const f of ['index', 'middle', 'ring', 'little']) for (let i = 1; i <= 3; i++) p.curl(f + i + side, h[f][i - 1]);
  p.finger('thumb0' + side, h.thumb[0], sg * h.add);
  p.curl('thumb1' + side, h.thumb[1]); p.curl('thumb2' + side, h.thumb[2]);
}
// Arm: upper-arm and forearm directions in the upper-chest frame (written for the left arm, mirrored for the right), so the arms follow the torso.
export function arm(p, side, upper, fore, foreRoll = 0, upperRoll = 0) {
  const s = SIDE[side];
  p.aim('arm' + side, V(upper.x * s, upper.y, upper.z), upperRoll * s, 'upperChest');
  p.aim('elbow' + side, V(fore.x * s, fore.y, fore.z), foreRoll * s, 'upperChest');
}
// Forearm direction for an elbow bent by flexDeg from the upper arm, bending towards `toward` (forward and a little up by default).
export function armFlex(upper, flexDeg, toward = V(0, 0.3, 1)) {
  const u = upper.clone().normalize();
  const b = toward.clone().sub(u.clone().multiplyScalar(toward.dot(u))).normalize();
  const f = rad(flexDeg);
  return u.multiplyScalar(Math.cos(f)).add(b.multiplyScalar(Math.sin(f)));
}
// Two-bone leg IK. Call after root()/hips are set. Plants the ankle at `ankle` (model space); the knee points towards `pole`.
export function legIK(p, side, ankle, pole = V(0, 0, 1), roll = 0) {
  const rig = p.rig, th = rig.bones['thigh' + side], kn = rig.bones['shin' + side], an = rig.bones['foot' + side];
  const L1 = th.restPos.distanceTo(kn.restPos), L2 = kn.restPos.distanceTo(an.restPos);
  const H = p.pos('thigh' + side).clone();
  const d = ankle.clone().sub(H), len = d.length(), u = d.clone().divideScalar(len || 1);
  const D = Math.min(L1 + L2 - 1e-3, Math.max(Math.abs(L1 - L2) + 1e-3, len));
  const cosA = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const perp = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
  const thighDir = u.clone().multiplyScalar(cosA).add(perp.multiplyScalar(sinA));
  const knee = H.clone().add(thighDir.clone().multiplyScalar(L1));
  const reach = H.clone().add(u.clone().multiplyScalar(D));
  p.aim('thigh' + side, thighDir, roll);
  p.aim('shin' + side, reach.clone().sub(knee).normalize(), roll);
  return { L1, L2, hip: H, miss: len - D };
}
export const restAnkle = (rig, side) => rig.bones['foot' + side].restPos.clone();
export const legLength = rig => rig.bones.thighL.restPos.distanceTo(rig.bones.shinL.restPos) + rig.bones.shinL.restPos.distanceTo(rig.bones.footL.restPos);

// ---------- gait (walk and run share one foot model) ----------
// Treadmill frame: the hips stay at z = 0, the ground slides back under the stance foot at 2s/(beta*T), so the planted foot cannot slide.
function stepFoot(phi, g, ball) {
  let z, y = 0, pitch = 0, toe = 0;
  if (phi < g.beta) {
    const u = phi / g.beta;
    z = g.s - 2 * g.s * u;
    const heel = Math.max(0, 1 - u / 0.15);
    pitch = -g.heelStrike * heel * heel;
    const psi = g.pushPitch * sm((u - g.pushStart) / (1 - g.pushStart));
    pitch += psi;
    const r = rad(psi);
    y = ball.vy * (1 - Math.cos(r)) + ball.vz * Math.sin(r);
    z += -ball.vy * Math.sin(r) + ball.vz * (1 - Math.cos(r));
    toe = -psi * 0.9;
  } else {
    const u = (phi - g.beta) / (1 - g.beta);
    const r = rad(g.pushPitch), fade = 1 - sm(u / 0.4);   // the heel is still raised at toe-off and settles during the swing
    const py = ball.vy * (1 - Math.cos(r)) + ball.vz * Math.sin(r), pz = -ball.vy * Math.sin(r) + ball.vz * (1 - Math.cos(r));
    z = -g.s + 2 * g.s * (u - Math.sin(TAU * u) / TAU) + pz * fade;
    y = g.lift * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 1.2) + py * fade;
    pitch = mix(g.pushPitch, -g.heelStrike, sm(u / 0.8));
    toe = mix(-g.pushPitch * 0.9, 0, sm(u / 0.5));
  }
  return { z, y, pitch, toe };
}
function gait(p, c, ph, g) {
  const rig = p.rig, L = c.legLen;
  const base = TAU * (ph - g.hipPhase);
  const sway = Math.sin(base);
  const hipsYaw = g.hipYaw * sway, trunk = -g.trunkTwist * sway;
  // pelvis: bounce from the stance height, sideways shift over the stance leg
  const bob = 0.5 + 0.5 * Math.cos(2 * TAU * (ph - g.bouncePhase));
  const hh = mix(g.hhLow, g.hhHigh, bob) * L;
  p.root(g.sway * sway, 0, 0);
  p.rel('hips', g.hipPitch, hipsYaw, g.hipRoll * sway);
  const H0 = p.pos('thighL').y - p.offset.y;
  p.root(g.sway * sway, hh + c.A.L.y - H0, 0);
  p.rel('spine', g.lean * 0.4, trunk * 0.5 - hipsYaw * 0.3, -g.hipRoll * 0.4 * sway);
  p.rel('chest', g.lean * 0.35, trunk * 0.7, -g.hipRoll * 0.3 * sway);
  p.rel('upperChest', g.lean * 0.25, trunk * 0.8 - hipsYaw * 0.4, 0);
  p.rel('neck', -g.lean * 0.45, -trunk * 0.5, 0);
  p.rel('head', -g.lean * 0.35, -trunk * 0.5, -g.hipRoll * 0.2 * sway);
  p.rel('shoulderL', 0, 0, -3); p.rel('shoulderR', 0, 0, 3);
  for (const side of ['L', 'R']) {
    const sg = SIDE[side], phi = (ph + (side === 'L' ? 0 : 0.5)) % 1;
    const f = stepFoot(phi, g, c.ball);
    const ankle = c.A[side].clone().add(V(sg * (g.width - Math.abs(c.A[side].x)) * 1, f.y, f.z));
    ankle.x = sg * g.width;
    const info = legIK(p, side, ankle, V(0.05 * sg, 0, 1), sg * g.toeOut);
    c.miss = Math.max(c.miss || 0, info.miss);
    p.abs('foot' + side, f.pitch, sg * g.toeOut, 0);
    p.rel('toe' + side, f.toe, 0, 0);
    // arms swing against the legs
    const th = g.armSwing * Math.cos(TAU * (ph + (side === 'L' ? 0.5 : 0)));
    const upper = V(0.14 + (g.armOut || 0), -Math.cos(rad(th)), Math.sin(rad(th))).normalize();
    const flex = g.elbow + g.elbowSwing * (0.5 + 0.5 * Math.sin(rad(th) * 3 + 0));
    arm(p, side, upper, armFlex(upper, flex, V(0, 0.35, 1)));
    hand(p, side, g.fist ? blendHand('relaxed', 'fist', g.fist) : 'relaxed');
  }
}
const WALK = { s: 0.2, beta: 0.6, lift: 0.07, heelStrike: 9, pushPitch: 26, pushStart: 0.72, hhHigh: 0.975, hhLow: 0.93, bouncePhase: 0.3, hipPhase: 0.05, sway: 0.014, hipYaw: 5, hipRoll: 3.5, hipPitch: 2, trunkTwist: 4, lean: 3, width: 0.075, toeOut: 3, armSwing: 20, elbow: 14, elbowSwing: 10, armOut: 0.02 };
const RUN = { s: 0.28, beta: 0.38, lift: 0.19, heelStrike: 0, pushPitch: 34, pushStart: 0.55, hhHigh: 0.965, hhLow: 0.885, bouncePhase: 0.44, hipPhase: 0.0, sway: 0.01, hipYaw: 7, hipRoll: 2.5, hipPitch: 5, trunkTwist: 9, lean: 12, width: 0.062, toeOut: 1, armSwing: 42, elbow: 78, elbowSwing: 22, armOut: -0.02, fist: 0.7 };

// ---------- the clips ----------
// sample(p, t, ph, ctx): fill Pose p for time t (s) and phase ph (0..1).
const RUN_T = 20 / FPS; // a whole number of frames, so the baked loop is exactly this long and the planted foot speed below is exact
export const DEFS = {
  idle: {
    duration: 4, loop: true,
    sample(p, t, ph, c) {
      // with the life layer on (c.params.life) breathing and head wandering come from there, so they do not repeat every 4 s
      const w = Math.sin(TAU * ph), k = c.params.life ? 0 : 1, b = k * Math.sin(TAU * ph + 0.6), hd = TAU * ph;
      p.root(0.008 * w, -0.012 - 0.0015 * b, 0);
      p.rel('hips', 0, 1.0 * w, 1.6 * w);
      p.rel('spine', 0.6 + 0.4 * b, -0.6 * w, -1.0 * w);
      p.rel('chest', 0.3 + 0.7 * b, 0, -0.4 * w);
      p.rel('upperChest', 0.5 + 0.9 * b, 0.8 * Math.sin(hd + 1), 0);
      p.rel('neck', 1.0, k * 2.0 * Math.sin(hd + 1.4), k * 0.8 * Math.sin(hd + 0.3));
      p.rel('head', 1.5 + k * 0.8 * Math.sin(2 * hd + 0.5), k * 2.5 * Math.sin(hd + 2.0), k * 1.0 * Math.sin(hd + 0.9));
      p.rel('shoulderL', 0, 0, -3 + 0.5 * b); p.rel('shoulderR', 0, 0, 3 - 0.5 * b);
      for (const s of ['L', 'R']) {
        const sg = SIDE[s], upper = V(0.17, -0.98, 0.05 + 0.02 * Math.sin(hd + sg));
        arm(p, s, upper, armFlex(upper, 13 + 2 * Math.sin(hd + sg), V(0, 0.2, 1)));
        hand(p, s, 'relaxed');
        legIK(p, s, c.A[s], V(0.06 * sg, 0, 1), 0);
        p.abs('foot' + s, 0, 4 * sg, 0);
      }
    }
  },
  walk: { duration: 1.0, loop: true, sample: (p, t, ph, c) => gait(p, c, ph, WALK), meta: { speed: 2 * WALK.s / (WALK.beta * 1.0), note: 'in place; move the character at meta.speed m/s so the planted foot does not slide' } },
  run: { duration: RUN_T, loop: true, sample: (p, t, ph, c) => gait(p, c, ph, RUN), meta: { speed: 2 * RUN.s / (RUN.beta * RUN_T), note: 'in place; move the character at meta.speed m/s' } }
};

// ---------- sitting (on an invisible seat about 0.43 m high, in front of nothing: the page decides where she sits) ----------
const SIT = { y: -0.345, z: -0.31, upper: V(0.17, -0.93, 0.33), fore: V(0.12, -0.28, 0.95) };
function sitPose(p, c, ky, kz, lean, ph, calm = 1) {
  const hd = TAU * ph, b = Math.sin(hd + 0.6) * calm;
  p.root(0, mix(-0.012, SIT.y, ky), mix(0, SIT.z, kz));
  p.rel('hips', lean * 0.3 - 3 * ky, 0, 0);
  p.rel('spine', lean * 0.3 + 0.5 + 0.4 * b, 0, 0);
  p.rel('chest', lean * 0.25 + 0.3 + 0.6 * b, 0, 0);
  p.rel('upperChest', lean * 0.2 + 0.6 + 0.8 * b, 0, 0);
  p.rel('neck', 1 - lean * 0.2, 2.5 * Math.sin(hd + 1.4) * calm * ky, 0);
  p.rel('head', 1.5 - lean * 0.25 + 0.8 * Math.sin(2 * hd + 0.5) * calm, 3 * Math.sin(hd + 2.0) * calm * ky, 1.2 * Math.sin(hd + 0.9) * calm * ky);
  p.rel('shoulderL', 0, 0, -3); p.rel('shoulderR', 0, 0, 3);
  const k = Math.max(ky, kz);
  for (const s of ['L', 'R']) {
    const sg = SIDE[s], idleUp = V(0.17, -0.98, 0.05), idleFore = armFlex(idleUp, 13, V(0, 0.2, 1));
    arm(p, s, lerpDir(idleUp, SIT.upper, k), lerpDir(idleFore, SIT.fore, k));
    hand(p, s, 'relaxed');
    legIK(p, s, c.A[s].clone().add(V(sg * 0.012 * ky, 0, 0)), V(0.12 * sg, 0.25, 1), 0);
    p.abs('foot' + s, 0, 4 * sg, 0);
  }
}
Object.assign(DEFS, {
  sit: { duration: 5, loop: true, sample: (p, t, ph, c) => sitPose(p, c, 1, 1, 0, ph, c.params.life ? 0 : 1), meta: { seatHeight: 0.43, note: 'hips are 0.345 m lower and 0.31 m further back than standing: place her root so the hips land on the seat' } },
  sit_down: { duration: 1.7, loop: false, sample(p, t, ph, c) {
    const ky = seg(t, 0.2, 1.5), kz = seg(t, 0.1, 1.35);
    sitPose(p, c, ky, kz, 24 * Math.sin(Math.PI * seg(t, 0, 1.5)) * (1 - 0.25 * ky), 0, 0);
  } },
  stand_up: { duration: 1.6, loop: false, sample(p, t, ph, c) {
    const ky = 1 - seg(t, 0.45, 1.4), kz = 1 - seg(t, 0.1, 0.9);
    sitPose(p, c, ky, kz, 30 * Math.sin(Math.PI * seg(t, 0.05, 1.2)), 0, 0);
  } }
});

// ---------- perching: sitting on a ledge such as the top corner of a card (the legs hang over the edge, they do not reach a floor) ----------
// The same body as sit (hips 0.345 m lower and 0.31 m back), but the shins hang straight down from the knees and swing a little, the feet relax,
// and the hands rest on the ledge beside her. Placing her: the hips land on the ledge, see perchGeometry().
const PERCH = { upper: V(0.16, -0.96, 0.02), fore: V(0.10, -0.74, 0.30) };
function perchPose(p, c, ph, calm = 1) {
  sitPose(p, c, 1, 1, 5, ph, calm);
  const hd = TAU * ph;
  for (const s of ['L', 'R']) {
    const sg = SIDE[s], th = p.rig.bones['thigh' + s], kn = p.rig.bones['shin' + s], an = p.rig.bones['foot' + s];
    const L1 = th.restPos.distanceTo(kn.restPos), L2 = kn.restPos.distanceTo(an.restPos);
    const hip = p.pos('thigh' + s).clone();
    const swing = 0.045 * Math.sin(hd + (s === 'L' ? 0 : 2.4)) + 0.012 * Math.sin(2 * hd + 1);           // the shins sway like a pendulum, out of step
    const knee = hip.clone().add(V(0.012 * sg, -0.05, L1 * 0.99));
    const dz = -0.035 + swing;
    const ankle = knee.clone().add(V(0.008 * sg, -Math.sqrt(Math.max(0.01, L2 * L2 - dz * dz)) * 0.985, dz));
    legIK(p, s, ankle, V(0.1 * sg, 0.3, 1), 0);
    p.abs('foot' + s, 24 + 6 * Math.sin(hd + (s === 'L' ? 0.8 : 3.2)), 5 * sg, 0);                      // toes relaxed, pointing down
    const k = 1;
    arm(p, s, lerpDir(V(0.17, -0.98, 0.05), PERCH.upper, k), lerpDir(armFlex(V(0.17, -0.98, 0.05), 13, V(0, 0.2, 1)), PERCH.fore, k));
    hand(p, s, 'relaxed');
  }
  p.rel('head', 3, 0, 0); p.rel('neck', 2, 0, 0);
}
DEFS.perch = { duration: 5, loop: true, sample: (p, t, ph, c) => perchPose(p, c, ph, c.params.life ? 0 : 1), meta: { note: 'sitting on a ledge with the legs hanging; see perchGeometry() for where the hips and feet end up' } };
// Where the body ends up in the perch pose, in model space with her standing origin at (0,0,0): lets the page put the ledge under her.
export function perchGeometry(rig) {
  const p = new Pose(rig), c = makeContext(rig, { life: true });
  DEFS.perch.sample(p, 0, 0, c); p.resolve();
  const at = k => p.pos(k).clone();
  const lowest = ['L', 'R'].map(s => at('toe' + s).y).reduce((a, b) => Math.min(a, b));
  return { hips: at('hips'), knee: at('shinL'), ankle: at('footL'), toe: at('toeL'), head: at('head'), lowest };
}

// ---------- more ways to sit on a surface ----------
// perch is the legs-hanging pose (turn her to the front and it is a front dangle, turn her to the side and it is the corner pose). These sit on the surface itself:
// cross-legged and legs stretched out in front. They only need room above the surface, nothing below it, which is what a phone has.
// All of them share the chair body (hips 0.345 m lower, 0.31 m back); where the surface is in each one is in seatGeometry().
const hipJoint = (p, s) => p.pos('thigh' + s).clone();
const REST_UP = V(0.17, -0.98, 0.05);
function sitArms(p, fn) {
  for (const s of ['L', 'R']) { const [upper, fore] = fn(s, SIDE[s]); arm(p, s, upper, fore); hand(p, s, 'relaxed'); }
}
function crossPose(p, c, ph, calm = 1) {
  sitPose(p, c, 1, 1, 4, ph, calm);
  const hd = TAU * ph;
  for (const s of ['L', 'R']) {
    const sg = SIDE[s], top = s === 'L' ? 1 : 0, H = hipJoint(p, s);
    legIK(p, s, H.clone().add(V(-sg * 0.13, -0.02 + 0.035 * top, 0.27 - 0.08 * top)), V(sg, 0.18, 0.15), 0);   // each shin crosses under the other knee
    p.abs('foot' + s, 4, -sg * 62, -sg * 8);
  }
  sitArms(p, (s, sg) => [V(0.24, -0.9, 0.3), V(0.28, -0.55, 0.78)]);                                       // hands rest on the knees
  p.rel('head', 3 + 1.2 * Math.sin(hd + 0.7) * calm, 0, 1.5);
}
function stretchPose(p, c, ph, calm = 1) {
  sitPose(p, c, 1, 1, -9, ph, calm);
  const hd = TAU * ph;
  for (const s of ['L', 'R']) {
    const sg = SIDE[s], H = hipJoint(p, s), front = s === 'L' ? 0 : 0.04;
    legIK(p, s, H.clone().add(V(-sg * 0.012, -0.036 + front, 0.65 - 0.025 * (front ? 0 : 1))), V(0, 1, 0.1), 0);   // legs out along the surface, ankles together, the knees only just bent
    p.abs('foot' + s, -22 + 4 * Math.sin(hd + (s === 'L' ? 0 : 1.7)) * calm, sg * 14, 0);
  }
  sitArms(p, (s, sg) => [V(0.22, -0.88, -0.42), V(0.28, -0.92, -0.2)]);                                      // leaning back on her hands
  p.rel('head', 2, 0, 0);
}
Object.assign(DEFS, {
  cross: { duration: 5, loop: true, sample: (p, t, ph, c) => crossPose(p, c, ph, c.params.life ? 0 : 1), meta: { note: 'cross-legged on a surface, facing front' } },
  stretch: { duration: 5, loop: true, sample: (p, t, ph, c) => stretchPose(p, c, ph, c.params.life ? 0 : 1), meta: { note: 'legs out in front, leaning back on her hands; turn her to the side to lay the legs along a surface' } }
});
export const SEATED = ['sit', 'perch', 'cross', 'stretch'];
// Where a seated pose puts the body, in model space with her standing origin at (0,0,0): the middle of the hips, how far below the hip joints the surface is,
// the head and the extreme points of the body (hands, knees, feet), so the page can put the surface under her and know how much room she takes.
const SEAT_SINK = { perch: 0.01, cross: 0.08, stretch: 0.08 };
export function seatGeometry(rig, name) {
  const p = new Pose(rig), c = makeContext(rig, { life: true });
  DEFS[name].sample(p, 0, 0, c); p.resolve();
  const at = k => p.pos(k).clone();
  const hip = at('thighL').add(at('thighR')).multiplyScalar(0.5);
  const keys = ['head', 'elbowL', 'elbowR', 'wristL', 'wristR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR', 'hips', 'chest'];
  return { hip, sink: SEAT_SINK[name] ?? 0.01, pts: keys.map(k => ({ k, ...at(k) })), head: at('head') };
}

// ---------- dance: 2 s loop, 4 beats (120 bpm) ----------
const DANCE_ARM = [   // [time, upper xyz, fore xyz] for the left arm; the right arm runs half a cycle later
  [0.00, 0.50, -0.75, 0.40, 0.35, -0.10, 0.93], [0.25, 0.62, 0.55, 0.30, 0.30, 0.92, 0.20], [0.50, 0.50, -0.75, 0.40, 0.35, -0.10, 0.93],
  [0.75, 0.25, -0.35, 0.90, -0.40, 0.10, 0.90], [1.00, 0.50, -0.75, 0.40, 0.35, -0.10, 0.93]
];
DEFS.dance = {
  duration: 2, loop: true,
  sample(p, t, ph, c) {
    const beat = TAU * 4 * ph, side = Math.sin(TAU * 2 * ph), down = 0.5 + 0.5 * Math.cos(beat);
    p.root(0.04 * side, -0.03 - 0.032 * down, 0);
    p.rel('hips', 0, 7 * side, 6 * side);
    p.rel('spine', 1 + 1.5 * down, -4 * side, -3.5 * side);
    p.rel('chest', 1 + 1.5 * down, -4 * side, -2 * side);
    p.rel('upperChest', 1 + 1 * down, -3 * side, 0);
    p.rel('neck', 1 + 2 * down, 4 * side, 3 * side);
    p.rel('head', 2 + 3 * down, 5 * side, 5 * Math.sin(beat / 2 + 1));
    p.rel('shoulderL', 0, 0, -3); p.rel('shoulderR', 0, 0, 3);
    for (const s of ['L', 'R']) {
      const sg = SIDE[s], a = keys(DANCE_ARM, (ph + (s === 'L' ? 0 : 0.5)) % 1);
      arm(p, s, V(a[0], a[1], a[2]).normalize(), V(a[3], a[4], a[5]).normalize());
      hand(p, s, blendHand('relaxed', 'open', clamp01((a[1] + 0.2) * 1.6)));
      const free = 0.05 * sm((-sg * side - 0.2) / 0.6);                 // the unloaded foot lifts on each weight shift
      legIK(p, s, c.A[s].clone().add(V(sg * 0.035, free, free * 0.8)), V(0.1 * sg, 0.15, 1), 0);
      p.abs('foot' + s, free * -260, 5 * sg, 0); p.rel('toe' + s, free * 160, 0, 0);
    }
  }
};

// ---------- gestures: they drive only the channels they need, on top of whatever she is doing ----------
const IDLE_UP = V(0.17, -0.98, 0.05), IDLE_FORE = armFlex(IDLE_UP, 13, V(0, 0.2, 1));
const idleArm = (p, s, up, fore, w) => arm(p, s, lerpDir(IDLE_UP, up, w), lerpDir(IDLE_FORE, fore, w));
DEFS.wave = {
  duration: 2.8, loop: false, drives: ['armR', 'head', 'torso'],
  meta: { suggestedExpression: 'Happy', hand: 'right' },
  sample(p, t, ph, c) {
    const up = seg(t, 0, 0.55) * (1 - seg(t, 2.25, 2.8)), osc = Math.sin(TAU * 2.1 * (t - 0.45)) * seg(t, 0.45, 0.8) * (1 - seg(t, 2.0, 2.3));
    idleArm(p, 'R', V(0.66, 0.42, 0.28), V(0.2 + 0.42 * osc, 0.9, 0.16).normalize(), up);
    p.aim('elbowR', V(0.2 + 0.42 * osc, 0.9, 0.16).multiplyScalar(1).normalize().multiply(V(-1, 1, 1)), -70 * up, 'upperChest');
    p.aim('armR', lerpDir(IDLE_UP.clone().multiply(V(-1, 1, 1)), V(0.66, 0.42, 0.28).multiply(V(-1, 1, 1)), up), 0, 'upperChest');
    hand(p, 'R', blendHand('relaxed', 'open', up));
    p.rel('shoulderR', 0, 0, 3 + 6 * up);
    p.rel('upperChest', 0.5, -4 * up, -2 * up); p.rel('chest', 0.3, 0, 1.5 * up); p.rel('spine', 0.6, 0, 0);
    p.rel('neck', 1, -3 * up, -4 * up); p.rel('head', 1.5 + 2 * osc * up, -5 * up, -6 * up + 2 * osc);
  }
};
DEFS.fistbump = {
  duration: 2.3, loop: false, drives: ['armR', 'head', 'torso'],
  meta: { suggestedExpression: 'Smug', hand: 'right', contactAt: 0.95, note: 'the fist reaches furthest forward at meta.contactAt seconds' },
  sample(p, t, ph, c) {
    const ready = seg(t, 0, 0.5) * (1 - seg(t, 1.6, 2.3)), ext = seg(t, 0.62, 0.92) * (1 - seg(t, 1.0, 1.25)) + 0.25 * seg(t, 1.0, 1.25) * (1 - seg(t, 1.45, 1.75));
    const up = lerpDir(lerpDir(IDLE_UP, V(0.15, -0.78, 0.55), ready), V(0.16, -0.12, 0.98), ext);
    const fore = lerpDir(lerpDir(IDLE_FORE, V(-0.02, 0.22, 0.97), ready), V(0.10, 0.04, 1.0), ext);
    arm(p, 'R', up, fore, 0);
    hand(p, 'R', blendHand('relaxed', 'fist', seg(t, 0.2, 0.55) * (1 - seg(t, 1.5, 1.9))));
    const lean = 5 * ext + 2 * ready;
    p.rel('spine', 0.6 + lean * 0.4, -3 * ready, 0); p.rel('chest', 0.3 + lean * 0.35, -3 * ready, 0); p.rel('upperChest', 0.5 + lean * 0.3, -4 * ready, 0);
    p.rel('neck', 1 + 2 * ext, -3 * ready, 0); p.rel('head', 1.5 + 4 * ext, -4 * ready, 0);
    p.rel('shoulderR', 0, 0, 3 - 3 * ready);
  }
};
DEFS.point = {
  duration: 2.4, loop: false, drives: ['armL', 'armR', 'head', 'torso'],
  meta: { suggestedExpression: 'Smug', params: 'dir: {x,y,z} model-space direction to point along; x > 0 uses her left arm', note: 'she points along params.dir; turn the whole character to aim further' },
  sample(p, t, ph, c) {
    const d = c.params.dir ? V(c.params.dir.x, c.params.dir.y, c.params.dir.z).normalize() : V(0.74, 0.14, 0.65).normalize();
    const side = d.x >= 0 ? 'L' : 'R', other = side === 'L' ? 'R' : 'L', sg = SIDE[side];
    const up = seg(t, 0, 0.55) * (1 - seg(t, 1.85, 2.4)), jab = Math.sin(Math.PI * seg(t, 0.95, 1.2)) + Math.sin(Math.PI * seg(t, 1.45, 1.7));
    const aimL = V(Math.abs(d.x), d.y, d.z).normalize();
    const upper = lerpDir(IDLE_UP, aimL, up), fore = lerpDir(IDLE_FORE, armFlex(aimL, 8, V(0, 0.3, 1)), up);
    arm(p, side, upper, fore, 0);
    arm(p, other, IDLE_UP, IDLE_FORE);
    hand(p, side, blendHand('relaxed', 'point', up)); hand(p, other, 'relaxed');
    const yaw = Math.atan2(d.x, d.z) * 180 / Math.PI;
    p.rel('shoulder' + side, 0, 0, -3 + sg * 0 + 0 * up);
    p.rel('spine', 0.6, yaw * 0.12 * up, 0); p.rel('chest', 0.3 + 1.2 * jab, yaw * 0.12 * up, 0); p.rel('upperChest', 0.5, yaw * 0.1 * up, 0);
    p.rel('neck', 1, yaw * 0.3 * up, 0); p.rel('head', 1.5 - d.y * 15 * up + 1.5 * jab, yaw * 0.35 * up, 0);
  }
};
DEFS.lookAround = {
  duration: 5.2, loop: false, drives: ['head', 'torso'],
  meta: { suggestedExpression: 'Surprised', note: 'head scan left, right, then up' },
  sample(p, t, ph, c) {
    const [yaw, pitch] = keys([[0, 0, 0], [0.55, 34, -3], [1.45, 38, -4], [2.3, -34, 2], [3.2, -40, 2], [4.0, 4, 12], [4.7, 0, 10], [5.2, 0, 0]], t);
    p.rel('spine', 0.6, yaw * 0.08, 0); p.rel('chest', 0.3, yaw * 0.12, 0); p.rel('upperChest', 0.5, yaw * 0.16, -yaw * 0.04);
    p.rel('neck', 1 + pitch * 0.35, yaw * 0.32, -yaw * 0.04); p.rel('head', 1.5 + pitch * 0.65, yaw * 0.5, -yaw * 0.06);
  }
};

// ---------- skirt ----------
// The skirt is rigid, so a raised thigh would cut through it. Each chain root swings out towards its own direction as the thigh leaves the vertical in that direction.
export function drapeSkirt(p) {
  const rig = p.rig, tmp = V(0, 0, 0);
  const thigh = ['L', 'R'].map(s => { const b = rig.bones['thigh' + s]; return b.restDir.clone().applyQuaternion(p.worldQ('thigh' + s)); });
  for (let k = 1; k <= 12; k++) {
    const key = 'skirt' + k, b = rig.bones[key];
    if (!b) continue;
    const n = V(Math.sin(b.azimuth), 0, Math.cos(b.azimuth));
    let best = 0;
    for (const t of thigh) best = Math.max(best, Math.asin(Math.max(-1, Math.min(1, t.dot(n)))) * 180 / Math.PI); // how far the thigh reaches out along this chain's direction
    const alpha = Math.min(80, Math.max(0, (best - 9) * 1.05));
    if (alpha <= 0) continue;
    const axis = tmp.set(-Math.cos(b.azimuth), 0, Math.sin(b.azimuth));
    p.relQ(key, new THREE.Quaternion().setFromAxisAngle(axis, rad(alpha)));
  }
}

// ---------- baking ----------
export function makeContext(rig, params) {
  const ball = rig.bones.toeL.restPos.clone().sub(rig.bones.footL.restPos); // ankle -> ball of the foot, for rolling the foot
  return { rig, A: { L: restAnkle(rig, 'L'), R: restAnkle(rig, 'R') }, legLen: legLength(rig), ball: { vy: ball.y, vz: ball.z }, params: params || {}, miss: 0 };
}
export function bakeClip(rig, name, def, params) {
  const frames = Math.max(1, Math.round(def.duration * FPS)); // loops repeat their first frame as the last key, so the wrap is seamless
  const dur = frames / FPS;
  const ctx = makeContext(rig, params);
  const drives = new Set(def.drives || GROUPS);
  const keysByGroup = {}; for (const key of rig.trackKeys) { const g = groupOf(key); if (drives.has(g)) (keysByGroup[g] = keysByGroup[g] || []).push(key); }
  const times = [], data = {}, pos = [];
  const pose = new Pose(rig), q = new THREE.Quaternion(), prev = {};
  for (let k = 0; k <= frames; k++) {
    const t = k / FPS, ph = def.loop ? (k % frames) / frames : k / frames;
    pose.reset(); def.sample(pose, t, ph, ctx); if (drives.has('lower')) drapeSkirt(pose); pose.resolve();
    times.push(t);
    for (const g of Object.keys(keysByGroup)) for (const key of keysByGroup[g]) {
      pose.local(key, q);
      if (prev[key] && prev[key].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      (data[key] = data[key] || []).push(q.x, q.y, q.z, q.w);
      (prev[key] = prev[key] || new THREE.Quaternion()).copy(q);
    }
    if (drives.has('lower')) { const r = rig.bones.torso.restLocalPos; pos.push(r.x + pose.offset.x, r.y + pose.offset.y, r.z + pose.offset.z); }
  }
  const constant = (arr, n) => { for (let i = n; i < arr.length; i++) if (Math.abs(arr[i] - arr[i % n]) > 2e-5) return false; return true; };
  const track = (node, prop, arr, n) => {
    const Ctor = n === 4 ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack, id = `${node.uuid}.${prop}`;
    return constant(arr, n) ? new Ctor(id, [0, dur], arr.slice(0, n).concat(arr.slice(0, n))) : new Ctor(id, times, arr);
  };
  const clips = {};
  for (const g of Object.keys(keysByGroup)) {
    const tracks = keysByGroup[g].map(key => track(rig.bones[key].node, 'quaternion', data[key], 4));
    if (g === 'lower') tracks.push(track(rig.bones.torso.node, 'position', pos, 3));
    clips[g] = new THREE.AnimationClip(`${name}.${g}`, dur, tracks);
  }
  return { name, duration: dur, loop: !!def.loop, drives: [...Object.keys(keysByGroup)], clips, meta: def.meta || {}, miss: ctx.miss };
}
