// One reusable animation controller for Plana: a base state machine (idle, walk, run, sit, dance) with smooth crossfades,
// plus one-shot gestures (wave, fistbump, point, lookAround) layered on top by body part, all on one AnimationMixer.
// It only writes bone rotations (and the torso position). Face morph targets are never touched, so the expression system keeps working.
import * as THREE from 'three';
import { Rig, GROUPS } from './rig.js';
import { DEFS, bakeClip, SEATED } from './clips.js';
import { PlanaLife } from './life.js';

const BASE = ['idle', 'walk', 'run', ...SEATED, 'dance'];
const seated = name => SEATED.includes(name);   // sit = on a chair; perch, cross, stretch = on a ledge or a surface
const LOCOMOTION = new Set(['walk', 'run']);
// which base states a gesture may play over
const GESTURE_OVER = { wave: ['idle', 'walk', ...SEATED], point: ['idle', 'sit', 'walk', 'perch', 'cross', 'stretch'], fistbump: ['idle', 'sit'], lookAround: ['idle', ...SEATED] };
export const GESTURES = Object.keys(GESTURE_OVER);
const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
// How far a hand or foot may travel during a crossfade (m/s, peak). A fade between two very different poses is stretched until it stays below this.
const MAX_REACH_SPEED = 1.9, MAX_FADE = 0.75, MAX_FADE_LEGS = 0.45;
// The bones whose rotation difference moves each part of the body, with the tip they carry
const CHAINS = {
  armL: { bones: ['shoulderL', 'armL', 'elbowL'], tip: 'wristL' }, armR: { bones: ['shoulderR', 'armR', 'elbowR'], tip: 'wristR' },
  lower: { bones: ['thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'], tip: null },   // each leg to its own toe
  torso: { bones: ['spine', 'chest', 'upperChest'], tip: 'head' }
};

export class PlanaAnimator {
  // options: { reducedMotion, onEvent(type, detail) }
  constructor(root, options = {}) {
    this.root = root;
    this.options = options;
    this.rig = new Rig(root);              // must be built while the model is still in its rest (T) pose
    if (this.rig.missing.length) console.warn('Plana rig: unexpected skeleton', this.rig.missing);
    this.mixer = new THREE.AnimationMixer(root);
    // the life layer (blinking, gaze, breathing, idle events, hair and skirt) sits on top of the clips; options.life === false builds the plain animator
    this.life = options.life === false ? null : new PlanaLife(this, options);
    this.sets = new Map();                 // baked clips by name (baked on first use, a few milliseconds each)
    this.lastFade = {};                    // fade length (s) chosen for each channel at the last transition, for tests
    this.channels = Object.fromEntries(GROUPS.map(g => [g, { cur: null, s0: 0, outs: [], fade: 1, fadeLen: 0.3, gesture: null, g: 0, gTarget: 0 }]));
    this.current = null;                   // base clip name now playing (may be a transition such as sit_down)
    this.target = 'idle';                  // where the state machine is heading
    this.queue = [];
    this.stepStart = 0;
    this.time = 0;
    this.paused = false;
    this.timeScale = 1;
    this.speed = 0;                        // requested ground speed for walk/run (m/s), 0 = clip's own speed
    this.gesture = null;
    this.fpsCap = 60;                      // the quality guard in the viewer lowers this on slow devices
    this.frozen = !!options.reducedMotion; // reduced motion: no autonomous idle loop
    this.emit = (type, detail) => { if (options.onEvent) options.onEvent(type, detail); };
  }

  // while the life layer is on, the idle and sit clips leave breathing and head wandering to it
  get baseParams() { return this.life && this.life.want ? { life: true } : undefined; }
  // switch the natural-behaviour layer; a calm idle or sit swaps to the matching clip variant with a slow blend
  setLife(on) {
    if (!this.life || this.life.want === !!on) return;
    this.life.setEnabled(on);
    if ((this.current === 'idle' || seated(this.current)) && !this.queue.length && !this.frozen) this._begin(this.current, 0.5);
  }

