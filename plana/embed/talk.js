// Plana's small panels: what appears when the visitor taps her.
//   menu     FAQ and Text Help (once the message limit is reached: FAQ and Support)
//   faq      fixed questions and answers (faq.js), shown one at a time as a slider; no AI, no network; an answer can offer to take the visitor to a part of the archive
//   chat     Text Help: a very small text conversation with the server endpoint /api/plana-chat (see api/plana-chat.js). The only part of the site that talks to an AI.
//   support  only after the message limit: "Wanna contact Cvechz?" and then the Instagram name. It never opens anything by itself.
// Plain HTML and CSS (talk.css): no 3D, nothing in the render loop. Everything here is idle until she is tapped, and it is gone (closed, timers cleared) when she is hidden.
// The AI key never reaches the browser: this file only knows the address of the endpoint. The 10-message limit lives on the server; the page only shows it.
import { FAQ, PLACES } from './faq.js';

const API = '/api/plana-chat';
const MAX_WORDS = 40;                                   // an answer is never longer than this (the server enforces it too; this only guards the display)
const LIMIT_TEXT = 'Your message limit has been reached.';
const MARGIN = 8, GAP = 6;
const CTX_OK = new Set(['archive', 'images', 'music', 'notes', 'learn', 'studio', 'support', 'profile', 'menu', 'music-popup', 'note-popup']);

const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const overlap = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.y, b.y));
const navSig = n => [n.where, n.menu, n.profile, n.about, n.viewer, n.page].join('|');
export const capWords = (text, max = MAX_WORDS) => {
  const words = String(text).trim().split(/\s+/);
  return words.length <= max ? words.join(' ') : words.slice(0, max).join(' ').replace(/[\s,;:\-–—]+$/, '') + '…';
};
const ARROW = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5"/></svg>';

export class Talk {
  constructor({ stage, world, director, insets, button, reduced = false }) {
    this.reduced = reduced; this.faqAt = 0; this.slider = null;
    this.stage = stage; this.world = world; this.director = director; this.insets = insets || (() => ({ t: 0, r: 0, b: 0, l: 0 }));
    this.open = false; this.view = null; this.c = null; this.sig = ''; this.viaKey = false; this.closedAt = -1e9;
    this.log = []; this.draft = ''; this.note = ''; this.pending = null;        // the conversation lives in memory only: never stored, never written anywhere, gone with the page
    this.limit = { known: false, reached: false, left: 10 }; this.statusAt = -1e9; this.fetching = false;
    this.tipOn = false; this.tipTimer = 0; this.awayTimer = 0; this.raf = 0; this.tipEnded = -1e9; this.dropOn = false; this.drops = null;   // dropOn: one of her little dropped messages is showing (drops.js)

    const popover = 'showPopover' in HTMLElement.prototype;
    const make = (cls, attrs) => {
      const e = h('div', cls); for (const k in attrs) e.setAttribute(k, attrs[k]);
      if (popover) e.setAttribute('popover', 'manual'); else { e.setAttribute('data-fallback', ''); e.hidden = true; }
      document.body.append(e); return e;
    };
    this.panel = make('plana-talk', { role: 'group', 'aria-label': this.characterName() });
    this.tip = make('plana-tip', { role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });

    // a keyboard way in (out of sight until focused): the pointer way is tapping her
    this.key = h('button', 'plana-key', 'Talk to ' + this.characterName()); this.key.type = 'button'; this.key.hidden = true;
    this.key.setAttribute('aria-haspopup', 'true'); this.key.addEventListener('click', () => this.toggle({ key: true }));
    if (button) button.after(this.key);

    this.panel.addEventListener('keydown', e => this.keys(e));
    this.onDown = e => { const t = e.target; if (!(t instanceof Node) || this.panel.contains(t) || this.stage.els.hit.contains(t) || this.key.contains(t)) return; this.close(); };
    this.onKey = e => { if (e.key === 'Escape' && this.open) { e.preventDefault(); this.close(); if (this.viaKey && !this.key.hidden) this.key.focus({ preventScroll: true }); } };
    this.onSize = () => this.reposition();
    stage.onMoved = () => this.moved();
  }

