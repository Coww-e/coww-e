// What Plana knows about the page: where the cards, the header and the open panels are, and which navigation panel is open.
// Element level only. It reads the bounding boxes of a handful of existing elements, never words or paragraphs, and it does nothing on its own:
// the layer asks for a snapshot when something that can move things has happened (scroll has settled, resize, a panel opened or closed, the cards changed).
// Nothing in the archive is modified, and nothing here reacts to individual frames.

const $ = id => document.getElementById(id);
const box = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
const visible = (r, vw, vh) => r.w > 1 && r.h > 1 && r.r > 0 && r.b > 0 && r.x < vw && r.y < vh;
const overlap = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.y, b.y));
const rect = (x, y, w, h) => ({ x, y, w, h, r: x + w, b: y + h });

// the navigation panels the archive can show, by the names the site uses
const PAGES = [['studio', 'jayeStudio'], ['learn', 'jayeLearn'], ['support', 'jayeSupport']];

export class World {
  constructor() {
    this.listeners = new Set();
    this.observer = null;
    this.timer = 0;
    this.watched = new Set();
    this.raw = null;
    this.onScroll = () => this.changed('scroll', 160);
    this.onResize = () => this.changed('resize', 120);
    this.onPop = () => this.changed('navigation', 60);
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  start() {
    addEventListener('scroll', this.onScroll, { passive: true });
    addEventListener('resize', this.onResize, { passive: true });
    addEventListener('orientationchange', this.onResize, { passive: true });
    addEventListener('popstate', this.onPop);
    addEventListener('hashchange', this.onPop);
    this.watch();
  }
  stop() {
    removeEventListener('scroll', this.onScroll); removeEventListener('resize', this.onResize); removeEventListener('orientationchange', this.onResize);
    removeEventListener('popstate', this.onPop); removeEventListener('hashchange', this.onPop);
    if (this.observer) this.observer.disconnect();
    this.observer = null; this.watched.clear(); clearTimeout(this.timer); clearTimeout(this.settle);
  }
  // Attribute watches on a few existing nodes (open / hidden), and the list of cards. No subtree observers, nothing per frame.
  watch() {
    if (!this.observer) this.observer = new MutationObserver(() => { if (this.raw) this.raw(); this.changed('panel', 40); });   // raw: the layer's immediate hook (keeps her above a modal that just opened)
    const attrs = (el, names) => { if (el && !this.watched.has(el)) { this.watched.add(el); this.observer.observe(el, { attributes: true, attributeFilter: names }); } };
    for (const id of ['jayeMenu', 'jayeProfile', 'entryViewer', 'aboutDialog']) attrs($(id), ['open']);
    for (const [, id] of PAGES) attrs($(id), ['hidden']);
    attrs(document.querySelector('.persistent-player'), ['hidden']);
    const grid = $('grid');
    if (grid && !this.watched.has(grid)) { this.watched.add(grid); this.observer.observe(grid, { childList: true }); }
  }
  // A panel animates in for about half a second, so a panel or navigation change is reported twice: at once ('panel': the cheap questions, like whether she must step out of sight)
  // and again when the animation has finished ('settled': where she may stand, now that the panel is where it will stay).
  changed(reason, delay) {
    const emit = why => { this.watch(); const nav = this.nav(); for (const fn of this.listeners) fn(why, nav); };   // a node the archive builds later is picked up here
    clearTimeout(this.timer);
    this.timer = setTimeout(() => emit(reason), delay);
    if (reason === 'panel' || reason === 'navigation') { clearTimeout(this.settle); this.settle = setTimeout(() => emit('settled'), 520); }
  }

  // Which navigation state the archive is in, read from the nodes the archive already toggles.
  nav() {
    const open = id => { const el = $(id); return !!el && el.open; };
    const page = PAGES.find(([, id]) => { const el = $(id); return el && !el.hidden; });
    const viewerEl = open('entryViewer') ? $('entryViewer') : null;
    const viewer = viewerEl ? (viewerEl.classList.contains('music-view') ? 'music' : viewerEl.classList.contains('note-view') ? 'note' : 'image') : null;
    const menu = open('jayeMenu'), profile = open('jayeProfile'), about = open('aboutDialog');
    const where = profile ? 'profile' : page ? page[0] : menu ? 'menu' : null;   // menu = the drawer itself; the others are the places the drawer leads to (Profile, Learn, Studio, Support)
    return { where, menu, profile, page: page ? page[0] : null, viewer, about, anyModal: menu || profile || about || !!viewer };
  }
  panelEl(nav = this.nav()) {
    if (nav.about) return $('aboutDialog');
    if (nav.viewer) return $('entryViewer');
    if (nav.profile) return $('jayeProfile');
    if (nav.page) return $(PAGES.find(([name]) => name === nav.page)[1]);
    if (nav.menu) return $('jayeMenu').querySelector('.jn-panel') || $('jayeMenu');
    return null;
  }

  // Everything she should not cover, and the cards she may perch on, in viewport pixels. weight: how much it matters to leave it uncovered.
  snapshot(footprint, bounds) {
    const vw = innerWidth, vh = innerHeight, nav = this.nav();
    const blockers = [], cards = [];
    const add = (el, kind, weight) => { if (!el) return; const r = box(el); if (visible(r, vw, vh)) blockers.push({ ...r, kind, weight, el }); };
    const panelEl = this.panelEl(nav);
    const panel = panelEl ? box(panelEl) : null;
    const modal = nav.menu || nav.profile || nav.about || !!nav.viewer;   // dialogs sit in the top layer: the page behind them is dimmed and out of reach, so only the dialog counts
    if (nav.page) {                                           // a full-screen page: its bar and its reading column
      add(panelEl.querySelector('.jv-bar'), 'ui', 3); add(panelEl.querySelector('.jv-body, .jv-main, main') || panelEl.firstElementChild, 'content', 2.5);
    } else if (modal && panel) {
      blockers.push({ ...panel, kind: 'panel', weight: 3, el: panelEl });
    } else {                                                  // the archive itself
      add(document.querySelector('.top'), 'ui', 3);
      add(document.querySelector('.toolbar'), 'ui', 2);
      for (const el of document.querySelectorAll('#grid .item')) {
        const r = box(el);
        if (!visible(r, vw, vh)) continue;
        const kind = el.dataset.entryKind || 'image';
        blockers.push({ ...r, kind, weight: kind === 'image' ? 1 : 2, el });
        if (kind === 'music' || kind === 'note') cards.push({ el: el.querySelector('.music-entry, .note') || el, kind });
      }
    }
    if (!modal) { add(document.querySelector('.persistent-player:not([hidden])'), 'ui', 3); add($('planaToggle'), 'ui', 3); }   // above pages, below dialogs
    const hero = document.querySelector('.archive-stage-space');
    const stage = !nav.anyModal && !nav.page && hero ? box(hero) : null;   // the picture at the top is decoration: a good place to stand
    // her whole figure stays below a sticky header: bounds are the viewport's, minY is raised to the header's bottom edge plus her height
    const b = { ...(bounds || { minX: 10, maxX: vw - 10, minY: footprint.h + 10, maxY: vh - 10 }) };
    const header = blockers.filter(k => k.kind === 'ui' && k.y <= 4).reduce((m, k) => Math.max(m, k.b), 0);
    b.minY = Math.min(b.maxY, Math.max(b.minY, header + footprint.h + 4));
    return { vw, vh, nav, panel, blockers, cards, stage: stage && visible(stage, vw, vh) ? stage : null, footprint, bounds: b, header };
  }

  // How much of a rectangle lies on things she should not cover: 0 = clear, about 1 = on top of an image, 2 and more = on text, art and controls.
  // skip: an element whose box does not count (the card she is sitting on).
  coverRect(snap, r, skip) {
    let sum = 0;
    for (const b of snap.blockers) {
      if (skip && (b.el === skip || b.el.contains(skip) || skip.contains(b.el))) continue;
      sum += b.weight * overlap(r, b);
    }
    if (snap.stage) sum -= 0.5 * overlap(r, snap.stage);
    return Math.max(0, sum) / Math.max(1, r.w * r.h);
  }
  // standing with the feet at (x, y)
  cover(snap, x, y) { const { w, h } = snap.footprint; return this.coverRect(snap, rect(x - w / 2, y - h, w, h)); }
  // a straight walk from a to b: the worst cover along the way
  pathCover(snap, a, b) {
    let worst = 0;
    for (let i = 1; i <= 5; i++) { const t = i / 5; worst = Math.max(worst, this.cover(snap, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)); }
    return worst;
  }
  // true when a point is on a control she must never stand on (header, player, an open panel)
  onControl(snap, x, y) {
    const r = rect(x - 10, y - 46, 20, 46);
    return snap.blockers.some(b => (b.kind === 'ui' || b.kind === 'panel') && overlap(r, b) > 0);
  }
  // A place to stand: the best of a handful of random candidates that is clear of controls, far enough from where she is now,
  // and reachable over open ground. Returns null when nothing is any better than where she stands.
  pickSpot(snap, from, rand, { minMove = 0.18, walk = true, tries = 30 } = {}) {
    const { vw, vh, bounds: b, footprint: fp } = snap;
    const cands = [];
    const rx = () => b.minX + rand() * Math.max(1, b.maxX - b.minX), ry = () => b.minY + rand() * Math.max(1, b.maxY - b.minY);
    for (let i = 0; i < tries; i++) cands.push([rx(), ry()]);
    // narrow strips (beside a drawer, between a panel and the screen edge) are rarely hit by chance: also try along the edges of the big blockers and on a coarse grid
    for (const k of snap.blockers) {
      if (k.kind !== 'panel' && k.kind !== 'content' && k.w * k.h < vw * vh * 0.2) continue;
      for (const x of [k.r + fp.w / 2 + 6, k.x - fp.w / 2 - 6]) if (x >= b.minX && x <= b.maxX) for (let j = 0; j < 5; j++) cands.push([x, b.minY + (b.maxY - b.minY) * j / 4]);
    }
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) cands.push([b.minX + (b.maxX - b.minX) * i / 4, b.minY + (b.maxY - b.minY) * j / 4]);
    let best = null;
    for (const [x, y] of cands) {
      if (this.onControl(snap, x, y)) continue;
      const far = Math.hypot(x - from.x, y - from.y) / Math.max(vw, vh);
      if (far < minMove) continue;
      const cover = this.cover(snap, x, y);
      if (walk && this.pathCover(snap, from, { x, y }) > Math.max(0.35, cover + 0.2)) continue;   // she does not walk across content to get there
      const score = cover + 0.25 * (1 - Math.min(1, far * 2));
      if (!best || score < best.score) best = { x, y, score, cover };
    }
    return best;
  }

