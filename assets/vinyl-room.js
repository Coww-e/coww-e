/* COWCOS Music — the 3D record and sleeve shown inside the music viewer.
   It only draws. Playback is read from the existing #persistentAudio element and never touched.
   archive.js re-renders the viewer markup for every track, so this file keeps one renderer per open viewer
   and moves its canvas into the new markup instead of building a second one. If Three.js or WebGL is not
   available the flat picture in the markup (#vinylFallback) stays visible and nothing else is affected. */
(() => {
  'use strict';
  const dialog = document.getElementById('entryViewer');
  const audio = document.getElementById('persistentAudio');
  if (!dialog || !audio) return;

  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
  const SPIN = 2.35; // radians per second, clockwise as seen from the front
  const FRAME_INTERVAL = 1000 / 30; // cap GPU rendering at 30 fps; the record still advances by elapsed time
  const FIT_SPACE = 1.113; // the pair and its shadow fill about 90% of the plate's limiting side (was 1.18, so the artwork is 6% bigger)
  const FADE_MS = 420; // how long one cover takes to give way to the next, on the sleeve itself
  const SLOW_ART_MS = 900; // a cover that is later than this lets the flat picture of the new cover take over
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let THREE = null;
  let threePromise = null;
  let gl = null; // renderer, scene, canvas and every GPU resource of the open viewer; null when closed
  let active = false; // the viewer dialog is open on a music entry
  let openSeq = 0; // lets a late Three.js download notice that a newer open or a close happened
  let artSeq = 0; // same idea for artwork downloads
  let notice = ''; // a one-off message for the status label, such as a missing cover
  let frame = 0;
  let lastTime = 0;
  let lastRender = 0;
  let observer = null;
  let fadeFrame = 0;
  let slowTimer = 0;

  const loadThree = () => threePromise || (threePromise = import(THREE_URL)
    .then(module => (THREE = module))
    .catch(error => {
      console.warn('[COWCOS vinyl] Three.js could not load, using the flat view:', error);
      threePromise = null; // try again the next time the viewer opens
      return null;
    }));

  const stageNode = () => document.getElementById('vinylStage');
  let viewState = 'loading'; // what the stage last showed: 'ready' means the 3D picture was on screen
  const setView = view => { viewState = view; const stage = stageNode(); if (stage) stage.dataset.view = view; };
  const setLive = text => { const node = document.getElementById('vinylLiveState'); if (node && node.textContent !== text) node.textContent = text; }; // read out by screen readers

  // The record turns only while the track that is open in the viewer is really playing (not while it is buffering or paused).
  const selectedTrackActive = () => Boolean(audio.dataset.entryId) && audio.dataset.entryId === dialog.dataset.entryId && !audio.paused && !audio.ended;
  const isPlaying = () => selectedTrackActive() && audio.readyState >= 3;
  const liveText = () => notice || (isPlaying() ? 'Playing' : selectedTrackActive() ? 'Buffering' : 'Paused');

  /* ---------- scene ---------- */

  function makeRecordTexture() {
    const size = 768, mid = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    g.fillStyle = '#0b0c0f';
    g.fillRect(0, 0, size, size);
    let seed = 7; // fixed seed: every record has the same grooves
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.lineWidth = 1.2;
    for (let r = mid * 0.36; r < mid * 0.985; r += 2.2) {
      const shade = 22 + Math.floor(random() * 22);
      g.strokeStyle = 'rgb(' + shade + ',' + (shade + 1) + ',' + (shade + 5) + ')';
      g.beginPath(); g.arc(mid, mid, r, 0, Math.PI * 2); g.stroke();
    }
    g.strokeStyle = '#07080a'; g.lineWidth = 6; // the smooth gaps between tracks
    for (const f of [0.5, 0.64, 0.79, 0.9]) { g.beginPath(); g.arc(mid, mid, mid * f, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = '#b8aa91'; // paper label
    g.beginPath(); g.arc(mid, mid, mid * 0.33, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(225,216,199,.8)'; g.lineWidth = 3;
    g.beginPath(); g.arc(mid, mid, mid * 0.305, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(56,48,36,.78)'; g.lineCap = 'round'; // printed lines on the label, so the turning is visible
    g.lineWidth = 8; g.beginPath(); g.arc(mid, mid, mid * 0.22, -0.7, 1.0); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.arc(mid, mid, mid * 0.14, 2.3, 3.5); g.stroke();
    g.fillStyle = '#050506';
    g.beginPath(); g.arc(mid, mid, mid * 0.03, 0, Math.PI * 2); g.fill();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function buildScene(renderer) {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);

    scene.add(new THREE.HemisphereLight(0xf3efe8, 0x1a1814, 1.7));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(-1.4, 4.4, 6); // high and nearly in front, so the shadow falls below the pair instead of off to one side
    key.castShadow = true;
    Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 24 });
    key.shadow.mapSize.set(384, 384);
    key.shadow.radius = 8; // soft edge for the drop shadow
    key.shadow.blurSamples = 8;
    key.shadow.bias = -0.0004;
    scene.add(key);
    // A close light placed where the record's gloss catches it, so the disc shows a sheen instead of flat black.
    const sheen = new THREE.PointLight(0xf2ece0, 70, 0, 2);
    sheen.position.set(3.4, 2.2, 2.2);
    scene.add(sheen);

    // The only thing behind the objects is an invisible wall that shows their shadow on the plate colour.
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ color: 0x3b3226, opacity: 0.26 }));
    wall.position.z = -0.5;
    wall.receiveShadow = true;
    scene.add(wall);

    // Both objects hang from one pivot that is not turned at all: the sleeve faces the camera head-on, so its edges are exactly
    // horizontal and vertical, and the record sits on the sleeve's own centre line.
    const pivot = new THREE.Group();
    scene.add(pivot);

    // Sleeve: a thin box whose front face (+z) carries the cover.
    const edge = new THREE.MeshStandardMaterial({ color: 0x3b3e44, roughness: 0.7 });
    // Unlit and not tone-mapped, so the cover shows its own colours exactly instead of the stage lighting's.
    const front = new THREE.MeshBasicMaterial({ color: 0xb9b3a7, toneMapped: false });
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.55, 0.05), [edge, edge, edge, edge, front, edge]);
    sleeve.position.set(-0.55, 0, 0);
    sleeve.castShadow = true;
    pivot.add(sleeve);
    // The cover that is leaving lies on the sleeve's face, a hair in front of it, and fades out while the new cover shows through.
    // Both are drawn by the same camera in the same place, so a hand-off from one song to the next can never shift or double up.
    const ghost = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55, 2.55),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    );
    ghost.position.set(sleeve.position.x, 0, 0.0265);
    ghost.visible = false;
    pivot.add(ghost);

    // Record: a separate object behind the sleeve, slid out to the right. Its front face is 0.035 behind the sleeve's back face,
    // so they never touch. The group's z axis is the record's own axis, so rotation.z spins it around its centre.
    const record = new THREE.Group();
    record.position.set(0.84, 0, -0.075);
    pivot.add(record);
    const side = new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.45, metalness: 0.3 });
    const face = new THREE.MeshPhysicalMaterial({ map: makeRecordTexture(), roughness: 0.3, metalness: 0.55, anisotropy: 0.9, clearcoat: 0.5, clearcoatRoughness: 0.22 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.03, 96, 1), [side, face, face]);
    disc.rotation.x = Math.PI / 2; // cylinder axis y -> z
    disc.castShadow = true;
    record.add(disc);

    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.VSMShadowMap;
    renderer.shadowMap.autoUpdate = false; // nothing that casts a shadow moves (a turning disc has the same outline), so draw it once
    renderer.shadowMap.needsUpdate = true;
    // The points that must stay inside the picture: the sleeve's corners and the record's rim, in turned world space.
    pivot.updateMatrixWorld(true);
    const points = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      points.push(new THREE.Vector3(x * 1.275, y * 1.275, z * 0.025).add(sleeve.position).applyMatrix4(pivot.matrixWorld));
    }
    for (let i = 0; i < 48; i++) for (const z of [-0.015, 0.015]) {
      const a = (i / 48) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(a) * 1.18, Math.sin(a) * 1.18, z).add(record.position).applyMatrix4(pivot.matrixWorld));
    }
    // The drop shadow falls mostly below the pair on the wall (with its soft edge); it must stay inside the picture, but the pair
    // itself is what gets centred sideways, so the shadow is kept as a separate set.
    const shadowPoints = points.map(p => new THREE.Vector3(p.x + 0.37, p.y - 0.62, -0.5));
    const bounds = new THREE.Box3().setFromPoints(points.concat(shadowPoints));
    return { scene, camera, record, front, ghost, points, shadowPoints, centre: bounds.getCenter(new THREE.Vector3()) };
  }

  // Some drivers ignore the antialias request; then the canvas is drawn at a higher pixel ratio instead, so edges are still smooth.
  function hasMultisampling(renderer) {
    const attributes = renderer.getContext().getContextAttributes && renderer.getContext().getContextAttributes();
    return !attributes || attributes.antialias !== false;
  }

  function createGL(canvas) {
    let renderer;
    try {
      // Probe first so unsupported browsers can keep the flat artwork without Three.js
      // logging a WebGL creation error to the console.
      const attributes = { alpha: true, antialias: true, powerPreference: 'low-power', stencil: false };
      const context = canvas.getContext('webgl2', attributes) || canvas.getContext('webgl', attributes);
      if (!context) return null;
      renderer = new THREE.WebGLRenderer({
        canvas,
        context,
        ...attributes
      });
    } catch (error) {
      console.warn('[COWCOS vinyl] WebGL is not available, using the flat view:', error);
      return null;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    const state = Object.assign(
      { renderer, canvas, lost: false, w: 0, h: 0, dpr: 0, aa: hasMultisampling(renderer), art: { url: null, state: 'none', texture: null } },
      buildScene(renderer)
    );
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    return state;
  }

  function teardown() {
    stopLoop();
    finishFade();
    clearTimeout(slowTimer);
    if (observer) { observer.disconnect(); observer = null; }
    artSeq++; // an artwork still downloading is dropped when it arrives
    if (!gl) return;
    const { renderer, canvas, scene, art } = gl;
    gl = null;
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    scene.traverse(object => {
      if (object.geometry) object.geometry.dispose();
      for (const material of [].concat(object.material || [])) {
        if (material.map) material.map.dispose();
        material.dispose();
      }
    });
    if (art.texture) art.texture.dispose();
    renderer.dispose();
    renderer.forceContextLoss(); // hand the GPU context back now; phones allow only a handful
  }

  /* ---------- size and camera ---------- */

  function placeCamera() {
    const { camera, centre, points, shadowPoints } = gl;
    // Look straight down -z, then move back until the pair and its shadow fit (with FIT_SPACE to spare). Sideways the pair itself is
    // centred, so the sleeve and the record have equal margins left and right; up and down the pair and its shadow are centred together.
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const probe = new THREE.Vector3();
    let x = centre.x, y = centre.y, distance = 6;
    camera.rotation.set(0, 0, 0);
    for (let step = 0; step < 6; step++) {
      camera.position.set(x, y, centre.z + distance);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, allMinX = Infinity, allMaxX = -Infinity;
      for (const p of points) {
        probe.copy(p).project(camera);
        minX = Math.min(minX, probe.x); maxX = Math.max(maxX, probe.x);
        minY = Math.min(minY, probe.y); maxY = Math.max(maxY, probe.y);
      }
      allMinX = minX; allMaxX = maxX;
      for (const p of shadowPoints) {
        probe.copy(p).project(camera);
        allMinX = Math.min(allMinX, probe.x); allMaxX = Math.max(allMaxX, probe.x);
        minY = Math.min(minY, probe.y); maxY = Math.max(maxY, probe.y);
      }
      const middleX = (minX + maxX) / 2;
      x += middleX * distance * t * camera.aspect;
      y += ((minY + maxY) / 2) * distance * t;
      distance *= Math.max(allMaxX - middleX, middleX - allMinX, (maxY - minY) / 2) * FIT_SPACE;
    }
    camera.position.set(x, y, centre.z + distance);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }

  function render() {
    if (gl && !gl.lost) gl.renderer.render(gl.scene, gl.camera);
  }

  function fit() {
    if (!gl) return;
    const stage = gl.canvas.parentElement;
    if (!stage || !stage.clientWidth || !stage.clientHeight) return;
    const w = stage.clientWidth, h = stage.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.35 : 1.6);
    if (w !== gl.w || h !== gl.h || dpr !== gl.dpr) {
      gl.w = w; gl.h = h; gl.dpr = dpr;
      gl.renderer.setPixelRatio(dpr);
      gl.renderer.setSize(w, h, false); // the canvas is sized by CSS; this only sets its pixel buffer
      gl.camera.aspect = w / h;
      placeCamera();
    }
    render(); // setSize clears the buffer, so draw again before the next paint
  }

  /* ---------- artwork ---------- */

  function squareTexture(image) {
    // Cover-crop to a square (never stretch) and keep the texture at 1024px or less.
    const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
    const crop = Math.min(iw, ih), out = Math.min(768, crop);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = out;
    canvas.getContext('2d').drawImage(image, (iw - crop) / 2, (ih - crop) / 2, crop, crop, 0, 0, out, out);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, gl.renderer.capabilities.getMaxAnisotropy() || 1);
    return texture;
  }

  // Ends a cover hand-off at once (or when it has run its course) and frees the cover that was leaving.
  function finishFade() {
    if (fadeFrame) cancelAnimationFrame(fadeFrame);
    fadeFrame = 0;
    if (!gl || !gl.fade) return;
    const { texture } = gl.fade;
    gl.fade = null;
    gl.ghost.visible = false;
    gl.ghost.material.opacity = 0;
    gl.ghost.material.map = null;
    if (texture) texture.dispose();
    render();
  }

  function startFade() {
    const began = performance.now();
    const step = now => {
      fadeFrame = 0;
      if (!gl || !gl.fade) return;
      const k = Math.min(1, Math.max(0, (now - began) / FADE_MS));
      gl.ghost.material.opacity = 1 - k * k * (3 - 2 * k); // smoothstep: it eases in and settles
      render();
      if (k >= 1) finishFade(); else fadeFrame = requestAnimationFrame(step);
    };
    fadeFrame = requestAnimationFrame(step);
  }

  function applyArtwork(texture) {
    const previous = gl.art.texture;
    // A cover is only dissolved while the 3D picture is on show; the first cover, or one that arrives behind the flat picture, just appears.
    const stage = stageNode();
    const dissolve = !gl.lost && !reducedMotion.matches && previous !== texture && Boolean(stage) && stage.dataset.view === 'ready';
    finishFade(); // a hand-off still running is settled first, so quick skipping never stacks them
    const leaving = { map: previous, colour: gl.front.color.getHex() };
    gl.art.texture = texture;
    gl.front.map = texture;
    gl.front.color.set(texture ? 0xffffff : 0xb9b3a7);
    gl.front.needsUpdate = true;
    if (dissolve) {
      gl.ghost.material.map = leaving.map;
      gl.ghost.material.color.setHex(leaving.map ? 0xffffff : leaving.colour);
      gl.ghost.material.opacity = 1;
      gl.ghost.material.needsUpdate = true;
      gl.ghost.visible = true;
      gl.fade = { texture: leaving.map };
      render();
      startFade();
    } else if (previous) previous.dispose();
  }

  function artworkSettled() {
    if (!gl) return;
    clearTimeout(slowTimer);
    render();
    if (!gl.lost) setView('ready');
    sync();
  }

  function loadArtwork(url, carried) {
    if (!gl) return;
    clearTimeout(slowTimer);
    const art = gl.art;
    if (url === art.url && art.state !== 'none') { // same cover as before: nothing to download
      if (art.state !== 'loading') artworkSettled();
      return;
    }
    art.url = url;
    const mine = ++artSeq;
    if (!url) {
      art.state = 'ready';
      applyArtwork(null);
      artworkSettled();
      return;
    }
    art.state = 'loading';
    if (carried) {
      // Another song was chosen while the 3D picture was on show: it stays on screen (the record keeps turning) and the new cover
      // dissolves in on the sleeve once it has arrived. Only a cover that is very late falls back to the flat picture.
      setView('ready');
      slowTimer = setTimeout(() => { if (mine === artSeq && gl && art.state === 'loading') setView('loading'); }, SLOW_ART_MS);
    } else {
      setView('loading'); // the flat picture shows the right cover until the 3D sleeve has it
    }
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => {
      if (mine !== artSeq || !gl) return;
      try {
        applyArtwork(squareTexture(image));
        art.state = 'ready';
      } catch (error) {
        console.warn('[COWCOS vinyl] Artwork could not be used as a texture:', error);
        applyArtwork(null);
        art.state = 'error';
        notice = 'Cover unavailable';
      }
      artworkSettled();
    };
    image.onerror = () => {
      if (mine !== artSeq || !gl) return;
      applyArtwork(null); // never keep the previous track's cover for this one
      art.state = 'error';
      notice = 'Cover unavailable';
      artworkSettled();
    };
    image.src = url;
  }

  /* ---------- render loop ---------- */

  function draw(now) {
    frame = 0;
    if (!active || !gl || gl.lost || document.hidden || !gl.canvas.isConnected || reducedMotion.matches || !isPlaying()) {
      sync();
      return;
    }
    if (lastRender && now - lastRender < FRAME_INTERVAL) { frame = requestAnimationFrame(draw); return; }
    const delta = Math.min(0.05, (now - (lastTime || now)) / 1000);
    lastTime = now;
    lastRender = now;
    gl.record.rotation.z -= delta * SPIN;
    render();
    frame = requestAnimationFrame(draw);
  }

  function startLoop() {
    if (frame) return;
    lastTime = 0;
    lastRender = 0;
    frame = requestAnimationFrame(draw);
  }

  function stopLoop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  // The single place that decides whether the loop runs. It runs only while a record is turning.
  function sync() {
    if (!active) return;
    setLive(liveText());
    if (!gl || gl.lost || document.hidden || !gl.canvas.isConnected) { stopLoop(); return; }
    if (isPlaying() && !reducedMotion.matches) startLoop();
    else { stopLoop(); render(); }
  }

  /* ---------- WebGL context loss ---------- */

  function onContextLost(event) {
    event.preventDefault(); // lets the browser restore the context
    if (!gl) return;
    gl.lost = true;
    stopLoop();
    setView('loading'); // flat picture until the context is back
  }

  function onContextRestored() {
    if (!gl) return;
    gl.lost = false;
    gl.w = 0; // force a fresh size and a full redraw
    gl.renderer.shadowMap.needsUpdate = true;
    fit();
    if (gl.art.state !== 'loading') setView('ready');
    sync();
  }

  /* ---------- opening, switching, closing ---------- */

  function mount(art) {
    const stage = stageNode();
    let canvas = document.getElementById('vinylCanvas');
    if (!stage || !canvas) return;
    if (gl && gl.canvas !== canvas) {
      // archive.js rebuilt the viewer markup (another track was chosen): keep the renderer and move its canvas in.
      canvas.replaceWith(gl.canvas);
      canvas = gl.canvas;
    }
    const carried = Boolean(gl) && !gl.lost && viewState === 'ready'; // the 3D picture was on screen for the song before this one
    if (!gl) {
      gl = createGL(canvas);
      if (!gl) { setView('static'); sync(); return; }
    }
    notice = '';
    if (!observer) observer = new ResizeObserver(fit);
    observer.disconnect();
    observer.observe(stage);
    fit();
    loadArtwork(art, carried);
    sync();
  }

  // Building and freeing the 3D picture is the heavy part of a tap on a song or on close: the screen is painted first.
  const afterPaint = () => new Promise(resolve => { requestAnimationFrame(() => setTimeout(resolve, 0)); setTimeout(resolve, 120); });

  async function onOpen(event) {
    const seq = ++openSeq;
    active = true;
    const art = (event.detail && event.detail.art) || '';
    const [three] = await Promise.all([loadThree(), afterPaint()]);
    if (seq !== openSeq || !active || !dialog.open) return; // closed, or a newer open took over
    if (!three) { setView('static'); sync(); return; }
    mount(art);
  }

  function onClose() {
    openSeq++;
    active = false;
    notice = '';
    viewState = 'loading';
    stopLoop();
    afterPaint().then(() => { if (!active) teardown(); }); // reopened in the meantime: the renderer is kept
  }

  window.addEventListener('cowcos:music-open', onOpen);
  window.addEventListener('cowcos:music-close', onClose);
  ['play', 'playing', 'pause', 'waiting', 'ended', 'emptied', 'loadstart', 'seeking', 'seeked', 'canplay'].forEach(name => audio.addEventListener(name, sync));
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', sync);
})();
