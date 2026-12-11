# Plana animation layer

Original, hand-authored motion for the existing `Plana_mobile.glb` rig. No third-party animation data and no Blender was used: poses are written in code, baked to ordinary three.js `AnimationClip`s at 30 Hz and played by one `AnimationMixer`.

| File | Job |
| --- | --- |
| `rig.js` | Finds the 281-joint skeleton's controllable bones, re-creates the Blender copy constraints that glTF dropped (`DEF-Hips` ... `DEF-Head` follow the FK spine), and gives `Pose` helpers (rest-relative rotations, aim, curl, finger, foot IK). |
| `clips.js` | The clips: `idle walk run sit sit_down stand_up dance` (base) and `wave fistbump point lookAround` (gestures), plus `bakeClip`. |
| `controller.js` | `PlanaAnimator`: state machine, crossfades (their length grows with how different the two poses are), layered gestures, speed matching. |
| `life.js` | `PlanaLife`: what makes her look alive between the clips: blinking, gaze (eyes lead, head follows), breathing, slow head wandering, rare idle events (tilt, nod, shrug, sigh, look around). |
| `secondary.js` | `Secondary`: hair, ribbon and skirt sway, one damped angular spring per bone on the model's own bones. |

```js
const a = new PlanaAnimator(root, { reducedMotion, onEvent });  // root = gltf.scene, still in its T pose
a.start('idle');
a.go('walk');                 // idle walk run sit dance; walk -> sit is routed idle -> sit_down -> sit
a.setSpeed(1.0);              // m/s, walk/run step rate follows so the planted foot does not slide
a.play('wave');               // returns false if it does not fit the current state (see canPlay)
a.update(dt);                 // once per drawn frame; `a.active` and `a.renderFps` say when and how often

a.life.setCamera(position);   // the visitor's eyes (the viewer does this every frame)
a.life.lookAt(point, 1.5);    // glance at a world point for a moment, then drift back; no-op while switched off
a.setLife(false);             // natural behaviour off: fades out over 0.5 s, the clips play on their own again
a.life.secondary.setQuality(0 | 1 | 2);   // hair and skirt: off, every other frame, every frame
a.life.blink                  // 0..1, the viewer mixes it into the 'KK Eyes_default_cl' morph with max(), so expressions keep working
```

Order inside `update`: mixer, `life.pose` (small additive rotations on top of the clips, the two eye bones), `rig.copyConstraints`, `life.afterPose` (hair and skirt follow the final pose).

The life layer never replaces a clip and never writes a morph target. Reduced motion switches it, the hair and the idle loop off. While the page is hidden nothing is simulated or drawn. How much of each layer applies depends on what she is doing (`PROFILE` in `life.js`): full when idle or sitting, a share while walking, little while running or dancing. A gesture that drives the head owns it. A seeded generator (`?seed=7` in the viewer) replays a session exactly.

Rules it keeps: only bone rotations (plus the torso position) are written, never morph targets, so the expression system is untouched; weights per body-part channel always sum to 1, so nothing blends toward the T pose; no shadows are involved anywhere.

Known limits: locomotion is in place (`meta.speed` tells the caller how fast to move the root); `sit` assumes an invisible seat 0.43 m high. Hair and skirt are an approximation: independent angular springs with hard angle limits (5 degrees for hair, 3.2 for the skirt, 13 for the ribbons), no collision, so a long swing can in principle pass through the body. The eyes can turn about 6 degrees sideways and 4 degrees up or down before the iris reaches the edge of the eye, the head carries the rest of a turn. The wrist still covers up to about 50 mm per frame at 60 Hz when a fast clip is faded in (the run and dance clips move that fast on their own).

## Perch and the other seated poses (sitting on a surface)

`perch` is a seated loop for the edge of a card: she sits with the legs hanging down and swinging a little, hands beside the hips. `sit` is a chair pose (legs forward) and needs an invisible seat; `perch` needs none. `go('perch')` plays `sit_down` first and leaves through `stand_up`, like `sit`. `perchGeometry(rig)` in `clips.js` returns the joint positions of the pose in metres (standing origin at the feet), which is how the website layer places the card edge: the underside of the thighs rests on the edge, the knees are just past it, the shins hang in the gutter or margin. Facing is set from outside the clip (a yaw of about 75 degrees on the root, towards the side the legs hang over).

### Three ways to sit on a surface

The clips are `perch`, `cross` and `stretch`; they are all in `SEATED` (`clips.js`), which the controller routes through `sit_down` / `stand_up` like `sit`.

- `perch`: legs hanging, hands beside the hips. Turned to the visitor it is a front dangle (the shins hang in front of the surface), turned a quarter or all the way to the side it hangs the legs over a corner.
- `cross`: cross-legged, hands on the knees. It needs room above the surface, nothing below it (the skirt falls about 0.15 m).
- `stretch`: legs out along the surface, ankles together, leaning back on her hands. Turned to the side it lies along a card edge or the top of a popup.

`seatGeometry(rig, name)` returns the middle of the hips, how far below the hip joints the surface is (`sink`: 0.01 for `perch`, 0.08 for the poses where the thighs lie on it) and the joints of the pose. The website layer works out from that, for any yaw, where her feet have to stand so the hips meet the surface and how much room the body, the legs and the hair take.

Limits: the legs of `perch` hang straight down (the swing is about 4 cm at the ankle). `cross` and `stretch` have no real contact with a surface: the thighs are placed 0.08 m above the surface line by hand, which was checked by eye from the front, three quarters and the side, not simulated. Hands never actually touch the knees or the surface. Hair and skirt hang through the surface line in all three, as they do in the other clips.

