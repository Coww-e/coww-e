(() => {
  const button = document.getElementById('heroFeature');
  if (!button) return;

  // The feature's appearance is self-contained; the existing entry-opening action stays unchanged.
  button.innerHTML = '<span class="hm-feature-play" aria-hidden="true"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" fill="#fff"/><path d="M16 11.5 29 20 16 28.5Z" fill="#111"/></svg></span><span class="hm-feature-icon" aria-hidden="true"></span><span class="hm-feature-copy"><span class="hm-feature-title"></span><span class="hm-feature-kind"></span></span>';
  const kindNode = button.querySelector('.hm-feature-kind');
  const titleNode = button.querySelector('.hm-feature-title');
  const iconNode = button.querySelector('.hm-feature-icon');
  const stage = document.querySelector('.archive-stage-space');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const STORAGE_KEY = 'cowcos:hero-feature:v1';
  const INTERVAL = 7000;
  let items = [];
  let order = [];
  let position = 0;
  let currentId = null;
  let timer = 0;
  let observer = null;
  let visible = true;
  let pointerStart = null;
  let animating = false;
  let suppressClick = false;

  const readState = () => {
    try {
      const value = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
      return value && Array.isArray(value.order) ? value : null;
    } catch { return null; }
  };
  const saveState = () => {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ order, position, currentId })); } catch {}
  };
  const shuffle = values => {
    const result = values.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
  const normalise = source => (Array.isArray(source) ? source : [])
    .filter(entry => entry && entry.id != null && (entry.kind === 'music' || entry.kind === 'note'))
    .map(entry => ({
      id: String(entry.id),
      kind: entry.kind,
      title: String(entry.title || (entry.kind === 'music' ? 'Untitled track' : 'Untitled note')).trim(),
      subtitle: entry.kind === 'music' ? String(entry.artist_name || '').trim() : '',
    }));

  function rebuild(source, preserve = true) {
    const previousId = currentId;
    items = normalise(source);
    if (!items.length) {
      stop();
      button.hidden = true;
      currentId = null;
      order = [];
      position = 0;
      return;
    }
    button.hidden = false;
    const ids = new Set(items.map(item => item.id));
    const saved = readState();
    if (preserve && previousId && ids.has(previousId)) {
      // Keep the visible entry and every not-yet-shown entry in its existing order.
      const remaining = order.slice(position + 1).filter(id => ids.has(id));
      const kept = new Set([previousId, ...remaining]);
      order = [previousId, ...remaining, ...shuffle(items.map(item => item.id).filter(id => !kept.has(id)))];
      position = 0;
    } else if (preserve && previousId) {
      // If the visible entry was deleted, continue with the next unseen entry;
      // do not reintroduce entries already shown in this cycle.
      const remaining = order.slice(position + 1).filter(id => ids.has(id));
      const kept = new Set(remaining);
      order = [...remaining, ...shuffle(items.map(item => item.id).filter(id => !kept.has(id)))];
      position = 0;
    } else if (saved && saved.currentId && ids.has(String(saved.currentId))) {
      const savedOrder = saved.order.map(String).filter((id, index, list) => ids.has(id) && list.indexOf(id) === index);
      const current = String(saved.currentId);
      const remaining = savedOrder.slice(Math.max(0, Number(saved.position) || 0) + 1).filter(id => id !== current);
      const kept = new Set([current, ...remaining]);
      order = [current, ...remaining, ...shuffle(items.map(item => item.id).filter(id => !kept.has(id)))];
      position = 0;
    } else {
      order = shuffle(items.map(item => item.id));
      position = 0;
    }
    currentId = null;
    show(order[position], false);
    saveState();
  }

  function stop() {
    clearTimeout(timer);
    timer = 0;
  }
  function canRotate() {
    return items.length > 1 && visible && !document.hidden && !reducedMotion.matches &&
      !(stage && stage.getBoundingClientRect().bottom <= 0);
  }
  function scheduleNext() {
    stop();
    if (!canRotate()) return;
    timer = setTimeout(() => {
      timer = 0;
      advance(1, true);
      scheduleNext();
    }, INTERVAL);
  }
  function syncTimer() {
    scheduleNext();
  }
  function show(id, animate = true, direction = 1) {
    const item = items.find(candidate => candidate.id === String(id));
    if (!item) return;
    currentId = item.id;
    button.dataset.entryId = item.id;
    button.setAttribute('aria-label', (item.kind === 'music' ? 'Open song: ' : 'Read note: ') + item.title);
    titleNode.textContent = item.title;
    kindNode.textContent = item.kind === 'music' ? (item.subtitle || 'MUSIC') : 'NOTES';
    iconNode.innerHTML = item.kind === 'music'
      ? '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="17" cy="16" r="3" fill="currentColor"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M6 3.5h8l5 5V21H6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M14 3.5V9h5M9 13h7M9 16.5h7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
    if (animate && !reducedMotion.matches && button.animate && !animating) {
      animating = true;
      button.animate([
        { opacity: 0, transform: 'translate3d(' + (direction * 18) + 'px,0,0)' },
        { opacity: 1, transform: 'translate3d(0,0,0)' }
      ], { duration: 420, easing: 'cubic-bezier(.22,.68,0,1)' }).finished
        .catch(() => {}).finally(() => { animating = false; });
    }
  }
  function advance(direction, automatic = false) {
    if (items.length < 2) return;
    const next = position + direction;
    if (next < 0) {
      order = shuffle(items.map(item => item.id));
      if (order[0] === currentId && order.length > 1) [order[0], order[1]] = [order[1], order[0]];
      position = order.indexOf(currentId);
      const target = (position + direction + order.length) % order.length;
      position = target;
    } else if (next >= order.length) {
      order = shuffle(items.map(item => item.id));
      if (order[0] === currentId && order.length > 1) [order[0], order[1]] = [order[1], order[0]];
      position = 0;
    } else position = next;
    show(order[position], true, direction);
    saveState();
    // Start the next seven-second interval after the current slide transition,
    // whether this change came from autoplay, a swipe, or the keyboard.
    syncTimer();
  }

  button.addEventListener('click', () => {
    if (suppressClick) { suppressClick = false; return; }
    if (window.COWCOS_OPEN_ENTRY && currentId) window.COWCOS_OPEN_ENTRY(currentId);
  });
  button.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || event.button !== 0) return;
    pointerStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
  }, { passive: true });
  button.addEventListener('pointerup', event => {
    if (!pointerStart || pointerStart.id !== event.pointerId) return;
    const dx = event.clientX - pointerStart.x;
    const dy = event.clientY - pointerStart.y;
    pointerStart = null;
    if (Math.abs(dx) < 34 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
    event.preventDefault();
    suppressClick = true;
    advance(dx < 0 ? 1 : -1);
    setTimeout(() => { suppressClick = false; }, 350);
  });
  button.addEventListener('pointercancel', () => {
    if (pointerStart) suppressClick = true;
    pointerStart = null;
    setTimeout(() => { suppressClick = false; }, 350);
  });
  button.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    advance(event.key === 'ArrowLeft' ? -1 : 1);
  });
  document.addEventListener('visibilitychange', syncTimer);
  if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', syncTimer);
  else reducedMotion.addListener(syncTimer);
  if ('IntersectionObserver' in window && stage) {
    observer = new IntersectionObserver(records => {
      visible = records.some(record => record.isIntersecting && record.intersectionRatio >= 0.1);
      syncTimer();
    }, { threshold: [0, 0.1] });
    observer.observe(stage);
  }
  window.addEventListener('cowcos:archive-updated', event => {
    rebuild(event.detail?.entries || window.COWCOS_ARCHIVE_ENTRIES || [], true);
    syncTimer();
  });
  rebuild(window.COWCOS_ARCHIVE_ENTRIES || [], false);
  syncTimer();
})();
