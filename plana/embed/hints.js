import { choose as chooseLine, remember as rememberLine } from './memory.js';

// Contextual one-liners: a few quiet words from Plana when the visitor arrives or moves to another part of the archive.
// They come from the archive's own state only (which page or popup is open, which tab is selected): no text on the page is read or matched, and nothing is scanned.
// Rules: a long pause between hints, each line at most once per session, a small total, never while a panel or chat is open, never right after the visitor dismissed one,
// and none at all while she is hidden (stop() when she is hidden or turned off).
const TEXT = {
  hi: ['Welcome in. Make yourself at home.', 'Oh, you made it. Take a look around.', 'There you are. The archive is all yours.', 'A new visit. Make it a good one.', 'Come in. There is plenty to wander through.'],
  learn: ["Ssup, how's ur learning going?", 'Back to learning, I see.', 'A little progress still counts.', 'Found something worth figuring out?'],
  studio: ['Looking for something?', 'The studio is open. What are we making?', 'A little inspiration never hurts.', 'Something catching your eye?'],
  music: ['Nice track, huh?', 'This one has a mood.', 'A good place to pause and listen.', 'What a soundtrack for browsing.'],
  notes: ['Something worth remembering?', 'A thought worth keeping?', 'Little notes, long stories.', 'Anything here stay on your mind?'],
  images: ['Nice frame, huh?', 'A picture can hold a whole day.', 'Anything catch your eye?', 'This corner has a few good frames.'],
  around: ['Exploring everything?', 'You have covered some ground.', 'Still finding new corners?', 'A proper little archive tour.'],
  support: ['Need a hand with something?', 'If you get stuck, I am nearby.', 'Looking for a way through?'],
  profile: ['That is Cvechz, who keeps it all.', 'A little about the person behind this place.', 'The curator of this little corner.'],
};
const PAUSE = 40000;          // at least this long between two hints
const AFTER_CLOSE = 60000;    // and this long after the visitor dismissed one of her panels
const MOST = 6;               // hints in one session (the welcome counts as one)
const SEEN = 'plana.hints', WELCOME = 'plana.welcome';   // session flags limit frequency (the welcome: once per browser session); local memory varies the actual wording across visits
const WELCOME_AT = 'plana.welcomeAt', WELCOME_GAP = 12 * 3600 * 1000;   // and a visitor who returns all day is not greeted again and again: not twice within 12 hours on one device (localStorage, one timestamp)

const get = (store, k) => { try { return window[store].getItem(k); } catch (_) { return null; } };
const set = (store, k, v) => { try { window[store].setItem(k, v); } catch (_) { /* private mode: it lasts until reload */ } };

export class Hints {
  constructor({ talk, stage, world }) {
    this.talk = talk; this.stage = stage; this.world = world;
    this.on = false; this.timer = 0; this.last = -1e9; this.key = null; this.pendingKey = null; this.changes = 0; this.greeted = false; this.welcomeTimer = 0; this.tries = 0;
    let seen = []; try { seen = JSON.parse(get('sessionStorage', SEEN) || '[]'); } catch (_) { seen = []; }
    this.shown = new Set(Array.isArray(seen) ? seen : []);
  }
  // she is on the page (first time, or back after being hidden)
  arrive() {
    this.on = true; this.key = this.keyFor(this.world.nav());          // where the visitor already is is not news
    if (this.pendingKey && this.pendingKey === this.key && !this.shown.has(this.pendingKey)) this.remarkIn(this.pendingKey, 1800, 0);
    if (this.greeted || get('sessionStorage', WELCOME)) return;        // one greeting per browser session
    const at = Number(get('localStorage', WELCOME_AT));
    if (at && Date.now() - at < WELCOME_GAP && Date.now() >= at) { this.greeted = true; set('sessionStorage', WELCOME, '1'); return; }   // greeted this device a short while ago
    this.tries = 0; this.welcomeIn(2600);
  }
  // The welcome waits for a quiet moment (no panel open, nobody holding her) and tries a few times; it is marked as given the moment it shows, so dismissing it never brings it back.
  welcomeIn(ms) {
    clearTimeout(this.welcomeTimer);
    this.welcomeTimer = setTimeout(() => {
      if (!this.on || this.greeted) return;
      if (this.say('hi')) {
        this.greeted = true; set('sessionStorage', WELCOME, '1'); set('localStorage', WELCOME_AT, String(Date.now()));
        const st = this.stage, an = st.animator;
        if (!st.reduced && an && an.current === 'idle') st.gesture('wave');   // the one wave she gives by herself: a greeting for a greeting
      } else if (++this.tries < 6) this.welcomeIn(4000);
    }, ms);
  }
  stop() { this.on = false; clearTimeout(this.timer); clearTimeout(this.welcomeTimer); this.talk.hideTip(); }

