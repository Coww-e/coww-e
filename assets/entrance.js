// First entrance, once per browser session. What it looks like is in index.html and archive.css, and all of its motion is CSS (so it stays even while the page is busy). This only decides when the black opens: after the last word has rolled into place and rested, once the fonts and the logo picture are ready.
// A tap or a key skips it, a slow connection cannot hold it for long, and ?entrance=1 plays it again.
// index.html loads this right after the black box, not deferred: deferred, it waited for every script of the page, and a
// slow connection sat on plain black until the 8 second limit cut the drawing off half way.
(() => {
  const root = document.documentElement, box = document.getElementById('entrance');
  if (!box || !root.classList.contains('entrance-on')) return;
  clearTimeout(window.__enSafety); // that limit is for when this script never comes; from here it has its own
  const REST = 650, PATIENCE = 2000; // how long the last word rests, and the most we wait after that for the fonts and the logo
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let opened = false;
  let stopNav = () => {}; // ends the worker that draws the name, once nothing of it is to be seen

  const open = () => {
    if (opened) return;
    opened = true;
    setTimeout(stopNav, 250); // after a tap the drawing is still fading out; then it must not go on unseen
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
  // the rest of the page is still arriving: wait for it (and its fonts and logo) only as long as PATIENCE allows
  const parsed = document.readyState === 'loading' ? new Promise(resolve => addEventListener('DOMContentLoaded', resolve, { once: true })) : Promise.resolve();
  const ready = parsed.then(() => {
    const logo = document.querySelector('.hm-logo');
    return Promise.all([
      document.fonts && document.fonts.ready,
      logo && logo.decode ? logo.decode() : null
    ].map(x => Promise.resolve(x).catch(() => {})));
  });
  let started = false;
  const begin = () => {
    if (started || opened) return;
    started = true;
    box.classList.remove('nav-draw');
    const rolled = roll();
    Promise.all([rolled.then(() => wait(REST)), Promise.race([ready, rolled.then(() => wait(PATIENCE))])]).then(open);
  };

  const canvas = box.querySelector('.en-nav'), name = box.querySelector('.en-fixed img');
  try {
    if (!canvas.transferControlToOffscreen || !window.Worker) throw new Error('no worker drawing');
    const worker = new Worker('assets/entrance-fx.js');
    const width = box.clientWidth, height = box.clientHeight;
    let patience = 0;
    const turned = () => { if (box.clientWidth !== width) plain(); }; // the picture was laid out for the old screen
    stopNav = () => { clearTimeout(patience); worker.onmessage = worker.onerror = null; worker.terminate(); removeEventListener('resize', turned); };
    const plain = () => { stopNav(); box.classList.remove('nav-move'); canvas.remove(); begin(); };
    patience = setTimeout(plain, 2500);
    worker.onerror = plain;
    worker.onmessage = ({ data }) => {
      clearTimeout(patience);
      if (data === 'failed') plain();
      else if (data === 'ready') patience = setTimeout(plain, 4000);
      else if (data === 'settle') { box.classList.add('nav-move'); begin(); patience = setTimeout(plain, 2000); }
      else if (data === 'done') { stopNav(); box.classList.remove('nav-move'); box.classList.add('nav-here'); }
    };
    addEventListener('resize', turned);
    // only the band the drawing needs is painted, not the whole screen: far fewer pixels for a phone to fill each frame
    const band = Math.min(height, Math.round(Math.min(width * .93, 640) * 549 / 1100 * 1.3) + 110), top = Math.round((height - band) / 2);
    canvas.style.top = `${top}px`; canvas.style.height = `${band}px`;
    const place = name.getBoundingClientRect(), screen = canvas.transferControlToOffscreen();
    box.classList.add('nav-draw');
    worker.postMessage({ canvas: screen, w: width, h: band, dpr: devicePixelRatio, to: { x: place.left, y: place.top - top, w: place.width } }, [screen]);
  } catch (_) { begin(); }

  setTimeout(open, 10000); // the last word: whatever goes wrong above, the black opens

  box.addEventListener('pointerdown', open);
  addEventListener('keydown', open, { once: true });
})();
