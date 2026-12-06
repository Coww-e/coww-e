let THREE = null;

(() => {
  'use strict';

  const dialog = document.getElementById('entryViewer');
  const audio = document.getElementById('persistentAudio');
  let renderer, scene, camera, record, sleeve, artworkTexture, canvasElement;
  let frame = 0;
  let resizeObserver;
  let active = false;
  let lastTime = 0;
  let artworkRequest = 0;
  let contextLost = false;
  const RPM_33_1_3 = (33 + 1 / 3) * (Math.PI * 2 / 60);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const setLive = value => {
    const node = document.getElementById('vinylLiveState');
    if (node) node.textContent = value;
  };

  const canvasNode = () => document.getElementById('vinylCanvas');
  const fallbackNode = () => document.getElementById('vinylFallback');

  const showFallback = message => {
    const canvas = canvasNode();
    const fallback = fallbackNode();
    if (canvas) canvas.hidden = true;
    if (fallback) fallback.hidden = false;
    if (message) setLive(message);
  };

  const loadThree = () => import('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js')
    .then(module => (THREE = module))
    .catch(error => {
      console.warn('[COWCOS vinyl] Three.js could not load:', error);
      showFallback('STATIC VIEW');
      return null;
    });

  function disposeTexture() {
    if (!artworkTexture) return;
    artworkTexture.dispose();
    artworkTexture = null;
  }

  function loadArtwork(url) {
    if (!scene || !sleeve) return;
    const request = ++artworkRequest;
    disposeTexture();

    if (!url) {
      sleeve.material.map = null;
      sleeve.material.color.set('#34363a');
      sleeve.material.needsUpdate = true;
      return;
    }

    new THREE.TextureLoader().load(url, texture => {
      // Ignore late responses from a previous track or a closed viewer.
      if (request !== artworkRequest || !active || !sleeve) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(4, renderer?.capabilities.getMaxAnisotropy() || 1);
      artworkTexture = texture;
      sleeve.material.map = texture;
      sleeve.material.color.set('#ffffff');
      sleeve.material.needsUpdate = true;
      if (renderer && scene && camera && !contextLost) renderer.render(scene, camera);
    }, undefined, () => {
      if (request === artworkRequest && active) setLive('ARTWORK UNAVAILABLE');
    });
  }

  function disposeScene() {
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    disposeTexture();
    if (scene) {
      scene.traverse(object => {
        object.geometry?.dispose?.();
        if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
        else object.material?.dispose?.();
      });
    }
    renderer?.dispose();
    renderer = null;
    scene = null;
    camera = null;
    record = null;
    sleeve = null;
    canvasElement = null;
    contextLost = false;
  }

  function build() {
    const canvas = canvasNode();
    const stage = document.getElementById('vinylStage');
    if (!canvas || !stage) return false;
    // The viewer markup is rebuilt for each track, so its canvas can be a new DOM node.
    if (renderer && canvasElement === canvas) return true;
    if (renderer && canvasElement !== canvas) disposeScene();

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: window.devicePixelRatio < 2,
        powerPreference: 'low-power',
        stencil: false,
        depth: true
      });
      canvasElement = canvas;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
    } catch (error) {
      console.warn('[COWCOS vinyl] WebGL unavailable:', error);
      showFallback('STATIC VIEW');
      return false;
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

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.18, 0.055, 128, 1),
      new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.3, metalness: 0.48 })
    );
    disc.rotation.x = Math.PI / 2;
    record.add(disc);

    const face = new THREE.Mesh(
      new THREE.CircleGeometry(1.177, 128),
      new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.34, metalness: 0.3 })
    );
    face.position.z = 0.029;
    record.add(face);

    const grooveMaterial = new THREE.MeshBasicMaterial({
      color: 0x777b82,
      transparent: true,
      opacity: 0.3
    });
    for (let i = 0; i < 30; i++) {
      const radius = 0.43 + i * 0.0245;
      const groove = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.0025, 3, 128), grooveMaterial);
      groove.position.z = 0.032;
      record.add(groove);
    }

    const label = new THREE.Mesh(
      new THREE.CircleGeometry(0.39, 80),
      new THREE.MeshStandardMaterial({ color: 0xb8aa91, roughness: 0.76 })
    );
    label.position.z = 0.036;
    record.add(label);

    const labelRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.395, 0.009, 4, 80),
      new THREE.MeshBasicMaterial({ color: 0xe1d8c7, transparent: true, opacity: 0.62 })
    );
    labelRing.position.z = 0.038;
    record.add(labelRing);

    const spindle = new THREE.Mesh(
      new THREE.CircleGeometry(0.027, 24),
      new THREE.MeshStandardMaterial({ color: 0x08090b, metalness: 0.65, roughness: 0.25 })
    );
    spindle.position.z = 0.041;
    record.add(spindle);

    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);

    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    resize();
    setLive('3D OBJECT READY');
    return true;
  }

  function resize() {
    const stage = document.getElementById('vinylStage');
    if (!renderer || !stage || contextLost) return;
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = width < 420 ? 7.8 : 7.2;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  function isCurrentTrackPlaying() {
    return Boolean(
      active &&
      audio &&
      audio.dataset.entryId === dialog.dataset.entryId &&
      !audio.paused &&
      !audio.ended &&
      audio.readyState >= 3
    );
  }

  function draw(now) {
    frame = 0;
    if (!active || !renderer || document.hidden || contextLost) return;

    if (record && isCurrentTrackPlaying() && !reducedMotion.matches) {
      const delta = Math.min(0.05, (now - (lastTime || now)) / 1000);
      record.rotation.z -= delta * RPM_33_1_3;
    }
    lastTime = now;
    renderer.render(scene, camera);

    if (isCurrentTrackPlaying() && !reducedMotion.matches) {
      frame = requestAnimationFrame(draw);
    }
  }

  function startLoop() {
    if (!active || frame || document.hidden || contextLost || !isCurrentTrackPlaying() || reducedMotion.matches) return;
    lastTime = 0;
    frame = requestAnimationFrame(draw);
  }

  function stopLoop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  }

  function onPlayback() {
    if (!active) return;
    const sameTrack = audio && audio.dataset.entryId === dialog.dataset.entryId;
    const playing = sameTrack && !audio.paused && !audio.ended;
    const buffering = playing && audio.readyState < 3;
    setLive(buffering ? 'BUFFERING' : playing ? 'NOW PLAYING' : 'PAUSED');

    if (isCurrentTrackPlaying()) startLoop();
    else {
      stopLoop();
      if (renderer && scene && camera && !contextLost) renderer.render(scene, camera);
    }
  }

  function onContextLost(event) {
    event.preventDefault();
    contextLost = true;
    stopLoop();
    showFallback('3D PAUSED');
  }

  function onContextRestored() {
    contextLost = false;
    const canvas = canvasNode();
    const fallback = fallbackNode();
    if (canvas) canvas.hidden = false;
    if (fallback) fallback.hidden = true;
    resize();
    onPlayback();
  }

  async function open(event) {
    const detail = event.detail || {};
    active = true;

    if (!THREE && !(await loadThree())) return;
    if (!active) return;

    if (build()) {
      loadArtwork(detail.art || '');
      onPlayback();
    }
  }

  function close() {
    active = false;
    artworkRequest++;
    stopLoop();
    setLive('READY');
  }

  window.addEventListener('cowcos:music-open', open);
  window.addEventListener('cowcos:music-close', close);
  ['play', 'playing', 'pause', 'waiting', 'ended', 'emptied', 'loadeddata', 'canplay'].forEach(name => {
    audio?.addEventListener(name, onPlayback);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else if (active) onPlayback();
  });

  reducedMotion.addEventListener?.('change', onPlayback);
})();
