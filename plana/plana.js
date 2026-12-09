// Plana viewer. An isolated page: it loads one GLB, keeps the creator's toon shading, outlines and 113 face shapes,
// and renders only while something changes (orbit, camera move, expression, or a motion playing). The GLB has no animation clips,
// so motion comes from ./anim (a rig layer, authored clips and one controller); if that fails to load she simply stays in her rest pose.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const params = new URLSearchParams(location.search);
const MODEL = /^[\w.-]+\.glb$/.test(params.get('glb') || '') ? params.get('glb') : 'Plana_mobile.glb';
const DEBUG = params.has('debug');
const BENCH = params.has('bench'); // keeps rendering and slowly turns the model, to read a steady frame rate
const PIXEL_RATIO_CAP = Math.min(3, Math.max(0.5, parseFloat(params.get('pr')) || 2));
const ADAPT = params.get('adapt') !== '0'; // ?adapt=0 switches the automatic quality guard off (for measuring)
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FOV = 24;
const BG = 0xcfcfcf;
const $ = id => document.getElementById(id);

// Expression presets use real morph target names from the GLB; anything missing is ignored.
const PRESETS = [
  ['Neutral', {}],
  ['Happy', { 'KK Eyes_smile_cl': 1, 'KK Mouth_happy_broad_op': 1 }],
  ['Wink', { 'KK Eyes_wink_left_op': 1, 'KK Eyebrows_wink_left_op': 1, 'KK Mouth_smile_op': 1 }],
  ['Smug', { 'KK Eyes_smug_op': 1, 'KK Eyebrows_smug_op': 1, 'KK Mouth_smug_op': 1 }],
  ['Surprised', { 'KK Eyebrows_shocked_op': 1, 'KK Mouth_o_big_op': 1 }],
  ['Sad', { 'KK Eyes_sad_op': 1, 'KK Eyebrows_worried_op': 1, 'KK Mouth_lonely_op': 1 }],
  ['Angry', { 'KK Eyes_angry_op': 1, 'KK Mouth_angry_op': 1, 'KK Eyebrows_angry_op': 1 }]
];

const stats = { fetchParse: 0, firstFrame: 0, frames: [], textureMB: 0, gpu: '' };

// ---------- renderer, scene, camera ----------
const canvas = $('plana-canvas');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: devicePixelRatio < 1.75, powerPreference: 'high-performance', stencil: false });
} catch (error) {
  fail('3D is not available on this device or browser.');
}
const scene = new THREE.Scene();
scene.background = new THREE.Color(BG);
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 40);
let controls = null;
if (renderer) {
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.rotateSpeed = 0.75;
  controls.zoomSpeed = 0.9;
  controls.panSpeed = 0.8;
  controls.screenSpacePanning = true;
  controls.minDistance = 0.35;
  controls.maxDistance = 9;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI - 0.12;
}

// ---------- on-demand render loop ----------
let running = false, dirty = true, last = 0, pointerDown = false, ready = false; // nothing is drawn until the first frame is ready, so the loading screen never competes with shader compiles
let tween = null;
let exprMoving = false;
let animator = null, animAcc = 0;
const wake = () => { dirty = true; if (!running && !document.hidden && renderer) { running = true; last = performance.now(); requestAnimationFrame(frame); } };