  // The corners of music cards, note cards and an open note popup that she could sit on, legs hanging outside.
  // g (px): { above: body above the seat, drop: feet below the seat, legs: width the legs need, along: hips inside the edge, bodyW }
  // side = 1: she faces right, the legs hang off the card's right edge; side = -1: the left edge.
  ledges(snap, g) {
    const out = [], { vw, vh } = snap;
    const header = snap.blockers.filter(b => b.kind === 'ui' && b.y <= 4).reduce((m, b) => Math.max(m, b.b), 0);
    const targets = snap.cards.map(c => ({ el: c.el, kind: c.kind }));
    if (snap.nav.viewer === 'note' || snap.nav.viewer === 'music') targets.push({ el: $('entryViewer'), kind: 'popup' });
    for (const t of targets) {
      const r = box(t.el);
      if (!visible(r, vw, vh) || r.y - g.above < header + 4 || r.y + g.drop > vh - 4) continue;
      for (const side of [1, -1]) {
        const edge = side > 0 ? r.r : r.x;
        const legs = rect(side > 0 ? edge : edge - g.legs, r.y, g.legs, g.drop);
        const cx = edge - side * g.along;
        const body = rect(cx - g.bodyW / 2, r.y - g.above, g.bodyW, g.above);
        if (legs.x < 2 || legs.r > vw - 2 || body.x < 2 || body.r > vw - 2) continue;
        if (snap.blockers.some(b => (b.kind === 'ui' || b.kind === 'panel') && b.el !== t.el && (overlap(body, b) > 0 || overlap(legs, b) > 0))) continue;
        // the legs hang in the space beside the card: nothing but gutter or margin may be there
        if (snap.blockers.some(b => (b.kind === 'image' || b.kind === 'music' || b.kind === 'note') && !b.el.contains(t.el) && overlap(legs, b) > g.legs * g.drop * 0.15)) continue;
        out.push({ el: t.el, kind: t.kind, side, edge, top: r.y, body, cover: this.coverRect(snap, body, t.el) });
      }
    }
    return out;
  }
}
