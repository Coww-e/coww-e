// What Plana can point at, tap and punch, and where she has to stand for her hand to reach it.
// Targets are a few of the archive's own controls, looked up by name only when she is asked to (never by scanning the page, never by reading its text).
// This is movement only: nothing is clicked, focused, played or paused, and no audio is touched. The visitor still presses the real button.
// The reach figures (metres, times stage.s for pixels) were measured from the clips: the point clip puts the fingertip about 0.5 m from her body at 1.17 m height,
// the fist of the fistbump clip ends about 0.45 m in front of her at 1.0 m height when she stands side-on to the target.
const D2R = Math.PI / 180;
export const GEO = { shoulder: 1.17, point: 0.5, pointH: 1.17, punch: 0.36, punchH: 1.0, yaw: 32, side: 85 };
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// the middle of it is on the screen and not under a popup or a drawer
export function seen(el) {
  if (!el || !el.isConnected) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 8 || r.height < 8) return null;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  if (cx < 0 || cy < 0 || cx >= innerWidth || cy >= innerHeight) return null;
  const top = document.elementFromPoint(cx, cy);
  if (top && !el.contains(top) && !top.closest('[class*="plana-"]')) return null;
  return { el, left: r.left, right: r.right, top: r.top, bottom: r.bottom, cx, cy };
}

export function find(key) {
  const q = s => document.querySelector(s);
  const tab = k => $('tab-' + k);
  switch (key) {
    case 'play': {                                                 // the control that starts the music, as it is today: a song is opened from its card and played in the viewer
      const ev = $('entryViewer');
      if (ev && ev.open && ev.classList.contains('music-view')) return $('viewerPlay');
      const player = q('.persistent-player:not([hidden]) #playerToggle');
      if (player && seen(player)) return player;                     // a song is loaded: the player's own play / pause button
      for (const art of document.querySelectorAll('#grid .item[data-entry-kind="music"] .music-card-art')) if (seen(art)) return art;   // otherwise a song to open
      return tab('music');                                           // no song on the screen: the Music tab is where to start
    }
    case 'music': case 'images': case 'notes': case 'all': return tab(key);
    case 'tabs': return q('.toolbar .tabs');
    case 'menu': return $('menuBtn');
    case 'learn': case 'studio': case 'support': case 'profile': {
      const item = q('#jayeMenu [data-go="' + key + '"]');
      return item && seen(item) ? item : $('menuBtn');             // the drawer is closed: the button that opens it
    }
    default: return null;
  }
}

// Which way she must point, as a direction in her own model space (x: her left, y: up, z: forward) for the point clip, with her body turned `side` * GEO.yaw degrees.
// It is rounded so that only a handful of different clips are ever baked.
export function direction(st, to, yawRad) {
  const sx = st.x, sy = st.y - GEO.shoulder * st.s;
  const vx = to.x - sx, vy = sy - to.y, L = Math.hypot(vx, vy) || 1;
  const side = Math.abs(vx) < 6 ? (st.side || 1) : Math.sign(vx);
  const th = yawRad === undefined ? side * GEO.yaw * D2R : yawRad;       // seated: she keeps the way she sits, so her actual facing is used
  const w = { x: vx / L, y: clamp(vy / L, -0.5, 0.85), z: 0.18 };
  const d = { x: w.x * Math.cos(th) - w.z * Math.sin(th), y: w.y, z: w.x * Math.sin(th) + w.z * Math.cos(th) };
  const r = v => Math.round(v * 10) / 10;
  return { side, yaw: th / D2R, dir: { x: r(d.x), y: r(d.y), z: r(Math.max(d.z, 0.1)) } };
}

// Where her feet go so that her hand meets the near edge of the box (tap: a finger, punch: a fist, standing side-on). side: +1 she stands to the left of it, -1 to the right.
export function stand(st, box, mode, side) {
  const edge = side > 0 ? box.left : box.right;
  const reach = (mode === 'punch' ? GEO.punch : GEO.point * 0.9) * st.s, up = (mode === 'punch' ? GEO.punchH : GEO.pointH) * st.s;
  return { x: edge - side * reach, y: box.cy + up };
}