function frame(now) {
  if (document.hidden) { running = false; return; }   // nothing is drawn or simulated while the page is hidden; the visibilitychange handler restarts the loop
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now; // `running` stays true for the whole frame so a change event inside it cannot start a second loop
  let again = pointerDown || (BENCH && ready);
  if (tween) { stepTween(now); again = true; dirty = true; }
  if (exprMoving) { again = true; dirty = true; stepExpression(dt); }
  if (shift.x !== shift.tx || shift.y !== shift.ty) { again = true; dirty = true; stepShift(dt); }
  if (BENCH && ready && !pointerDown) { controls.autoRotate = true; controls.autoRotateSpeed = 3; }
  if (animator && animator.active) {
    again = true; animAcc += dt;
    if (animAcc >= 1 / animator.renderFps - 0.004) {
      feedLife();
      animator.update(animAcc); animAcc = 0; followHead(); dirty = true;
      applyBlink();
    }
    if (ADAPT && ready) guardQuality(dt);
  }
  if (controls.update(dt)) { again = true; dirty = true; }
  if (dirty && ready) {
    dirty = false;
    camera.updateMatrixWorld();
    sunView.value.copy(SUN_WORLD).transformDirection(camera.matrixWorldInverse);
    const t0 = performance.now();
    renderer.render(scene, camera);
    if (DEBUG) { stats.frames.push(now); if (stats.frames.length > 90) stats.frames.shift(); stats.cpuMs = performance.now() - t0; }
  }
  if (DEBUG) updateDebug(again);
  if (again) requestAnimationFrame(frame); else running = false;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
canvas.addEventListener('pointerdown', () => { pointerDown = true; wake(); });
addEventListener('pointerup', () => { pointerDown = false; wake(); });
addEventListener('pointercancel', () => { pointerDown = false; wake(); });
if (controls) controls.addEventListener('change', wake);
canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); $('plana-load-text').textContent = 'The graphics context was lost. Reload if it does not come back.'; $('plana-load').classList.remove('done'); });
canvas.addEventListener('webglcontextrestored', () => { $('plana-load').classList.add('done'); wake(); });

// ---------- toon shading (from the creator's data in material.extras.plana) ----------
const SUN_WORLD = new THREE.Vector3(0, 1, 0); // direction TO the light; the project's Sun is straight down
const sunView = { value: new THREE.Vector3() };
const HSV_GLSL = `vec3 hsvAdjust(vec3 c,float h,float s,float v,float fac){float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),d=mx-mn;float hh=0.;
 if(d>1e-9){ if(mx==c.r)hh=mod((c.g-c.b)/d,6.); else if(mx==c.g)hh=(c.b-c.r)/d+2.; else hh=(c.r-c.g)/d+4.; } hh=mod(hh/6.+h-0.5,1.);
 float ss=clamp((mx>1e-9?d/mx:0.)*s,0.,1.),vv=mx*v; vec3 k=clamp(abs(mod(hh*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); return mix(c, vv*mix(vec3(1.),k,ss), fac);}`;

