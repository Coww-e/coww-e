# Plana in the archive (`plana/embed`)

One small transparent canvas that carries Plana over the archive. It is added to `index.html` with one import map and one `<script type="module" src="plana/embed/layer.js">`; nothing else in the archive is edited, and it does not read or change accounts, music, notes, photos or navigation. `/plana/` (the viewer) shares the model code (`plana/core.js`) and the animation system (`plana/anim/`) but is otherwise independent. `?plana=0` on any archive address leaves her out.

| file | job |
| --- | --- |
| `layer.js` | entry: the bottom-left button, session-only hide/restore, lazy loading, wiring |
| `stage.js` | the one renderer and animator; places her with a CSS transform; walking, sitting on an edge, being dragged |
| `world.js` | what is on the page (element boxes only), which panel is open, where she may stand or sit |
| `director.js` | what she decides to do and when; reacts to panels opening |
| `layer.css` | the button, the layer, the grab area |

## Isolation

- The canvas lives in a zero-sized `popover="manual"` element (browser top layer, so it stays above the archive's `<dialog>`s). It takes no pointer events except a box around her body (the grab area).
- It is moved with `transform: translate3d`, so no layout work happens when she moves.
- It loads after the page has settled (`requestIdleCallback`), not at all on Save-Data or 2G (the button loads her on a tap), and not while she is hidden for the session.
- Everything stops when she is hidden (the button) or the page is in the background: no `requestAnimationFrame`, no animation updates, no drawing. A full-screen page or popup that leaves no clear place also hides her until there is room again.
- No shadows. One render loop, one WebGL context. No network use after the model download.

## What she looks at

Boxes of existing elements, read with `getBoundingClientRect`, never text: the header and tab bar, the cards in `#grid` (music, notes, images), the music player, the button, and the open dialog or page (`#jayeMenu`, `#jayeProfile`, `#entryViewer`, `#aboutDialog`, `#jayeStudio`, `#jayeLearn`, `#jayeSupport`). They are read when something that can move them happened: scroll has settled, resize, a panel opened or closed (reported at once and again once its animation is over), the card list changed. A few attribute observers on those nodes and nothing per frame.

## Menu awareness (foundation)

`world.nav()` returns `{ where: 'menu' | 'profile' | 'studio' | 'learn' | 'support' | null, viewer, ... }`. When a panel opens she steps out of its way, looks at it for a moment, sometimes turns and points. She never delays or changes the navigation. This is only the state model and the reactions; there is no help content or chat.

## Known limits

- A modal `<dialog>` makes everything outside it inert, so she cannot be dragged while one is open (she is still drawn above it).
- On a narrow phone the grid leaves almost no empty space. She prefers the header-free hero image, the margins and card edges, avoids text cards and controls, but will stand over an image card when nothing else is free.
- The `sit` clip is a chair pose and is not used for resting on empty page; the only sitting is on card edges (`perch`).
- Standing positions are in screen coordinates (they do not scroll with the page); a perched figure is attached to its card and follows it, and stands up when the card leaves the screen.
