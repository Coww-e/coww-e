// Plana in the archive: the entry point. It is small on purpose. It adds one button, and only fetches the 3D parts (three.js, the model, the animation code)
// once the page has settled, never on a slow or data-saving connection, and not at all while she is hidden for the session.
// It does not read or change anything the archive owns: no accounts, music, notes, photos or navigation. Add ?plana=0 to the address to leave her out entirely.
import { yieldMain } from './pace.js';
const params = new URLSearchParams(location.search);
if (params.get('plana') !== '0') start();

function start() {
  const KEY = 'plana.layer';                       // session only: hiding her is not an account setting and is forgotten with the tab
  const read = () => { try { return sessionStorage.getItem(KEY); } catch (_) { return null; } };
  const write = value => { try { sessionStorage.setItem(KEY, value); } catch (_) { /* private mode: it just lasts until reload */ } };
  const base = new URL('./', import.meta.url);
  // the same model as ../model/Plana_mobile.glb, losslessly packed (meshopt data, WebP textures): about a quarter less to download
  const MODEL = new URL('../model/Plana_mobile.web.glb', import.meta.url).href;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let userHidden = read() === 'hidden';            // the visitor turned her off
  let autoHidden = false;                          // no safe place on the page right now (a full-screen page covers everything)
  const inChat = () => document.documentElement.classList.contains('jv-agent');   // the Agent chat is full of text the visitor is typing and reading: she and her button stay out of it
  let stage = null, world = null, director = null, talk = null, hints = null, music = null, drops = null, loading = null, failed = false, worldOn = false;
  let ahead = null;                                // her file's bytes, when downloaded before she is built

  // ---------- the button: plain HTML, always there ----------
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = new URL('layer.css', base).href;
  document.head.append(link);
  const button = document.createElement('button');
  button.id = 'planaToggle'; button.className = 'plana-toggle'; button.type = 'button';
  button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M4.6 20c.6-4 3.5-6 7.4-6s6.8 2 7.4 6"/><path class="plana-slash" d="M4 4l16 16"/></svg>';
  const label = () => {
    const showing = !userHidden;
    button.setAttribute('aria-pressed', String(showing));
    const name = world && world.nav().where === 'learn' ? 'Pixe' : 'Plana';
    button.setAttribute('aria-label', (showing ? 'Hide ' : 'Show ') + name);
    button.title = (showing ? 'Hide ' : 'Show ') + name;
  };
  label();
  document.body.append(button);
  // The button belongs to the feed standing still: it fades out while the page scrolls and comes back a moment after it stops.
  let scrollAt = 0, scrollTimer = 0;
  const scrollRest = () => { const left = 220 - (performance.now() - scrollAt); if (left > 0) { scrollTimer = setTimeout(scrollRest, left); return; } scrollTimer = 0; button.classList.remove('is-scrolling'); };
  addEventListener('scroll', () => { scrollAt = performance.now(); if (!scrollTimer) { button.classList.add('is-scrolling'); scrollTimer = setTimeout(scrollRest, 220); } }, { passive: true, capture: true });

  // lift the button above the music player when the player would cover it
  const lift = () => {
    const player = document.querySelector('.persistent-player');
    let up = 0;
    if (player && !player.hidden) { const r = player.getBoundingClientRect(), b = button.getBoundingClientRect(); if (r.height && r.left < b.right + 8) up = Math.max(0, innerHeight - r.top - 8 + 10); }
    button.style.setProperty('--plana-lift', Math.round(up) + 'px');
  };

  // ---------- building the stage (first use only) ----------
  const els = {};
  let probe = null, insets = { t: 0, r: 0, b: 0, l: 0 };
  const readInsets = () => { const c = getComputedStyle(probe); insets = { t: parseFloat(c.paddingTop) || 0, r: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, l: parseFloat(c.paddingLeft) || 0 }; };
  // Behind the menu drawer she is an ordinary page element, so the drawer covers her; everywhere else she is in the top layer, above dialogs.
  const raise = () => {
    const nav = world.nav(), under = nav.menu && !nav.viewer && !nav.about && !nav.profile && !nav.page;
    els.layer.classList.toggle('is-under', under);
    try { if (els.layer.matches(':popover-open')) els.layer.hidePopover(); if (!under) els.layer.showPopover(); } catch (_) { /* not showing */ }
  };
  const promote = () => {                          // the top layer is ordered by when things were added: a dialog that just opened sits above her until she is shown again
    if (!els.layer || !els.layer.showPopover || !stage || !stage.visible) return;
    raise();
    if (talk) talk.promote();
  };
  async function ensure() {
    if (stage) return stage;
    if (failed) return null;
    if (loading) return loading;
    button.setAttribute('aria-busy', 'true');
    loading = (async () => {
      try {
        const [{ Stage }, { World }, { Director }, { Talk }, { Hints }, { Music }, { Drops }] = await Promise.all([import('./stage.js'), import('./world.js'), import('./director.js'), import('./talk.js'), import('./hints.js'), import('./music.js'), import('./drops.js')]);
        await yieldMain();
        const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = new URL('talk.css', base).href; document.head.append(css);   // her small panels (menu, FAQ, text help)
        const layer = document.createElement('div');
        layer.className = 'plana-layer'; layer.setAttribute('aria-hidden', 'true');
        if ('popover' in layer) layer.setAttribute('popover', 'manual');
        layer.innerHTML = '<div class="plana-body"><canvas class="plana-canvas"></canvas><div class="plana-hit"></div></div><div class="plana-probe"></div>';
        document.body.append(layer);
        Object.assign(els, { layer, body: layer.querySelector('.plana-body'), canvas: layer.querySelector('canvas'), hit: layer.querySelector('.plana-hit') });
        probe = layer.querySelector('.plana-probe'); readInsets();
        const s = new Stage(els, { url: MODEL, ahead, reduced, insets: () => insets });
        ahead = null;
        await s.load();
        await yieldMain();
        world = new World();
        label(); // set the correct Learn-only name on first load, before any navigation mutation occurs
        director = new Director(s, world, { reduced, suppress: on => { autoHidden = on; apply(); } });
        world.raw = promote;
        await yieldMain();
        talk = new Talk({ stage: s, world, director, insets: () => insets, button, reduced });
        director.onTalk = () => talk.toggle();                       // tapping her opens the menu
        hints = new Hints({ talk, stage: s, world });
        hints.onSaid = id => { if (id === 'music' && !(music && music.playing) && director) director.pointOut('play'); };   // 'Nice track, huh?': she shows where a song is started (she never starts it)
        director.closeTalk = () => talk.close();                     // three taps: her menu closes and she runs
        music = new Music(); director.music = music; music.onChange = () => director.onMusic();   // listens to the player; never controls it
        const dropMs = params.has('planaDebug') ? Number(params.get('planaDropMs')) : 0;          // a test knob (debug mode only): the pause between two dropped messages
        drops = new Drops({ talk, stage: s, world, director, music, reduced, interval: dropMs > 0 ? dropMs : undefined }); talk.drops = drops;
        world.on((reason, nav) => { readInsets(); lift(); label(); if (stage) { hints.onWorld(reason, nav); director.onWorld(reason, nav); talk.onWorld(reason, nav); drops.onWorld(reason, nav); } });
        addEventListener('scroll', () => { if (s.visible) s.scrolled(); }, { passive: true, capture: true });   // capture: a popup that scrolls inside itself carries her with it
        document.addEventListener('visibilitychange', () => { if (!document.hidden) s.wake(); });
        // she glances at where the visitor points or taps (never at the page content, only at the screen position)
        let lastGlance = 0;
        addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !s.visible || s.drag) return; const t = performance.now(); if (t - lastGlance < 140) return; lastGlance = t; s.lookAtScreen(e.clientX, e.clientY, 1.4); }, { passive: true });
        addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || !s.visible || s.drag) return; s.lookAtScreen(e.clientX, e.clientY, 1.2); }, { passive: true });
        stage = s;
        world.start(); worldOn = true; director.start();
        if (params.has('planaDebug')) window.planaLayer = { stage, world, director, talk, hints, music, drops };
        return s;
      } catch (error) {
        failed = true;
        console.warn('Plana could not start; the archive is unaffected.', error);
        button.remove(); if (els.layer) els.layer.remove();
        return null;
      } finally {
        button.removeAttribute('aria-busy'); loading = null;
      }
    })();
    return loading;
  }

  // ---------- show and hide ----------
  // visible = the visitor wants her and the page has room for her; anything else stops the drawing and the animation updates completely
  function apply() {
    if (!stage) return;
    // while she is hidden by the visitor the page is not watched at all; while only a full-screen page covers her, it is (to know when there is room again)
    // Clove is a full-screen view: stop page-layout observers while it is open.
    const watchWorld = !userHidden && !inChat();
    if (watchWorld && !worldOn) { world.start(); worldOn = true; }
    else if (!watchWorld && worldOn) { world.stop(); worldOn = false; }
    const want = !userHidden && !autoHidden && !inChat();
    if (want && !stage.visible) {
      if (els.layer.showPopover) raise();
      stage.resize(); director.dirty = true; director.pending = null; director.attendUntil = -1;   // nothing half-done from before she was hidden
      if (['held', 'rising', 'perched', 'approach', 'walking'].includes(director.state)) { stage.goal = null; stage.anchor = null; stage.animator.go('idle', 0.1); director.rest(1); }
      stage.show();
      director.onWorld('restore', world.nav());    // is there room for her now that she is back
      director.rest(2.5 + Math.random() * 2);      // she stays where she was for a moment before her own behaviour resumes
      talk.sync(); hints.arrive(); music.start(); drops.arrive();
    } else if (!want && stage.visible) {
      talk.close(); hints.stop(); drops.stop(); music.stop();   // her menu, chat, hints and dropped messages go with her
      stage.hide();
      talk.sync();
    }
  }
  async function toggle() {
    if (!userHidden) {
      userHidden = true; write('hidden'); label(); apply();
      return;
    }
    userHidden = false; write('shown'); label();
    if (!stage) await ensure();
    if (!stage) return;
    apply();
  }
  button.addEventListener('click', toggle);
  // she leaves when the Agent chat opens and comes back (to where she was) when it closes
  let wasInChat = inChat();
  new MutationObserver(() => { const now = inChat(); if (now === wasInChat) return; wasInChat = now; if (stage) apply(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  // ---------- when to load ----------
  const connection = navigator.connection || {};
  const saving = connection.saveData || /(^|-)2g$/.test(connection.effectiveType || '');
  // she does not start loading while the visitor is tapping or scrolling: it waits for a calm second (and never longer than 8 s)
  let lastInput = -1e9;
  for (const type of ['pointerdown', 'wheel', 'keydown', 'touchmove', 'scroll']) addEventListener(type, () => { lastInput = performance.now(); }, { passive: true, capture: true });
  const calm = async () => {
    const from = performance.now();
    while (performance.now() - lastInput < 1000 && performance.now() - from < 8000) await new Promise(resolve => setTimeout(resolve, 300));
  };
  const go = async () => {
    if (userHidden || saving || stage || failed) return;
    if (document.hidden) { document.addEventListener('visibilitychange', function once() { if (!document.hidden) { document.removeEventListener('visibilitychange', once); go(); } }); return; }
    await calm();
    if (userHidden || stage || failed || loading) return;
    if (await ensure()) apply();
  };
  const later = () => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 6000 }) : setTimeout(go, 2500));
  // Her file is downloaded early, at low priority: nothing is parsed or drawn yet, so the first entrance stays smooth.
  const fetchAhead = () => { if (userHidden || saving || loading || stage) return; ahead = fetch(MODEL, { priority: 'low' }).then(response => response.ok ? response.arrayBuffer() : null).catch(() => null); };   // null: loaded the usual way instead
  const whenLoaded = fn => { if (document.readyState === 'complete') fn(); else addEventListener('load', fn, { once: true }); };
  whenLoaded(fetchAhead);
  // while the first entrance is on screen she is not built: that work would slow the black opening and the page rising under it
  if (document.documentElement.classList.contains('entrance-on')) addEventListener('navone:entered', () => setTimeout(() => whenLoaded(later), 1200), { once: true });
  else whenLoaded(later);
  if (saving && !userHidden) { userHidden = true; label(); }    // on a data-saving connection she waits for a tap on the button (not remembered)
  lift();
  addEventListener('resize', lift, { passive: true });
}
