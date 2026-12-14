import { recent as recentLines, remember as rememberLine, isRecentlySimilar } from './memory.js';

// Little messages Plana drops into the page now and then while someone browses: a few words on a small chip, nothing to tap, gone by themselves.
// They are not notifications and not a conversation: no buttons, no icons, no pointer events at all (css: .plana-drop). The words are her own, written here; nothing on the page is read or matched.
// What decides the moment and the words is the archive's state only: how long since the visitor did anything, whether they are scrolling fast, whether a track is playing, which tab is open.
const CATEGORIES = ['playful', 'casual', 'curious', 'teasing', 'music', 'unexpected'];
// [category, text, activities it was written for (none: any time)]
// activities: music (a track is playing), tab:music, tab:images, tab:notes, scroll (scrolling fast), idle (a while without any input)
export const LINES = [
  // playful
  ['playful', "boop."], ['playful', "hi hi hi"], ['playful', "ta-da"], ['playful', "plot twist: i live here"], ['playful', "this spot is taken. by me."],
  ['playful', "pretend i'm not watching"], ['playful', "you scroll, i supervise"], ['playful', "doing important archive things"], ['playful', "tiny announcement: hello"],
  ['playful', "i dropped this here for you"], ['playful', "snack break? i'm in"], ['playful', "ten out of ten day so far"], ['playful', "i was here first, just saying"],
  ['playful', "psst. over here", ['idle']], ['playful', "blink if you're still there", ['idle']], ['playful', "zoom zoom. that is you", ['scroll']],
  // casual
  ['casual', "how are you bbg"], ['casual', "how was your day?"], ['casual', "enjoying your stay?"], ['casual', "hope your day is going nicely"], ['casual', "nice to have you around"],
  ['casual', "take your time here"], ['casual', "no rush at all"], ['casual', "slow days are good days"], ['casual', "drink some water. i'll wait"], ['casual', "good to see you again"],
  ['casual', "still here?", ['idle']], ['casual', "it's quiet here today", ['idle']], ['casual', "taking a little break?", ['idle']], ['casual', "no hurry. i'm not going anywhere", ['idle']],
  ['casual', "a little music sounds nice right now", ['tab:music']], ['casual', "reading is a kind of travelling", ['tab:notes']],
  // curious
  ['curious', "found anything interesting?"], ['curious', "what brought you here today?"], ['curious', "what's on your mind?"], ['curious', "anything you're looking for?"],
  ['curious', "do you have a favourite corner here?"], ['curious', "what's the mood today?"], ['curious', "been here long?"], ['curious', "which one caught your eye?"],
  ['curious', "which frame is your favourite?", ['tab:images']], ['curious', "what do you see in that one?", ['tab:images']], ['curious', "anything worth remembering?", ['tab:notes']],
  ['curious', "what are we listening to?", ['tab:music', 'music', 'idle']], ['curious', "whose song is it today?", ['tab:music']], ['curious', "your repeat button again?", ['music']],
  // teasing
  ['teasing', "tired of scrolling?"], ['teasing', "pretending to be busy, huh?"], ['teasing', "i know you're procrastinating"], ['teasing', "bet you can't pick just one"],
  ['teasing', "you're slower than me, and i walk"], ['teasing', "i see you skipping"],
  ['teasing', "don't scroll too fast", ['scroll']], ['teasing', "whoa, slow down a little", ['scroll']], ['teasing', "you scroll like you're late", ['scroll']],
  ['teasing', "speed-running the archive?", ['scroll']], ['teasing', "staring at the same thing again?", ['idle']], ['teasing', "that one isn't going anywhere", ['tab:images']],
  // music
  ['music', "good taste, honestly", ['music']], ['music', "this one is a good one", ['music']], ['music', "turn it up a little", ['music']],
  ['music', "is this on repeat yet?", ['music']], ['music', "headphones on?", ['music']], ['music', "i'm humming along. don't mind me", ['music']], ['music', "who made this playlist? iconic", ['music']],
  ['music', "a song for every mood", ['music', 'tab:music']], ['music', "this part is my favourite", ['music']], ['music', "it sounds better from up here", ['music']],
  ['music', "pick a track. i'll keep time", ['tab:music']], ['music', "a record, a sleeve, a quiet afternoon", ['tab:music']],
  // unexpected (rare)
  ['unexpected', "sometimes i forget i'm not a pixel"], ['unexpected', "somewhere, a vinyl is judging us"], ['unexpected', "fun fact: this is a fun fact"], ['unexpected', "the quiet parts are my favourite"],
  ['unexpected', "i counted the cards. there are a lot"], ['unexpected', "blink twice if you're okay"], ['unexpected', "look away and thisn'te disappears"], ['unexpected', "i think the archive is breathing"],
  ['unexpected', "tiny me, big page"], ['unexpected', "you just thought about blinking"], ['unexpected', "every scroll is a small adventure"], ['unexpected', "shh. the cards are sleeping"],
  // more playful
  ['playful', "you found me"], ['playful', "i'm on a very important break"], ['playful', "hello from up here"], ['playful', "high five. in spirit"], ['playful', "all this and a tiny me"],
  // more casual
  ['casual', "how's the weather where you are?"], ['casual', "hope you ate something"], ['casual', "you can stay as long as you like"], ['casual', "nothing urgent here. promise"], ['casual', "stretch your shoulders a bit"],
  // more curious
  ['curious', "what are you hoping to find?"], ['curious', "which corner is yours?"], ['curious', "anything surprise you today?"], ['curious', "what would you add here?"],
  // more teasing
  ['teasing', "you took the long way round"], ['teasing', "just one more scroll, right?"], ['teasing', "i saw that"], ['teasing', "decisions, decisions"],
  // more music
  ['music', "every track has a good story"], ['music', "somebody put their heart in this"], ['music', "i keep the beat. badly"], ['music', "volume's a feeling"],
  // more unexpected
  ['unexpected', "i only exist when you look. probably"], ['unexpected', "there's a door in here somewhere"], ['unexpected', "the cards whisper when it's late"], ['unexpected', "nobody tells you the page is warm"],
  // more for the tabs
  ['curious', "reading something good?", ['tab:notes']], ['casual', "words are tiny doors", ['tab:notes']], ['playful', "notes are letters to nobody", ['tab:notes']],
  ['casual', "a nice eye for a picture", ['tab:images']], ['playful', "i'd hang that one on a wall", ['tab:images']],
];
const SEEN = 'plana.drops';
const INTERVAL = 90000;       // the default pause between two messages (a little different every time, so it never feels like a timer)
const AFTER_TIP = 12000;      // a hint she just said goes first
const RETRY = 6000;           // when the moment is wrong she waits this long and looks again
const get = k => { try { return sessionStorage.getItem(k); } catch (_) { return null; } };
const set = (k, v) => { try { sessionStorage.setItem(k, v); } catch (_) { /* private mode: it lasts until reload */ } };
const el = (tag, cls) => { const e = document.createElement(tag); e.className = cls; return e; };

