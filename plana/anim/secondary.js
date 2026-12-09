// Lightweight secondary motion for Plana's hair, ribbons and skirt. No physics engine, no colliders, no extra meshes.
//
// The GLB already has the bones for it (4 long back-hair chains of 9 bones, braid, side locks, fringe and ribbon bones, and the lower 3 bones of each of the
// 12 skirt chains), they were just never moved. Every simulated bone is one damped angular spring around its rest pose:
//   - the model's own rest shape is the equilibrium, so a still character looks exactly like the original model,
//   - what excites a spring is the acceleration of the point where its chain is attached (the head for hair, the hips for the skirt),
//     turned into a swing with  d x (-a)  (d = the way the chain hangs); each bone further down the chain sees that push a few milliseconds later,
//   - every bone has a hard angle limit, so nothing can fly off or poke through the body.
// About 90 bones, a few dozen multiplications each: it costs a small fraction of a millisecond per frame.
import * as THREE from 'three';

const D2R = Math.PI / 180;
const HISTORY = 8;                      // frames of attachment-point acceleration kept, to delay the push down a chain
// one row per kind of bone group: natural frequency (Hz), damping ratio, push gain, per-bone angle limit (deg)
const KINDS = {
  hair: { f: 1.9, zeta: 0.30, gain: 0.75, max: 5.0, lag: 0.022 },
  braid: { f: 2.6, zeta: 0.30, gain: 0.9, max: 6.0, lag: 0.02 },
  lock: { f: 3.0, zeta: 0.35, gain: 0.7, max: 5.0, lag: 0.02 },
  fringe: { f: 4.2, zeta: 0.5, gain: 0.5, max: 2.2, lag: 0 },
  ribbon: { f: 3.2, zeta: 0.22, gain: 1.3, max: 13.0, lag: 0 },
  skirt: { f: 3.4, zeta: 0.42, gain: 0.8, max: 3.2, lag: 0.018 }
};
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _c = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _dq = new THREE.Quaternion();

export class Secondary {
  // rig: the Rig (for the ORG-Head and Hips_fk bones); root: the model
  constructor(rig, root) {
    this.rig = rig;
    this.quality = 2;                   // 0 = off, 1 = half rate, 2 = every frame
    this.amount = 1;                    // overall strength, 0..1
    this.frame = 0;
    this.chains = [];
    this.bones = [];
    this.anchors = { head: this._anchor('head'), hips: this._anchor('hips') };
    this.asleep = true;
    const find = name => root.getObjectByName(name);
    root.updateMatrixWorld(true);

    const skirt = [];
    for (let k = 1; k <= 12; k++) {
      const label = String(k).padStart(3, '0');
      // chains 5..9 start at "-2" (their "-1" is a control bone), the others at "-1"; the first bone of each is driven by the clips, the rest are free
      const first = k >= 5 && k <= 9 ? 2 : 1;
      const names = [];
      for (let i = first + 1; i <= first + 3; i++) names.push(`DEF-Skirt${label}-${i}`);
      skirt.push(names);
    }
    const hairChain = (prefix, count) => Array.from({ length: count }, (_, i) => `${prefix}${String(i + 1).padStart(3, '0')}`);
    const defs = [
      ...skirt.map(n => ({ kind: 'skirt', anchor: 'hips', names: n })),
      ...['L_B_hair_01', 'L_B_hair_02', 'R_B_hair_01', 'R_B_hair_02'].map(p => ({ kind: 'hair', anchor: 'head', names: hairChain('DEF-' + p, 9) })),
      { kind: 'braid', anchor: 'head', names: hairChain('DEF-M_braid_hair_01', 2) },
      { kind: 'lock', anchor: 'head', names: hairChain('DEF-L_F_hair_02', 3) },
      { kind: 'lock', anchor: 'head', names: hairChain('DEF-R_F_hair_02', 2) },
      { kind: 'lock', anchor: 'head', names: hairChain('DEF-R_F_hair_03', 2) },
      ...['DEF-M_F_hair_01001', 'DEF-R_F_hair_01001', 'DEF-L_F_hair_01001', 'DEF-L_F_hair_03001'].map(n => ({ kind: 'fringe', anchor: 'head', names: [n] })),
      ...['DEF-R_ribbon1_01002', 'DEF-R_ribbon2_01002'].map(n => ({ kind: 'ribbon', anchor: 'head', names: [n] }))
    ];
    this.missing = [];
    for (const def of defs) {
      const nodes = def.names.map(find);
      if (nodes.some(n => !n)) { this.missing.push(...def.names.filter((n, i) => !nodes[i])); continue; }
      const kind = KINDS[def.kind], omega = 2 * Math.PI * kind.f;
      const first = nodes[0]; first.updateWorldMatrix(true, false);
      const rootPos = first.getWorldPosition(new THREE.Vector3());
      const anchor = this.anchors[def.anchor];
      const chain = { kind: def.kind, anchor, rootOffset: rootPos.clone().sub(anchor.restPos), pos: new THREE.Vector3(), vel: new THREE.Vector3(), acc: new THREE.Vector3(), hist: Array.from({ length: HISTORY }, () => new THREE.Vector3()), head: 0, bones: [] };
      nodes.forEach((node, i) => {
        node.updateWorldMatrix(true, false);
        const R = node.getWorldQuaternion(new THREE.Quaternion());
        const next = nodes[i + 1], pos = node.getWorldPosition(new THREE.Vector3());
        // the way this bone hangs: towards the next bone (last bone: the way the previous one pointed, or straight down)
        let d;
        if (next) d = next.getWorldPosition(new THREE.Vector3()).sub(pos);
        else if (i > 0) d = pos.clone().sub(nodes[i - 1].getWorldPosition(new THREE.Vector3()));
        else d = new THREE.Vector3(0, -1, 0);
        d.normalize();
        const bone = {
          node, restLocal: node.quaternion.clone(), R, Rinv: R.clone().invert(), d, chain,
          k: omega * omega, c: 2 * kind.zeta * omega, gain: kind.gain / 0.12, max: kind.max * D2R, delay: i * kind.lag,
          phi: new THREE.Vector3(), w: new THREE.Vector3()
        };
        chain.bones.push(bone); this.bones.push(bone);
      });
      this.chains.push(chain);
    }
    this._seeded = false;
  }
  _anchor(key) {
    const b = this.rig.bones[key];
    return { key, node: b.node, restPos: b.restPos.clone(), restQInv: b.restQ.clone().invert() };
  }
  get count() { return this.bones.length; }
  setQuality(level) { this.quality = level; if (level === 0) this.reset(); }
  // back to the exact original shape
  reset() {
    for (const b of this.bones) { b.phi.set(0, 0, 0); b.w.set(0, 0, 0); b.node.quaternion.copy(b.restLocal); }
    this._seeded = false; this.asleep = true;
  }

