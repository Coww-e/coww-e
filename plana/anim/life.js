// What makes Plana look alive between the authored clips: blinking, gaze, breathing, small head movements, occasional idle events
// and (through ./secondary.js) hair and skirt sway.
//
// It never replaces the clips. It runs after the mixer, adds small rotations on top of whatever pose the clips produced, writes the two eye bones
// (which no clip touches), and exposes one number, `blink`, for the viewer to mix into the face morph targets. Nothing here writes a morph target,
// so every expression keeps working exactly as before.
//
// Everything is random but never uniform: intervals are drawn from ranges, events never repeat back to back, and the amount of each layer
// depends on what she is doing (calm when idle or sitting, nearly nothing while running).
import * as THREE from 'three';
import { eulerQ } from './rig.js';
import { Secondary } from './secondary.js';

export const BLINK_MORPH = 'KK Eyes_default_cl';   // closes both eyes; graded, so 0..1 is a full blink
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const _a = new THREE.Quaternion(), _c = new THREE.Quaternion(), _v = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _hq = new THREE.Quaternion(), _dq = new THREE.Quaternion();

// how much of each layer applies in each state: breath, head (gaze following + idle head motion), eyes
const PROFILE = {
  idle: { breath: 1, head: 1, eyes: 1, events: true },
  sit: { breath: 1, head: 1, eyes: 1, events: true },
  perch: { breath: 1, head: 1, eyes: 1, events: true },
  cross: { breath: 1, head: 1, eyes: 1, events: true },
  stretch: { breath: 1, head: 1, eyes: 1, events: true },
  sit_down: { breath: 0.4, head: 0.3, eyes: 1 },
  stand_up: { breath: 0.4, head: 0.3, eyes: 1 },
  walk: { breath: 0.55, head: 0.55, eyes: 1 },
  run: { breath: 0.4, head: 0.3, eyes: 1 },
  dance: { breath: 0.5, head: 0.35, eyes: 1 }
};

// small seeded generator so a test can replay a session
class Rand {
  constructor(seed) { this.s = (seed >>> 0) || 1; }
  next() { let t = (this.s += 0x6D2B79F5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a, b) { return a + (b - a) * this.next(); }
  chance(p) { return this.next() < p; }
  pick(list) { return list[Math.floor(this.next() * list.length) % list.length]; }
}
// critically damped spring: reaches the target without overshoot, stable for any frame time
function damp(s, target, omega, dt) {
  const x = s.x - target, e = Math.exp(-omega * dt), t = (s.v + omega * x) * dt;
  s.x = target + (x + t) * e; s.v = (s.v - omega * t) * e;
}

export class PlanaLife {
  // options: { reducedMotion, seed }
  constructor(animator, options = {}) {
    this.animator = animator;
    this.rig = animator.rig;
    this.rand = new Rand(options.seed !== undefined ? options.seed : (Math.random() * 4294967296) >>> 0);
    this.want = !options.reducedMotion;         // switched on or off (reduced motion: no autonomous behaviour at all)
    this.enabled = this.want;                    // the layer is still running (it keeps running while it fades out)
    this.mix = this.want ? 1 : 0;                // how much of it shows, 0..1, so switching it on or off never snaps the head
    this.time = 0;
    // inputs from the page
    this.camera = new THREE.Vector3(0, 1.3, 3);  // world position of the visitor's eyes (the page updates it)
    this.hasCamera = false;
    this.eyeContact = 1;                         // 0..1 how strongly she looks at the camera
    this.expressionClosure = 0;                  // 0..1 how closed the current expression already holds the eyes
    this.attention = null;                       // { point, until } a place to look at for a moment
    // outputs
    this.blink = 0;                              // 0..1, the viewer mixes it into BLINK_MORPH
    this.sway = { yaw: 0, pitch: 0 };            // current head additive angles (degrees), for tests

    const rig = this.rig, root = animator.root;
    this.written = new Map();
    this.rest = new Map();                       // inverse rest rotation per bone key
    for (const key of ['spine', 'chest', 'upperChest', 'shoulderL', 'shoulderR', 'neck', 'head']) this.rest.set(key, rig.bones[key].restQ.clone().invert());
    // eyes: the two iris meshes are skinned 100% to these bones and nothing else moves them
    root.updateMatrixWorld(true);
    this.eyes = ['Left_Eye', 'Right_Eye'].map(name => {
      const node = root.getObjectByName(name);
      if (!node) return null;
      const R = node.getWorldQuaternion(new THREE.Quaternion());
      return { node, restLocal: node.quaternion.clone(), R, Rinv: R.clone().invert(), pos: node.getWorldPosition(new THREE.Vector3()) };
    }).filter(Boolean);
    const head = rig.bones.head;
    this.headRestInv = head.restQ.clone().invert();
    this.eyeOffset = new THREE.Vector3();
    if (this.eyes.length) { for (const e of this.eyes) this.eyeOffset.add(e.pos); this.eyeOffset.divideScalar(this.eyes.length).sub(head.restPos); }
    else this.eyeOffset.set(0, 0.07, 0.07);

    // blink
    this.blinkT = -1; this.blinkAmp = 1; this.nextBlink = this.rand.range(1.2, 3); this.blinkDouble = false;
    // gaze
    this.headSpring = { yaw: { x: 0, v: 0 }, pitch: { x: 0, v: 0 }, roll: { x: 0, v: 0 } };
    this.eyeSpring = { yaw: { x: 0, v: 0 }, pitch: { x: 0, v: 0 } };
    this.sacc = { yaw: 0, pitch: 0, next: this.rand.range(0.6, 1.8) };
    this.avert = { yaw: 0, pitch: 0, until: 0, next: this.rand.range(4, 8) };
    this.dir = null;                              // { yaw, pitch } look in a direction instead of at a point (scan events)
    this.lastNeed = { yaw: 0, pitch: 0 };
    this.noise = ['pitch', 'yaw', 'roll'].map((_, i) => ({ f1: this.rand.range(0.07, 0.16), f2: this.rand.range(0.19, 0.37), p1: this.rand.range(0, 6.28), p2: this.rand.range(0, 6.28), amp: [0.9, 1.3, 0.7][i] }));
    // breathing
    this.breath = { phase: this.rand.range(0, 6.28), sigh: false, sighLeft: 0 };
    // idle events
    this.ev = { type: null, t: 0, len: 0, hold: 0, sign: 1, next: this.rand.range(5, 10), last: null, shrug: 0, roll: 0, yaw: 0, pitch: 0, seq: null, seqI: 0, seqT: 0 };

    this.secondary = new Secondary(rig, root);
    if (options.secondary === false) this.secondary.setQuality(0);
    if (options.reducedMotion) this.secondary.setQuality(0);
  }

