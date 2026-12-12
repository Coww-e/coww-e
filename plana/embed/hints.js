// Contextual one-liners: a few quiet words from Plana when the visitor arrives or moves to another part of the archive.
// They come from the archive's own state only (which page or popup is open, which tab is selected): no text on the page is read or matched, and nothing is scanned.
// Rules: a long pause between hints, each line at most once per session, a small total, never while a panel or chat is open, never right after the visitor dismissed one,
// and none at all while she is hidden (stop() when she is hidden or turned off).
const TEXT = {
  hi: 'Hiee, welcome in!',
  learn: "Ssup, how's ur learning going?",
  studio: 'Looking for something?',
  music: 'Nice track, huh?',
  notes: 'Something worth remembering?',
  images: 'Nice frame, huh?',
  around: 'Exploring everything?',
};
const PAUSE = 40000;          // at least this long between two hints
const AFTER_CLOSE = 60000;    // and this long after the visitor dismissed one of her panels
const MOST = 5;               // hints in one session
const SEEN = 'plana.hints', FIRST = 'plana.hi';

const get = (store, k) => { try { return window[store].getItem(k); } catch (_) { return null; } };
const set = (store, k, v) => { try { window[store].setItem(k, v); } catch (_) { /* private mode: it lasts until reload */ } };

export class Hints {
  constructor({ talk, stage, world }) {
    this.talk = talk; this.stage = stage; this.world = world;
    this.on = false; this.timer = 0; this.last = -1e9; this.key = null; this.changes = 0; this.greeted = false;
    let seen = []; try { seen = JSON.parse(get('sessionStorage', SEEN) || '[]'); } catch (_) { seen = []; }
    this.shown = new Set(Array.isArray(seen) ? seen : []);
  }
  // she is on the page (first time, or back after being hidden)
  arrive() {
    this.on = true; this.key = this.keyFor(this.world.nav());          // where the visitor already is is not news
    if (this.greeted || get('localStorage', FIRST)) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (this.say('hi')) { this.greeted = true; set('localStorage', FIRST, '1'); } }, 2600);
  }
  stop() { this.on = false; clearTimeout(this.timer); this.talk.hideTip(); }

  keyFor(nav) {
    if (nav.viewer === 'music') return 'music';
    if (nav.viewer === 'note') return 'notes';
    if (nav.viewer === 'image') return 'images';
    if (nav.page === 'learn' || nav.page === 'studio') return nav.page;
    if (nav.menu || nav.profile || nav.about || nav.page) return null;   // the menu, Profile, Support: no remark
    const tab = document.querySelector('.tab.active'), f = tab && tab.dataset.filter;
    return f === 'music' ? 'music' : f === 'notes' ? 'notes' : f === 'images' ? 'images' : null;
  }
  onWorld(reason, nav) {
    if (!this.on) return;
    const key = this.keyFor(nav);
    if (key === this.key) return;                                       // only a real change of place counts
    this.key = key; this.changes++;
    clearTimeout(this.timer);
    if (!key) return;
    this.timer = setTimeout(() => {
      if (!this.on || this.keyFor(this.world.nav()) !== key) return;   // the visitor has already moved on
      if (!this.shown.has(key)) this.say(key);
      else if (this.changes >= 5 && !this.shown.has('around')) this.say('around');
    }, 1800);
  }
  say(id) {
    const now = performance.now();
    if (!this.on || !TEXT[id] || this.shown.has(id) || this.shown.size >= MOST || document.hidden) return false;
    if (now - this.last < PAUSE || this.talk.quiet < AFTER_CLOSE) return false;
    if (!this.talk.say(TEXT[id])) return false;                         // not while a panel or chat is open, or she is being moved
    this.last = now; this.shown.add(id); set('sessionStorage', SEEN, JSON.stringify([...this.shown]));
    return true;
  }
}