export class Drops {
  constructor({ talk, stage, world, director, music, reduced = false, interval = INTERVAL }) {
    this.talk = talk; this.stage = stage; this.world = world; this.director = director; this.music = music; this.reduced = reduced; this.interval = interval;
    this.on = false; this.timer = 0; this.hideTimer = 0; this.shown = false; this.count = 0;
    this.input = performance.now(); this.sy = 0; this.st = 0; this.sd = 0; this.lastScroll = -1e9;       // the last time the visitor did anything, and how much the page moved in the last few seconds
    this.state = { used: [], last: -1, cat: '' };
    try { const s = JSON.parse(get(SEEN) || 'null'); if (s && s.n === LINES.length && Array.isArray(s.used)) this.state = { used: s.used.filter(i => i >= 0 && i < LINES.length), last: s.last, cat: s.cat || '' }; } catch (_) { /* a fresh bag */ }
    this.chip = null;
    this.touch = () => { this.input = performance.now(); };
    this.moved = () => { const now = performance.now(); this.input = now; this.lastScroll = now; if (now - this.st > 5000) { this.st = now; this.sd = 0; this.sy = scrollY; } this.sd += Math.abs(scrollY - this.sy); this.sy = scrollY; };
  }

  // ---------- on and off (she is on the page / hidden) ----------
  arrive() {
    if (this.on) return;
    this.on = true; this.input = performance.now(); this.sy = scrollY;
    for (const name of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(name, this.touch, { passive: true, capture: true });
    addEventListener('scroll', this.moved, { passive: true, capture: true });
    this.plan(this.interval * (0.8 + Math.random() * 0.45));
  }
  stop() {
    this.on = false; clearTimeout(this.timer); this.vanish(true);
    for (const name of ['pointerdown', 'keydown', 'wheel', 'touchstart']) removeEventListener(name, this.touch, { capture: true });
    removeEventListener('scroll', this.moved, { capture: true });
  }
  plan(ms) { clearTimeout(this.timer); this.timer = setTimeout(() => this.fire(), ms); }
  // another mood of the page (a popup opened, ...): nothing to do now, the next look decides
  onWorld() { /* the checks run when the timer fires */ }

  // ---------- when ----------
  typing() { const a = document.activeElement; return !!a && (/^(input|textarea|select)$/i.test(a.tagName) || a.isContentEditable); }
  // true when this is a bad moment: a popup or page is open, she is being moved or is on her way somewhere, the visitor is writing or just dismissed one of her panels, a hint is showing
  blocked() {
    const t = this.talk, s = this.stage, d = this.director, nav = this.world.nav(), now = performance.now();
    return this.shown || !s.visible || document.hidden || t.open || t.tipOn || s.drag || d.engaged || (d.state !== 'rest' && d.state !== 'perched')
      || nav.anyModal || !!nav.page || !!document.querySelector('dialog[open]') || this.typing()
      || (now - this.lastScroll < 1200)                                           // the page is moving under the visitor's finger right now
      || (now - (t.tipEnded || -1e9) < AFTER_TIP) || t.quiet < 8000;
  }
  fire() {
    if (!this.on) return;
    if (this.blocked()) { this.plan(Math.min(RETRY, this.interval)); return; }
    this.drop();
    this.plan(this.interval * (0.8 + Math.random() * 0.45));
  }

  // ---------- what ----------
  // what the visitor is doing, from the archive's own state
  activity() {
    const now = performance.now();
    if (this.music && this.music.playing) return 'music';
    if (now - this.st < 5000 && this.sd > innerHeight * 2.2) return 'scroll';
    if (now - this.input > 45000) return 'idle';
    const tab = document.querySelector('.tab.active'), f = tab && tab.dataset.filter;
    return f === 'music' || f === 'images' || f === 'notes' ? 'tab:' + f : 'browse';
  }
  // A shuffled bag: every line once before any line twice (the bag is remembered for the session), never the line or the category she just used, a rare unexpected one, and lines written for what the visitor is doing first.
  next(activity = this.activity(), rand = Math.random) {
    const st = this.state, all = LINES.map((_, i) => i), cat = i => LINES[i][0], on = i => LINES[i][2];
    let pool = all.filter(i => !st.used.includes(i));
    if (!pool.length) { st.used = []; pool = all.filter(i => i !== st.last); }                              // the bag is empty: fill it again, but not with what she just said
    let cand = pool.filter(i => cat(i) !== st.cat); if (!cand.length) cand = pool;                          // not the same kind twice in a row
    const rare = this.count > 0 && rand() < 0.1;                                                            // an unexpected one is the exception
    const kind = cand.filter(i => (cat(i) === 'unexpected') === rare); if (kind.length) cand = kind;
    const mine = cand.filter(i => on(i) && on(i).includes(activity)), plain = cand.filter(i => !on(i));
    const from = mine.length && (rand() < 0.75 || !plain.length) ? mine : plain.length ? plain : cand;       // lines written for another moment (idle, fast scrolling) wait for it
    // Keep the existing shuffled bag, but also avoid recent lines from earlier browser sessions.
    const fresh = from.filter(i => !isRecentlySimilar('drops', LINES[i][1]));
    const pool = fresh.length ? fresh : from;
    const i = pool[Math.floor(rand() * pool.length)];
    st.used.push(i); st.last = i; st.cat = cat(i);
    set(SEEN, JSON.stringify({ n: LINES.length, used: st.used, last: st.last, cat: st.cat }));
    rememberLine('drops', LINES[i][1]);
    return LINES[i][1];
  }

  // ---------- showing ----------
  drop(text) {
    const words = text || this.next(); this.count++;
    if (!this.chip) {
      const c = this.chip = el('div', 'plana-drop'); c.setAttribute('aria-hidden', 'true');                // decorative: nothing to read out, nothing to press
      if ('showPopover' in HTMLElement.prototype) c.setAttribute('popover', 'manual'); else c.hidden = true;
      document.body.append(c);
    }
    const c = this.chip; clearTimeout(this.hideTimer);
    c.classList.remove('is-in', 'is-out'); c.textContent = words;
    this.talk.showPop(c); this.talk.fit(c); c.removeAttribute('data-tail');                                   // beside her, where the page is emptiest
    void c.offsetWidth;                                                                                        // restart the entrance
    c.classList.add('is-in'); this.shown = true; this.talk.dropOn = true;
    const r = c.getBoundingClientRect();
    this.stage.lookAtScreen(r.left + r.width / 2, r.top + r.height / 2, 1.6);                                  // she glances at it
    this.hideTimer = setTimeout(() => this.vanish(), 2600 + words.length * 60);
    return words;
  }
  vanish(now = false) {
    const c = this.chip; clearTimeout(this.hideTimer);
    this.talk.dropOn = false;
    if (!c || !this.shown) return;
    this.shown = false;
    const end = () => { c.classList.remove('is-in', 'is-out'); this.talk.hidePop(c); c.textContent = ''; };
    if (now || this.reduced) { end(); return; }
    c.classList.remove('is-in'); c.classList.add('is-out');
    this.hideTimer = setTimeout(end, 420);
  }
}