  characterName() { return this.world.nav().where === 'learn' ? 'Pixe' : 'Plana'; }

  // ---------- opening and closing ----------
  get visible() { return !!this.stage.visible; }
  sync() { this.key.hidden = !this.visible; if (!this.visible) this.close(); }          // called when she is shown or hidden
  toggle({ key = false } = {}) {
    if (!this.visible) return;
    if (this.open) this.close(); else this.openMenu({ key });
  }
  openMenu({ key = false } = {}) {
    this.hideTip(); if (this.drops) this.drops.vanish(true);
    this.viaKey = key; this.sig = navSig(this.world.nav());
    this.director.engage(true);
    this.open = true;
    document.addEventListener('pointerdown', this.onDown, true); document.addEventListener('keydown', this.onKey);
    addEventListener('resize', this.onSize, { passive: true });
    if (window.visualViewport) { visualViewport.addEventListener('resize', this.onSize); visualViewport.addEventListener('scroll', this.onSize); }
    this.render('menu', { focus: key });
    this.refresh();                                                                    // one small request, only now: has this session used its messages up?
  }
  close() {
    this.hideTip();
    if (!this.open) return;
    this.open = false; this.view = null; this.c = null;
    this.hidePop(this.panel); this.panel.classList.remove('is-away'); this.panel.replaceChildren();
    document.removeEventListener('pointerdown', this.onDown, true); document.removeEventListener('keydown', this.onKey);
    removeEventListener('resize', this.onSize);
    if (window.visualViewport) { visualViewport.removeEventListener('resize', this.onSize); visualViewport.removeEventListener('scroll', this.onSize); }
    clearTimeout(this.awayTimer); cancelAnimationFrame(this.raf);
    this.closedAt = performance.now();
    this.director.engage(false);
  }
  // the archive changed what is on screen (a dialog or a page opened): her panels step aside; the conversation itself is kept in memory
  onWorld(reason, nav) {
    const name = nav.where === 'learn' ? 'Pixe' : 'Plana';
    this.panel.setAttribute('aria-label', name);
    this.key.textContent = 'Talk to ' + name;
    if (this.open && navSig(nav) !== this.sig) this.close();
  }
  promote() { if (this.tipOn) { try { this.tip.hidePopover(); this.tip.showPopover(); } catch (_) { /* not a popover */ } } }

  showPop(el) { if (el.hasAttribute('popover')) { if (!el.matches(':popover-open')) { try { el.showPopover(); } catch (_) { /* already open */ } } } else el.hidden = false; }
  hidePop(el) { if (el.hasAttribute('popover')) { if (el.matches(':popover-open')) { try { el.hidePopover(); } catch (_) { /* already closed */ } } } else el.hidden = true; }

  // ---------- one-line hints (hints.js decides when) ----------
  say(text, ms) {
    if (this.open || this.tipOn || this.dropOn || !this.visible || this.stage.drag) return false;
    this.tip.textContent = text; this.tip.classList.remove('is-away');
    this.showPop(this.tip); this.fit(this.tip);
    this.tipOn = true;
    this.tipTimer = setTimeout(() => this.hideTip(), ms || 2800 + text.length * 55);
    return true;
  }
  hideTip() { if (!this.tipOn) return; clearTimeout(this.tipTimer); this.tipOn = false; this.tipEnded = performance.now(); this.hidePop(this.tip); this.tip.textContent = ''; }
  get quiet() { return performance.now() - this.closedAt; }                           // how long since the visitor last dismissed a panel

