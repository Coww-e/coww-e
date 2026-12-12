// The director decides what Plana does next, slowly and on purpose: stand and look around, walk to somewhere clear, now and then sit on the edge of something (a card, the tabs, the player, a popup)
// in whichever way the room allows: legs hanging, cross-legged, legs stretched out.
// It reads the world only when something changed (see world.js), never every frame, and it never touches the archive: it cannot click, scroll or focus anything.
// A visitor who picks her up always wins: she stays where she was put for a while before her own behaviour resumes.
const rnd = (a, b) => a + Math.random() * (b - a);
const D2R = Math.PI / 180;
const HOLD_AFTER_DRAG = 12;     // seconds she stays where she was put
const PERCH_EVERY = 35;         // at least this long between two perches
const SEAT_OK = 0.3;            // the most her body and legs may cover for a seat to be worth taking

export class Director {
  constructor(stage, world, { reduced = false, suppress = () => {} } = {}) {
    this.stage = stage; this.world = world; this.reduced = reduced; this.suppress = suppress;
    this.state = 'rest'; this.wait = 2; this.stay = 0; this.hold = 0; this.time = 0;
    this.lastPerch = -1e9; this.lastMove = -1e9; this.seat = null; this.last = { pose: '', el: null }; this.pending = null;
    this.snap = null; this.dirty = true; this.nav = { where: null };
    this.engaged = false; this.onTalk = null;   // engaged: the visitor is talking to her, so she stays where she is
    this.rand = Math.random;
    stage.onTick = dt => this.tick(dt);
    stage.onTap = () => this.tapped();
    stage.onLost = () => { this.dirty = true; this.rest(rnd(0.6, 1.4)); };
  }
  snapshot() {
    if (!this.snap || this.dirty) { this.snap = this.world.snapshot(this.stage.footprint, this.stage.bounds()); this.dirty = false; }
    return this.snap;
  }
  rest(seconds) { this.state = 'rest'; this.wait = seconds; this.seat = null; }
  here() { return { x: this.stage.x, y: this.stage.y }; }

  // her first spot, and again whenever she comes back from being hidden
  start() {
    this.dirty = true;
    const snap = this.snapshot(), b = snap.bounds;
    const spot = this.world.pickSpot(snap, { x: b.minX, y: b.maxY }, this.rand, { walk: false, minMove: 0 });
    this.stage.side = 1;
    this.stage.yawGoal = this.stage.yaw = this.stage.restYaw(); this.stage.root.rotation.y = this.stage.yaw;
    this.stage.place(spot ? spot.x : b.minX, spot ? spot.y : b.maxY);
    this.rest(rnd(2, 4));
  }

  // ---------- every frame (cheap: timers only) ----------
  tick(dt) {
    this.time += dt;
    const st = this.stage;
    if (this.pending && (this.pending.t -= dt) <= 0) { const fn = this.pending.fn; this.pending = null; fn(); }
    if (st.drag && st.drag.moved) { this.state = 'held'; this.hold = HOLD_AFTER_DRAG; this.seat = null; this.pending = null; return; }
    if (this.state === 'held') { if ((this.hold -= dt) <= 0) this.rest(rnd(1, 2.5)); return; }
    if (this.engaged && (this.state === 'rest' || this.state === 'perched')) return;     // no wandering off, no standing up, while the visitor has her menu or chat open
    switch (this.state) {
      case 'rest':
        if ((this.wait -= dt) <= 0) this.decide();
        break;
      case 'perched':
        if ((this.stay -= dt) <= 0) this.rise();
        else if (Math.random() < dt * 0.04) st.gesture('lookAround');      // now and then she looks around from up there
        break;
      case 'rising':
        if ((this.wait -= dt) <= 0 || (st.animator.current === 'idle' && !st.animator.queue.length)) this.rest(rnd(2, 5));
        break;
      default: break;   // walking: the stage calls back on arrival
    }
  }

