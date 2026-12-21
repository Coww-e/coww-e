// First entrance, once per browser session. The black screen, the line and the words are in index.html and archive.css; this runs them: it starts the pairs of words one after another, counts up while the fonts and the logo picture get ready, then opens the black along the line.
// A tap or a key skips it, it never waits longer than about three seconds, and ?entrance=1 plays it again.
(() => {
  const root = document.documentElement, box = document.getElementById('entrance');
  if (!box || !root.classList.contains('entrance-on')) return;
  const pairs = [...box.querySelectorAll('.en-pair')], bar = box.querySelector('.en-bar'), count = box.querySelector('.en-count');
  const BEAT = 400, MIN = 1700, MAX = 3200;
  let t0 = 0, p = 0, ready = false, skip = false, opened = false;

  const paint = value => {
    count.textContent = String(Math.min(100, Math.round(value))).padStart(3, '0');
    bar.style.transform = 'scaleX(' + Math.min(1, value / 100) + ')';
  };
  // the old pair goes first and the new one arrives a moment later, so the two are never on screen together
  const show = i => {
    if (i > 0) pairs[i - 1].classList.add('is-off');
    setTimeout(() => { if (!opened) pairs[i].classList.add('is-on'); }, i ? 90 : 0);
  };
  const open = () => {
    if (opened) return;
    opened = true;
    paint(100);
    try { sessionStorage.setItem('navone-entered', '1'); } catch (_) { /* private mode: it just plays again next time */ }
    box.classList.add('is-open');
    root.classList.add('entrance-play');
    root.classList.remove('entrance-on');
    dispatchEvent(new Event('navone:entered'));
    setTimeout(() => box.remove(), 1000);
    setTimeout(() => root.classList.remove('entrance-play'), 2400);
  };
  const frame = now => {
    if (opened) return;
    const e = now - t0;
    p += (Math.min(94, e / MIN * 94) - p) * .25;
    paint(p);
    if (skip || e >= MAX || (ready && e >= MIN)) return open();
    requestAnimationFrame(frame);
  };
  const start = () => {
    if (opened) return;
    t0 = performance.now();
    show(0);
    for (let i = 1; i < pairs.length; i++) setTimeout(() => { if (!opened) show(i); }, i * BEAT);
    requestAnimationFrame(frame);
  };

  const logo = document.querySelector('.hm-logo');
  Promise.all([
    document.fonts && document.fonts.ready,
    logo && logo.decode ? logo.decode() : null
  ].map(x => Promise.resolve(x).catch(() => {}))).then(() => { ready = true; });
  const quick = () => { skip = true; };
  box.addEventListener('pointerdown', quick);
  addEventListener('keydown', quick, { once: true });

  // the first words wait a moment for the font, so they do not appear in one face and change to another
  const font = document.fonts && document.fonts.load ? document.fonts.load('400 24px "Jaye Sans"').catch(() => {}) : null;
  Promise.race([font, new Promise(r => setTimeout(r, 350))]).then(start);
})();
