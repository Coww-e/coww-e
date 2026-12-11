# Plana in the archive (`plana/embed`)

One small transparent canvas that carries Plana over the archive. It is added to `index.html` with one import map and one `<script type="module" src="plana/embed/layer.js">`; nothing else in the archive is edited, and it does not read or change accounts, music, notes, photos or navigation. `/plana/` (the viewer) shares the model code (`plana/core.js`) and the animation system (`plana/anim/`) but is otherwise independent. `?plana=0` on any archive address leaves her out.

| file | job |
| --- | --- |
| `layer.js` | entry: the bottom-left button, session-only hide/restore, lazy loading, wiring |
| `stage.js` | the one renderer and animator; places her with a CSS transform; walking, sitting on a surface (`sitAt`, `seatBox`), being dragged |
| `world.js` | what is on the page (element boxes only), which panel is open, where she may stand, and every seat she could take (`seats`) |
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

## Sitting

She sits on the top edge of: image, music and note cards, the tabs bar, the music player (when it is showing), the popups (note, image, profile, about) and, in the music popup, the title block and the progress bar. In the music popup on a phone the usual seat is the right side of the title block, just under the vinyl artwork.

For every surface `world.seats()` samples a few places along the edge and, at each, the poses that fit: legs hanging (facing the visitor, turned, or side on at a card corner so the legs hang in the gutter), cross-legged, legs stretched out along the edge. Each candidate knows its body rectangle (above the edge), its legs/skirt rectangle (below it) and where the hair falls (counted at 0.3). It is only kept when:

- the whole figure is inside the viewport and below the sticky header, and what she rests on is on the surface;
- nothing she must not cover is under her: buttons, labels, the title and artist of the music popup (their line boxes, not the full-width elements), the progress bar. A hair strand over a label is enough to drop a seat;
- what she covers (image 1, music card 2, note and text 2.5, popup text and controls 3, the music artwork 0.5, the hero picture negative) averages at most 0.3 over body, legs and hair. Legs that hang cost what is under them, so they only hang over empty page or an image card; a crowded layout gets the folded poses, which need no room below.

The director takes the best of these with some chance and variety (a different pose and surface than last time), walks to the stand point, sits for 10 to 22 s and stands up again. She is attached to the surface she sits on: she follows it when the page (or the popup) scrolls, and stands up early if that moves her over something she should not cover or the surface moves away while she walks to it. When a popup leaves no free ground a seat on it is enough to keep her visible.

## Known limits

- A modal `<dialog>` makes everything outside it inert, so she cannot be dragged while one is open (she is still drawn above it).
- On a narrow phone the grid leaves almost no empty space. She prefers the header-free hero image, the margins and card edges, avoids text cards and controls, but will stand over an image card when nothing else is free.
- The `sit` clip is a chair pose and is not used for resting on empty page; she sits on the top edge of something real, never on empty page (see Sitting).
- Standing positions are in screen coordinates (they do not scroll with the page); a seated figure is attached to what she sits on and follows it, and stands up when it leaves the screen.
- Seats on the music player were only exercised with a hand-placed bar (no audio in the test browser). On a phone the player floats over the page, so she rarely finds a seat there that covers nothing.
- The artwork of the music popup is drawn in a canvas, so its size is estimated (the top 78 % of the stage); the seat under it relies on that.
- Hair is not part of the pose measure: a fixed strip 0.3 m wide and 0.45 m long hangs behind her for the cover check.