function toonMaterial(src, data) {
  const material = new THREE.MeshLambertMaterial({ map: src.map, transparent: src.transparent, alphaTest: src.alphaTest, side: src.side, depthWrite: src.depthWrite, name: src.name });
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

function outlineMesh(source, info, colour) {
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

// ---------- model ----------
const outlines = [], toonSwaps = [];
const morphs = new Map(); // morph target name -> [[influences array, index], ...]
let root = null, framing = null, view = 'full';
const current = {}, target = {};

function prepare(gltf) {
  root = gltf.scene;
  scene.add(root);
  const skinned = [];
  root.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
  for (const mesh of skinned) {
    mesh.frustumCulled = false;
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const data = material.userData && material.userData.plana;
    if (data && data.kind === 'toon') { const toon = toonMaterial(material, data); toonSwaps.push([mesh, material, toon]); mesh.material = toon; }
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
  const box = new THREE.Box3().setFromObject(root);
  const faceMesh = skinned.find(m => m.name.startsWith('Body_face'));
  const faceBox = faceMesh ? new THREE.Box3().setFromObject(faceMesh) : null;
  const faceY = faceBox ? (faceBox.min.y + faceBox.max.y) / 2 : box.max.y - 0.2;
  framing = { height: box.max.y - box.min.y, width: box.max.x - box.min.x, bottom: box.min.y, faceY };
  collectTextureStats(gltf);
}

function collectTextureStats(gltf) {
  const seen = new Set();
  let bytes = 0;
  gltf.scene.traverse(o => {
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) if (m && m.map && !seen.has(m.map.uuid)) { seen.add(m.map.uuid); const image = m.map.image; if (image) bytes += image.width * image.height * 4 * (m.map.generateMipmaps ? 4 / 3 : 1); }
  });
  stats.textureMB = bytes / 1048576;
  stats.textureCount = seen.size;
}

// ---------- expressions: eased toward their targets ----------
const BLINK_MORPH = 'KK Eyes_default_cl';   // the eyes-closed shape; a blink is mixed in on top of whatever the expression or slider asks for
const CLOSING = ['KK Eyes_smile_cl', 'KK Eyes_default_cl', 'KK Eyes_squeeze_cl', 'KK Eyes_squeeze_2_cl'];
let lastBlink = 0;
function applyMorph(name, value) {
  if (name === BLINK_MORPH && animator && animator.life) value = Math.max(value, animator.life.blink);
  const list = morphs.get(name); if (list) for (const [array, index] of list) array[index] = value;
}
function applyBlink() {
  const life = animator && animator.life;
  if (!life || life.blink === lastBlink) return;
  lastBlink = life.blink; applyMorph(BLINK_MORPH, current[BLINK_MORPH] || 0);
}
// what the life layer needs to know each frame: where the visitor is, and whether the face already has the eyes closed
function feedLife() {
  const life = animator.life; if (!life) return;
  life.setCamera(camera.position);
  let closed = 0; for (const name of CLOSING) closed = Math.max(closed, current[name] || 0);
  life.expressionClosure = closed;
}
// she looks where the visitor points or taps: a point on the line from the camera through the screen position, most of the way towards her
// (at her own depth the point would be beside her head and she would look sideways at nothing; this way the turn matches where the pointer is on screen)
const _gp = new THREE.Vector3(), _gr = new THREE.Vector3();
function glanceAt(clientX, clientY, seconds) {
  const life = animator && animator.life;
  if (!life || !life.want) return;
  const rect = canvas.getBoundingClientRect();
  _gr.set(((clientX - rect.left) / rect.width) * 2 - 1, -(((clientY - rect.top) / rect.height) * 2 - 1), 0.5).unproject(camera).sub(camera.position).normalize();
  const head = animator.rig.bones.head.node.matrixWorld;
  _gp.setFromMatrixPosition(head);
  const distance = camera.position.distanceTo(_gp);
  life.lookAt(_gp.copy(camera.position).addScaledVector(_gr, distance * 0.8), seconds);
  wake();
}
function glanceAtElement(element, seconds = 1.3) {
  const r = element.getBoundingClientRect();
  glanceAt(r.left + r.width / 2, r.top + r.height / 2, seconds);
}
let lastPointerGlance = 0;
canvas.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch' && !pointerDown) return;
  const now = performance.now();
  if (now - lastPointerGlance < 90) return;
  lastPointerGlance = now; glanceAt(event.clientX, event.clientY, 1.6);
});
function setTargets(map) {
  for (const name of morphs.keys()) target[name] = map[name] || 0;
  if (REDUCED) { for (const name of morphs.keys()) { current[name] = target[name]; applyMorph(name, current[name]); } syncSliders(); wake(); return; }
  exprMoving = true; syncSliders(); wake();
}
function stepExpression(dt) {
  const k = 1 - Math.exp(-dt * 14);
  let moving = false;
  for (const name of morphs.keys()) {
    const c = current[name] || 0, t = target[name] || 0;
    if (c === t) continue;
    const next = Math.abs(t - c) < 0.003 ? t : c + (t - c) * k;
    current[name] = next; applyMorph(name, next);
    if (next !== t) moving = true;
  }
  exprMoving = moving;
}

