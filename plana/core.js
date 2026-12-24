// What every place that shows Plana shares: loading the GLB, the creator's toon shading and outlines, the face shapes and how an expression
// eases in. The /plana/ viewer and the archive layer (embed/) both use this, so there is one look and one set of morph rules.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// ---------- toon shading (from the creator's data in material.extras.plana) ----------
export const SUN_WORLD = new THREE.Vector3(0, 1, 0); // direction TO the light; the project's Sun is straight down
export const sunView = { value: new THREE.Vector3() };
// call before each render: the shader wants the light in view space
export function updateSun(camera) { camera.updateMatrixWorld(); sunView.value.copy(SUN_WORLD).transformDirection(camera.matrixWorldInverse); }

const HSV_GLSL = `vec3 hsvAdjust(vec3 c,float h,float s,float v,float fac){float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),d=mx-mn;float hh=0.;
 if(d>1e-9){ if(mx==c.r)hh=mod((c.g-c.b)/d,6.); else if(mx==c.g)hh=(c.b-c.r)/d+2.; else hh=(c.r-c.g)/d+4.; } hh=mod(hh/6.+h-0.5,1.);
 float ss=clamp((mx>1e-9?d/mx:0.)*s,0.,1.),vv=mx*v; vec3 k=clamp(abs(mod(hh*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); return mix(c, vv*mix(vec3(1.),k,ss), fac);}`;

export function toonMaterial(src, data) {
  const material = new THREE.MeshLambertMaterial({ map: src.map, transparent: src.transparent, alphaTest: src.alphaTest, side: src.side, depthWrite: src.depthWrite, name: src.name });
  // Double-sided see-through parts (body, eyes, eyelines, tears) are drawn once. Three's default draws them twice and re-checks their shader both times, every frame;
  // compared pixel by pixel over 21 poses and angles the two look the same.
  material.forceSinglePass = true;
  const shadow = data.shadow || {}, hsv = shadow.hsv, flat = shadow.const_linear_rgb || [0, 0, 0];
  material.onBeforeCompile = shader => {
    shader.uniforms.uSun = sunView;
    shader.uniforms.uThr = { value: data.threshold };
    shader.uniforms.uShadow = { value: new THREE.Vector3(...flat) };
    shader.uniforms.uUseHSV = { value: hsv ? 1 : 0 };
    shader.uniforms.uHSV = { value: hsv ? new THREE.Vector4(hsv.hue, hsv.sat, hsv.val, hsv.fac) : new THREE.Vector4(0.5, 1, 1, 0) };
    shader.fragmentShader = 'uniform vec3 uSun,uShadow;uniform float uThr,uUseHSV;uniform vec4 uHSV;\n' + HSV_GLSL + '\n' + shader.fragmentShader.replace('#include <opaque_fragment>',
      `vec3 tex = diffuseColor.rgb; float irr = 5.0*max(0.0, dot(normalize(normal), uSun));
       bool lit = dot(tex*irr, vec3(0.2126,0.7152,0.0722)) >= uThr;
       vec3 shc = uUseHSV>0.5 ? hsvAdjust(tex,uHSV.x,uHSV.y,uHSV.z,uHSV.w) : uShadow;
       outgoingLight = lit ? tex : shc;
       #include <opaque_fragment>`);
  };
  return material;
}

export function outlineMesh(source, info, colour) {
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(colour[0] / 255, colour[1] / 255, colour[2] / 255, THREE.SRGBColorSpace), side: THREE.BackSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.uT = { value: info.thickness_m };
    shader.vertexShader = 'uniform float uT;\n' + shader.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n transformed += normalize(objectNormal) * uT;');
  };
  const mesh = new THREE.SkinnedMesh(source.geometry, material);
  mesh.bind(source.skeleton, source.bindMatrix);
  mesh.morphTargetInfluences = source.morphTargetInfluences; // same array: expressions move the outline with the surface
  mesh.morphTargetDictionary = source.morphTargetDictionary;
  mesh.frustumCulled = false;
  mesh.name = source.name + ' outline';
  return mesh;
}

// ---------- the model ----------
// `ahead` (optional) is a promise for the file's bytes when they were already asked for: the file is then not requested a second time.
export async function loadModel(url, onProgress, ahead) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), bytes = ahead && await ahead;
  if (bytes) return loader.parseAsync(bytes, new URL('./', url).href);
  return new Promise((resolve, reject) => loader.load(url, resolve, onProgress, reject));
}