  // ----- inputs -----
  setCamera(position) { this.camera.copy(position); this.hasCamera = true; }
  // look at a world point for a few seconds (a pointer, a button), then drift back to the camera
  lookAt(point, seconds = 1.5) {
    if (!this.want) return;
    if (!this.attention) { this.attention = { point: new THREE.Vector3(), until: 0 }; this._requestBlink(this.rand.range(0.05, 0.15), 0.4); }
    this.attention.point.copy(point); this.attention.until = this.time + seconds;
  }
  clearAttention() { this.attention = null; }
  setQuality(level) { this.secondary.setQuality(level); }
  // Switch the behaviour layer on or off. Off fades the added motion out over half a second, then hands the eyes, blink and head back exactly where the clips leave them.
  setEnabled(on) {
    this.want = !!on;
    if (on) this.enabled = true;
  }
  _shutdown() {
    this.enabled = false; this.mix = 0;
    this.blink = 0; this.blinkT = -1; this.attention = null; this.dir = null; this.ev.type = null; this.ev.roll = this.ev.yaw = this.ev.pitch = this.ev.shrug = 0;
    for (const s of [...Object.values(this.headSpring), ...Object.values(this.eyeSpring)]) { s.x = 0; s.v = 0; }
    for (const e of this.eyes) e.node.quaternion.copy(e.restLocal);
    for (const [key, st] of this.written) if (st.fresh && this.rig.bones[key].node.quaternion.equals(st.out)) this.rig.bones[key].node.quaternion.copy(st.base);
    if (this.posState && this.posState.fresh) this.rig.bones.torso.node.position.y = this.posState.base;
    for (const st of this.written.values()) st.fresh = false;
    if (this.posState) this.posState.fresh = false;
  }
  _requestBlink(delay, chance = 1) { if (this.rand.chance(chance) && this.blinkT < 0) this.nextBlink = Math.min(this.nextBlink, this.time + delay); }