// ---------- camera views ----------
const DOCK_PX = 76; // dock pill 52 + bottom gap 14 + a little air
function frameFor(which) {
  const tanV = Math.tan(THREE.MathUtils.degToRad(FOV / 2)), tanH = tanV * camera.aspect;
  const { height, width, bottom, faceY } = framing;
  const spec = {
    full: { y: bottom + height * 0.5, h: height * 1.12, w: width * 1.06 },
    bust: { y: faceY - 0.1, h: 0.66, w: 0.62 },
    face: { y: faceY, h: 0.36, w: 0.34 }
  }[which];
  // The dock sits over the bottom of the screen, so frame the model in the part above it.
  // On a phone the open sheet covers the lower part instead (the dock steps aside): she is fitted into what is left, and the view offset below slides her into place.
  const sheet = $('plana-sheet'), sheetOpen = !sheet.hidden && innerWidth < 760;
  const free = sheetOpen ? Math.max(0.3, 1 - sheet.offsetHeight / Math.max(1, innerHeight)) : Math.max(0.5, 1 - DOCK_PX / Math.max(1, innerHeight));
  const distance = Math.max(spec.h / 2 / tanV / free, spec.w / 2 / tanH) + 0.1;
  return { y: spec.y - (sheetOpen ? 0 : 1 - free) * distance * tanV, distance };
}
// Bust and Face follow the head when she sits down or leans; Full stays put.
const _head = new THREE.Vector3(), followed = { y: 0, z: 0 };
function followWanted() {
  if (!animator || view === 'full') return { y: 0, z: 0 };
  const head = animator.rig.bones.head;
  head.node.updateWorldMatrix(true, false);
  _head.setFromMatrixPosition(head.node.matrixWorld);
  return { y: _head.y - head.restPos.y, z: _head.z - head.restPos.z };
}
function followHead() {
  if (tween || !controls) return;
  const w = followWanted(), dy = w.y - followed.y, dz = w.z - followed.z;
  if (Math.abs(dy) < 1e-5 && Math.abs(dz) < 1e-5) return;
  controls.target.y += dy; controls.target.z += dz; camera.position.y += dy; camera.position.z += dz;
  followed.y = w.y; followed.z = w.z;
}
function flyTo(which, instant) {
  const to = frameFor(which);
  view = which;
  const off = followWanted();
  followed.y = off.y; followed.z = off.z;
  const offset = camera.position.clone().sub(controls.target);
  const from = new THREE.Spherical().setFromVector3(offset);
  tween = { start: performance.now(), duration: instant || REDUCED ? 0 : 650, fromTarget: controls.target.clone(), toTarget: new THREE.Vector3(0, to.y + off.y, off.z), from, to: { radius: to.distance, phi: Math.PI / 2 - 0.04, theta: 0 } };
  if (tween.duration === 0) stepTween(tween.start);
  wake();
  for (const button of document.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view === which));
}
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function stepTween(now) {
  const t = tween.duration ? Math.min(1, (now - tween.start) / tween.duration) : 1, e = ease(t);
  let dTheta = tween.to.theta - tween.from.theta;
  dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta)); // the short way round
  controls.target.lerpVectors(tween.fromTarget, tween.toTarget, e);
  const s = new THREE.Spherical(THREE.MathUtils.lerp(tween.from.radius, tween.to.radius, e), THREE.MathUtils.lerp(tween.from.phi, tween.to.phi, e), tween.from.theta + dTheta * e);
  camera.position.setFromSpherical(s).add(controls.target);
  camera.lookAt(controls.target);
  if (t >= 1) tween = null;
}

// Room for the sheet: while it is open the picture slides into the part of the screen it leaves free (a view offset, no extra render).
const shift = { x: 0, y: 0, tx: 0, ty: 0 };
function applyShift() {
  if (Math.abs(shift.x) < 0.01 && Math.abs(shift.y) < 0.01) camera.clearViewOffset();
  else camera.setViewOffset(innerWidth, innerHeight, shift.x, shift.y, innerWidth, innerHeight);
}
function aimShift() {
  const sheet = $('plana-sheet');
  shift.tx = sheet.hidden ? 0 : innerWidth >= 760 ? (sheet.offsetWidth + 16) / 2 : 0;
  shift.ty = sheet.hidden || innerWidth >= 760 ? 0 : sheet.offsetHeight / 2;
  if (REDUCED) { shift.x = shift.tx; shift.y = shift.ty; applyShift(); }
  wake();
}
function stepShift(dt) {
  const k = 1 - Math.exp(-dt * 12);
  for (const axis of ['x', 'y']) { const t = shift['t' + axis]; shift[axis] = Math.abs(t - shift[axis]) < 0.5 ? t : shift[axis] + (t - shift[axis]) * k; }
  applyShift();
}

