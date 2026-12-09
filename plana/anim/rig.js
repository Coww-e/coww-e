// Plana rig layer: maps a humanoid onto Plana's actual skeleton and turns poses into local rotations.
//
// What the GLB really contains (Rigify-style export, Blender was used by the creator, not by this code):
//  - arms, legs and fingers are DEF bones that hang under an FK control chain (torso > Hips_fk, Spine_fk > Chest_fk > Upper Chest_fk > ORG-Neck > ORG-Head ...)
//  - the six DEF spine bones (DEF-Hips ... DEF-Head) sit in a separate tree and followed the FK chain through Blender constraints, which glTF does not keep.
// So we animate the FK chain and the limbs, and re-create those six copy constraints at runtime (copyConstraints()).
//
// Poses are written as rotations in MODEL space relative to the rest (T) pose, so the bone's own local axes never matter:
//   local = parentRestWorld^-1 * delta * restWorld
import * as THREE from 'three';

const sanitize = name => name.replace(/\s/g, '_').replace(/[\[\]\.:\/]/g, ''); // GLTFLoader renames nodes like this

// key: [node name, parent key]. Order is parent-first.
const BONES = [
  ['torso', 'torso', null], ['hips', 'Hips_fk', 'torso'], ['spine', 'Spine_fk', 'torso'], ['chest', 'Chest_fk', 'spine'], ['upperChest', 'Upper Chest_fk', 'chest'],
  ['neck', 'ORG-Neck', 'upperChest'], ['head', 'ORG-Head', 'neck']
];
const SIDES = { L: 'Left', R: 'Right' };
for (const [s, word] of Object.entries(SIDES)) {
  BONES.push(['shoulder' + s, word + ' shoulder', 'upperChest'], ['arm' + s, 'DEF-' + word + ' arm', 'shoulder' + s], ['elbow' + s, 'DEF-' + word + ' elbow', 'arm' + s], ['wrist' + s, 'DEF-' + word + ' wrist', 'elbow' + s]);
  for (const f of ['Index', 'Middle', 'Ring', 'Little']) for (let i = 1; i <= 3; i++) BONES.push([f.toLowerCase() + i + s, `DEF-${f}Finger${i}_${s}`, i === 1 ? 'wrist' + s : f.toLowerCase() + (i - 1) + s]);
  for (let i = 0; i <= 2; i++) BONES.push(['thumb' + i + s, `DEF-Thumb${i}_${s}`, i === 0 ? 'wrist' + s : 'thumb' + (i - 1) + s]);
  BONES.push(['thigh' + s, 'DEF-' + word + ' leg', 'hips'], ['shin' + s, 'DEF-' + word + ' knee', 'thigh' + s], ['foot' + s, 'DEF-' + word + ' ankle', 'shin' + s], ['toe' + s, 'DEF-' + word + ' toe', 'foot' + s]);
}
// The skirt is 12 chains of rigid bones around the pelvis. Only the root of each chain is driven (see drapeSkirt in clips.js).
for (let k = 1; k <= 12; k++) BONES.push(['skirt' + k, `DEF-Skirt${String(k).padStart(3, '0')}-${k <= 4 || k >= 10 ? 1 : 2}`, 'hips']);
// "dir" bones: the direction a bone points at rest = towards this child
const AIM_AT = { thighL: 'shinL', thighR: 'shinR', shinL: 'footL', shinR: 'footR', footL: 'toeL', footR: 'toeR', armL: 'elbowL', armR: 'elbowR', elbowL: 'wristL', elbowR: 'wristR', wristL: 'middle1L', wristR: 'middle1R', spine: 'chest', chest: 'upperChest', upperChest: 'neck', neck: 'head' };
// bones that live on the lower half of the body in the mixer (the rest is the upper layer, which gestures can override)
export const LOWER = new Set(['torso', 'hips', 'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR', ...Array.from({ length: 12 }, (_, i) => 'skirt' + (i + 1))]);
// Mixer channels: a gesture takes over only the channels it drives (e.g. a wave drives armR), the base state keeps the rest.
export const GROUPS = ['lower', 'torso', 'head', 'armL', 'armR'];
export const groupOf = key => LOWER.has(key) ? 'lower' : /^(spine|chest|upperChest)$/.test(key) ? 'torso' : /^(neck|head)$/.test(key) ? 'head' : /L$/.test(key) ? 'armL' : 'armR';
// DEF bone <- the FK/ORG bone whose world motion it copies (their rest transforms are identical in this file)
const COPIES = [['DEF-Hips', 'ORG-Hips'], ['DEF-Spine', 'Spine_fk'], ['DEF-Chest', 'Chest_fk'], ['DEF-Upper Chest', 'Upper Chest_fk'], ['DEF-Neck', 'ORG-Neck'], ['DEF-Head', 'ORG-Head']];

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const rad = THREE.MathUtils.degToRad;