  // ----- per frame, after the mixer -----
  pose(dt) {
    if (!this.enabled) { this.blink = 0; return; }
    dt = Math.min(0.1, dt); this.time += dt;
    this.mix = clamp(this.mix + clamp((this.want ? 1 : 0) - this.mix, -dt / 0.5, dt / 0.5), 0, 1);
    if (!this.want && this.mix <= 0) { this._shutdown(); return; }
    const a = this.animator;
    const prof = PROFILE[a.current] || PROFILE.idle;
    const gh = 1 - smooth(a.channels.head.g);                 // a gesture that drives the head owns it
    const gt = 1 - 0.65 * smooth(a.channels.torso.g);
    const calm = this.want && !!prof.events && !a.gesture && !this.attention;
    this._events(dt, calm);
    this._blinkStep(dt);
    // breathing ------------------------------------------------------------------------------------------
    const br = this.breath, t = this.time;
    const period = 4.5 * (1 + 0.1 * Math.sin(t * 0.11) + 0.06 * Math.sin(t * 0.27 + 1.3)) * (br.sigh ? 1.45 : 1);
    const before = br.phase;
    br.phase += dt * 2 * Math.PI / period;
    if (br.sigh && Math.floor(br.phase / (2 * Math.PI)) > Math.floor(before / (2 * Math.PI))) br.sigh = false;
    const w = 0.5 - 0.5 * Math.cos(br.phase + 0.35 * Math.sin(br.phase));   // inhale a bit quicker than the exhale
    const depth = (0.85 + 0.2 * Math.sin(t * 0.09 + 2) + (br.sigh ? 0.75 : 0)) * prof.breath * gt;
    const b = (w - 0.5) * 2 * depth;
    this._add('spine', -0.3 * b, 0, 0); this._add('chest', -0.5 * b, 0, 0); this._add('upperChest', -0.7 * b, 0, 0);
    const shrug = this.ev.shrug;
    this._add('shoulderL', 0, 0, 0.8 * b + shrug); this._add('shoulderR', 0, 0, -0.8 * b - shrug);
    this._addY(this.rig.bones.torso.node, 0.0018 * b);
    // head: gaze following + slow wandering + idle events ------------------------------------------------------
    this._gaze(dt, prof, gh);
  }

  // Add a small rotation (degrees, model axes) on top of what the clips put on this bone.
  // three.js only rewrites a bone when its animated value changed since the last frame, so a bone that is still keeps our previous result:
  // we remember the clip's value ("base") and the value we wrote ("out"); if the bone still holds our output, the clip did not touch it.
  _add(key, pitch, yaw, roll) {
    const bone = this.rig.bones[key], q = bone.node.quaternion;
    let st = this.written.get(key);
    if (!st) this.written.set(key, st = { base: q.clone(), out: q.clone(), fresh: false });
    if (!st.fresh || !q.equals(st.out)) st.base.copy(q);             // the clip wrote a new value (or this is the first frame)
    st.fresh = true;
    const m = this.mix;
    eulerQ(pitch * m, yaw * m, roll * m, _a);
    _c.copy(this.rest.get(key)).multiply(_a).multiply(bone.restQ);    // rest^-1 * delta * rest: the delta in model axes, whatever the bone's own axes are
    q.copy(st.base).multiply(_c); st.out.copy(q);
  }
  _addY(node, dy) {                                                  // the same for the torso height
    const st = this.posState || (this.posState = { base: 0, out: 0, fresh: false });
    if (!st.fresh || node.position.y !== st.out) st.base = node.position.y;
    st.fresh = true; node.position.y = st.base + dy * this.mix; st.out = node.position.y;
  }

  // ----- blinking -----
  _blinkStep(dt) {
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const u = this.blinkT;
      // close fast, hold a moment, open slower
      const v = u < 0.09 ? smooth(u / 0.09) : u < 0.125 ? 1 : 1 - smooth((u - 0.125) / 0.17);
      this.blink = u > 0.295 ? 0 : v * this.blinkAmp;
      if (u > 0.295) {
        this.blinkT = -1;
        if (!this.blinkDouble && this.rand.chance(0.1)) { this.blinkDouble = true; this.nextBlink = this.time + this.rand.range(0.14, 0.26); }
        else { this.blinkDouble = false; this.nextBlink = this.time + this.rand.range(2.8, 7); }
      }
    } else {
      this.blink = 0;
      if (this.want && this.time >= this.nextBlink) {
        this.blinkT = 0; this.blinkAmp = (this.rand.chance(0.12) ? 0.7 : 1) * (1 - this.expressionClosure);
      }
    }
  }

