// First entrance, once per browser session. What it looks like is in index.html and archive.css, and all of its motion is CSS (so it stays even while the page is busy). This only decides when the black opens: after the last word has rolled into place and rested, once the fonts and the logo picture are ready.
// A tap or a key skips it, a slow connection cannot hold it for long, and ?entrance=1 plays it again.
(() => {
  const root = document.documentElement, box = document.getElementById('entrance');
  if (!box || !root.classList.contains('entrance-on')) return;
  const REST = 650, PATIENCE = 2000; // how long the last word rests, and the most we wait after that for the fonts and the logo
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let opened = false;

  const open = () => {
    if (opened) return;
    opened = true;
    try { sessionStorage.setItem('navone-entered', '1'); } catch (_) { /* private mode: it just plays again next time */ }
    box.classList.add('is-open');
    // the page starts to move once the black is already on its way, so the two do not fight for the first frames
    setTimeout(() => {
      root.classList.add('entrance-play');
      root.classList.remove('entrance-on');
      dispatchEvent(new Event('navone:entered'));
    }, 300);
    setTimeout(() => box.remove(), 1400);
    setTimeout(() => root.classList.remove('entrance-play'), 3000);
  };

  // The NavOne moment is drawn by a worker (see entrance-fx.js). The line and the words start when the name sets off for
  // its place. Where a worker cannot draw, or does not answer, the name simply fades in as the rest begins.
  const roll = () => {
    const reel = box.querySelector('.en-reel');
    const running = reel && reel.getAnimations ? reel.getAnimations().find(a => a.animationName === 'en-reel') : null;
    return running ? running.finished.catch(() => {}) : wait(2700);
  };
  const logo = document.querySelector('.hm-logo');
  const ready = Promise.all([
    document.fonts && document.fonts.ready,
    logo && logo.decode ? logo.decode() : null
  ].map(x => Promise.resolve(x).catch(() => {})));
  let started = false;
  const begin = () => {
    if (started) return;
    started = true;
    box.classList.remove('nav-draw');
    const rolled = roll();
    Promise.all([rolled.then(() => wait(REST)), Promise.race([ready, rolled.then(() => wait(PATIENCE))])]).then(open);
  };

  const canvas = box.querySelector('.en-nav'), name = box.querySelector('.en-fixed img');
  try {
    if (!canvas.transferControlToOffscreen || !window.Worker) throw new Error('no worker drawing');
    const worker = new Worker('assets/entrance-fx.js');
    const plain = () => { worker.terminate(); box.classList.remove('nav-move'); canvas.remove(); begin(); };
    let patience = setTimeout(plain, 1500);
    worker.onerror = () => { clearTimeout(patience); plain(); };
    worker.onmessage = ({ data }) => {
      clearTimeout(patience);
      if (data === 'failed') plain();
      else if (data === 'ready') patience = setTimeout(plain, 2500);
      else if (data === 'settle') { box.classList.add('nav-move'); begin(); patience = setTimeout(plain, 1500); }
      else if (data === 'done') { box.classList.remove('nav-move'); box.classList.add('nav-here'); worker.terminate(); }
    };
    const place = name.getBoundingClientRect(), screen = canvas.transferControlToOffscreen();
    box.classList.add('nav-draw');
    worker.postMessage({ canvas: screen, w: box.clientWidth, h: box.clientHeight, dpr: devicePixelRatio, to: { x: place.left, y: place.top, w: place.width } }, [screen]);
  } catch (_) { begin(); }

  box.addEventListener('pointerdown', open);
  addEventListener('keydown', open, { once: true });
})();
