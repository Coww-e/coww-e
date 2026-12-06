let THREE = null;

(() => {
  'use strict';
  const dialog = document.getElementById('entryViewer');
  const audio = document.getElementById('persistentAudio');
  let renderer, scene, camera, record, recordFace, sleeve, artworkTexture;
  let frame = 0, resizeObserver, active = false, lastTime = 0, fallback = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const setLive = text => {
    const node = document.getElementById('vinylLiveState');
    if (node) node.textContent = text;
  };
  const loadThree = () => import('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js')
    .then(module => (THREE = module))
    .catch(error => {
      console.warn('[COWCOS vinyl] Three.js could not load:', error);
      const canvas = document.getElementById('vinylCanvas');
      const fallback = document.getElementById('vinylFallback');
      if (canvas) canvas.hidden = true;
      if (fallback) fallback.hidden = false;
      setLive('STATIC VIEW');
      return null;
    });

  function disposeTexture() {
    if (artworkTexture) {
      artworkTexture.dispose();
      artworkTexture = null;
    }
  }

  function loadArtwork(url) {
    if (!scene || !sleeve) return;
    disposeTexture();
    if (!url) {
      sleeve.material.map = null;
      sleeve.material.color.set('#34363a');
      sleeve.material.needsUpdate = true;
      return;
    }
    new THREE.TextureLoader().load(url, texture => {
      if (!active) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(4, renderer?.capabilities.getMaxAnisotropy() || 1);
      artworkTexture = texture;
      sleeve.material.map = texture;
      sleeve.material.color.set('#ffffff');
      sleeve.material.needsUpdate = true;
    }, undefined, () => setLive('ARTWORK UNAVAILABLE'));
  }

  function build() {
    const canvas = document.getElementById('vinylCanvas');
    const stage = document.getElementById('vinylStage');
    if (!canvas || !stage || renderer) return;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: window.devicePixelRatio < 2,
        powerPreference: 'low-power',
        stencil: false,
        depth: true
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
    } catch (error) {
      fallback = true;
      canvas.hidden = true;
      const staticFallback = document.getElementById('vinylFallback');
      if (staticFallback) staticFallback.hidden = false;
      setLive('STATIC VIEW');
      return;
    }

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 0, 7.2);

    scene.add(new THREE.HemisphereLight(0xe4e9f2, 0x15171b, 2.0));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(-3.5, 4.5, 5);
    scene.add(key);
    const rimLight = new THREE.PointLight(0xaab9ce, 16, 12, 2);
    rimLight.position.set(3, -1, 3.5);
    scene.add(rimLight);

    const objectGroup = new THREE.Group();
    scene.add(objectGroup);

    const sleeveMaterial = new THREE.MeshStandardMaterial({
      color: 0x34363a,
      roughness: 0.82,
      metalness: 0.04
    });
    sleeve = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 2.55), sleeveMaterial);
    sleeve.position.set(-0.48, 0.04, 0);
    objectGroup.add(sleeve);

    const sleeveEdge = new THREE.Mesh(
      new THREE.BoxGeometry(2.57, 2.57, 0.055),
      new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.9 })
    );
    sleeveEdge.position.copy(sleeve.position);
    sleeveEdge.position.z = -0.045;
    objectGroup.add(sleeveEdge);

    record = new THREE.Group();
    record.position.set(0.72, -0.01, 0.28);
    objectGroup.add(record);

    const discMaterial = new THREE.MeshStandardMaterial({
      color: 0x111216,
      roughness: 0.34,
      metalness: 0.42
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.055, 96, 1), discMaterial);
    disc.rotation.x = Math.PI / 2;
    record.add(disc);

    recordFace = new THREE.Group();
    record.add(recordFace);

    const face = new THREE.Mesh(
      new THREE.CircleGeometry(1.177, 96),
      new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.38, metalness: 0.28 })
    );
    face.position.z = 0.029;
    recordFace.add(face);

    const grooveMaterial = new THREE.MeshBasicMaterial({ color: 0x55585e, transparent: true, opacity: 0.26 });
    for (let i = 0; i < 22; i++) {
      const radius = 0.43 + i * 0.032;
      const groove = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.0022, 3, 96), grooveMaterial);
      groove.position.z = 0.032;
      recordFace.add(groove);
    }

    const label = new THREE.Mesh(
      new THREE.CircleGeometry(0.39, 64),
      new THREE.MeshStandardMaterial({ color: 0xb8aa91, roughness: 0.76 })
    );
    label.position.z = 0.036;
    recordFace.add(label);

    const labelRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.395, 0.009, 4, 64),
      new THREE.MeshBasicMaterial({ color: 0xe1d8c7, transparent: true, opacity: 0.55 })
    );
    labelRing.position.z = 0.038;
    recordFace.add(labelRing);

    const spindle = new THREE.Mesh(
      new THREE.CircleGeometry(0.027, 24),
      new THREE.MeshStandardMaterial({ color: 0x08090b, metalness: 0.65, roughness: 0.25 })
    );
    spindle.position.z = 0.041;
    recordFace.add(spindle);

    loadArtwork(document.getElementById('vinylFallback')?.querySelector('img')?.src || '');
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    resize();
    setLive('3D OBJECT READY');
  }

  function resize() {
    const stage = document.getElementById('vinylStage');
    if (!renderer || !stage) return;
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = width < 420 ? 7.8 : 7.2;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  function draw(now) {
    frame = 0;
    if (!active || !renderer || document.hidden) return;
    if (record && audio && !audio.paused && !audio.ended && !reducedMotion.matches) {
      const delta = Math.min(0.04, (now - (lastTime || now)) / 1000);
      record.rotation.z -= delta * 2.35;
    }
    lastTime = now;
    renderer.render(scene, camera);
    frame = requestAnimationFrame(draw);
  }

  function startLoop() {
    if (!active || frame || document.hidden) return;
    lastTime = 0;
    frame = requestAnimationFrame(draw);
  }

  function stopLoop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  function onPlayback() {
    if (!active) return;
    const current = audio && audio.dataset.entryId === dialog.dataset.entryId && !audio.paused && !audio.ended;
    setLive(current ? 'NOW PLAYING' : 'PAUSED');
    if (current) startLoop();
    else {
      stopLoop();
      if (renderer && scene && camera) renderer.render(scene, camera);
    }
  }

  async function open(event) {
    const detail = event.detail || {};
    active = true;
    if (!THREE && !(await loadThree())) return;
    if (!active) return;
    build();
    loadArtwork(detail.art || '');
    if (renderer) startLoop();
    onPlayback();
  }

  function close() {
    active = false;
    stopLoop();
    setLive('READY');
  }

  window.addEventListener('cowcos:music-open', open);
  window.addEventListener('cowcos:music-close', close);
  ['play', 'playing', 'pause', 'waiting', 'ended', 'emptied'].forEach(name => audio?.addEventListener(name, onPlayback));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else if (active) onPlayback();
  });

  // If WebGL is unavailable, the artwork fallback remains usable and playback stays in the native player.
  window.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    close();
    setLive('3D PAUSED');
  }, false);
})();