  // ----- idle events: now and then something small happens, never the same thing twice in a row -----
  _events(dt, calm) {
    const ev = this.ev;
    if (ev.type) {
      ev.t += dt;
      const e = ev.type, u = ev.t;
      const env = u < ev.attack ? smooth(u / ev.attack) : u < ev.attack + ev.hold ? 1 : 1 - smooth((u - ev.attack - ev.hold) / ev.release);
      if (e === 'tilt') { ev.roll = ev.sign * ev.amp * env; ev.yaw = ev.sign * 1.5 * env; ev.pitch = 0; }
      else if (e === 'nod') { ev.pitch = ev.amp * Math.sin(Math.PI * clamp(u / ev.len, 0, 1)); ev.roll = 0; ev.yaw = 0; }
      else if (e === 'shrug') ev.shrug = ev.amp * env;
      else if (e === 'scan') this._scanStep(dt);
      if (u >= ev.len) { ev.type = null; ev.roll = ev.yaw = ev.pitch = ev.shrug = 0; this.dir = null; ev.next = this.time + this.rand.range(8, 18); }
    } else if (calm && this.time >= ev.next) {
      const options = ['tilt', 'tilt', 'nod', 'shrug', 'sigh', 'scan'].filter(x => x !== ev.last);
      let pick = this.rand.pick(options);
      if (pick === 'scan' && this.rand.chance(0.5)) pick = 'tilt';       // looking around is the biggest thing she does: keep it rare
      ev.last = pick; ev.t = 0; ev.sign = this.rand.chance(0.5) ? 1 : -1;
      if (pick === 'tilt') Object.assign(ev, { type: 'tilt', attack: 0.9, hold: this.rand.range(1.2, 3), release: 1.1, amp: this.rand.range(3, 5.5) });
      else if (pick === 'nod') Object.assign(ev, { type: 'nod', attack: 0.4, hold: 0, release: 0.4, amp: this.rand.range(3, 4.5) });
      else if (pick === 'shrug') Object.assign(ev, { type: 'shrug', attack: 0.5, hold: 0.4, release: 1, amp: this.rand.range(1.4, 2.4) });
      else if (pick === 'sigh') { this.breath.sigh = true; ev.next = this.time + this.rand.range(8, 16); ev.type = null; return; }
      else {
        // look around: left, right, back to the front, taking the head with her
        const s = ev.sign;
        ev.type = 'scan'; ev.attack = 0; ev.hold = 0; ev.release = 0;
        ev.seq = [{ yaw: 22 * s, pitch: -2, hold: this.rand.range(0.9, 1.6) }, { yaw: -18 * s, pitch: 1, hold: this.rand.range(0.8, 1.4) }, { yaw: 0, pitch: 0, hold: 0.3 }];
        ev.seqI = 0; ev.seqT = 0; ev.len = ev.seq.reduce((m, st) => m + st.hold, 0) + 1.2;
        this.dir = { yaw: ev.seq[0].yaw, pitch: ev.seq[0].pitch };
        this._requestBlink(0.1, 0.8);
      }
      ev.roll = ev.yaw = ev.pitch = ev.shrug = 0;
    }
  }
  _scanStep(dt) {
    const ev = this.ev;
    ev.seqT += dt;
    const step = ev.seq[ev.seqI];
    if (step && ev.seqT >= step.hold + 0.45 && ev.seqI < ev.seq.length - 1) {
      ev.seqI++; ev.seqT = 0; const n = ev.seq[ev.seqI];
      this.dir = { yaw: n.yaw, pitch: n.pitch }; this._requestBlink(0.08, 0.5);
    }
  }