// Preserve every material slot on a mesh. GLTF geometry groups refer to material indices,
// so replacing an array with only its first material silently drops the other surfaces.
function applyToonMaterials(mesh, toonSwaps) {
  const original = mesh.material;
  const source = Array.isArray(original) ? original : [original];
  let changed = false;
  const converted = source.map(material => {
    const data = material && material.userData && material.userData.plana;
    if (!data || data.kind !== 'toon') return material;
    changed = true;
    return toonMaterial(material, data);
  });
  if (changed) {
    const replacement = Array.isArray(original) ? converted : converted[0];
    toonSwaps.push([mesh, original, replacement]);
    mesh.material = replacement;
  }
  return source[0] || null;
}

// Turns the loaded GLB into what is drawn: toon materials, outline meshes, and a map of face shape name -> [[influences array, index], ...].
export function prepareModel(gltf, scene) {
  const root = gltf.scene;
  scene.add(root);
  const outlines = [], toonSwaps = [], morphs = new Map(), skinned = [];
  root.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
  for (const mesh of skinned) {
    mesh.frustumCulled = false;
    const material = applyToonMaterials(mesh, toonSwaps);
    let node = mesh, info = null;
    while (node && !info) { info = node.userData && node.userData.plana && node.userData.plana.outline; node = node.parent; }
    const colour = info && info.per_material && info.per_material[material.name] && info.per_material[material.name].color_srgb8;
    if (info && colour) { const outline = outlineMesh(mesh, info, colour); mesh.parent.add(outline); outlines.push(outline); }
    if (mesh.morphTargetDictionary) {
      for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
        if (!morphs.has(name)) morphs.set(name, []);
        morphs.get(name).push([mesh.morphTargetInfluences, index]);
      }
    }
  }
  root.updateMatrixWorld(true);
  const cheap = atBindPose(skinned.concat(outlines));
  if (cheap) { const boxes = new Map(); for (const m of cheap) { if (!boxes.has(m.geometry)) boxes.set(m.geometry, new THREE.Box3().setFromBufferAttribute(m.geometry.getAttribute('position'))); m.boundingBox = boxes.get(m.geometry); } }
  const box = new THREE.Box3().setFromObject(root);
  const faceMesh = skinned.find(m => m.name.startsWith('Body_face'));
  const faceBox = faceMesh ? new THREE.Box3().setFromObject(faceMesh) : null;
  if (cheap) for (const m of cheap) m.boundingBox = null;   // back to the usual: the box of a posed mesh is worked out from its bones when asked for
  const faceY = faceBox ? (faceBox.min.y + faceBox.max.y) / 2 : box.max.y - 0.2;
  const framing = { height: box.max.y - box.min.y, width: box.max.x - box.min.x, bottom: box.min.y, faceY };
  return { root, skinned, outlines, toonSwaps, morphs, framing, textures: textureStats(gltf) };
}


// Embedded loading uses this incremental version so model preparation does not monopolise
// the main thread on slower phones. The full-screen viewer keeps the synchronous API above.
export async function prepareModelAsync(gltf, scene) {
  const root = gltf.scene;
  scene.add(root);
  const outlines = [], toonSwaps = [], morphs = new Map(), skinned = [];
  root.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
  const yieldMain = () => new Promise(resolve => setTimeout(resolve, 0));
  const pause = async i => { if ((i + 1) % 2 === 0) await yieldMain(); };
  for (let i = 0; i < skinned.length; i++) {
    const mesh = skinned[i];
    mesh.frustumCulled = false;
    const material = applyToonMaterials(mesh, toonSwaps);
    let node = mesh, info = null;
    while (node && !info) { info = node.userData && node.userData.plana && node.userData.plana.outline; node = node.parent; }
    const colour = info && info.per_material && info.per_material[material.name] && info.per_material[material.name].color_srgb8;
    if (info && colour) { const outline = outlineMesh(mesh, info, colour); mesh.parent.add(outline); outlines.push(outline); }
    if (mesh.morphTargetDictionary) {
      for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
        if (!morphs.has(name)) morphs.set(name, []);
        morphs.get(name).push([mesh.morphTargetInfluences, index]);
      }
    }
    await pause(i);
  }
  await yieldMain();
  root.updateMatrixWorld(true);
  const cheap = [];
  const boxes = new Map();
  const all = skinned.concat(outlines);
  for (let i = 0; i < all.length; i++) {
    const mesh = all[i], position = mesh.geometry && mesh.geometry.getAttribute('position');
    if (position && atBindPose([mesh])) {
      if (!boxes.has(mesh.geometry)) boxes.set(mesh.geometry, new THREE.Box3().setFromBufferAttribute(position));
      mesh.boundingBox = boxes.get(mesh.geometry);
      cheap.push(mesh);
    }
    await pause(i);
  }
  await yieldMain();
  const box = new THREE.Box3().setFromObject(root);
  const faceMesh = skinned.find(m => m.name.startsWith('Body_face'));
  const faceBox = faceMesh ? new THREE.Box3().setFromObject(faceMesh) : null;
  for (const mesh of cheap) mesh.boundingBox = null;
  const faceY = faceBox ? (faceBox.min.y + faceBox.max.y) / 2 : box.max.y - 0.2;
  const framing = { height: box.max.y - box.min.y, width: box.max.x - box.min.x, bottom: box.min.y, faceY };
  await yieldMain();
  return { root, skinned, outlines, toonSwaps, morphs, framing, textures: textureStats(gltf) };
}