  ensure(name, params) {
    const key = params ? name + JSON.stringify(params) : name;
    let set = this.sets.get(key);
    if (!set) {
      const def = DEFS[name];
      if (!def) throw new Error('Unknown Plana clip: ' + name);
      set = bakeClip(this.rig, name, def, params);
      this.sets.set(key, set);
    }
    return set;
  }
  get info() { return Object.fromEntries(Object.entries(DEFS).map(([k, d]) => [k, { duration: d.duration, loop: !!d.loop, ...(d.meta || {}) }])); }

  // ---------- base states ----------
  start(name = 'idle') {
    this.target = name;
    this._begin(name, 0);
    this.apply(0);
  }
  // Ask for a base state. Impossible jumps are routed through the poses that make them look right (walk -> sit goes via idle and sit_down).
  go(name, fade = 0.3) {
    if (!BASE.includes(name)) throw new Error('Unknown base state: ' + name);
    if (name === this.target) return;
    this.target = name;
    // Route from the pose she will really be in: a sit_down or stand_up that is still playing ends in sit or idle.
    const end = this.current === 'sit_down' ? 'sit' : this.current === 'stand_up' ? 'idle' : this.current;
    const path = [];
    if (seated(name)) {
      if (seated(end)) path.push([name, 0.5, 0]);   // sit <-> perch: the feet lift off or touch down
      else { if (end !== 'idle') path.push(['idle', 0.3, 0.35]); path.push(['sit_down', 0.25, 0], [name, name === 'sit' ? 0.2 : 0.45, 0]); }
    } else if (seated(end)) path.push(['stand_up', end === 'sit' ? 0.25 : 0.45, 0], [name, name === 'idle' ? 0.2 : 0.3, 0]);
    else path.push([name, fade, 0]);
    this.queue = path;
    this._next();
  }
  _next() {
    const step = this.queue[0];
    if (!step) return;
    const busy = this.current && DEFS[this.current] && !DEFS[this.current].loop && !this._finished();
    if (busy) return;                      // let a one-shot transition (sit_down / stand_up) finish first
    if (this.current && this.time - this.stepStart < (this.queue._hold || 0)) return;
    this.queue.shift();
    this._begin(step[0], step[1]);
    this.queue._hold = step[2];            // how long this step is held before the next one may start
    this.emit('state', { state: step[0], target: this.target });
  }
  _finished() {
    const c = this.channels.lower.cur;
    return !c || c.time >= c.getClip().duration - 1 / 30 - 1e-3;
  }
  _begin(name, fade) {
    const set = this.ensure(name, this.baseParams);
    const def = DEFS[name];
    const phase = this.channels.lower.cur && LOCOMOTION.has(name) && LOCOMOTION.has(this.current) ? this.channels.lower.cur.time / this.channels.lower.cur.getClip().duration : 0;
    for (const g of GROUPS) {
      const ch = this.channels[g], clip = set.clips[g];
      if (!clip) continue;
      const action = this.mixer.clipAction(clip);
      // Where every running action stands in the blend right now. A new fade starts from these shares, so interrupting a fade never pops:
      // the old actions keep their current share and fade out together, the new one rises from whatever share it already had.
      const e = smooth(ch.fade), shares = [];
      if (ch.cur) shares.push([ch.cur, ch.s0 + (1 - ch.s0) * e]);
      for (const o of ch.outs) shares.push([o.a, o.w0 * (1 - e)]);
      let s0 = 0, carried = false;
      const outs = [];
      for (const [a, w] of shares) {
        if (a === action) { if (def.loop) { s0 = w; carried = true; } else a.stop(); }   // a looping clip that is still fading out simply fades back in
        else if (fade > 0 && w > 0.002) outs.push({ a, w0: w });
        else a.stop();
      }
      if (!carried) {
        action.reset();
        action.setLoop(def.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
        action.clampWhenFinished = true;
        action.time = phase * clip.duration;   // walk <-> run keep their step phase (both start on a left heel strike)
        action.paused = this.frozen && name === 'idle';
        action.play();
      }
      action.timeScale = this._scale(name);
      ch.cur = action; ch.s0 = s0; ch.outs = outs;
      ch.fade = fade > 0 ? 0 : 1;
      ch.fadeLen = fade > 0 ? Math.max(fade, this._fadeFor(g, clip, phase * clip.duration, fade, !!def.loop)) : 1;
      this.lastFade[g] = ch.fade < 1 ? ch.fadeLen : 0;
    }
    this.current = name;
    this.stepStart = this.time;
  }
  // Fade length that keeps the hands and feet from darting: the farther the new pose is from the one on screen, the longer the blend.
  // The distance is the sum over the chain of (rotation difference x length to the tip), which is never less than how far the tip really has to travel.
  _fadeFor(group, clip, time, base, loop) {
    const chain = CHAINS[group], rig = this.rig;
    if (!chain || !this.channels[group].cur) return 0;
    // the new clip keeps moving while it fades in, so look at where it is at the start, halfway and at the end of the normal fade
    const times = [0, 0.5, 1].map(k => { const t = time + k * base; return loop ? t % clip.duration : Math.min(t, clip.duration); });
    let worst = 0;
    const legs = group === 'lower';
    for (const side of legs ? ['L', 'R'] : [null]) {
      const bones = legs ? chain.bones.filter(k => k.endsWith(side)) : chain.bones;
      const tipPos = rig.bones[legs ? 'toe' + side : chain.tip].restPos;
      for (const at of times) {
        let sum = 0;
        for (const key of bones) {
          const b = rig.bones[key], track = clip.tracks.find(t => t.name === b.node.uuid + '.quaternion');
          if (!track) continue;
          const v = track.createInterpolant().evaluate(at), q = b.node.quaternion;
          const dot = Math.abs(q.x * v[0] + q.y * v[1] + q.z * v[2] + q.w * v[3]);
          sum += 2 * Math.acos(Math.min(1, dot)) * b.restPos.distanceTo(tipPos);
        }
        worst = Math.max(worst, sum);
      }
    }
    return Math.min(legs ? MAX_FADE_LEGS : MAX_FADE, 1.5 * worst / MAX_REACH_SPEED);
  }
  _scale(name) {
    if (!LOCOMOTION.has(name) || !this.speed) return this.timeScale;
    const v = DEFS[name].meta.speed;
    return this.timeScale * Math.min(1.5, Math.max(0.6, this.speed / v));
  }
  // Ground speed to match (m/s). Walk and run speed up or slow down their step rate so the planted foot keeps matching the ground.
  setSpeed(metresPerSecond) {
    this.speed = Math.max(0, metresPerSecond);
    if (LOCOMOTION.has(this.current)) for (const g of GROUPS) { const a = this.channels[g].cur; if (a) a.timeScale = this._scale(this.current); }
  }
  clipSpeed(name) { return DEFS[name] && DEFS[name].meta && DEFS[name].meta.speed || 0; }

  // ---------- gestures ----------
  // Returns false if the gesture does not fit what she is doing now (for example waving while running).
  play(name, params) {
    const allowed = GESTURE_OVER[name];
    if (!allowed) throw new Error('Unknown gesture: ' + name);
    if (!allowed.includes(this.current) || this.gesture) return false; // one gesture at a time
    const set = this.ensure(name, params), def = DEFS[name];
    for (const g of set.drives) {
      const ch = this.channels[g];
      const action = this.mixer.clipAction(set.clips[g]);
      action.reset(); action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; action.play();
      action.timeScale = this.timeScale;
      ch.gesture = action; ch.gTarget = 1; ch.gSpeed = 1 / 0.3; ch.g = 0;
    }
    this.gesture = { name, set, t: 0, fadeOut: 0.4 };
    this.emit('gesture', { name, phase: 'start', meta: def.meta || {} });
    return true;
  }
  _endGesture(len) {
    if (!this.gesture) return;
    for (const g of this.gesture.set.drives) { const ch = this.channels[g]; ch.gTarget = 0; ch.gSpeed = 1 / (len || 0.3); }
    this.gesture.ending = true;
  }
  cancelGesture() { this._endGesture(0.25); }

  // ---------- per frame ----------
  get active() { return !this.paused && (!this.frozen || !!this.gesture || (this.current !== 'idle') || this.queue.length > 0); }
  // calm states are drawn at 30 fps: they are slow and it halves the work on a phone
  get renderFps() { return Math.min(this.fpsCap, this.gesture || LOCOMOTION.has(this.current) || this.current === 'dance' ? 60 : 30); }
  canPlay(name) { return !!GESTURE_OVER[name] && !this.gesture && GESTURE_OVER[name].includes(this.current); }
  setPaused(value) { this.paused = value; }
  setTimeScale(value) { this.timeScale = value; for (const g of GROUPS) { const ch = this.channels[g]; if (ch.cur) ch.cur.timeScale = this._scale(this.current); for (const o of ch.outs) o.a.timeScale = value; if (ch.gesture) ch.gesture.timeScale = value; } }

  update(dt) {
    if (this.paused) return;
    this.time += dt * this.timeScale;
    this._next();
    // gesture timing
    const gs = this.gesture;
    if (gs) {
      gs.t += dt * this.timeScale;
      const dur = gs.set.duration;
      if (!gs.ending && gs.t >= dur - gs.fadeOut) this._endGesture(gs.fadeOut);
      const incompatible = !GESTURE_OVER[gs.name].includes(this.current);
      if (incompatible && !gs.ending) this._endGesture(0.2);
    }
    // channel weights: base crossfade, then the gesture layer takes its share
    let gestureAlive = false;
    for (const g of GROUPS) {
      const ch = this.channels[g];
      if (ch.fade < 1) ch.fade = Math.min(1, ch.fade + dt / ch.fadeLen);
      const s = smooth(ch.fade);
      if (ch.gesture) {
        const step = (ch.gSpeed || 3) * dt;
        ch.g = ch.g < ch.gTarget ? Math.min(ch.gTarget, ch.g + step) : Math.max(ch.gTarget, ch.g - step);
      }
      const gw = smooth(ch.g), keep = 1 - gw;
      if (ch.cur) { ch.cur.enabled = true; ch.cur.setEffectiveWeight((ch.s0 + (1 - ch.s0) * s) * keep); }
      for (const o of ch.outs) { o.a.enabled = true; o.a.setEffectiveWeight(o.w0 * (1 - s) * keep); }
      if (ch.fade >= 1 && ch.outs.length) { for (const o of ch.outs) o.a.stop(); ch.outs = []; }
      if (ch.gesture) {
        ch.gesture.setEffectiveWeight(gw);
        if (ch.gTarget === 0 && ch.g <= 0) { ch.gesture.stop(); ch.gesture = null; }
        else gestureAlive = true;
      }
    }
    if (gs && !gestureAlive) { this.gesture = null; this.emit('gesture', { name: gs.name, phase: 'end' }); }
    this.mixer.update(dt);
    if (this.life) this.life.pose(dt);      // small additive layers on top of the clips (breath, head, eyes)
    this.rig.copyConstraints();            // DEF-Hips ... DEF-Head follow the FK chain, as Blender's constraints did
    if (this.life) this.life.afterPose(dt); // hair and skirt follow the final pose
  }
  // Pose the character right now without advancing time (used for the first frame and for measuring).
  apply(dt = 0) { this.update(dt); }
  // Jump to an exact time in the current base clip (for tests and screenshots).
  seek(time) { for (const g of GROUPS) { const ch = this.channels[g]; if (ch.cur) ch.cur.time = time; } this.update(0); }
  dispose() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.root); }
}