function resize() {
  const width = Math.max(1, innerWidth), height = Math.max(1, innerHeight);
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  if (shift.x || shift.y || shift.tx || shift.ty) { aimShift(); applyShift(); }
  syncDock();
  if (framing && !userMovedCamera) flyTo(view, true); // keep the chosen framing fitted after a rotation or resize
  wake();
}
let userMovedCamera = false;

// ---------- UI ----------
function buildUI(gltf) {
  const presets = $('plana-presets');
  PRESETS.forEach(([label, map], index) => {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = label; button.setAttribute('aria-pressed', String(index === 0));
    button.addEventListener('click', () => { setTargets(map); for (const other of presets.children) other.setAttribute('aria-pressed', String(other === button)); });
    presets.appendChild(button);
  });
  for (const button of document.querySelectorAll('[data-view]')) button.addEventListener('click', () => { userMovedCamera = false; flyTo(button.dataset.view); });
  buildMotionUI();
  buildLifeToggles();
  $('plana-toon').addEventListener('change', event => { for (const [mesh, plain, toon] of toonSwaps) mesh.material = event.target.checked ? toon : plain; wake(); });
  $('plana-outline').addEventListener('change', event => { for (const outline of outlines) outline.visible = event.target.checked; wake(); });
  const sheet = $('plana-sheet'), open = $('plana-open'), dock = $('plana-dock');
  let slidersBuilt = false;
  const setSheet = isOpen => {
    sheet.hidden = !isOpen; open.setAttribute('aria-expanded', String(isOpen)); syncDock();
    aimShift();
    if (!userMovedCamera) flyTo(view);   // refit to the space the sheet leaves
    if (isOpen && !slidersBuilt) { slidersBuilt = true; buildSliders(gltf); }
    (isOpen ? $('plana-close') : open).focus({ preventScroll: true });
  };
  open.addEventListener('click', () => setSheet(true));
  $('plana-close').addEventListener('click', () => setSheet(false));
  addEventListener('keydown', event => { if (event.key === 'Escape' && !sheet.hidden) setSheet(false); });
}
function buildLifeToggles() {
  const life = animator && animator.life, natural = $('plana-life'), hair = $('plana-secondary');
  if (!life) { natural.parentElement.hidden = hair.parentElement.hidden = true; return; }
  natural.checked = life.want; hair.checked = life.secondary.quality > 0;
  if (REDUCED) { natural.disabled = hair.disabled = true; natural.title = hair.title = 'Off because reduced motion is on'; }
  natural.addEventListener('change', () => { animator.setLife(natural.checked); applyBlink(); wake(); });
  hair.addEventListener('change', () => { life.setQuality(hair.checked ? 2 : 0); wake(); });
  // she glances at what the visitor taps on the controls, then goes back to the visitor
  for (const host of [$('plana-sheet'), document.querySelector('.plana-dock')]) {
    if (!host) continue;
    host.addEventListener('pointerdown', event => { const el = event.target.closest('button, input, summary, label'); if (el) glanceAtElement(el); });
    host.addEventListener('focusin', event => { if (event.target.matches('button, input, summary') && event.target.matches(':focus-visible')) glanceAtElement(event.target); });
  }
}
const STATES = [['idle', 'Idle'], ['walk', 'Walk'], ['run', 'Run'], ['sit', 'Sit'], ['dance', 'Dance']];
const GESTURES = [['wave', 'Wave'], ['fistbump', 'Fist bump'], ['point', 'Point'], ['lookAround', 'Look around']];
function buildMotionUI() {
  if (!animator) return;
  $('plana-motion').hidden = false;
  const add = (host, list, key, run) => {
    for (const [name, label] of list) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset[key] = name;
      b.addEventListener('click', () => { run(name); syncMotionUI(); wake(); });
      host.appendChild(b);
    }
  };
  add($('plana-states'), STATES, 'state', name => animator.go(name));
  add($('plana-gestures'), GESTURES, 'gesture', name => animator.play(name));
  syncMotionUI();
}
function syncMotionUI() {
  if (!animator || $('plana-motion').hidden) return;
  for (const b of $('plana-states').children) b.setAttribute('aria-pressed', String(b.dataset.state === animator.target));
  for (const b of $('plana-gestures').children) b.disabled = !animator.canPlay(b.dataset.gesture);
}
// On a phone (or a short landscape screen) the sheet would cover the dock, so the dock steps aside; on a big screen it stays.
function syncDock() { $('plana-dock').style.visibility = !$('plana-sheet').hidden && (innerWidth < 760 || innerHeight < 600) ? 'hidden' : ''; }
const sliders = new Map();
function buildSliders(gltf) {
  const names = gltf.parser.json.asset.extras.plana.expressions.body_face_targets.filter(name => morphs.has(name) && !/gageye|copy$/.test(name));
  const groups = new Map();
  for (const name of names) { const group = name.split('_')[0].replace('KK ', ''); if (!groups.has(group)) groups.set(group, []); groups.get(group).push(name); }
  const host = $('plana-sliders');
  for (const [group, list] of groups) {
    const heading = document.createElement('h2'); heading.textContent = group; host.appendChild(heading);
    for (const name of list) {
      const label = document.createElement('label'), text = document.createElement('span'), out = document.createElement('output'), input = document.createElement('input');
      text.textContent = name.slice(name.indexOf('_') + 1).replace(/_/g, ' ');
      input.type = 'range'; input.min = 0; input.max = 1; input.step = 0.01; input.value = current[name] || 0; input.setAttribute('aria-label', group + ' ' + text.textContent);
      out.textContent = (+input.value).toFixed(2);
      input.addEventListener('input', () => { const v = +input.value; current[name] = target[name] = v; applyMorph(name, v); out.textContent = v.toFixed(2); wake(); for (const chip of $('plana-presets').children) chip.setAttribute('aria-pressed', 'false'); });
      label.append(text, out, input); host.appendChild(label); sliders.set(name, [input, out]);
    }
  }
}
function syncSliders() { for (const [name, [input, out]] of sliders) { input.value = target[name] || 0; out.textContent = (+input.value).toFixed(2); } }