// When every bone still sits exactly where the skin was made for (it does in this file), a skinned mesh is the same shape as its plain geometry, so its box is the geometry's box.
// That saves moving 100,000+ vertices through the bones one by one in JavaScript, which froze the page for a moment while she loaded. Any bone posed differently: null, and the exact way is used.
const _m = new THREE.Matrix4();
function atBindPose(meshes) {
  for (const mesh of meshes) {
    const bones = mesh.skeleton && mesh.skeleton.bones;
    if (!bones || !mesh.geometry || !mesh.geometry.getAttribute('position')) return null;
    if (mesh.morphTargetInfluences && mesh.morphTargetInfluences.some(v => v !== 0)) return null;
    for (let i = 0; i < bones.length; i++) {
      const e = _m.multiplyMatrices(bones[i].matrixWorld, mesh.skeleton.boneInverses[i]).elements;
      for (let k = 0; k < 16; k++) if (Math.abs(e[k] - (k % 5 === 0 ? 1 : 0)) > 1e-4) return null;
    }
  }
  return meshes;
}

function textureStats(gltf) {
  const seen = new Set();
  let bytes = 0;
  gltf.scene.traverse(o => {
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) if (m && m.map && !seen.has(m.map.uuid)) { seen.add(m.map.uuid); const image = m.map.image; if (image) bytes += image.width * image.height * 4 * (m.map.generateMipmaps ? 4 / 3 : 1); }
  });
  return { megabytes: bytes / 1048576, count: seen.size };
}

// ---------- expressions: eased toward their targets, with the blink mixed in on top ----------
export const BLINK_MORPH = 'KK Eyes_default_cl';   // the eyes-closed shape; a blink is mixed in on top of whatever the expression or slider asks for
export const CLOSING = ['KK Eyes_smile_cl', 'KK Eyes_default_cl', 'KK Eyes_squeeze_cl', 'KK Eyes_squeeze_2_cl'];

export class Face {
  constructor(morphs, { reduced = false, current = {}, target = {} } = {}) {
    this.morphs = morphs; this.reduced = reduced; this.current = current; this.target = target;
    this.animator = null;      // set once the animator exists; its life layer supplies the blink
    this.moving = false;       // an expression is still easing in
    this.lastBlink = 0;
  }
  apply(name, value) {
    const life = this.animator && this.animator.life;
    if (name === BLINK_MORPH && life) value = Math.max(value, life.blink);
    const list = this.morphs.get(name); if (list) for (const [array, index] of list) array[index] = value;
  }
  applyBlink() {
    const life = this.animator && this.animator.life;
    if (!life || life.blink === this.lastBlink) return;
    this.lastBlink = life.blink; this.apply(BLINK_MORPH, this.current[BLINK_MORPH] || 0);
  }
  // what the life layer needs to know each frame: where the visitor's eyes are, and whether the face already has the eyes closed
  feed(eyePosition) {
    const life = this.animator && this.animator.life; if (!life) return;
    life.setCamera(eyePosition);
    let closed = 0; for (const name of CLOSING) closed = Math.max(closed, this.current[name] || 0);
    life.expressionClosure = closed;
  }
  setTargets(map) {
    for (const name of this.morphs.keys()) this.target[name] = map[name] || 0;
    if (this.reduced) { for (const name of this.morphs.keys()) { this.current[name] = this.target[name]; this.apply(name, this.current[name]); } this.moving = false; return; }
    this.moving = true;
  }
  step(dt) {
    const k = 1 - Math.exp(-dt * 14);
    let moving = false;
    for (const name of this.morphs.keys()) {
      const c = this.current[name] || 0, t = this.target[name] || 0;
      if (c === t) continue;
      const next = Math.abs(t - c) < 0.003 ? t : c + (t - c) * k;
      this.current[name] = next; this.apply(name, next);
      if (next !== t) moving = true;
    }
    this.moving = moving;
  }
}
