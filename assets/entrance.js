// First entrance, once per browser session: stars gather into the name, the words roll, and the camera dives through the O.
// The picture is drawn by entrance-fx.js in a worker; this only starts it and decides when to dive: after the last word has rested,
// once the fonts and the logo picture are ready. A tap or a key skips it, a slow connection cannot hold it for long, and ?entrance=1
// plays it again. Where a worker cannot draw, the name simply fades in over the black and fades out again.
(() => {
  const root = document.documentElement, box = document.getElementById('entrance');
  if (!box || !root.classList.contains('entrance-on')) return;
  const REST = 250, PATIENCE = 2000; // how long the last word rests, and the most we wait after that for the fonts and the logo
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let opened = false, worker = null, painting = false;

  const plain = () => { box.classList.remove('fx'); box.classList.add('nofx'); if (worker) worker.terminate(); worker = null; painting = false; };
  const gone = () => { box.remove(); if (worker) worker.terminate(); worker = null; };
  try {
    const canvas = box.querySelector('.en-canvas'), surface = canvas.transferControlToOffscreen();
    worker = new Worker('assets/entrance-fx.js');
    worker.onerror = plain;
    worker.onmessage = event => {
      if (event.data === 'ready') { painting = true; box.classList.add('fx'); }
      else if (event.data === 'done') gone();
    };
    worker.postMessage({ canvas: surface, w: innerWidth, h: innerHeight, dpr: devicePixelRatio }, [surface]);
  } catch (_) { plain(); }

  const open = () => {
    if (opened) return;
    opened = true;
    try { sessionStorage.setItem('navone-entered', '1'); } catch (_) { /* private mode: it just plays again next time */ }
    if (painting) worker.postMessage('dive'); else plain();
    box.classList.add('is-open');
    // the page starts to move as it comes into view through the O, not before
    setTimeout(() => {
      root.classList.add('entrance-play');
      root.classList.remove('entrance-on');
      dispatchEvent(new Event('navone:entered'));
    }, 300);
    setTimeout(gone, 1600);
    setTimeout(() => root.classList.remove('entrance-play'), 3000);
  };

  const reel = box.querySelector('.en-reel');
  const roll = reel && reel.getAnimations ? reel.getAnimations().find(a => a.animationName === 'en-reel') : null;
  const rolled = roll ? roll.finished.catch(() => {}) : wait(3300);
  const logo = document.querySelector('.hm-logo');
  const ready = Promise.all([
    document.fonts && document.fonts.ready,
    logo && logo.decode ? logo.decode() : null
  ].map(x => Promise.resolve(x).catch(() => {})));

  Promise.all([rolled.then(() => wait(REST)), Promise.race([ready, rolled.then(() => wait(PATIENCE))])]).then(open);
  box.addEventListener('pointerdown', open);
  addEventListener('keydown', open, { once: true });
})();
