// First entrance, once per browser session: the name is plotted from stars and inked, then the words roll. What it looks like is in index.html and archive.css, and all of its motion is CSS (so it stays even while the page is busy). This only decides when the black opens: after the last word has rolled into place and rested, once the fonts and the logo picture are ready.
// A tap or a key skips it, a slow connection cannot hold it for long, and ?entrance=1 plays it again.
(() => {
  const root = document.documentElement, box = document.getElementById('entrance');
  if (!box || !root.classList.contains('entrance-on')) return;
  const REST = 450, PATIENCE = 2000; // how long the last word rests, and the most we wait after that for the fonts and the logo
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

  const reel = box.querySelector('.en-reel');
  const roll = reel && reel.getAnimations ? reel.getAnimations().find(a => a.animationName === 'en-reel') : null;
  const rolled = roll ? roll.finished.catch(() => {}) : wait(3700);
  const logo = document.querySelector('.hm-logo');
  const ready = Promise.all([
    document.fonts && document.fonts.ready,
    logo && logo.decode ? logo.decode() : null
  ].map(x => Promise.resolve(x).catch(() => {})));

  Promise.all([rolled.then(() => wait(REST)), Promise.race([ready, rolled.then(() => wait(PATIENCE))])]).then(open);
  box.addEventListener('pointerdown', open);
  addEventListener('keydown', open, { once: true });
})();
