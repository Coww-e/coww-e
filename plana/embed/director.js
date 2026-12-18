// The director decides what Plana does next, slowly and on purpose: stand and look around, walk to somewhere clear, now and then sit on the edge of something (a card, the tabs, the player, a popup)
// in whichever way the room allows: legs hanging, cross-legged, legs stretched out.
// It reads the world only when something changed (see world.js), never every frame, and it never touches the archive: it cannot click, scroll or focus anything.
// A visitor who picks her up always wins: she stays where she was put for a while before her own behaviour resumes.
// New in this version: three quick taps make her run off (with a cooldown); while a track plays she sits on its card (or on the artwork in the music popup) for as long as it plays and moves with it when another track starts;
// now and then she visits an image card. Music is only listened to (music.js), never touched.
// She can also show the visitor a real control (attend: point, tap, punch; point.js). That is movement only: she never clicks, focuses or plays anything. A tap on her never makes her wave.
import { find, seen, direction, stand, GEO } from './point.js';
const rnd = (a, b) => a + Math.random() * (b - a);
const D2R = Math.PI / 180;
const HOLD_AFTER_DRAG = 12;     // seconds she stays where she was put
const PERCH_EVERY = 35;         // at least this long between two perches
const SEAT_OK = 0.3;            // the most her body and legs may cover for a seat to be worth taking
const RUN_COOL = 24;            // seconds before three taps can send her running again
const MUSIC_OK = 0.55;          // the card of the track that is playing is worth a little more cover than an ordinary seat