export class Rig {
  constructor(root) {
    root.updateMatrixWorld(true);
    this.root = root;
    const byName = new Map();
    root.traverse(o => { if (o.name && !byName.has(o.name)) byName.set(o.name, o); });
    this.node = name => byName.get(sanitize(name));
    this.bones = {};
    this.order = [];
    const missing = [];
    const keyOfNode = new Map();
    for (const [key, name, parent] of BONES) {
      const node = this.node(name);
      if (!node) { missing.push(name); continue; }
      keyOfNode.set(node, key);
    }
    for (const [key, name, parent] of BONES) {
      const node = this.node(name);
      if (!node) continue;
      // the nearest ancestor that is also a controlled bone must be the declared parent
      let a = node.parent, found = null;
      while (a && !found) { found = keyOfNode.get(a) || null; a = a.parent; }
      if (found !== parent && !(parent && !this.bones[parent])) missing.push(`${name}: parent ${found} != ${parent}`);
      const worldPos = new THREE.Vector3(), worldQ = new THREE.Quaternion();
      node.matrixWorld.decompose(worldPos, worldQ, _v);
      const parentQ = new THREE.Quaternion();
      if (node.parent) node.parent.matrixWorld.decompose(_v, parentQ, _v.clone());
      this.bones[key] = {
        key, node, parent: parent && this.bones[parent] ? parent : null,
        restPos: worldPos, restQ: worldQ, parentRestQInv: parentQ.clone().invert(),
        restLocalQ: node.quaternion.clone(), restLocalPos: node.position.clone(), restDir: null, curlAxis: null
      };
      this.order.push(key);
    }
    this.missing = missing;
    for (const [key, childKey] of Object.entries(AIM_AT)) {
      const b = this.bones[key], c = this.bones[childKey];
      if (b && c) b.restDir = c.restPos.clone().sub(b.restPos).normalize();
    }
    for (const key of this.order) if (/^skirt\d+$/.test(key)) { const b = this.bones[key]; b.azimuth = Math.atan2(b.restPos.x, b.restPos.z - this.bones.hips.restPos.z); }
    // curl axis of every finger bone: rotating its direction towards the palm (palm faces down in the T pose)
    const palm = new THREE.Vector3(0, -1, 0);
    for (const key of this.order) {
      if (!/^(index|middle|ring|little|thumb)/.test(key)) continue;
      const b = this.bones[key];
      const next = this.bones[key.replace(/(\d)([LR])$/, (m, n, s) => (+n + 1) + s)];
      let dir = next && next.parent === key ? next.restPos.clone().sub(b.restPos) : b.restPos.clone().sub(this.bones[b.parent].restPos);
      dir.normalize();
      b.curlAxis = new THREE.Vector3().crossVectors(dir, palm).normalize();
    }
    // runtime copy constraints for the DEF spine chain
    this.copies = [];
    for (const [defName, srcName] of COPIES) {
      const def = this.node(defName), src = this.node(srcName);
      if (!def || !src) { missing.push('copy ' + defName); continue; }
      const corr = new THREE.Matrix4().copy(src.matrixWorld).invert().multiply(def.matrixWorld); // srcRest^-1 * defRest
      this.copies.push({ def, src, corr });
    }
    // everything that can carry a track, by key, for the mixer
    this.trackKeys = this.order.slice();
  }

  // After the mixer has written the FK/limb rotations: make DEF-Hips ... DEF-Head follow their FK sources (Blender's copy-transform constraints).
  copyConstraints() {
    for (const c of this.copies) {
      c.src.updateWorldMatrix(true, false);
      _m.multiplyMatrices(c.src.matrixWorld, c.corr); // wanted world matrix of the DEF bone
      c.def.parent.updateWorldMatrix(false, false);
      _m2.copy(c.def.parent.matrixWorld).invert().multiply(_m);
      _m2.decompose(c.def.position, c.def.quaternion, c.def.scale);
      c.def.updateMatrix();
      c.def.matrixWorld.multiplyMatrices(c.def.parent.matrixWorld, c.def.matrix);
    }
  }
}