  // ---------- choosing ----------
  decide() {
    const st = this.stage, w = this.world, snap = this.snapshot();
    const here = this.here(), cover = w.cover(snap, here.x, here.y);
    const dense = cover > 0.35;
    const roll = Math.random();
    if (!this.reduced && this.time - this.lastPerch > PERCH_EVERY && roll < (dense ? 0.55 : 0.34) && this.trySeat(here, cover)) return;
    if (roll < 0.62 && this.tryWalk(here, cover)) return;
    if (roll < 0.85 && st.gesture(Math.random() < 0.6 ? 'lookAround' : 'wave')) { this.rest(rnd(5, 9)); return; }
    this.rest(rnd(4, 9));
  }
  tryWalk(here, cover) {
    const snap = this.snapshot(), st = this.stage;
    const spot = this.world.pickSpot(snap, here, this.rand);
    if (!spot) return false;
    if (cover < 0.15 ? spot.cover > 0.15 : spot.cover > cover - 0.1) return false;   // only worth walking if it is clear, or clearer than here
    const far = Math.hypot(spot.x - here.x, spot.y - here.y) / Math.max(snap.vw, snap.vh);
    this.state = 'walking'; this.lastMove = this.time;
    st.walkTo(spot.x, spot.y, { run: far > 0.45 && Math.random() < 0.3, onArrive: () => { this.dirty = true; this.rest(rnd(5, 11)); } });
    return true;
  }
  // The seats that are worth taking right now, best first. A seat is worth it when her body and legs cover little (SEAT_OK), or clearly less than where she stands now.
  seatsNow(here, cover, { all = false } = {}) {
    const snap = this.snapshot(), st = this.stage, fit = (pose, yaw) => st.seatBox(pose, yaw);
    const list = [];
    for (const l of this.world.seats(snap, fit, this.rand)) {
      if (l.cover > SEAT_OK && !(cover > 0.35 && l.cover < cover - 0.1)) continue;
      if (!all && this.world.pathCover(snap, here, l.stand, l.el) > Math.max(0.6, cover + 0.2)) continue;   // and she walks there over open ground
      // variety: not the same pose twice in a row, not the same surface again; a little chance so two visits are never alike
      l.score = l.cover + 0.3 * Math.hypot(l.stand.x - here.x, l.stand.y - here.y) / Math.max(snap.vw, snap.vh) + (l.pose === this.last.pose ? 0.2 : 0) + (l.el === this.last.el ? 0.15 : 0) + Math.random() * 0.2;
      list.push(l);
    }
    return list.sort((a, b) => a.score - b.score);
  }
  trySeat(here, cover, opts = {}) {
    const best = this.seatsNow(here, cover)[0];
    if (!best) return false;
    this.goSeat(best, opts);
    return true;
  }
  goSeat(l, { run = false } = {}) {
    this.seat = l; this.state = 'approach'; this.lastMove = this.time;
    this.stage.walkTo(l.stand.x, l.stand.y, { run, onArrive: () => this.sit() });
  }
  sit() {
    const l = this.seat, st = this.stage;
    const r = l && l.el.isConnected ? l.el.getBoundingClientRect() : null;
    if (!r || r.height < 1 || Math.abs(r.top - l.top) > 8 || Math.abs(r.left - l.left) > 8) { this.dirty = true; this.rest(rnd(1, 2)); return; }   // it moved while she walked over
    this.state = 'perched'; this.stay = rnd(10, 22); this.lastPerch = this.time; this.last = { pose: l.pose, el: l.el };
    st.sitAt(l, r);
  }
  // what her seat covers now, after the page moved under it
  seatCover() {
    const l = this.seat, snap = this.snapshot();
    if (!l || !l.el.isConnected) return 0;
    const r = l.el.getBoundingClientRect();
    return this.world.seatCover(snap, l, r.left - l.left, r.top - l.top).all;
  }
  rise() { this.state = 'rising'; this.wait = 3; this.stage.leaveLedge(); }