  keyFor(nav) {
    if (nav.viewer === 'music') return 'music';
    if (nav.viewer === 'note') return 'notes';
    if (nav.viewer === 'image') return 'images';
    if (nav.profile) return 'profile';
    if (nav.page === 'learn' || nav.page === 'studio' || nav.page === 'support') return nav.page;
    if (nav.menu || nav.about || nav.page) return null;                  // the menu itself: no remark
    const tab = document.querySelector('.tab.active'), f = tab && tab.dataset.filter;
    return f === 'music' ? 'music' : f === 'notes' ? 'notes' : f === 'images' ? 'images' : null;
  }
  onWorld(reason, nav) {
    if (!this.on) return;
    const key = this.keyFor(nav);
    if (key === this.key) return;                                       // only a real change of place counts
    this.key = key; this.changes++;
    clearTimeout(this.timer);
    this.pendingKey = key && !this.shown.has(key) ? key : null;
    if (!key) return;
    this.remarkIn(key, 1800, 0);
  }
  // A remark waits for her to stand still: said while she is walking (the page just opened and made room) it would be taken away again at once, and still count as said.
  remarkIn(key, ms, tries = 0) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (!this.on || !this.stage.visible || this.keyFor(this.world.nav()) !== key) return;   // the visitor has already moved on or Plana is hidden
      if (this.shown.has(key) || this.shown.size >= MOST) {
        if (this.changes >= 5 && !this.shown.has('around')) this.say('around');
        return;
      }
      // Wait for every existing quiet rule, rather than giving up after a fixed number
      // of movement retries. A slow transition must not consume the one remark for a page.
      const now = performance.now();
      const wait = Math.max(
        this.stage.goal ? 1200 : 0,
        PAUSE - (now - this.last),
        AFTER_CLOSE - this.talk.quiet,
        this.talk.open || this.talk.tipOn || this.talk.dropOn || this.stage.drag ? 900 : 0
      );
      if (wait > 0) { this.remarkIn(key, wait + 40, tries + 1); return; }
      if (!this.say(key)) this.remarkIn(key, 1000, tries + 1);
    }, ms);
  }
  say(id) {
    const now = performance.now();
    if (!this.on || !this.stage.visible || !TEXT[id] || this.shown.has(id) || this.shown.size >= MOST || document.hidden) return false;
    if (now - this.last < PAUSE || this.talk.quiet < AFTER_CLOSE || this.stage.goal) return false;   // (nor while she is walking)
    const line = chooseLine(id === 'hi' ? 'welcome' : 'hints', TEXT[id]);
    if (!this.talk.say(line)) return false;                              // not while a panel or chat is open, or she is being moved
    rememberLine(id === 'hi' ? 'welcome' : 'hints', line);
    this.last = now; this.shown.add(id); if (this.pendingKey === id) this.pendingKey = null; set('sessionStorage', SEEN, JSON.stringify([...this.shown]));
    if (this.onSaid) this.onSaid(id);                                   // (layer.js: with the music remark she also shows where a song is started)
    return true;
  }
}