  // call after the pose (and copyConstraints) is final for this frame
  update(dt) {
    if (!this.quality || !this.bones.length) return;
    if (this.quality === 1 && (this.frame++ & 1)) { this.skipped = (this.skipped || 0) + dt; return; }
    dt = Math.min(1 / 20, Math.max(1 / 240, dt + (this.skipped || 0))); this.skipped = 0;
    // anchors: where the head / hips are now, as a rotation relative to rest
    for (const a of Object.values(this.anchors)) {
      a.node.updateWorldMatrix(true, false);
      a.node.matrixWorld.decompose(a.pos || (a.pos = new THREE.Vector3()), a.q || (a.q = new THREE.Quaternion()), _s);
      a.dq = (a.dq || new THREE.Quaternion()).copy(a.q).multiply(a.restQInv);
    }
    // acceleration of every chain's attachment point (filtered: the clips are 30 Hz, a raw second difference would be spiky)
    const keep = Math.exp(-dt / 0.05);
    let busiest = 0;
    for (const ch of this.chains) {
      _v.copy(ch.rootOffset).applyQuaternion(ch.anchor.dq).add(ch.anchor.pos);
      if (!this._seeded) { ch.pos.copy(_v); ch.vel.set(0, 0, 0); ch.acc.set(0, 0, 0); }
      _w.copy(_v).sub(ch.pos).divideScalar(dt);            // raw velocity
      ch.pos.copy(_v);
      const vx = ch.vel.x, vy = ch.vel.y, vz = ch.vel.z;
      ch.vel.lerp(_w, 1 - keep);
      _w.set(ch.vel.x - vx, ch.vel.y - vy, ch.vel.z - vz).divideScalar(dt);   // acceleration
      if (_w.lengthSq() > 400) _w.setLength(20);          // 20 m/s^2 is already a violent shake; never feed more than that
      ch.acc.lerp(_w, 0.6);
      ch.head = (ch.head + 1) % HISTORY; ch.hist[ch.head].copy(ch.acc);
      busiest = Math.max(busiest, ch.acc.lengthSq());
    }
    this._seeded = true;
    // nothing moves and every spring has settled: leave the bones exactly where the last frame put them
    if (busiest < 1e-6 && this.asleep) return;
    let energy = 0;
    const amount = this.amount;
    for (const b of this.bones) {
      const ch = b.chain;
      const back = Math.min(HISTORY - 1, Math.round(b.delay / dt));
      const a = ch.hist[(ch.head - back + HISTORY) % HISTORY];
      // push = d x (-a): a chain hanging along d is swung away from the direction the attachment point is accelerating in
      _v.set(a.y * b.d.z - a.z * b.d.y, a.z * b.d.x - a.x * b.d.z, a.x * b.d.y - a.y * b.d.x).multiplyScalar(-b.gain * amount);
      // semi-implicit Euler is stable for these stiffnesses at any frame time up to 1/20 s
      b.w.x += (_v.x - b.k * b.phi.x - b.c * b.w.x) * dt;
      b.w.y += (_v.y - b.k * b.phi.y - b.c * b.w.y) * dt;
      b.w.z += (_v.z - b.k * b.phi.z - b.c * b.w.z) * dt;
      b.phi.x += b.w.x * dt; b.phi.y += b.w.y * dt; b.phi.z += b.w.z * dt;
      const len = b.phi.length();
      if (len > b.max) { b.phi.multiplyScalar(b.max / len); b.w.multiplyScalar(0.5); }
      energy += b.phi.lengthSq() + 0.01 * b.w.lengthSq();
      // local = restLocal * (rest^-1 * exp(phi) * rest), so the swing is expressed in the carried rest axes whatever the parents did
      _p.copy(b.phi).applyQuaternion(b.Rinv);
      const ang = _p.length();
      if (ang > 1e-7) { _c.setFromAxisAngle(_p.divideScalar(ang), ang); b.node.quaternion.copy(b.restLocal).multiply(_c); }
      else b.node.quaternion.copy(b.restLocal);
    }
    this.asleep = energy < 1e-9;
  }
  // largest current bone swing in degrees (for tests and the debug overlay)
  get maxSwing() { let m = 0; for (const b of this.bones) m = Math.max(m, b.phi.length()); return m / D2R; }
}