// A pose: for every controlled bone a rotation relative to the T pose, written in model axes (x = Plana's left, y up, z = the way she faces).
export class Pose {
  constructor(rig) {
    this.rig = rig;
    this.spec = {};
    this.offset = new THREE.Vector3();
    this.W = {}; this.P = {}; this.R = {}; // world rotation delta, world position, rotation relative to the parent's delta
    for (const key of rig.order) { this.W[key] = new THREE.Quaternion(); this.R[key] = new THREE.Quaternion(); this.P[key] = new THREE.Vector3(); }
    this.dirty = true;
  }
  reset() { this.spec = {}; this.offset.set(0, 0, 0); this.dirty = true; return this; }
  root(x, y, z) { this.offset.set(x, y, z); this.dirty = true; return this; }
  // Euler in degrees about model axes: pitch = lean forward (+), yaw = turn towards her left (+), roll = tip towards her left (-)
  rel(key, pitch = 0, yaw = 0, roll = 0) { if (this.rig.bones[key]) { this.spec[key] = { m: 0, q: eulerQ(pitch, yaw, roll, new THREE.Quaternion()) }; this.dirty = true; } return this; }
  // a finger or thumb joint: curl towards the palm (deg), then swing the whole joint sideways in the palm plane (yawDeg, + closes the thumb towards the fingers on a left hand)
  finger(key, curlDeg, yawDeg = 0) {
    const b = this.rig.bones[key]; if (!b || !b.curlAxis) return this;
    const q = new THREE.Quaternion().setFromAxisAngle(Y, rad(yawDeg)).multiply(new THREE.Quaternion().setFromAxisAngle(b.curlAxis, rad(curlDeg)));
    this.spec[key] = { m: 0, q }; this.dirty = true; return this;
  }
  relQ(key, q) { if (this.rig.bones[key]) { this.spec[key] = { m: 0, q: q.clone() }; this.dirty = true; } return this; }
  // absolute rotation of the bone in model space (relative to its rest orientation)
  abs(key, pitch = 0, yaw = 0, roll = 0) { if (this.rig.bones[key]) { this.spec[key] = { m: 1, q: eulerQ(pitch, yaw, roll, new THREE.Quaternion()) }; this.dirty = true; } return this; }
  // point the bone along dir. dir is in model space, or in the frame of another bone (e.g. arms in the 'upperChest' frame so they follow the torso). roll twists about that direction (deg)
  aim(key, dir, roll = 0, frame = null) { if (this.rig.bones[key]) { this.spec[key] = { m: 2, dir: dir.clone().normalize(), roll, frame }; this.dirty = true; } return this; }
  // curl a finger bone about its curl axis (deg, positive = towards the palm)
  curl(key, deg) { const b = this.rig.bones[key]; if (b && b.curlAxis) { this.spec[key] = { m: 0, q: new THREE.Quaternion().setFromAxisAngle(b.curlAxis, rad(deg)) }; this.dirty = true; } return this; }
  pos(key) { this.resolve(); return this.P[key]; }
  worldQ(key) { this.resolve(); return this.W[key]; }
  resolve() {
    if (!this.dirty) return this;
    this.dirty = false;
    const { bones, order } = this.rig;
    for (const key of order) {
      const b = bones[key], s = this.spec[key], W = this.W[key], R = this.R[key], P = this.P[key];
      const Wp = b.parent ? this.W[b.parent] : null;
      if (!s) { if (Wp) W.copy(Wp); else W.identity(); }
      else if (s.m === 0) { if (Wp) W.copy(Wp).multiply(s.q); else W.copy(s.q); }
      else if (s.m === 1) W.copy(s.q);
      else {
        _v.copy(s.dir); if (s.frame) _v.applyQuaternion(this.W[s.frame]);
        W.setFromUnitVectors(b.restDir || Y, _v);
        if (s.roll) W.premultiply(_q.setFromAxisAngle(_v, rad(s.roll)));
      }
      if (Wp) R.copy(Wp).invert().multiply(W); else R.copy(W);
      if (Wp) P.copy(b.restPos).sub(bones[b.parent].restPos).applyQuaternion(Wp).add(this.P[b.parent]);
      else P.copy(b.restPos).add(this.offset);
    }
    return this;
  }
  // local rotation to write on the node: parentRest^-1 * R * rest   (independent of how the parents moved)
  local(key, out) { this.resolve(); const b = this.rig.bones[key]; return out.copy(b.parentRestQInv).multiply(this.R[key]).multiply(b.restQ); }
}

function eulerQ(pitch, yaw, roll, out) {
  out.setFromAxisAngle(Y, rad(yaw));
  out.multiply(_q2.setFromAxisAngle(X, rad(pitch)));
  out.multiply(_q2.setFromAxisAngle(Z, rad(roll)));
  return out;
}
export { eulerQ, sanitize, X, Y, Z };