// ---------- debug overlay (?debug) ----------
function updateDebug(active) {
  const box = $('plana-debug');
  if (box.hidden) box.hidden = false;
  const f = stats.frames.slice(-40); let fps = '-';
  if (f.length > 10) { const span = f[f.length - 1] - f[0], rate = (f.length - 1) * 1000 / span; if (span > 0 && active) fps = rate >= 10 ? rate.toFixed(0) : rate.toFixed(1); }
  const info = renderer.info, heap = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(0) + ' MB' : 'n/a';
  box.textContent = [
    'fps ' + fps + (active ? '' : ' (idle)'), 'draw calls ' + info.render.calls, 'triangles ' + info.render.triangles.toLocaleString(),
    'geometries ' + info.memory.geometries + '  textures ' + info.memory.textures, 'texture est ' + stats.textureMB.toFixed(0) + ' MB (' + (stats.textureCount || 0) + ')',
    'load ' + stats.fetchParse.toFixed(0) + ' ms  first frame ' + stats.firstFrame.toFixed(0) + ' ms', 'pixel ratio ' + renderer.getPixelRatio().toFixed(2) + '  heap ' + heap + (animator ? '\nmotion ' + animator.current + (animator.gesture ? ' + ' + animator.gesture.name : '') + (animator.life ? '  blink ' + animator.life.blink.toFixed(2) + '  hair swing ' + animator.life.secondary.maxSwing.toFixed(1) + '°' : '') + '  guard ' + guard.level + '  setup ' + (stats.animSetup || 0).toFixed(0) + ' ms' : ''), 'render call ' + (stats.cpuMs || 0).toFixed(1) + ' ms (CPU side)', String(stats.gpu).replace(/^ANGLE \(/, '').slice(0, 34)
  ].join('\n');
}

// ---------- motion (./anim) ----------
async function startAnimator() {
  try {
    const { PlanaAnimator } = await import('./anim/controller.js');
    const t0 = performance.now();
    animator = new PlanaAnimator(root, { reducedMotion: REDUCED, seed: params.has('seed') ? +params.get('seed') : undefined, onEvent: () => { syncMotionUI(); wake(); } });
    animator.start('idle');
    stats.animSetup = performance.now() - t0;
    // she now stands in the idle pose instead of the T pose: fit the Full view to that
    root.updateMatrixWorld(true);
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (const key of animator.rig.order) box.expandByPoint(animator.rig.bones[key].node.getWorldPosition(v));
    framing.width = Math.max(0.8, box.max.x - box.min.x + 0.3);
  } catch (error) {
    console.warn('Animation could not start, the model stays in its rest pose.', error);
    animator = null;
  }
}
// Automatic quality guard: if frames keep arriving late while she moves, lower the pixel ratio first, then draw motion at 30 fps.
const guard = { level: 0, sum: 0, n: 0, wait: 2, pr: 0 };
function pixelRatio() { return guard.pr || Math.min(devicePixelRatio || 1, PIXEL_RATIO_CAP); }
function guardQuality(dt) {
  guard.sum += dt; guard.n++;
  if (guard.wait > 0) { guard.wait -= dt; guard.sum = 0; guard.n = 0; return; }
  if (guard.sum < 1.5 || guard.n < 12) return;   // judge on about 1.5 s of frames
  const average = guard.sum / guard.n; guard.sum = 0; guard.n = 0;
  if (average < 0.024 || guard.level >= 3) return;
  guard.level++; guard.wait = 3;
  if (guard.level === 1) { guard.pr = Math.max(1, pixelRatio() - 0.5); animator.life && animator.life.secondary.setQuality(1); }
  else if (guard.level === 2) { guard.pr = 1; animator.life && animator.life.secondary.setQuality(0); }
  else animator.fpsCap = 30;
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(Math.max(1, innerWidth), Math.max(1, innerHeight), false);
}

// ---------- start ----------
function fail(message) {
  $('plana-load-text').textContent = message;
  $('plana-load-fill').parentElement.hidden = true;
  const retry = $('plana-retry'); retry.hidden = false; retry.onclick = () => location.reload();
}

async function start() {
  if (!renderer) return;
  const begin = performance.now();
  resize();
  const gl = renderer.getContext(), debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  if (debugInfo) stats.gpu = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
  let gltf;
  try {
    gltf = await new Promise((resolve, reject) => new GLTFLoader().load('model/' + MODEL, resolve, event => {
      if (event.lengthComputable) $('plana-load-fill').parentElement.style.setProperty('--p', (event.loaded / event.total).toFixed(3));
      else $('plana-load-fill').parentElement.style.setProperty('--p', '.5');
    }, reject));
  } catch (error) {
    console.error(error);
    fail('Plana could not be loaded. Check the connection and try again.');
    return;
  }
  stats.fetchParse = performance.now() - begin;
  prepare(gltf);
  await startAnimator();
  buildUI(gltf);
  controls.target.set(0, framing.bottom + framing.height / 2, 0);
  camera.position.set(0, framing.bottom + framing.height / 2, 6);
  flyTo('full', true);
  // Compile every shader and upload every texture while the loading screen is still up, so the first view does not stall.
  try { await renderer.compileAsync(scene, camera); } catch (error) { console.warn(error); }
  camera.updateMatrixWorld();
  sunView.value.copy(SUN_WORLD).transformDirection(camera.matrixWorldInverse);
  renderer.render(scene, camera);
  ready = true;
  stats.firstFrame = performance.now() - begin;
  $('plana-load').classList.add('done');
  $('plana-dock').hidden = false;
  controls.addEventListener('start', () => { userMovedCamera = true; tween = null; });
  new ResizeObserver(resize).observe(document.body);
  addEventListener('orientationchange', () => setTimeout(resize, 120));
  wake();
  if (DEBUG) window.plana = { THREE, renderer, scene, camera, controls, root, morphs, stats, animator, rig: animator && animator.rig, life: animator && animator.life, guard, glanceAt, setTargets, flyTo, outlines, toonSwaps, sliders, applyMorph, current, target, framing: () => framing };
  document.documentElement.dataset.plana = 'ready';
}
start();
