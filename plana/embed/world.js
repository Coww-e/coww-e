// What Plana knows about the page: where the cards, the header and the open panels are, and which navigation panel is open.
// Element level only. It reads the bounding boxes of a handful of existing elements, never words or paragraphs, and it does nothing on its own:
// the layer asks for a snapshot when something that can move things has happened (scroll has settled, resize, a panel opened or closed, the cards changed).
// Nothing in the archive is modified, and nothing here reacts to individual frames.

const $ = id => document.getElementById(id);
const box = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
const visible = (r, vw, vh) => r.w > 1 && r.h > 1 && r.r > 0 && r.b > 0 && r.x < vw && r.y < vh;
const overlap = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.y, b.y));
const rect = (x, y, w, h) => ({ x, y, w, h, r: x + w, b: y + h });
// the box of the lines of text inside an element (not the full-width element around them), so the empty space beside a short title counts as empty
const lineBox = el => { const r = document.createRange(); r.selectNodeContents(el); const q = r.getBoundingClientRect(); return q.width > 1 ? rect(q.left, q.top, q.width, q.height) : box(el); };

// the navigation panels the archive can show, by the names the site uses
const PAGES = [['studio', 'jayeStudio'], ['learn', 'jayeLearn'], ['support', 'jayeSupport'], ['room', 'jayeRoom']];
// the ways she can sit: [pose, yaw in degrees (+ faces right), corner]. Side on at a corner the legs hang outside the card; everywhere else the figure turns towards the visitor.
const SEATING = [['perch', 0], ['perch', 30], ['perch', -30], ['perch', 62], ['perch', -62], ['perch', 75, true], ['perch', -75, true],
  ['cross', 0], ['cross', 24], ['cross', -24], ['stretch', 78], ['stretch', -78]];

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
    addEventListener('scroll', this.onScroll, { passive: true, capture: true });   // capture: a popup that scrolls inside itself moves what she sits on too
    addEventListener('resize', this.onResize, { passive: true });
    addEventListener('orientationchange', this.onResize, { passive: true });
    addEventListener('popstate', this.onPop);
    addEventListener('hashchange', this.onPop);
    this.watch();
  }
  stop() {
    removeEventListener('scroll', this.onScroll, { capture: true }); removeEventListener('resize', this.onResize); removeEventListener('orientationchange', this.onResize);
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

  // Everything she should not cover, and the surfaces she may sit on, in viewport pixels. weight: how much it matters to leave it uncovered.
  // A surface is the top edge of something real on the page (a card, the tabs, the player, a popup, a block inside the music popup): { el, x0, x1, y, kind, face }.
  // face is how much it matters to cover what is just under that edge (her skirt, or her legs when they hang).
  snapshot(footprint, bounds) {
    const vw = innerWidth, vh = innerHeight, nav = this.nav();
    const blockers = [], surfaces = [];
    const addBox = (r, kind, weight, el) => { if (visible(r, vw, vh)) blockers.push({ ...r, kind, weight, el }); };
    const add = (el, kind, weight) => { if (el) addBox(box(el), kind, weight, el); };
    // own: the box of the element itself, when the surface is only a part of it (the sleeve inside the music popup's picture); track: where that part is now, so a seat on it follows it when the picture is resized
    const surface = (el, kind, face, r = el && box(el), own = r, track = null) => { if (el && r && visible(r, vw, vh)) surfaces.push({ el, x0: r.x, x1: r.r, y: r.y, ex: own.x, ey: own.y, kind, face, track }); };
    const panelEl = this.panelEl(nav);
    const panel = panelEl ? box(panelEl) : null;
    const modal = nav.menu || nav.profile || nav.about || !!nav.viewer;   // dialogs sit in the top layer: the page behind them is dimmed and out of reach, so only the dialog counts
    if (nav.page) {                                           // a full-screen page: its bar and its reading column
      add(panelEl.querySelector('.jv-bar'), 'ui', 3); add(panelEl.querySelector('.jv-body, .jv-main, main') || panelEl.firstElementChild, 'content', 2.5);
    } else if (nav.profile && panel) {
      // Profile fills the viewport, but its actual reading surface is the centred .jp-card (max 520px).
      // Keep that whole column protected; the genuinely empty desktop gutters remain available.
      add(panelEl.querySelector('.jv-bar'), 'ui', 3);
      const card = panelEl.querySelector('.jp-card');
      if (card) { const r = box(card); addBox({ x: r.x - 16, y: r.y, w: r.w + 32, h: r.h, r: r.r + 16, b: r.b }, 'content', 2.5, card); }   // a little air beside the column, so her tap area does not touch it
    } else if (modal && panel) {
      if (nav.viewer === 'music' && this.musicParts(panelEl, addBox, surface)) { /* the parts of the music popup are the blockers */ }
      else { blockers.push({ ...panel, kind: 'panel', weight: 3, el: panelEl }); if (!nav.menu) surface(panelEl, 'popup', 1.5, panel); }
    } else {                                                  // the archive itself
      add(document.querySelector('.top'), 'ui', 3);
      const count = $('count');
      if (count) addBox(lineBox(count), 'content', 2, count);              // the small heading above the entries
      const bar = document.querySelector('.toolbar');
      add(bar, 'ui', 2); surface(bar, 'bar', 1.2);
      for (const el of document.querySelectorAll('#grid .item')) {
        const r = box(el);
        if (!visible(r, vw, vh)) continue;
        const kind = el.dataset.entryKind || 'image';
        blockers.push({ ...r, kind, weight: kind === 'image' ? 1 : 2, el });
        surface(el, kind, kind === 'image' ? 0.4 : kind === 'music' ? 1.2 : 2, r);
      }
    }
    if (!modal) {                                              // above pages, below dialogs
      const player = document.querySelector('.persistent-player:not([hidden])');
      add(player, 'ui', 3); surface(player, 'player', 1.2);
      add($('planaToggle'), 'ui', 3);
    }
    const hero = document.querySelector('.archive-stage-space');
    const stage = !nav.anyModal && !nav.page && hero ? box(hero) : null;   // the picture at the top is decoration: a good place to stand
    // her whole figure stays below a sticky header: bounds are the viewport's, minY is raised to the header's bottom edge plus her height
    const b = { ...(bounds || { minX: 10, maxX: vw - 10, minY: footprint.h + 10, maxY: vh - 10 }) };
    const header = blockers.filter(k => k.kind === 'ui' && k.y <= 4 && k.w > vw * 0.5).reduce((m, k) => Math.max(m, k.b), 0);   // a bar across the screen, not a button in a corner (the music popup's close button)
    b.minY = Math.min(b.maxY, Math.max(b.minY, header + footprint.h + 4));
    return { vw, vh, nav, panel, blockers, surfaces, stage: stage && visible(stage, vw, vh) ? stage : null, footprint, bounds: b, header };
  }
  // The music popup is mostly empty space around a few blocks (the vinyl, the title, the progress bar, the buttons, the list), so it is described block by block:
  // the line boxes of the title and the artist (not the full-width elements they sit in), every control, the list. The vinyl is a picture she may sit in front of.
  // Returns false when the popup is not built the way it was (then the whole popup counts as one blocker).
  musicParts(panelEl, addBox, surface) {
    const stage = panelEl.querySelector('#vinylStage'), heading = panelEl.querySelector('.heading'), ruler = panelEl.querySelector('.ruler'), controls = panelEl.querySelector('.controls');
    if (!stage || !heading || !ruler || !controls) return false;
    const seen = new Set();
    const art = box(stage); addBox(rect(art.x, art.y, art.w, art.h * 0.78), 'art', 0.5, stage);   // the sleeve and the record fill the upper part of the stage; below them is only the soft shadow
    for (const el of panelEl.querySelectorAll('.viewer-title, .viewer-music-artist')) { seen.add(el); addBox(lineBox(el), 'ui', 3, el); }
    for (const el of panelEl.querySelectorAll('button, a[href], input, select, .ruler > *')) { if (!seen.has(el)) { seen.add(el); addBox(box(el), 'ui', 3, el); } }
    const list = panelEl.querySelector('.catalogue');
    if (list) addBox(box(list), 'content', 2.5, list);
    surface(heading, 'block', 0); surface(ruler, 'block', 0); surface(controls, 'block', 0);
    surface(stage, 'art', 0, this.sleeve(stage), art, () => this.sleeve(stage));                  // the top edge of the album sleeve: the place to sit while the record plays
    surface(panelEl, 'popup', 0);
    return true;
  }
  // Where the album sleeve is inside the music popup's picture. The sleeve is drawn in a WebGL canvas, so there is no element to measure:
  // vinyl-room.js frames the sleeve and the record together, centred, as large as the picture allows, and that framing is a fixed ratio of the picture's size
  // (measured at phone, tablet, laptop and landscape sizes: the sleeve is 0.531 of the width or 0.752 of the height, whichever is smaller, with the pair centred and a little above the middle).
  // While the flat picture is showing instead (3D not ready), the picture's own box is used.
  sleeve(stage) {
    const q = box(stage);
    if (stage.dataset.view !== 'ready') { const img = stage.querySelector('.vinyl-stage-fallback img, .vinyl-stage-noart'); const r = img && box(img); if (r && r.w > 8 && r.h > 8) return r; }
    const side = Math.min(0.531 * q.w, 0.752 * q.h), unit = side / 2.55;
    return rect(q.x + (q.w - 1.508 * side) / 2, q.y + q.h / 2 - 0.24 * unit - side / 2, side, side);
  }

  // The part of the screen between a sticky header and the player: while the page scrolls, a seat that leaves it is a seat she gives up. own: the element she sits on (it never limits her).
  edges(own) {
    const vh = innerHeight, nav = this.nav(), skip = el => !el || (own && (el === own || el.contains(own)));
    let top = 0, bottom = vh;
    if (nav.page) {
      const bar = $(PAGES.find(([name]) => name === nav.page)[1]).querySelector('.jv-bar');
      if (!skip(bar)) { const r = bar.getBoundingClientRect(); if (r.height > 1 && r.top <= 4) top = Math.max(0, r.bottom); }
    } else if (!nav.anyModal) {
      for (const el of [document.querySelector('.top'), document.querySelector('.toolbar')]) {
        if (skip(el)) continue;
        const r = el.getBoundingClientRect(); if (r.height > 1 && r.top <= 4 && r.bottom > 0) top = Math.max(top, r.bottom);
      }
      const player = document.querySelector('.persistent-player:not([hidden])');
      if (!skip(player)) { const r = player.getBoundingClientRect(); if (r.height > 1 && r.top > vh * 0.5 && r.top < vh) bottom = Math.min(bottom, r.top); }
    }
    return { top, bottom };
  }

  // How much of a rectangle lies on things she should not cover: 0 = clear, about 1 = on top of an image, 2 and more = on text, art and controls.
  // skip: an element whose box does not count (the card she is sitting on). Returns the raw sum and the area so two rectangles can be added up.
  coverParts(snap, r, skip, face) {
    let sum = 0;
    for (const b of snap.blockers) {
      if (skip && (b.el === skip || b.el.contains(skip))) continue;   // the thing she sits on, and what contains it
      sum += b.weight * overlap(r, b);
    }
    if (face && skip) sum += face * overlap(r, box(skip));   // what is under the edge she sits on, at its own weight
    if (snap.stage) sum -= 0.5 * overlap(r, snap.stage);
    return { sum: Math.max(0, sum), area: Math.max(1, r.w * r.h) };
  }
  coverRect(snap, r, skip) { const c = this.coverParts(snap, r, skip); return c.sum / c.area; }
  // standing with the feet at (x, y)
  cover(snap, x, y, skip) { const { w, h } = snap.footprint; return this.coverRect(snap, rect(x - w / 2, y - h, w, h), skip); }
  // a straight walk from a to b: the worst cover along the way
  pathCover(snap, a, b, skip) {
    let worst = 0;
    for (let i = 1; i <= 5; i++) { const t = i / 5; worst = Math.max(worst, this.cover(snap, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, skip)); }
    return worst;
  }
  // true when a point is on a control she must never stand on (header, player, an open panel)
  onControl(snap, x, y) {
    const r = rect(x - 10, y - 46, 20, 46);
    return snap.blockers.some(b => (b.kind === 'ui' || b.kind === 'panel') && overlap(r, b) > 0);
  }
  // A place to stand: the best of a handful of random candidates that is clear of controls, far enough from where she is now,
  // and reachable over open ground. Returns null when nothing is any better than where she stands.
  pickSpot(snap, from, rand, { minMove = 0.18, walk = true, tries = 30, near = false } = {}) {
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
      const score = cover + 0.25 * (near ? Math.min(1, far * 2) : 1 - Math.min(1, far * 2));   // near: the closest clear place (she is coming back into view, not wandering)
      if (!best || score < best.score) best = { x, y, score, cover };
    }
    return best;
  }

  // What a seat covers, after the page moved by (dx, dy): the average over body, legs and hair, and each part alone.
  seatCover(snap, l, dx = 0, dy = 0) {
    let sum = 0, area = 0; const each = [];
    for (const [r, k, face] of l.parts) {
      const c = this.coverParts(snap, dx || dy ? { ...r, x: r.x + dx, y: r.y + dy, r: r.r + dx, b: r.b + dy } : r, l.el, face);
      sum += k * c.sum; area += k * c.area; each.push(c.sum / c.area);
    }
    return { all: sum / area, each };
  }
  // Places to sit. For every surface a few positions along its top edge, each with the poses that fit there: legs hanging (facing the visitor, turned, or side on at a corner so the legs hang
  // outside the card), cross-legged, or legs stretched out along the edge. Every candidate knows what its body and its legs would cover, so the pose follows the room that is really there:
  // legs only hang where nothing sits under the edge, and the folded poses, which need no room below, are what a crowded phone layout gets.
  // fit(pose, yaw) is the stage's measure of the pose in pixels around the seat point (see Stage.seatBox).
  seats(snap, fit, rand = Math.random) {
    const out = [], { vw, vh, bounds: b, header } = snap, hard = k => k.kind === 'ui' || k.kind === 'panel';
    for (const f of snap.surfaces) {
      if (f.y < header + 20 || f.y > vh - 4) continue;
      for (const [pose, deg, corner] of SEATING) {
        const yaw = deg * Math.PI / 180, m = fit(pose, yaw), tries = corner ? 1 : 2;
        for (let i = 0; i < tries; i++) {
          let sx;
          if (corner) sx = deg > 0 ? f.x1 + m.hang - m.sup1 : f.x0 - m.hang - m.sup0;                     // the knees just past the edge, the legs hang in the gutter
          else {
            const lo = f.x0 - m.sup0 - 2, hi = f.x1 - m.sup1 + 2;                                              // everything she rests on stays on the surface
            if (hi < lo) break;
            sx = lo + (i === 0 ? 0.5 + (rand() - 0.5) * 0.3 : rand()) * (hi - lo);
          }
          const body = rect(sx + m.bx0, f.y - m.up, m.bx1 - m.bx0, m.up), low = rect(sx + m.lx0, f.y, m.lx1 - m.lx0, m.down);
          if (sx + m.x0 < 2 || sx + m.x1 > vw - 2 || body.y < header + 4 || low.b > vh - 4) continue;
          const stand = { x: sx + m.ox, y: f.y + m.oy };
          // (the sleeve's top edge is near the top of the popup: she walks to the highest standing place there is and sits down from it; seated, her head is on screen)
          if (stand.x < b.minX - 4 || stand.x > b.maxX + 4 || stand.y > b.maxY + 2 || stand.y < (f.kind === 'art' ? b.minY - 0.45 * snap.footprint.h : b.minY)) continue;
          const own = k => k.el === f.el || k.el.contains(f.el);
          const tolerance = 0.05 * (body.w * body.h + low.w * low.h);
          if (snap.blockers.some(k => hard(k) && !own(k) && overlap(body, k) + overlap(low, k) > tolerance)) continue;   // never on a control or on the text of a popup
          if (corner && snap.blockers.some(k => (k.kind === 'image' || k.kind === 'music' || k.kind === 'note') && !own(k) && overlap(low, k) > low.w * low.h * 0.15)) continue;   // the legs need the gutter
          const hair = rect(sx + m.hx0, f.y, m.hx1 - m.hx0, m.hdown);                                       // the hair hangs down behind her: thin strands, so it counts for less than the body
          if (snap.blockers.some(k => hard(k) && !own(k) && overlap(hair, k) > 0.2 * k.w * k.h)) continue;   // but it must not hide a label or a time
          const l = { el: f.el, kind: f.kind, pose, yaw, sx, sy: f.y, stand, top: f.ey, left: f.ex, track: f.track, parts: [[body, 1, 0], [low, 1, f.face], [hair, 0.3, f.face]] };
          const c = this.seatCover(snap, l);
          l.cover = c.all; l.covers = c.each;
          out.push(l);
        }
      }
    }
    return out;
  }
}
