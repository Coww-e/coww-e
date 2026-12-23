// The stage: one small transparent canvas that holds Plana, moved over the page with a CSS transform (no layout work), one renderer, one animator.
// Everything here is about her body and the screen: loading, drawing, walking to a point, sitting on a ledge, being picked up and put down.
// Where she goes and why is the director's business (director.js); what is on the page is the world's (world.js).
// Positions are viewport pixels with the origin at her feet. Nothing is drawn or simulated while she is hidden or the page is in the background.
import * as THREE from 'three';
import { updateSun, loadModel, prepareModelAsync, Face } from '../core.js';
import { PlanaAnimator } from '../anim/controller.js';
import { seatGeometry } from '../anim/clips.js';
import { yieldMain, pacer } from './pace.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const D2R = Math.PI / 180;
const turn = (from, to) => { let d = (to - from) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
const LOCO = new Set(['walk', 'run']);
const HALF_W = 0.78, TOP_PAD = 0.14, LOW_PAD = 0.28;   // what the canvas shows around her, in metres of the scene

export class Stage {
  // els: { body, canvas, hit }  options: { url, reduced, insets: () => {t,r,b,l} }
  constructor(els, options) {
    this.els = els; this.options = options;
    this.reduced = !!options.reduced;
    this.visible = false; this.running = false; this.ready = false;
    this.x = 0; this.y = 0; this.goal = null; this.speed = 0; this.moveT = 0;
    this.yaw = 0; this.yawGoal = 0; this.side = 1;
    this.anchor = null; this.scrollDirty = false; this.scrollAt = -1e9; this.trackAt = -1e9; this.edges = null;
    this.drag = null; this.dragged = false;
    this.last = 0; this.acc = 0; this.dirty = true;
    this.counts = { frames: 0, updates: 0, renders: 0, loops: 0 };   // for tests
    this.onTick = null; this.onTap = null; this.onDrop = null; this.onGrab = null; this.onMoved = null;
    this.guard = { level: 0, sum: 0, n: 0, wait: 2, pr: 0 };
    this.eye = new THREE.Vector3(0, 1.3, 2.6);
    this._v = new THREE.Vector3();
    this.frame = this.frame.bind(this);
  }

  // ---------- loading ----------
  async load() {
    const debugMark = name => {
      if (new URLSearchParams(location.search).has('planaDebug')) performance.mark('plana:' + name);
    };
    debugMark('load:start');
    const { canvas } = this.els;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: false, depth: true, powerPreference: 'default' });
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    const gltf = await loadModel(this.options.url, undefined, this.options.ahead);
    this.options.ahead = null;                                 // the downloaded bytes are not kept
    debugMark('load:model-ready');
    await yieldMain();                                         // from here to her first picture the work is cut into pieces: taps and scrolls are answered in between
    const model = await prepareModelAsync(gltf, this.scene);
    debugMark('load:prepared');
    await yieldMain();
    this.root = model.root; this.framing = model.framing;
    // Black dots were seen along the hair on a real phone: at this small size the outline pass on the thin hair ribbons fights the hair surface in the depth buffer.
    // The hair is drawn without that pass here (the body, clothes and face keep their outlines); the viewer at /plana/ is unchanged.
    for (const o of model.outlines) if (/hair/i.test(o.name)) o.visible = false;
    // The ring above her head is black here (asked for): its own material (used by nothing else) loses its texture and takes a flat black. The GLB file is not touched.
    for (const m of model.skinned) if (/^Plana_halo/.test(m.name) && m.material) { m.material.map = null; m.material.color.set(0x000000); m.material.needsUpdate = true; this.halo = m; }
    this.face = new Face(model.morphs, { reduced: this.reduced });
    this.animator = new PlanaAnimator(this.root, { reducedMotion: this.reduced, onEvent: () => this.wake() });
    this.animator.start('idle');
    this.face.animator = this.animator;
    debugMark('load:animator-ready');
    await yieldMain();
    this.geo = {}; for (const pose of ['perch', 'cross', 'stretch']) { this.geo[pose] = seatGeometry(this.animator.rig, pose); await yieldMain(); }
    this.boxes = new Map();
    this.H = Math.max(1, this.framing.height);
    this.camera = new THREE.OrthographicCamera(-HALF_W, HALF_W, this.H + TOP_PAD, -LOW_PAD, 3.4, 6.8);   // she fits inside about 1.6 m either side of z = 0: a tight depth range keeps the depth buffer precise on phones
    this.camera.position.set(0, 0, 5);
    this.canvasEl = canvas;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.contextLost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.contextLost = false; this.dirty = true; this.wake(); });
    this.bindDrag();
    // A tap on the page comes first: for a moment her picture is not redrawn, so the page's answer reaches the screen sooner. Taps and drags on her are not held.
    this.holdUntil = 0;
    const hold = e => { if (!this.drag && !(this.els.layer && this.els.layer.contains(e.target))) this.holdUntil = performance.now() + 250; };
    for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, hold, { capture: true, passive: true });
    this.resize();
    this.animator.apply(0);
    updateSun(this.camera);
    debugMark('load:compile-start');
    try { await this.renderer.compileAsync(this.scene, this.camera); } catch (error) { console.warn(error); }
    debugMark('load:compile-done');   // shaders are ready before she appears
    debugMark('load:warm-start');
    try { await this.warm(); } catch (error) { console.warn(error); }
    debugMark('load:warm-done');                                              // so are her textures, face shapes and skeleton
    this.ready = true;
    this.renderer.render(this.scene, this.camera);
    debugMark('load:complete');
  }
  // The first draw of a model this size uploads all its textures, builds the face-shape data and links the shaders in one go, which froze the page for a moment.
  // Drawing her one piece at a time (the canvas is not on screen yet) does the same work in small steps, with a pause between them for taps and scrolls.
  async warm() {
    const pieces = []; this.root.traverse(o => { if (o.isMesh) pieces.push([o, o.visible]); });
    const pause = pacer(8);
    try {
      for (const [mesh] of pieces) mesh.visible = false;
      for (const [mesh, was] of pieces) {
        if (!was) continue;
        mesh.visible = true; this.renderer.render(this.scene, this.camera); mesh.visible = false;
        await pause();
      }
    } finally { for (const [mesh, was] of pieces) mesh.visible = was; }
  }

  // ---------- size and the screen ----------
  // the character is a fraction of the screen height, so a phone and a desktop both get a figure of a sensible size
  // The height she is sized from. On a phone the browser's own bars (address bar, bottom bar) slide away and back while the page scrolls, and every time they do the page
  // gets a tenth taller or shorter; sized from the current height she would grow and shrink with every scroll. So on a touch screen the height she was sized from stays while
  // the width is the same and the height moves by less than a fifth (the bars); a turn of the phone or any bigger change (split screen, a keyboard that resizes the page) counts.
  sizeHeight() {
    const w = innerWidth, h = innerHeight, b = this.sizeBasis;
    const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    if (touch && b && b.w === w && Math.abs(h - b.h) <= 0.2 * b.h) return b.h;
    this.sizeBasis = { w, h };
    return h;
  }
  resize() {
    if (!this.H) return;
    const vh = this.sizeHeight(), goal = this.goal, oldS = this.s;     // a walk that is under way when the screen turns goes on (to a point that is still on the screen)
    this.charPx = clamp(vh * 0.16, 96, 190);
    this.charPx = Math.min(this.charPx, vh * 0.34);
    this.s = this.charPx / this.H;                                  // pixels per metre of the scene
    const w = Math.round(2 * HALF_W * this.s), h = Math.round((this.H + TOP_PAD + LOW_PAD) * this.s), pr = this.guard.pr || Math.min(devicePixelRatio || 1, 2);
    const same = w === this.cw && h === this.ch && pr === this.pr;   // the page moved (the browser bars) but she is the same size: leave the canvas alone, a resize would clear it
    this.cw = w; this.ch = h;
    this.feet = { x: w / 2, y: (this.H + TOP_PAD) * this.s };       // where her feet are inside the canvas
    if (!same) {
      const { body, canvas } = this.els;
      body.style.width = w + 'px'; body.style.height = h + 'px';
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      this.pr = pr;
      this.renderer.setPixelRatio(this.pr);
      this.renderer.setSize(w, h, false);
    }
    // Geometry is scale-dependent even when rounded canvas dimensions are unchanged.
    if (!this.footprint || oldS !== this.s) {
      this.footprint = { w: Math.round(0.46 * this.s), h: Math.round(this.H * this.s * 0.97) };
      this.boxes.clear();
    }
    this.layoutHit();
    this.clampInside();
    this.dirty = true; this.place(this.x, this.y);
    if (goal) { this.goal = goal; if (oldS) goal.v *= this.s / oldS; }   // place() ends a walk; the ground speed follows the new size of the figure
    this.wake();
  }
  layoutHit() {
    const { hit } = this.els, s = this.s, sit = this.anchor && this.sit;
    const w = 0.44 * s;
    let cx = this.feet.x, top = 0, h = this.H * s;
    if (sit) {                                                      // seated: the grab area is the body above the surface, and the legs only when they hang
      const m = this.seatBox(sit.pose, sit.yaw), seat = this.feet.y - m.oy;
      cx = this.feet.x + m.hipDx; top = seat - m.up; h = m.up + (sit.pose === 'perch' ? m.down : 0.06 * s);
    } else top = this.feet.y - h;
    hit.style.width = w + 'px'; hit.style.height = h + 'px';
    hit.style.left = (cx - w / 2) + 'px'; hit.style.top = top + 'px';
  }
  // How much room a seated pose takes, in pixels around the seat point (where the hips meet the surface; x to the right, y down, so above the surface is negative):
  // the whole figure, the body above the surface (up, bx), what is below it (down, lx: the legs when they hang, otherwise only the skirt), what rests on the surface (sup),
  // and where her standing origin is from the seat (ox, oy) so she can walk to the right place first. Measured from the pose itself; hair is not counted.
  seatBox(pose, yaw) {
    const key = pose + ':' + Math.round(yaw / D2R), known = this.boxes.get(key);
    if (known) return known;
    const g = this.geo[pose], s = this.s, c = Math.cos(yaw), n = Math.sin(yaw), ax = Math.abs(c), an = Math.abs(n);
    const hx = g.hip.x * c + g.hip.z * n, contact = g.hip.y - g.sink;
    const rel = q => ({ x: q.x * c + q.z * n - hx, y: q.y - contact });             // metres from the seat point, x to the right, y up
    const up = [], low = [];
    for (const q of g.pts) (rel(q).y >= -0.02 ? up : low).push(rel(q));
    const torso = 0.2 * ax + 0.12 * an;
    let bx0 = -torso, bx1 = torso, lx0 = -0.3, lx1 = 0.3, down = 0.17;                // torso and arms; the skirt
    for (const q of up) { bx0 = Math.min(bx0, q.x - 0.08); bx1 = Math.max(bx1, q.x + 0.08); }
    for (const q of low) { lx0 = Math.min(lx0, q.x - 0.08); lx1 = Math.max(lx1, q.x + 0.08); down = Math.max(down, -q.y + 0.07); }
    const SUPPORT = { perch: [-0.12, 0.3, 0.12], cross: [-0.12, 0.3, 0.32], stretch: [-0.12, 0.62, 0.1] }[pose];   // what rests on the surface: z from, z to, half width (model space around the hips)
    let sup0 = 1e9, sup1 = -1e9;
    for (const ox of [-SUPPORT[2], SUPPORT[2]]) for (const oz of [SUPPORT[0], SUPPORT[1]]) { const x = ox * c + oz * n; sup0 = Math.min(sup0, x); sup1 = Math.max(sup1, x); }
    const top = 0.72, px = v => v * s;
    const x0 = Math.min(bx0, lx0), x1 = Math.max(bx1, lx1);
    const box = { x0: px(x0), x1: px(x1), up: px(top), down: px(down), bx0: px(bx0), bx1: px(bx1), lx0: px(lx0), lx1: px(lx1), sup0: px(sup0), sup1: px(sup1), hang: 0.05 * s, hx0: px(-0.25 * n - 0.15), hx1: px(-0.25 * n + 0.15), hdown: px(0.45),
      ox: -px(hx), oy: px(contact), hipDx: px(hx) };
    this.boxes.set(key, box);
    return box;
  }
  bounds() {
    const i = this.options.insets ? this.options.insets() : { t: 0, r: 0, b: 0, l: 0 }, fp = this.footprint, m = 6;
    return { minX: i.l + m + fp.w / 2, maxX: innerWidth - i.r - m - fp.w / 2, minY: i.t + m + fp.h, maxY: innerHeight - i.b - m };
  }
  clampInside() {
    const b = this.bounds(), g = this.goal;
    this.x = clamp(this.x, b.minX, Math.max(b.minX, b.maxX)); this.y = clamp(this.y, b.minY, Math.max(b.minY, b.maxY));
    if (g) { g.x = clamp(g.x, b.minX, Math.max(b.minX, b.maxX)); g.y = clamp(g.y, b.minY, Math.max(b.minY, b.maxY)); }   // a walk that began before the screen turned does not end off the screen
  }
  write() {
    // one transform for the canvas and the grab area; rounded so a still figure never shimmers
    const x = Math.round((this.x - this.feet.x) * 4) / 4, y = Math.round((this.y - this.feet.y) * 4) / 4;
    this.els.body.style.transform = `translate3d(${x}px,${y}px,0)`;
    if (this.onMoved) this.onMoved();                              // the talk panel (if one is open) follows her
  }
  place(x, y) { this.x = x; this.y = y; this.goal = null; this.speed = 0; this.write(); }

  // ---------- showing and hiding ----------
  show() {
    if (this.visible || !this.ready) return;
    this.visible = true; this.animator.setPaused(false); this.dirty = true;
    this.els.body.classList.add('is-on');
    this.wake();
  }
  hide() {
    this.visible = false; this.running = false; this.animator.setPaused(true);   // no more frames, no more animation updates
    this.cancelDrag();
    this.els.body.classList.remove('is-on');
  }
  wake() {
    if (this.running || !this.visible || !this.ready || document.hidden) return;
    this.running = true; this.last = 0; this.counts.loops++;     // the first frame measures from its own timestamp, never from a stale clock
    requestAnimationFrame(this.frame);
  }

  // ---------- what she does ----------
  // Walk (or run) to a point on the screen. The ground speed follows the clip so the feet do not slide.
  walkTo(x, y, { run = false, onArrive = null } = {}) {
    this.els.hit.classList.remove('is-over');
    const b = this.bounds();
    x = clamp(x, b.minX, Math.max(b.minX, b.maxX)); y = clamp(y, b.minY, Math.max(b.minY, b.maxY));
    if (this.reduced) { this.place(x, y); if (onArrive) onArrive(); return; }
    this.anchor = null;
    const mode = run ? 'run' : 'walk';
    const k = run ? 0.85 + 0.25 * Math.random() : 0.85 + 0.3 * Math.random();
    this.goal = { x, y, v: this.animator.clipSpeed(mode) * this.s * k, onArrive };
    this.moveT = 0; this.mode = mode;
    this.animator.setSpeed(this.goal.v / this.s);
    this.animator.go(mode, 0.25);
    this.wake();
  }
  stopWalk() { const g = this.goal; this.goal = null; this.speed = 0; this.animator.go('idle', 0.3); return g; }
  // face the way she is heading while she walks; at rest she turns three quarters towards the visitor
  headingFor(dx, dy) {
    if (Math.abs(dx) > 1) this.side = dx > 0 ? 1 : -1;
    return Math.atan2(dx, dy > 0 ? dy * 0.6 : dy * 0.35);
  }
  restYaw() { return this.side * 28 * D2R; }
  // Sit down on a seat (world.seats): she is already standing at its stand point. She is anchored to the surface she sits on, so she moves with it when the page scrolls.
  sitAt(seat, r) {
    this.side = seat.yaw >= 0 ? 1 : -1;
    this.yawGoal = seat.yaw;
    this.sit = { pose: seat.pose, yaw: seat.yaw };
    const t = seat.track ? seat.track() : null;                     // a seat on a part of an element (the album sleeve) is anchored to that part: it moves and grows with it
    this.anchor = t ? { el: seat.el, track: seat.track, fx: (this.x - t.x) / t.w, dy: 0, s0: this.s } : { el: seat.el, dx: this.x - r.left, dy: this.y - r.top, s0: this.s };
    this.animator.go(seat.pose);
    this.layoutHit();
  }
  leaveLedge() { this.anchor = null; this.els.hit.classList.remove('is-over'); this.yawGoal = this.restYaw(); this.animator.go('idle'); this.layoutHit(); }
  get perched() { return !!this.anchor; }
  // look at a place on the screen for a moment (a pointer, a tap, a panel)
  lookAtScreen(px, py, seconds = 1.5) {
    const life = this.animator && this.animator.life;
    if (!life || !life.want || !this.visible) return;
    life.lookAt(this._v.set((px - this.x) / this.s, (this.y - py) / this.s, 0.7), seconds);
    this.wake();
  }
  gesture(name, params) { return this.animator.canPlay(name) ? this.animator.play(name, params) : false; }

  // ---------- picking her up ----------
  bindDrag() {
    const { hit } = this.els;
    hit.addEventListener('pointerdown', e => {
      if (e.button > 0 || this.drag) return;
      e.preventDefault();                                          // no text selection, no focus change, no click on what is underneath
      try { hit.setPointerCapture(e.pointerId); } catch (_) { /* a pointer that is already gone */ }
      this.drag = { id: e.pointerId, ox: this.x - e.clientX, oy: this.y - e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false, tx: this.x, ty: this.y };
      hit.classList.add('is-held');
      if (this.onGrab) this.onGrab();
      this.wake();
    });
    hit.addEventListener('pointermove', e => {
      const d = this.drag; if (!d || d.id !== e.pointerId) return;
      e.preventDefault();
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) {
        d.moved = true;
        this.goal = null; this.speed = 0;
        if (this.anchor) this.leaveLedge();
        else if (this.animator.target !== 'idle') this.animator.go('idle', 0.25);
        this.yawGoal = this.restYaw();
      }
      if (d.moved) { const b = this.bounds(); d.tx = clamp(e.clientX + d.ox, b.minX, Math.max(b.minX, b.maxX)); d.ty = clamp(e.clientY + d.oy, b.minY, Math.max(b.minY, b.maxY)); this.wake(); }
    }, { passive: false });
    const end = e => {
      const d = this.drag; if (!d || d.id !== e.pointerId) return;
      this.endDrag(e.type === 'pointerup');
    };
    hit.addEventListener('pointerup', end); hit.addEventListener('pointercancel', end); hit.addEventListener('lostpointercapture', end);
    hit.addEventListener('contextmenu', e => e.preventDefault());
    hit.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); });   // nothing under her ever receives the tap
  }
  endDrag(success) {
    const d = this.drag; if (!d) return;
    this.drag = null; this.els.hit.classList.remove('is-held');
    if (d.moved) { this.x = d.tx; this.y = d.ty; this.write(); if (this.onDrop) this.onDrop(); }
    else if (success && performance.now() - d.t < 450 && this.onTap) this.onTap();
    this.wake();
  }
  cancelDrag() { if (this.drag) this.endDrag(false); }

  // ---------- the loop ----------
  frame(now) {
    if (!this.visible || document.hidden) { this.running = false; return; }   // nothing is drawn or simulated in the background; visibilitychange restarts it
    const dt = this.last ? clamp((now - this.last) / 1000, 0, 0.1) : 1 / 60; this.last = now;
    this.counts.frames++;
    let again = false;
    const held = now < this.holdUntil;                  // a tap on the page is being answered
    if (this.onTick) this.onTick(dt);
    if (this.move(dt)) again = true;
    if (this.face.moving) { this.face.step(dt); again = true; this.dirty = true; }
    const a = this.animator;
    if (a.active) {
      again = true; this.acc += dt;
      if (!held && this.acc >= 1 / a.renderFps - 0.004) {
        this.feedEye();
        a.update(this.acc); this.counts.updates++; this.acc = 0;
        this.face.applyBlink(); this.dirty = true;
      }
      this.guardQuality(dt);
    }
    if (this.dirty && held) again = true;               // drawn as soon as the hold is over
    else if (this.dirty && this.ready && !this.contextLost) {
      this.dirty = false;
      this.renderer.render(this.scene, this.camera); this.counts.renders++;
    }
    if (again) requestAnimationFrame(this.frame); else this.running = false;
  }
  feedEye() {
    const vw = innerWidth, vh = innerHeight, e = this.eye;
    e.set(clamp((vw * 0.5 - this.x) / this.s * 0.5, -1.5, 1.5), this.H * 0.9 + clamp((vh * 0.4 - (this.y - this.charPx * 0.9)) / this.s * 0.3, -0.8, 0.8), 2.6);
    this.face.feed(e);
  }
  // position, heading and the grab. Returns true while anything is still moving.
  move(dt) {
    let busy = false;
    const life = this.animator.life;
    const d = this.drag;
    if (d && d.moved) {
      const k = 1 - Math.exp(-dt * 22);
      this.x += (d.tx - this.x) * k; this.y += (d.ty - this.y) * k; busy = true;
      this.write(); this.dirty = true;
    } else if (this.goal && (LOCO.has(this.animator.current) || this.reduced)) {
      const g = this.goal, dx = g.x - this.x, dy = g.y - this.y, dist = Math.hypot(dx, dy);
      this.moveT += dt;
      if (dist < 1.5) {
        this.x = g.x; this.y = g.y; this.goal = null; this.speed = 0; this.write();
        this.animator.go('idle', 0.3); this.yawGoal = this.restYaw();
        if (g.onArrive) g.onArrive();
      } else {
        const ramp = clamp(this.moveT / 0.4, 0.25, 1), brake = clamp(dist / (g.v * 0.4 + 6), 0.3, 1);
        this.speed = g.v * ramp * brake;
        if (Math.abs(this.speed / this.s - this.animator.speed) > 0.05) this.animator.setSpeed(this.speed / this.s);
        const step = Math.min(dist, this.speed * dt);
        this.x += dx / dist * step; this.y += dy / dist * step;
        this.yawGoal = this.headingFor(dx, dy);
        this.write(); this.dirty = true; busy = true;
      }
    } else if (this.goal) busy = true;                              // waiting for the walk to start (a stand-up or a crossfade comes first)
    if (this.anchor && this.anchor.track && performance.now() - this.trackAt > 300) { this.trackAt = performance.now(); this.scrollDirty = true; }   // the picture can change size without a scroll (the browser's address bar slides away, the cover loads)
    if (this.anchor && this.scrollDirty) { this.scrollDirty = false; this.followAnchor(); }
    // she turns to her heading; she looks at the visitor less while she is on her way
    if (this.yaw !== this.yawGoal) {
      const delta = turn(this.yaw, this.yawGoal);
      if (Math.abs(delta) < 0.002) this.yaw = this.yawGoal; else this.yaw += delta * (1 - Math.exp(-dt * 7));
      this.root.rotation.y = this.yaw; this.dirty = true; busy = true;
    }
    if (life) life.eyeContact = this.goal ? 0.3 : 0.9;
    return busy;
  }
  // A perched figure rides her seat while the page scrolls under her, all the way: she does not get up because of scrolling.
  // Only when the seat is about to leave the screen (her head reaches the top, the seat reaches the bottom, the card is gone) is the seat given up, and the director sends her running back into view.
  // edges(el): the part of the screen that is really page (below a sticky header, above the player), given by the director; the seat she sits on itself never counts.
  followAnchor() {
    const an = this.anchor, el = an.el;
    if (!el || !el.isConnected) { this.leaveSeat('gone'); return; }
    const r = el.getBoundingClientRect();
    const t = an.track ? an.track() : null, k = this.s / an.s0, fp = this.footprint, m = this.sit ? this.seatBox(this.sit.pose, this.sit.yaw) : { up: fp.h * 0.55, oy: 0, hipDx: 0 };
    const x = t ? t.x + an.fx * t.w : r.left + an.dx * k, y = t ? t.y + m.oy : r.top + an.dy * k;   // the offsets are in pixels of the figure's size when she sat down: they follow it when the screen (and so the figure) changes size; on the sleeve she sits exactly on its top edge
    const e = this.edges ? this.edges(el) : { top: 0, bottom: innerHeight }, seatY = y - m.oy, seatX = x + m.hipDx, head = seatY - m.up, low = seatY + (this.sit && this.sit.pose === 'perch' ? m.down : 0);
    if (r.height < 1 || head < 1 || seatY > innerHeight - 2 || seatX < -fp.w * 0.3 || seatX > innerWidth + fp.w * 0.3) { this.leaveSeat('away'); return; }
    this.els.hit.classList.toggle('is-over', head < e.top || low > e.bottom);   // past a sticky bar or the player she can still be seen, but she cannot be grabbed (and never catches a tap meant for it)
    if (Math.abs(x - this.x) > 0.2 || Math.abs(y - this.y) > 0.2) { this.x = x; this.y = y; this.write(); }
  }
  leaveSeat(why) {
    this.anchor = null; this.els.hit.classList.remove('is-over'); this.animator.go('idle'); this.yawGoal = this.restYaw(); this.layoutHit();
    if (this.onLost) this.onLost(why);
  }
  scrolled() { if (this.anchor) { this.scrollDirty = true; this.scrollAt = performance.now(); this.wake(); } }

  // If frames keep arriving late while she moves: lower the pixel ratio and the hair first, then draw motion at 30 fps.
  guardQuality(dt) {
    const g = this.guard;
    g.sum += dt; g.n++;
    if (g.wait > 0) { g.wait -= dt; g.sum = 0; g.n = 0; return; }
    if (g.sum < 1.5 || g.n < 12) return;
    const average = g.sum / g.n; g.sum = 0; g.n = 0;
    if (average < 0.024 || g.level >= 3) return;
    g.level++; g.wait = 3;
    if (g.level === 1) { g.pr = Math.max(1, this.pr - 0.5); this.animator.life && this.animator.life.secondary.setQuality(1); }
    else if (g.level === 2) { g.pr = 1; this.animator.life && this.animator.life.secondary.setQuality(0); }
    else this.animator.fpsCap = 30;
    this.pr = g.pr || this.pr; this.renderer.setPixelRatio(this.pr); this.renderer.setSize(this.cw, this.ch, false); this.dirty = true;
  }
}