  // ----- gaze: eyes lead, the head follows, the neck and chest are barely involved -----
  _gaze(dt, prof, gh) {
    const rig = this.rig, head = rig.bones.head;
    // where is the head now (after the clips), and where are the eyes
    head.node.updateWorldMatrix(true, false);
    head.node.matrixWorld.decompose(_p, _hq, _s);
    _dq.copy(_hq).multiply(this.headRestInv);                     // rest axes -> current head
    const eyeMid = _v.copy(this.eyeOffset).applyQuaternion(_dq).add(_p);
    // what she is looking at: a glance target, else a direction (scan), else the visitor
    let yaw = 0, pitch = 0, weight = 1;
    if (this.attention && this.time > this.attention.until) this.attention = null;
    const target = this.attention ? this.attention.point : this.hasCamera ? this.camera : null;
    if (this.dir) { yaw = this.dir.yaw; pitch = this.dir.pitch; }
    else if (target) {
      _a.copy(_dq).invert();
      const d = _s.copy(target).sub(eyeMid).applyQuaternion(_a);
      yaw = Math.atan2(d.x, d.z) * R2D; pitch = Math.atan2(-d.y, Math.hypot(d.x, d.z)) * R2D;
      weight = 1 - smooth((Math.abs(yaw) - 70) / 30);              // behind her: she simply looks ahead
      weight *= this.attention ? 1 : this.eyeContact;
      yaw *= weight; pitch *= weight;
    }
    // looking away now and then, tiny fixations in between
    const av = this.avert, sc = this.sacc;
    if (!this.attention && !this.dir && !prof.noAvert) {
      if (this.time >= av.next && av.until < this.time) {
        const downward = this.rand.chance(0.7);
        av.yaw = this.rand.pick([-1, 1]) * this.rand.range(7, 14); av.pitch = downward ? this.rand.range(3, 7) : -this.rand.range(2, 4);
        av.until = this.time + this.rand.range(0.5, 1.4); av.next = av.until + this.rand.range(6, 14);
        this._requestBlink(0.06, 0.4);
      } else if (this.time > av.until) { av.yaw = 0; av.pitch = 0; }
    } else { av.yaw = 0; av.pitch = 0; }
    if (this.time >= sc.next) { sc.yaw = this.rand.range(-0.8, 0.8); sc.pitch = this.rand.range(-0.5, 0.5); sc.next = this.time + this.rand.range(0.7, 2.6); }
    const needYaw = yaw + av.yaw + sc.yaw, needPitch = pitch + av.pitch + sc.pitch;
    // a big jump of the target is usually accompanied by a blink
    if (Math.abs(needYaw - this.lastNeed.yaw) > 14 || Math.abs(needPitch - this.lastNeed.pitch) > 10) this._requestBlink(0.05, 0.5);
    this.lastNeed.yaw = needYaw; this.lastNeed.pitch = needPitch;

    // the head takes a share of the turn, the eyes the rest (up to what an iris can do without leaving the white)
    const hs = this.headSpring, hw = prof.head * gh;
    const part = (n, lim) => clamp(n * 0.35 + Math.sign(n) * Math.max(0, Math.abs(n) - 8) * 0.55, -lim, lim);
    const tyaw = part(needYaw, 36) * hw, tpitch = clamp(part(needPitch, 22), -14, 18) * hw;
    const ev = this.ev;
    damp(hs.yaw, tyaw + ev.yaw * hw, 5.0, dt);
    damp(hs.pitch, tpitch + ev.pitch * hw, 5.0, dt);
    // slow wandering so the head is never perfectly still
    const t = this.time, n = this.noise;
    const wander = i => n[i].amp * (0.6 * Math.sin(2 * Math.PI * n[i].f1 * t + n[i].p1) + 0.4 * Math.sin(2 * Math.PI * n[i].f2 * t + n[i].p2)) * hw;
    damp(hs.roll, ev.roll * hw, 5.0, dt);
    const yawTot = hs.yaw.x + wander(1), pitchTot = hs.pitch.x + wander(0), rollTot = hs.roll.x + wander(2);
    this.sway.yaw = yawTot; this.sway.pitch = pitchTot;
    this._add('neck', pitchTot * 0.4, yawTot * 0.4, rollTot * 0.3);
    this._add('head', pitchTot * 0.6, yawTot * 0.6, rollTot * 0.7);

    // eyes: what is left of the turn, quickly
    const es = this.eyeSpring;
    const ey = clamp((needYaw - (hs.yaw.x)) * 0.95, -6.4, 6.4) * prof.eyes * this.mix;
    const ep = clamp((needPitch - (hs.pitch.x)) * 0.95, -4.4, 4.8) * prof.eyes * this.mix;
    damp(es.yaw, ey, 38, dt); damp(es.pitch, ep, 38, dt);
    if (this.eyes.length) {
      eulerQ(es.pitch.x, es.yaw.x, 0, _a);
      for (const e of this.eyes) { _c.copy(e.Rinv).multiply(_a).multiply(e.R); e.node.quaternion.copy(e.restLocal).multiply(_c); }
    }
  }

  // hair and skirt, once the pose is final
  afterPose(dt) { if (this.enabled || this.secondary.quality) this.secondary.update(dt); }
}