  // ---------- where the panel goes ----------
  // Next to her, on whichever side has the room, never over her, and as little as possible over what the page needs (the blockers she already uses to choose where to stand).
  fit(el) {
    const a = this.stage.els.hit.getBoundingClientRect();
    const ins = this.insets(), vv = window.visualViewport;
    const vx = vv ? vv.offsetLeft : 0, vy = vv ? vv.offsetTop : 0, vw = vv ? vv.width : innerWidth, vh = vv ? vv.height : innerHeight;   // the visual viewport: above the on-screen keyboard
    const L = vx + ins.l + MARGIN, T = vy + ins.t + MARGIN, R = vx + vw - ins.r - MARGIN, B = vy + vh - ins.b - MARGIN;
    const w = el.offsetWidth, hh = el.offsetHeight;
    let blockers = [];
    try { blockers = this.director.snapshot().blockers || []; } catch (_) { /* no snapshot: place by her position only */ }
    const her = { x: a.left, y: a.top, r: a.right, b: a.bottom };
    const cands = [                                                                       // [x, y, where the tail sits: the side of the panel that faces her]
      [a.right + GAP, a.top, 'left'], [a.left - w - GAP, a.top, 'right'],                // beside her, level with her head
      [a.left + a.width / 2 - w / 2, a.top - hh - GAP, 'down'], [a.left + a.width / 2 - w / 2, a.bottom + GAP, 'up'],   // above, below
    ];
    let best = null;
    cands.forEach(([cx, cy, tail], i) => {
      const x = Math.min(Math.max(cx, L), Math.max(L, R - w)), y = Math.min(Math.max(cy, T), Math.max(T, B - hh));
      const r = { x, y, r: x + w, b: y + hh };
      let cost = 5 * overlap(r, her) / (w * hh) + (Math.abs(x - cx) + Math.abs(y - cy)) * 0.004 + i * 0.01;
      for (const k of blockers) cost += (k.weight || 1) * overlap(r, k) / (w * hh);
      if (!best || cost < best.cost) best = { x, y, cost, tail };
    });
    el.style.left = Math.round(best.x) + 'px'; el.style.top = Math.round(best.y) + 'px';
    // the tail: a tiny corner on the side that faces her, level with her head (or centred on her when the panel is above or below her)
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
    el.dataset.tail = best.tail;
    if (best.tail === 'left' || best.tail === 'right') el.style.setProperty('--ty', Math.round(clamp(a.top + Math.min(a.height * 0.16, 24) - best.y, 9, hh - 9)) + 'px');
    else el.style.setProperty('--tx', Math.round(clamp(a.left + a.width / 2 - best.x, 10, w - 10)) + 'px');
  }
  reposition() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => { this.raf = 0; if (this.open) this.fit(this.panel); });
  }
  // she is being moved (dragged, or the page moved the seat she sits on): the panel waits, then settles beside her again
  moved() {
    if (this.tipOn) { this.hideTip(); return; }
    if (!this.open) return;
    this.panel.classList.add('is-away');
    clearTimeout(this.awayTimer);
    this.awayTimer = setTimeout(() => { if (!this.open) return; this.fit(this.panel); this.panel.classList.remove('is-away'); }, 220);
  }

  // ---------- views ----------
  render(view, { focus = false } = {}) {
    this.view = view; this.c = null;
    const parts = view === 'menu' ? this.menuView() : view === 'faq' ? this.faqView() : view === 'chat' ? this.chatView() : view === 'support' ? this.supportView() : this.answerView(view);
    this.panel.replaceChildren(...parts);
    this.panel.dataset.view = view.length > 1 && view[0] === 'a' && view !== 'chat' ? 'answer' : view;
    this.panel.classList.remove('is-away');
    this.showPop(this.panel);
    if (view === 'faq' && this.slider) this.slider.to(this.faqAt, false);               // back to the question she was on
    this.fit(this.panel);
    if (view === 'chat') { this.syncChat(); if (this.c && !this.limit.reached) this.c.input.focus({ preventScroll: true }); }
    else if (focus) { const first = this.panel.querySelector('button.pt-opt, .pt-yn button, .pt-back, .pt-x'); if (first) first.focus({ preventScroll: true }); }
  }
  head(title, back) {
    const d = h('div', 'pt-head');
    if (back) {
      const b = h('button', 'pt-back', '‹ ' + title); b.type = 'button'; b.setAttribute('aria-label', 'Back to ' + title);
      b.addEventListener('click', e => this.render(back, { focus: e.detail === 0 })); d.append(b);
    } else { d.label = h('span', 'pt-title', title); d.append(d.label); }
    const x = h('button', 'pt-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.addEventListener('click', () => this.close());
    d.append(x); return d;
  }
  opt(label, fn) { const b = h('button', 'pt-opt', label); b.type = 'button'; b.addEventListener('click', e => fn(e.detail === 0)); return b; }

  menuView() {
    const m = h('div', 'pt-menu'); m.setAttribute('role', 'group'); m.setAttribute('aria-label', this.characterName());
    m.append(this.opt('FAQ', kb => this.render('faq', { focus: kb })));
    // after the limit: no more text help, and Support takes its place
    if (this.limit.reached) m.append(this.opt('Support', kb => this.render('support', { focus: kb })));
    else m.append(this.opt(this.world.nav().where === 'learn' ? 'Ask Pixe' : 'Text Help', () => this.render('chat')));
    return [m];
  }
  // The FAQ shows one question at a time: swipe it (or use the arrow keys, or the arrow on the right) for the next one, tap one to read its answer.
  faqView() {
    const head = this.head('FAQ'), count = h('i', '', ''); head.label.append(count);
    const track = h('div', 'pt-track'); track.setAttribute('role', 'group'); track.setAttribute('aria-label', 'FAQ questions');
    const cards = FAQ.map((item, i) => { const card = h('div', 'pt-card'); card.append(this.opt(item.q, kb => this.render('a' + i, { focus: kb }))); track.append(card); return card; });
    const next = h('button', 'pt-arrow', '›'); next.type = 'button'; next.setAttribute('aria-label', 'Next question');   // swipe (or the arrow keys) goes both ways; the one arrow goes on, and round to the first after the last
    const at = () => Math.min(FAQ.length - 1, Math.max(0, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
    const sync = () => {
      const i = at(); this.faqAt = i; count.textContent = (i + 1) + '/' + FAQ.length;
      cards.forEach((c, k) => { c.firstChild.tabIndex = k === i ? 0 : -1; });           // Tab reaches the question that is showing
    };
    const to = (i, smooth = true) => { i = Math.min(FAQ.length - 1, Math.max(0, i)); track.scrollTo({ left: i * track.clientWidth, behavior: smooth && !this.reduced ? 'smooth' : 'auto' }); if (!smooth || this.reduced) sync(); };
    track.addEventListener('scroll', sync, { passive: true });
    next.addEventListener('click', () => to(at() === FAQ.length - 1 ? 0 : at() + 1));
    this.slider = { to, step: d => to(at() + d) };
    count.textContent = (this.faqAt + 1) + '/' + FAQ.length;
    const row = h('div', 'pt-slide'); row.append(track, next);
    return [head, row];
  }
  answerView(view) {
    const item = FAQ[Number(view.slice(1))];
    const box = h('div', 'pt-answer'); box.append(h('b', '', item.q), h('p', '', item.a));
    const here = this.world.nav().where;
    if (item.go && here !== item.go) {
      const ask = h('div', 'pt-ask'), yn = h('div', 'pt-yn');
      ask.append(h('span', '', 'Want me to take you there?'));
      const yes = h('button', 'pt-yes', 'Yes'), no = h('button', 'pt-no', 'No');
      yes.type = 'button'; no.type = 'button';
      yes.setAttribute('aria-label', 'Yes, take me to ' + (PLACES[item.go] || item.go));
      yes.addEventListener('click', () => this.go(item.go));
      no.addEventListener('click', e => { ask.remove(); this.fit(this.panel); if (e.detail === 0) { const b = this.panel.querySelector('.pt-back'); if (b) b.focus({ preventScroll: true }); } });   // No: the offer goes away, the answer stays
      yn.append(yes, no); ask.append(yn); box.append(ask);
    }
    if (item.point && this.director.pointOut) this.director.pointOut(item.point);          // she shows where it is: a movement of her arm, nothing is pressed
    return [this.head('FAQ', 'faq'), box];
  }
  // Take the visitor there with the archive's own menu item: the same route, the same history entry and the same animation as choosing it in the menu.
  go(target) {
    const item = document.querySelector('#jayeMenu [data-go="' + target + '"]');
    this.close();
    if (item) item.click();
  }

  supportView() {
    const box = h('div', 'pt-answer'), ask = h('div', 'pt-ask'), yn = h('div', 'pt-yn');
    ask.style.marginTop = '0';
    const q = h('b', '', 'Wanna contact Cvechz?');
    const yes = h('button', 'pt-yes', 'Yes'), no = h('button', 'pt-no', 'No'); yes.type = 'button'; no.type = 'button';
    yes.addEventListener('click', e => {
      yn.remove();
      const line = h('p', 'pt-handle'); line.append('Instagram ');
      const a = h('a', '', '@cvechz'); a.href = 'https://www.instagram.com/cvechz/'; a.target = '_blank'; a.rel = 'noopener noreferrer';   // a visitor's tap opens it; nothing opens by itself
      line.append(a); box.append(line); this.fit(this.panel);
      if (e.detail === 0) a.focus({ preventScroll: true });
    });
    no.addEventListener('click', () => this.close());                                  // back to the archive
    yn.append(yes, no); ask.append(yn); box.append(q, ask);
    return [this.head('Support'), box];
  }

  // ---------- Text Help ----------
  chatView() {
    const log = h('div', 'pt-log'); log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite'); log.setAttribute('aria-label', 'Conversation with ' + this.characterName()); log.hidden = true;
    const form = h('form', 'pt-form'); form.noValidate = true;
    const input = h('input'); input.type = 'text'; input.maxLength = 300; input.placeholder = 'Message'; input.autocomplete = 'off'; input.enterKeyHint = 'send';
    input.setAttribute('aria-label', 'Message to ' + this.characterName()); input.value = this.draft;
    input.addEventListener('input', () => { this.draft = input.value; });
    const send = h('button'); send.type = 'submit'; send.setAttribute('aria-label', 'Send'); send.innerHTML = ARROW;
    form.append(input, send);
    form.addEventListener('submit', e => { e.preventDefault(); this.send(input.value); });
    const note = h('p', 'pt-note'); note.setAttribute('aria-live', 'polite');
    const done = h('p', 'pt-limit', LIMIT_TEXT); done.hidden = true;
    this.c = { log, form, input, send, note, done };
    return [this.head(this.world.nav().where === 'learn' ? 'Ask Pixe' : 'Text Help'), log, form, note, done];
  }
  syncChat() {
    const c = this.c; if (!c) return;
    c.log.replaceChildren();
    for (const m of this.log) c.log.append(h('p', m.r === 'v' ? 'v' : 'p', m.t));
    if (this.pending) {
      c.log.append(h('p', 'v', this.pending.text));
      const w = h('p', 'p w'); w.setAttribute('aria-label', this.characterName() + ' is replying'); w.append(h('i'), h('i'), h('i')); c.log.append(w);
    }
    c.log.hidden = !c.log.childNodes.length; c.log.scrollTop = c.log.scrollHeight;
    const done = this.limit.reached;
    c.form.hidden = done; c.done.hidden = !done;
    c.input.readOnly = !!this.pending; c.send.disabled = !!this.pending;
    c.note.textContent = done ? '' : this.note || (this.limit.known && this.limit.left > 0 && this.limit.left <= 3 ? this.limit.left + ' left' : '');
    c.note.hidden = !c.note.textContent;
    this.fit(this.panel);
  }
  ctxName() {                                                                         // only a name from a short fixed list is ever sent, never any page text
    const nav = this.world.nav();
    let name = 'archive';
    if (nav.viewer === 'music') name = 'music-popup'; else if (nav.viewer === 'note') name = 'note-popup'; else if (nav.viewer === 'image') name = 'images';
    else if (nav.where === 'profile') name = 'profile'; else if (nav.page) name = nav.page; else if (nav.menu) name = 'menu';
    else { const tab = document.querySelector('.tab.active'); const f = tab && tab.dataset.filter; if (f === 'images' || f === 'music' || f === 'notes') name = f; }
    return CTX_OK.has(name) ? name : 'archive';
  }
  async send(raw) {
    const text = String(raw).replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!text || this.pending || this.limit.reached) return;
    this.note = ''; this.pending = { text }; this.draft = ''; if (this.c) this.c.input.value = '';
    this.syncChat();
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000);
    let status = 0, d = null;
    try {
      const res = await fetch(API, { method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: ctl.signal, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: text, history: this.log.slice(-6).map(m => ({ r: m.r, t: m.t })), ctx: this.ctxName() }) });
      status = res.status; d = await res.json().catch(() => null);
    } catch (_) { status = 0; }
    clearTimeout(timer);
    this.pending = null;
    if (status === 200 && d && typeof d.reply === 'string' && d.reply.trim()) {
      this.log.push({ r: 'v', t: text }, { r: 'p', t: capWords(d.reply) });
      if (this.log.length > 12) this.log.splice(0, this.log.length - 12);
      const left = Number.isFinite(d.left) ? d.left : this.limit.left;
      this.limit = { known: true, reached: left <= 0, left };
    } else if (status === 429 && d && d.limit) {
      this.limit = { known: true, reached: true, left: 0 };                             // used up (maybe in another tab): nothing was sent on
    } else {                                                                            // a failed message costs nothing: it goes back into the field
      this.draft = text; if (this.c) this.c.input.value = text;
      this.note = status === 503 ? "Text help isn't available right now." : status === 409 || status === 429 ? 'One moment, then try again.' : "Couldn't reach me. Try again.";
    }
    if (this.view === 'chat') this.syncChat();
  }

  // Has this session already used its messages? Asked once when the menu first opens (and again later if that failed); the answer only decides which option the menu shows.
  async refresh() {
    if (this.fetching || this.limit.known || performance.now() - this.statusAt < 30000) return;
    this.fetching = true; this.statusAt = performance.now();
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 6000);
    try {
      const res = await fetch(API, { credentials: 'same-origin', cache: 'no-store', signal: ctl.signal, headers: { accept: 'application/json' } });
      const d = await res.json().catch(() => null);
      if (res.ok && d && Number.isFinite(d.left)) {
        const was = this.limit.reached;
        this.limit = { known: true, reached: d.left <= 0, left: d.left };
        if (this.open && this.view === 'menu' && was !== this.limit.reached) this.render('menu');
      }
    } catch (_) { /* offline or no endpoint: the menu keeps its two options and the chat says so when used */ }
    clearTimeout(timer); this.fetching = false;
  }

  // arrow keys move through the menu's choices (and left / right through the FAQ's questions)
  keys(e) {
    if (this.view === 'faq' && this.slider && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); this.slider.step(e.key === 'ArrowRight' ? 1 : -1); return; }
    if (this.view === 'faq') return;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const items = [...this.panel.querySelectorAll('.pt-opt')]; if (!items.length || e.target.tagName === 'INPUT') return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next].focus({ preventScroll: true });
  }
}
