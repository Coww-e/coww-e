// Unit tests for the arithmetic of Plana's pointing (plana/embed/point.js): which way her arm goes, and where she stands to reach a control. No browser needed.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');

const load = () => import(pathToFileURL(path.join(__dirname, '..', 'plana', 'embed', 'point.js')).href);
const st = { x: 400, y: 500, s: 90, side: 1 };           // her feet at (400, 500), 90 px to the metre; the shoulder is about 105 px above them

test('she turns towards the side the control is on and the direction leans that way', async () => {
  const { direction } = await load();
  const right = direction(st, { x: 700, y: 395 }), left = direction(st, { x: 100, y: 395 });
  assert.strictEqual(right.side, 1); assert.ok(right.yaw > 0 && right.dir.x > 0, 'to her right on the screen: her left arm, out to the side');
  assert.strictEqual(left.side, -1); assert.ok(left.yaw < 0 && left.dir.x < 0, 'to the left on the screen: her right arm');
  assert.ok(right.dir.z > 0 && left.dir.z > 0, 'always a little forward, never behind her');
});

test('up is up, a steep drop is limited, and the direction is rounded so only a few clips are ever made', async () => {
  const { direction } = await load();
  assert.ok(direction(st, { x: 450, y: 100 }).dir.y > 0.6, 'a control high above her: the arm goes up');
  assert.ok(direction(st, { x: 420, y: 900 }).dir.y >= -0.5, 'a control far below: not straight down, where an arm just hangs');
  for (let i = 0; i < 40; i++) {
    const { dir } = direction(st, { x: Math.random() * 800, y: Math.random() * 800 });
    for (const v of Object.values(dir)) assert.ok(Math.abs(v * 10 - Math.round(v * 10)) < 1e-9, 'one decimal');
  }
  const seated = direction(st, { x: 700, y: 395 }, 1.3);
  assert.ok(seated.yaw > 74 && seated.yaw < 75, 'seated she keeps the way she sits (1.3 rad)');
});

test('she stands beside the near edge, level with her hand, and a punch stands closer than a tap', async () => {
  const { stand, GEO } = await load();
  const box = { left: 600, right: 680, top: 300, bottom: 340, cx: 640, cy: 320 };
  const tapL = stand(st, box, 'tap', 1), punchL = stand(st, box, 'punch', 1), tapR = stand(st, box, 'tap', -1);
  assert.ok(tapL.x < box.left && punchL.x < box.left && punchL.x > tapL.x - 1, 'to the left of it, a punch nearer');
  assert.ok(tapR.x > box.right, 'or to the right of it');
  assert.ok(Math.abs(tapL.y - (box.cy + GEO.pointH * st.s)) < 1e-6 && Math.abs(punchL.y - (box.cy + GEO.punchH * st.s)) < 1e-6, 'her feet are below the control by the height of her hand');
});

test('a control that is covered, tiny or off the screen is not shown', async () => {
  const { seen } = await load();
  global.innerWidth = 400; global.innerHeight = 800;
  const mk = (r, hit) => { const e = { isConnected: true, getBoundingClientRect: () => r, contains: x => x === e }; global.document = { elementFromPoint: () => hit(e) }; return e; };
  const ok = mk({ left: 50, top: 100, width: 60, height: 30 }, e => e);
  assert.ok(seen(ok), 'on the screen and on top');
  const covered = mk({ left: 50, top: 100, width: 60, height: 30 }, () => ({ closest: () => null, contains: () => false }));
  assert.strictEqual(seen(covered), null, 'under a popup');
  assert.strictEqual(seen(mk({ left: 50, top: 100, width: 4, height: 4 }, e => e)), null, 'too small to be a control');
  assert.strictEqual(seen(mk({ left: 500, top: 100, width: 60, height: 30 }, e => e)), null, 'off the screen');
  delete global.document; delete global.innerWidth; delete global.innerHeight;
});