export class Director {
  constructor(stage, world, { reduced = false, suppress = () => {} } = {}) {
    this.stage = stage; this.world = world; this.reduced = reduced; this.suppress = suppress;
    this.state = 'rest'; this.wait = 2; this.stay = 0; this.hold = 0; this.time = 0;
    this.lastPerch = -1e9; this.lastMove = -1e9; this.seat = null; this.last = { pose: '', el: null }; this.pending = null;
    this.snap = null; this.dirty = true; this.nav = { where: null };
    this.engaged = false; this.onTalk = null;   // engaged: the visitor is talking to her, so she stays where she is
    this.closeTalk = null; this.taps = []; this.tapN = 0; this.runAt = -1e9;                       // three taps: run (talk.js closes the menu through closeTalk)
    this.music = null; this.musicDue = -1; this.musicHold = -1e9; this.imageAt = -1; this.wantImage = false; this.lastImage = -1e9;
    this.vsize = innerWidth * 10000 + innerHeight; this.stuck = 0;          // the screen size she was laid out for; how long she has 'walked' without a place to walk to
    this.attendUntil = -1; this.lastAttend = -1e9; this.attended = 0; this.pointedAt = -1e9;   // attend(): when she last showed something, and how often
    this.rand = Math.random;
    stage.onTick = dt => this.tick(dt);
    stage.onTap = () => this.tapped();
    stage.onLost = why => this.lost(why);
    stage.edges = el => world.edges(el);
  }
  snapshot() {
    if (!this.snap || this.dirty) { this.snap = this.world.snapshot(this.stage.footprint, this.stage.bounds()); this.dirty = false; }
    return this.snap;
  }
  rest(seconds) { this.state = 'rest'; this.wait = seconds; this.seat = null; if (this.music && this.music.playing) this.musicDue = this.time + 0.15; }
  // The seat she rode on is gone (the card went away) or about to leave the screen (the page scrolled it out of view): she gets up by herself, and when it is the screen that left her, she runs back into view.
  lost(why) {
    this.dirty = true; this.seat = null; this.pending = null;
    if (why === 'away' && this.stage.visible) this.runIn(); else this.rest(rnd(0.6, 1.4));
  }
  runIn() {
    const st = this.stage, snap = this.snapshot(), here = this.here();
    const spot = this.world.pickSpot(snap, here, this.rand, { walk: false, minMove: 0.08, tries: 60, near: true }) || here;
    this.state = 'walking'; this.lastMove = this.time;
    st.walkTo(spot.x, spot.y, { run: true, onArrive: () => { this.dirty = true; this.rest(rnd(3, 6)); } });
  }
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
    if (!st.goal && (st.animator.current === 'walk' || st.animator.current === 'run')) {   // never walks on the spot: without a place to go (nothing should leave her so) she stands
      if ((this.stuck += dt) > 1.2) { this.stuck = 0; st.stopWalk(); this.seat = null; this.pending = null; this.rest(1.5); return; }
    } else this.stuck = 0;
    if (this.engaged && (this.state === 'rest' || this.state === 'perched')) return;     // no wandering off, no standing up, while the visitor has her menu or chat open
    if (this.musicDue >= 0 && this.time >= this.musicDue) { this.musicDue = -1; const started = this.musicStep(); if (!started && this.music && this.music.playing && !['held', 'perched', 'rest'].includes(this.state)) this.musicDue = this.time + 0.6; }
    switch (this.state) {
      case 'rest':
        if ((this.wait -= dt) <= 0) this.decide();
        break;
      case 'perched':
        if (this.sitsToMusic()) {                                                       // she sits for as long as her track plays; now and then she may go and look at a picture
          if (this.imageAt >= 0 && this.time >= this.imageAt) { this.imageAt = this.time + rnd(70, 150); if (Math.random() < 0.35 && this.seatsNow(this.here(), 0, { all: true, kind: 'image' }).length) { this.wantImage = true; this.musicHold = this.time + 45; this.rise(); break; } }
        } else if ((this.stay -= dt) <= 0) { if (performance.now() - st.scrollAt < 2500) this.stay = 2.5; else this.rise(); }   // she gets up when she decides to, never while the page is moving under her
        if (this.state === 'perched' && Math.random() < dt * 0.04) st.gesture('lookAround');      // now and then she looks around from up there
        break;
      case 'rising':
        if ((this.wait -= dt) <= 0 || (st.animator.current === 'idle' && !st.animator.queue.length)) this.rest(this.music && this.music.playing ? rnd(0.2, 0.6) : rnd(2, 5));   // (with a track playing she goes on to its card right away)
        break;
      default: break;   // walking: the stage calls back on arrival
    }
  }

  // ---------- choosing ----------
  decide() {
    if (this.musicStep()) return;                                                       // the track that is playing comes before every other place
    const st = this.stage, w = this.world, snap = this.snapshot();
    const here = this.here(), cover = w.cover(snap, here.x, here.y);
    const dense = cover > 0.35;
    const roll = Math.random();
    const playing = this.music && this.music.playing;
    // a picture now and then: often when nothing plays, and only as a short visit away from her track when something does
    if (!this.reduced && (this.wantImage || (!playing && this.time - this.lastImage > 20 && Math.random() < 0.18))) { this.wantImage = false; if (this.tryImage(here, cover)) return; }
    if (!this.reduced && this.time - this.lastPerch > PERCH_EVERY && roll < (dense ? 0.55 : 0.34) && this.trySeat(here, cover)) return;
    if (roll < 0.62 && this.tryWalk(here, cover)) return;
    if (roll < 0.66 && this.tryAttend()) return;                                          // now and then she shows the visitor a control (rarely, and never twice in quick succession)
    if (roll < 0.85 && st.gesture('lookAround')) { this.rest(rnd(5, 9)); return; }       // (she never waves by herself: a wave belongs to the welcome)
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
  seatsNow(here, cover, { all = false, ok = SEAT_OK, kind = null } = {}) {
    const snap = this.snapshot(), st = this.stage, fit = (pose, yaw) => st.seatBox(pose, yaw);
    const m = this.music, card = m && m.playing ? m.card() : null;
    const list = [];
    for (const l of this.world.seats(snap, fit, this.rand)) {
      if (kind && l.kind !== kind) continue;
      if (l.kind === 'art' && !(l.pose === 'perch' && Math.abs(l.yaw) < 1.2)) continue;           // the album sleeve is a flat picture: she sits on its top edge with her legs hanging in front of it, never cross-legged or stretched out in the air
      if (m && m.playing && l.kind === 'music' && l.el !== card) continue;                      // while a track plays no other music card is a seat
      if (l.cover > ok && !(cover > 0.35 && l.cover < cover - 0.1)) continue;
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
    const r = l && l.el && l.el.isConnected ? l.el.getBoundingClientRect() : null;
    const t = l && l.track ? l.track() : null;                                                       // (the album sleeve inside the music popup: its own place counts)
    if (!r || r.height < 1 || Math.abs(r.top - l.top) > 8 || Math.abs(r.left - l.left) > 8 || (t && Math.abs(t.y - l.sy) > 8)) { this.dirty = true; this.rest(rnd(1, 2)); return; }   // it moved while she walked over
    this.state = 'perched'; this.stay = rnd(10, 22); this.lastPerch = this.time; this.last = { pose: l.pose, el: l.el };
    if (l.musicFor) this.imageAt = this.time + rnd(70, 150);
    st.sitAt(l, r);
  }
  // what her seat covers now, after the page moved under it
  seatCover() {
    const l = this.seat, snap = this.snapshot();
    if (!l || !l.el.isConnected) return 0;
    const r = l.el.getBoundingClientRect(), t = l.track ? l.track() : null;
    return t ? this.world.seatCover(snap, l, 0, t.y - l.sy).all : this.world.seatCover(snap, l, r.left - l.left, r.top - l.top).all;
  }
  rise() { this.state = 'rising'; this.wait = 3; this.stage.leaveLedge(); }

  // ---------- music: she sits where the track that is playing is ----------
  // musicFor on a seat = the entry it was taken for. She stays on it while that entry plays; when another track starts she gets up and goes to its card; when it pauses she sits a little longer and gets up by herself.
  sitsToMusic() { const m = this.music, l = this.seat; return !!(m && m.playing && l && l.musicFor && l.musicFor === m.id); }
  onMusic() {
    const m = this.music, l = this.seat;
    this.musicDue = this.time + rnd(0.8, 2);                                           // she notices a moment later, never at the very instant
    if (m && !m.playing && this.state === 'perched' && l && l.musicFor) { this.stay = rnd(5, 9); this.stage.gesture('lookAround'); }
  }
  // The places that are right for the track that is playing: the top edge of the artwork when the music popup is open; otherwise the card of that track (when it is on screen), and when the card has no safe edge
  // of its own (a crowded phone grid: above it is the next card), the safest seats close to it. null: nothing is playing. card: the card, to stand beside it when there is no seat at all.
  musicSeats() {
    const m = this.music; if (!m || !m.playing || this.reduced) return null;
    const nav = this.snapshot().nav, here = this.here();
    if (nav.page || (nav.anyModal && nav.viewer !== 'music')) return { list: [], card: null };
    if (nav.viewer === 'music') return { list: this.seatsNow(here, 0, { all: true, ok: MUSIC_OK, kind: 'art' }), card: null };
    const card = m.card(); if (!card) return { list: [], card: null };
    const on = this.seatsNow(here, 0, { all: true, ok: MUSIC_OK }).filter(l => l.el === card);
    if (on.length) return { list: on, card };
    const r = card.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, reach = Math.max(r.height * 2.2, 260);
    const near = this.seatsNow(here, 0, { all: true }).map(l => ({ l, d: Math.hypot(l.stand.x - cx, l.stand.y - cy) })).filter(k => k.d < reach)
      .sort((a, b) => (a.l.cover + 0.3 * a.d / reach) - (b.l.cover + 0.3 * b.d / reach)).map(k => k.l);
    return { list: near, card };
  }
  // Called when the music changed, the page settled, or she is deciding what to do. Returns true when it started something.
  musicStep() {
    const m = this.music, st = this.stage;
    if (!m || !m.playing || this.reduced || !st.visible || this.engaged || this.state === 'held' || this.time < this.musicHold) return false;
    const want = this.musicSeats(); if (!want) return false;
    if (this.state === 'perched' && this.seat) {
      const mine = this.seat.musicFor;
      if (mine === m.id) return false;                                                // already sitting for this track
      if (want.list.some(l => l.el === this.seat.el)) { this.seat.musicFor = m.id; this.imageAt = this.time + rnd(70, 150); return false; }   // she happens to sit there already: she just stays, for the track now
      if (mine || want.list.length) { this.rise(); this.musicDue = this.time + 2.4; return true; }   // another track: up, then over to its card. Casually sitting somewhere else: the playing track takes priority
      return false;
    }
    if (this.state !== 'rest') return false;
    const here = this.here();
    if (want.list.length) {
      const l = want.list[0], far = Math.hypot(l.stand.x - here.x, l.stand.y - here.y) / Math.max(innerWidth, innerHeight);
      l.musicFor = m.id;
      this.goSeat(l, { run: far > 0.5 && Math.random() < 0.6 || Math.random() < 0.15 });   // she walks, or runs when it is far
      return true;
    }
    if (want.card) {                                                                  // no safe seat at all: she stands beside the card and looks at it
      const r = want.card.getBoundingClientRect();
      if (Math.hypot(here.x - (r.left + r.width / 2), here.y - (r.top + r.height / 2)) < Math.max(r.height * 1.4, 170)) return false;   // she is already close
      return this.standBy({ x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }, 8, 14);
    }
    return false;
  }

  // ---------- pictures ----------
  // Sometimes she goes to an image card: she sits on its upper edge, on a corner with her legs hanging (the poses that fit the room the card leaves), or just stands beside it and looks at it.
  tryImage(here, cover) {
    if (Math.random() < 0.3 && this.tryLook()) return true;
    const best = this.seatsNow(here, cover, { kind: 'image' })[0];
    if (!best) return this.tryLook();
    this.lastImage = this.time; this.goSeat(best);
    return true;
  }
  tryLook() {
    const snap = this.snapshot(), b = snap.bounds;
    const cards = snap.blockers.filter(k => k.kind === 'image' && k.w > 40 && k.h > 40 && k.b > b.minY && k.y < b.maxY);
    for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    for (const k of cards.slice(0, 4)) if (this.standBy(k, 6, 10)) { this.lastImage = this.time; return true; }
    return false;
  }
  // Stand beside a card (k: its box) on clear ground, turn to it and look at it for a while. False when there is no clear ground near it.
  standBy(k, from, to) {
    const snap = this.snapshot(), w = this.world, st = this.stage, fp = snap.footprint, b = snap.bounds;
    const spots = [];
    for (const side of [1, -1]) for (const f of [0.35, 0.65, 0.95]) spots.push([side > 0 ? k.r + fp.w / 2 + 6 : k.x - fp.w / 2 - 6, k.y + k.h * f]);
    for (let i = 0; i < 12; i++) { const a = Math.random() * Math.PI * 2, d = fp.h * (0.6 + Math.random() * 0.8); spots.push([k.x + k.w / 2 + Math.cos(a) * (k.w / 2 + d * 0.5), k.y + k.h / 2 + Math.sin(a) * (k.h / 2 + d * 0.5)]); }
    let best = null;
    for (const [x0, y0] of spots) {
      const x = Math.min(b.maxX, Math.max(b.minX, x0)), y = Math.min(b.maxY, Math.max(b.minY, y0));
      if (Math.hypot(x - x0, y - y0) > 6 || w.onControl(snap, x, y)) continue;
      const c = w.cover(snap, x, y); if (c > 0.2 || (best && c >= best.c)) continue;
      best = { x, y, c };
    }
    if (!best) return false;
    this.state = 'walking'; this.lastMove = this.time;
    st.walkTo(best.x, best.y, { run: false, onArrive: () => {
      this.dirty = true;
      const s = best.x >= k.x + k.w / 2 ? -1 : 1;                                    // she turns to the card and looks at it
      st.side = s; st.yawGoal = s * 62 * D2R; st.lookAtScreen(k.x + k.w / 2, k.y + k.h / 2, 4);
      this.rest(rnd(from, to));
    } });
    return true;
  }

  // ---------- three taps: she runs ----------
  // Somewhere clear in the visible page (never on content or controls), in one or two runs, then a short rest. A cooldown keeps it playful; she goes back to her track's card afterwards if one is playing.
  runAway() {
    const st = this.stage;
    if (!st.visible || this.state === 'held') return false;
    this.dirty = true;
    const snap = this.snapshot(), here = this.here();
    let spot = this.world.pickSpot(snap, here, this.rand, { minMove: 0.3, tries: 80 });
    if (!spot || spot.cover > 0.35) spot = this.world.pickSpot(snap, here, this.rand, { minMove: 0.2, tries: 160, walk: false });
    if (!spot || spot.cover > 0.35) return false;
    if (this.closeTalk) this.closeTalk();
    this.runAt = this.time; this.pending = null; this.seat = null; this.musicHold = this.time + 14; this.wantImage = false;
    this.state = 'walking'; this.lastMove = this.time;
    const go = (to, left) => st.walkTo(to.x, to.y, { run: true, onArrive: () => {
      if (left > 1) { this.dirty = true; const next = this.world.pickSpot(this.snapshot(), to, this.rand, { minMove: 0.25, tries: 60 }); if (next && next.cover <= 0.35 && Math.hypot(next.x - here.x, next.y - here.y) > 0.2 * Math.max(innerWidth, innerHeight)) { go(next, left - 1); return; } }   // (a second run never brings her back to where she started)
      this.dirty = true; this.rest(rnd(5, 9));
      if (!this.reduced) st.gesture('lookAround');
    } });
    go(spot, Math.random() < 0.4 ? 2 : 1);
    return true;
  }

  // ---------- the page changed (world.js calls this after scroll has settled, resize, a panel opened or closed, the cards changed) ----------
  onWorld(reason, nav) {
    this.dirty = true;
    const st = this.stage;
    if (this.music && this.music.playing && this.musicDue < 0) this.musicDue = this.time + rnd(0.5, 1.2);   // a new page, popup or scroll position may have brought her track's card into view
    const size = innerWidth * 10000 + innerHeight;
    if (reason === 'resize' || size !== this.vsize) { this.vsize = size; st.resize(); this.dirty = true; if (st.perched) st.scrolled(); }   // (a turn of the screen whose own report was replaced by a later one, a scroll or a panel, is still noticed)
    const snap = this.snapshot();
    // a full-screen page or popup that leaves no clear place: she steps out of sight until there is room again
    const covering = nav.page || nav.viewer || nav.about || nav.profile || nav.menu;
    const free = covering ? this.world.pickSpot(snap, this.here(), this.rand, { walk: false, minMove: 0, tries: 60 }) : true;
    const noRoom = covering && (!free || free.cover > 0.35);
    this.suppress(noRoom && !(!this.reduced && this.seatsNow(this.here(), 0, { all: true }).length));   // a seat on the popup is room enough
    if (this.state === 'held' || reason === 'restore') { st.wake(); return; }   // she stays where the visitor put her, and where she was when the visitor brought her back
    const here = this.here(), cover = this.world.cover(snap, here.x, here.y);
    if (reason === 'panel' || reason === 'navigation') { st.wake(); return; }
    if (this.state === 'perched' && this.seat && this.seatCover() > 0.5) {                                    // what she sits on moved over something she should not cover (a panel, the player)
      if (reason === 'scroll') this.stay = Math.min(this.stay, rnd(2.5, 5));                                  // scrolling alone never stands her up: she gets up soon, by herself
      else { this.rise(); st.wake(); return; }
    }
    if (reason === 'settled') this.notice(nav);
    if (this.reduced) {                                                 // still figure: move instantly, never walk
      if (cover > 0.6) { const spot = this.world.pickSpot(snap, here, this.rand, { walk: false, minMove: 0.05, tries: 40 }); if (spot && spot.cover < cover - 0.3) { st.place(spot.x, spot.y); st.dirty = true; } }
    } else if (cover > 0.35 && this.state !== 'held' && this.time >= this.attendUntil && !(this.state === 'walking' && this.time - this.runAt < 8) && (reason !== 'scroll' || (this.state === 'rest' && this.time - this.lastMove > 4))) this.stepAside(cover);   // (a run she was sent on is not cut short because the page settled under her)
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
      this.pending = { t: 0.5, fn: () => { if (this.state === 'rest' && Math.random() < 0.5) this.aim(cx, cy); } };
      this.wait = Math.max(this.wait, 3.5);
    }
  }
  // ---------- pointing, tapping, punching (point.js) ----------
  // She shows the visitor a real control. It is movement only: nothing is clicked, focused or played. key: a name from point.js or an element; mode: 'point' (from where she is),
  // 'tap' (she walks up beside it and taps the air in front of it), 'punch' (she walks up, turns side-on and throws a fist at it). Returns false when she cannot do it now.
  attend(key, mode = 'point') {
    const st = this.stage, an = st.animator;
    if (!st.visible || st.drag || an.gesture || ['held', 'walking', 'approach', 'rising'].includes(this.state)) return false;
    const box = seen(typeof key === 'string' ? find(key) : key);
    if (!box) return false;
    if (this.reduced) { st.lookAtScreen(box.cx, box.cy, 2.5); return true; }              // a still figure only looks
    const seated = this.state === 'perched';
    if (!seated && mode !== 'point') {
      const spot = this.reachSpot(box, mode);
      if (spot) {
        this.lastAttend = this.time; this.attended++; this.attendUntil = this.time + 14; this.lastMove = this.time;
        if (this.closeTalk) this.closeTalk();
        this.state = 'walking'; this.seat = null; this.pending = null;
        st.walkTo(spot.x, spot.y, { onArrive: () => {
          this.dirty = true; this.state = 'rest'; this.wait = 9;
          const now = seen(box.el);
          if (!now) { this.rest(rnd(2, 4)); return; }
          this.show(now, mode, spot.side);
        } });
        return true;
      }
    }
    this.lastAttend = this.time; this.attended++; this.attendUntil = this.time + 8;
    if (seated) this.stay = Math.max(this.stay, 5); else this.wait = Math.max(this.wait, 8);
    this.show(box, 'point', 0, seated);
    return true;
  }
  // the best place beside the box to stand with her hand just reaching it (clear of other controls, inside the screen), or null
  reachSpot(box, mode) {
    const st = this.stage, snap = this.snapshot(), b = st.bounds(); let best = null;
    for (const side of [1, -1]) {
      const p = stand(st, box, mode, side);
      if (p.x < b.minX || p.x > b.maxX || p.y < b.minY || p.y > b.maxY) continue;          // she would be pushed back and her hand would miss
      const cover = this.world.cover(snap, p.x, p.y);
      if (cover <= 0.5 && (!best || cover < best.cover)) best = { x: p.x, y: p.y, side, cover };
    }
    return best;
  }
  // turn, raise the arm, hold it for a moment, put it down. side: which side of the box she stands on (tap, punch); seated: she keeps her seat and her facing.
  show(box, mode, side, seated = false) {
    const st = this.stage, done = () => { this.dirty = true; if (this.state === 'perched') this.stay = Math.max(this.stay, 3); else this.rest(rnd(5, 9)); };
    st.lookAtScreen(box.cx, box.cy, 3);
    if (mode === 'punch') {
      st.side = side; st.yawGoal = side * GEO.side * D2R;
      this.pending = { t: 0.7, fn: () => { this.pending = { t: st.gesture('fistbump') ? 2.4 : 0.3, fn: done }; } };
      return;
    }
    const to = mode === 'tap' ? { x: side > 0 ? box.left : box.right, y: box.cy } : { x: box.cx, y: box.cy };
    const a = direction(st, to, seated ? st.yaw : undefined);
    if (seated && a.dir.z < 0.25) { this.pending = { t: 1.2, fn: done }; return; }          // the target is behind the way she sits: she only looks
    if (!seated) { st.side = a.side; st.yawGoal = a.yaw * D2R; }
    this.pending = { t: seated ? 0.1 : 0.5, fn: () => { this.pending = { t: st.gesture('point', { dir: a.dir }) ? 2.4 : 0.3, fn: done }; } };
  }
  // an arm raised towards a point on the screen (a panel that just opened): the same pointing as attend, for something that is not a control
  aim(x, y) { const box = { cx: x, cy: y, left: x, right: x }; this.show(box, 'point', 0, false); }
  // the FAQ answer is on screen: shortly afterwards she shows where it is (once per answer)
  pointOut(key) {
    if (this.pending || this.time - this.pointedAt < 6) return false;
    this.pointedAt = this.time;
    this.pending = { t: 0.8, fn: () => { this.attend(key, 'point'); } };
    return true;
  }
  // now and then, with nothing open on top and nothing playing, she nods towards something a visitor might like to try: the play button, or another tab
  tryAttend() {
    if (this.reduced || this.engaged || this.nav.where || this.attended >= 3 || this.time < 60 || this.time - this.lastAttend < 150 || this.pending) return false;   // not in her first minute on the page
    const playing = this.music && this.music.playing, active = (document.querySelector('.toolbar .tab.active') || {}).dataset;
    const keys = [];
    if (!playing) keys.push('play', 'play');
    for (const k of ['music', 'notes', 'images']) if (!active || active.filter !== k) keys.push(k);
    const key = keys[Math.floor(Math.random() * keys.length)];
    const roll = Math.random();
    return key ? this.attend(key, roll < 0.55 ? 'point' : roll < 0.85 ? 'tap' : 'punch') : false;
  }
  tapped() {
    const st = this.stage, now = performance.now();
    if (this.taps.length && now - this.taps[this.taps.length - 1] > 450) this.taps.length = 0;   // a chain of taps: each within 450 ms of the one before
    this.taps.push(now); this.tapN++;
    if (this.taps.length >= 3) {                                                          // three quick taps: she runs (once in a while; otherwise it is an ordinary tap)
      this.taps.length = 0;
      if (this.time - this.runAt >= RUN_COOL && this.runAway()) return;
    }
    st.side = st.side || 1;
    // A tap opens her menu; she waves on two taps of every five (the 2nd and the 5th of a run of single taps, never on a quick chain and never over something she is already doing), otherwise she only glances at the visitor.
    if (this.state === 'rest' && !st.animator.gesture) {
      const wave = this.taps.length === 1 && (this.tapN % 5 === 2 || this.tapN % 5 === 0) && !this.reduced && st.animator.current === 'idle';
      if (wave) st.gesture('wave'); else st.lookAtScreen(innerWidth / 2, innerHeight * 0.4, 1.2);
    }
    if (this.state === 'rest') this.wait = Math.max(this.wait, 3);
    if (this.taps.length === 2 && this.engaged) return;                                   // a second quick tap keeps her menu open (a third may be coming)
    if (this.onTalk) this.onTalk();                                                       // the visitor's menu (talk.js)
  }
  // The visitor opened (or closed) her menu or chat: she stops where she is while it is open, then carries on as before.
  engage(on) {
    this.engaged = !!on;
    if (on) {
      if (this.state === 'walking' || this.state === 'approach') { this.stage.stopWalk(); this.seat = null; this.pending = null; this.rest(3); }
    } else {
      if (this.music && this.music.playing) this.musicDue = this.time + rnd(1, 2.5);
      if (this.state === 'rest') this.wait = Math.max(this.wait, rnd(2, 4));
      else if (this.state === 'perched') this.stay = Math.max(this.stay, 6);
    }
  }
}