  // ---------- the page changed (world.js calls this after scroll has settled, resize, a panel opened or closed, the cards changed) ----------
  onWorld(reason, nav) {
    this.dirty = true;
    const st = this.stage;
    if (reason === 'resize') { st.resize(); this.dirty = true; }
    const snap = this.snapshot();
    // a full-screen page or popup that leaves no clear place: she steps out of sight until there is room again
    const covering = nav.page || nav.viewer || nav.about || nav.profile || nav.menu;
    const free = covering ? this.world.pickSpot(snap, this.here(), this.rand, { walk: false, minMove: 0, tries: 60 }) : true;
    const noRoom = covering && (!free || free.cover > 0.35);
    this.suppress(noRoom && !(!this.reduced && this.seatsNow(this.here(), 0, { all: true }).length));   // a seat on the popup is room enough
    if (this.state === 'held' || reason === 'restore') { st.wake(); return; }   // she stays where the visitor put her, and where she was when the visitor brought her back
    const here = this.here(), cover = this.world.cover(snap, here.x, here.y);
    if (reason === 'panel' || reason === 'navigation') { st.wake(); return; }
    if (this.state === 'perched' && this.seat && this.seatCover() > 0.5) { this.rise(); st.wake(); return; }   // what she sits on scrolled over something she should not cover   // too early to move: the panel is still sliding in; 'settled' follows
    if (reason === 'settled') this.notice(nav);
    if (this.reduced) {                                                 // still figure: move instantly, never walk
      if (cover > 0.6) { const spot = this.world.pickSpot(snap, here, this.rand, { walk: false, minMove: 0.05, tries: 40 }); if (spot && spot.cover < cover - 0.3) { st.place(spot.x, spot.y); st.dirty = true; } }
    } else if (cover > 0.35 && this.state !== 'held' && (reason !== 'scroll' || (this.state === 'rest' && this.time - this.lastMove > 4))) this.stepAside(cover);
    else if (reason === 'resize' && this.state === 'rest') this.wait = Math.min(this.wait, 0.8);
    st.wake();
  }
  // She is standing on something (a panel that just opened, cards that scrolled under her): walk to the clearest nearby place, quickly if a panel is in the way.
  stepAside(cover) {
    const st = this.stage, snap = this.snapshot(), here = this.here();
    const spot = this.world.pickSpot(snap, here, this.rand, { minMove: 0.04, tries: 60, walk: cover < 1 });   // with a panel on top of her the way out is the only thing that matters
    if (!spot || spot.cover > cover - 0.2) {                                                                  // no clear ground: a seat on something is the other way out (a popup that fills the screen)
      if (!this.reduced && this.trySeat(here, cover, { run: cover > 1 })) return;
      return;
    }
    if (this.state === 'approach' || this.state === 'perched' || this.state === 'rising') this.seat = null;
    const far = Math.hypot(spot.x - here.x, spot.y - here.y);
    this.state = 'walking'; this.lastMove = this.time;
    // a panel on top of her: she hurries out of the way
    st.walkTo(spot.x, spot.y, { run: cover > 1 && far > 40, onArrive: () => { this.dirty = true; this.rest(rnd(4, 8)); } });
  }

  // ---------- the menu: Profile, Support, Learn, Studio (foundation) ----------
  // When a panel opens she notices it: she looks at it, turns towards it and sometimes points. She never delays or changes the navigation.
  notice(nav) {
    const was = this.nav.where; this.nav = nav;
    if (!nav.where || nav.where === was || this.reduced || !this.stage.visible) return;
    const el = this.world.panelEl(nav); if (!el) return;
    const r = el.getBoundingClientRect(), st = this.stage;
    const cx = r.left + r.width / 2, cy = r.top + Math.min(r.height / 2, 160);
    st.lookAtScreen(cx, cy, 2.6);
    if (this.state === 'rest') {
      st.side = cx >= st.x ? 1 : -1; st.yawGoal = st.side * 62 * D2R;
      this.pending = { t: 0.5, fn: () => { if (this.state === 'rest' && Math.random() < 0.5) st.gesture('point'); } };
      this.wait = Math.max(this.wait, 3.5);
    }
  }
  tapped() {
    const st = this.stage;
    st.side = st.side || 1;
    if (!st.gesture('wave')) st.lookAtScreen(innerWidth / 2, innerHeight * 0.4, 1.2);
    if (this.state === 'rest') this.wait = Math.max(this.wait, 3);
    if (this.onTalk) this.onTalk();                                                       // the visitor's menu (talk.js)
  }
  // The visitor opened (or closed) her menu or chat: she stops where she is while it is open, then carries on as before.
  engage(on) {
    this.engaged = !!on;
    if (on) {
      if (this.state === 'walking' || this.state === 'approach') { this.stage.stopWalk(); this.seat = null; this.pending = null; this.rest(3); }
    } else if (this.state === 'rest') this.wait = Math.max(this.wait, rnd(2, 4));
    else if (this.state === 'perched') this.stay = Math.max(this.stay, 6);
  }
}
