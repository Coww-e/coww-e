# Plana animation layer

Original, hand-authored motion for the existing `Plana_mobile.glb` rig. No third-party animation data and no Blender was used: poses are written in code, baked to ordinary three.js `AnimationClip`s at 30 Hz and played by one `AnimationMixer`.

| File | Job |
| --- | --- |
| `rig.js` | Finds the 281-joint skeleton's controllable bones, re-creates the Blender copy constraints that glTF dropped (`DEF-Hips` ... `DEF-Head` follow the FK spine), and gives `Pose` helpers (rest-relative rotations, aim, curl, finger, foot IK). |
| `clips.js` | The clips: `idle walk run sit sit_down stand_up dance` (base) and `wave fistbump point lookAround` (gestures), plus `bakeClip`. |
| `controller.js` | `PlanaAnimator`: state machine, crossfades, layered gestures, speed matching. |

```js
const a = new PlanaAnimator(root, { reducedMotion, onEvent });  // root = gltf.scene, still in its T pose
a.start('idle');
a.go('walk');                 // idle walk run sit dance; walk -> sit is routed idle -> sit_down -> sit
a.setSpeed(1.0);              // m/s, walk/run step rate follows so the planted foot does not slide
a.play('wave');               // returns false if it does not fit the current state (see canPlay)
a.update(dt);                 // once per drawn frame; `a.active` and `a.renderFps` say when and how often
```

Rules it keeps: only bone rotations (plus the torso position) are written, never morph targets, so the expression system is untouched; weights per body-part channel always sum to 1, so nothing blends toward the T pose; no shadows are involved anywhere.

Known limits: locomotion is in place (`meta.speed` tells the caller how fast to move the root); sitting assumes an invisible seat 0.43 m high; skirt chains are rigid and only flared by `drapeSkirt`; hair is rigid on the head; no eye gaze or blinking; fast crossfades between very different arm poses can move a hand about 0.13 m per frame at 30 Hz.
