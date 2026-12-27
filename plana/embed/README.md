# Plana in the archive (`plana/embed`)

One small transparent canvas that carries Plana over the archive. It is added to `index.html` with one import map and one `<script type="module" src="plana/embed/layer.js">`; nothing else in the archive is edited, and it does not read or change accounts, music, notes, photos or navigation. `/plana/` (the viewer) shares the model code (`plana/core.js`) and the animation system (`plana/anim/`) but is otherwise independent. `?plana=0` on any archive address leaves her out.

| file | job |
| --- | --- |
| `layer.js` | entry: the bottom-left button, session-only hide/restore, lazy loading, wiring |
| `pace.js` | `yieldMain()` / `pacer()`: gives the page back to the browser between the pieces of her loading |
| `stage.js` | the one renderer and animator; places her with a CSS transform; walking, sitting on a surface (`sitAt`, `seatBox`), being dragged |
| `world.js` | what is on the page (element boxes only), which panel is open, where she may stand, and every seat she could take (`seats`) |
| `director.js` | what she decides to do and when; reacts to panels opening |
| `layer.css` | the button, the layer, the grab area |
| `talk.js`, `talk.css` | what happens when she is tapped: the small menu, the FAQ, Text Help, Support, and one-line hints (plain HTML, no 3D) |
| `faq.js` | the FAQ questions and answers (fixed text, no AI) |
| `hints.js` | the contextual one-liners ("Nice track, huh?") |
| `drops.js` | the small messages she drops into the page now and then (the words, the shuffled bag, the timing; the chip's css is in `talk.css`) |
| `music.js` | listens to the player's audio element (never controls it) so she knows which track plays |
| `../../api/plana-chat.js` | the server side of Text Help (the only AI feature), see below |

## Isolation

- The canvas lives in a zero-sized `popover="manual"` element (browser top layer, so it stays above the archive's `<dialog>`s). It takes no pointer events except a box around her body (the grab area).
- It is moved with `transform: translate3d`, so no layout work happens when she moves.
- It loads after the page has settled (`requestIdleCallback`), not at all on Save-Data or 2G (the button loads her on a tap), and not while she is hidden for the session.
- **Loading never freezes the page.** After the idle callback she waits for a calm second (no tap, key, wheel or scroll for 1 s, never longer than 8 s in all). Then the work is cut into pieces with a pause between them (`pace.js`: `scheduler.yield()` or a zero timeout): the module imports, the model parse, `prepareModel`, the animator, each seat pose, the setup of the panels, and the first draw, which `Stage.warm()` does one mesh at a time (the canvas is not on screen yet) so the texture uploads, the face-shape data and the shader links are not one long task. `prepareModel` (core.js) takes the box of the skinned meshes from their plain geometry when every bone still sits at the pose the skin was made for (the framing numbers are the same as the slow way; any other pose falls back to the exact way). A tap during loading is answered between pieces; the largest single piece measured is one mesh's first draw. The timings were measured on a desktop with software WebGL, not on a phone.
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

## Talking to her (tap menu, FAQ, Text Help, Support)

A tap on her (pointer up within 450 ms, no movement) opens a very small panel next to her. She waves on two taps of every five (the 2nd and 5th of a run of single taps, never on a quick chain, never over something she is already doing); otherwise she only glances at the visitor, and what she is doing is not interrupted. It is plain HTML and CSS in the top layer, content-sized, with the archive's own paper and ink colours. Every panel has a tiny tail (a rotated corner, `data-tail`) on the side that faces her, level with her head, so it reads as her speech bubble. It is placed on whichever side of her has room, never over her, and as little as possible over what the page needs (it reuses the blockers `world.snapshot()` already has), and it stays above the on-screen keyboard (visual viewport). It closes on a tap outside, Escape, the x, a tap on her, a dialog or page opening, or when she is hidden. While it is open she stands still; when she is dragged it waits and settles beside her again. The button `Talk to Pixe`, hidden until it is focused (Tab after the show / hide button), is the keyboard way in; arrow keys move between choices.

- **Menu**: `FAQ` and `Text Help` (the visitor-facing name; the spec called it "A lil Text Help", it is one string in `talk.js`). After the session's message limit: `FAQ` and `Support` (Text Help is gone).
- **FAQ** (`faq.js`): fifteen fixed questions, shown one at a time as a slider: swipe left / right (native scroll snap), the arrow keys, or the one `›` arrow, which goes round to the first after the last. No network, no AI, no limit. An answer can end with "Want me to take you there?": `Yes` clicks the archive's own menu item (`#jayeMenu [data-go=...]`: same route, same history entry, same animation as using the menu, so Back works), `No` removes the offer. No offer is made for the place the visitor is already in.
- **Text Help**: a tiny conversation (short history, one field, send, a loading state, close). Messages go to `/api/plana-chat`; only a message, up to six earlier turns and a page *name* from a fixed list (`music`, `learn`, ...) are sent: no page text is read. The conversation exists only in the page's memory.
- **Support** (only after the limit): "Wanna contact Cvechz?" `Yes` shows `@cvechz` as a link to Instagram (opens only when the visitor taps it), `No` closes. No AI call.
- **Hints** (`hints.js`): "Welcome in. Make yourself at home." once per browser session (sessionStorage `plana.welcome`, set the moment it shows) and not twice within 12 hours on one device (localStorage `plana.welcomeAt`, one timestamp; it waits for a quiet moment and tries a few times), with one wave, then a short remark when the visitor moves to Learn, Studio, a music / note / image popup or another tab. Driven by the archive's state only (nav state, selected tab), never by words on the page. At least 40 s apart, 60 s of quiet after the visitor dismisses a panel, each at most once per session (sessionStorage), five at most, none while a panel is open, none while she is hidden.

### The endpoint (`api/plana-chat.js`, a Vercel Node function)

The AI key lives only in server-side environment variables. Without `PLANA_AI_KEY` it uses `OPENROUTER_API_KEY` and free models; with neither the endpoint answers `503 not_configured`, the chat says text help is not available, and nothing is consumed (the FAQ is unaffected).

| variable | |
| --- | --- |
| `PLANA_AI_KEY` | required: the provider's API key |
| `PLANA_AI_PROVIDER` | `anthropic` (default) or `openai` (any OpenAI-compatible chat completions API) |
| `PLANA_AI_MODEL` | optional; default `claude-haiku-5-5` / `gpt-4o-mini` |
| `PLANA_AI_BASE_URL` | optional provider origin (gateways, tests) |
| `PLANA_SESSION_SECRET` | recommended: signs the session cookie (derived from the key if absent) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL`, `KV_REST_API_TOKEN`) | optional: a shared counter, see below |
| `PLANA_IP_DAILY_MAX` | optional soft cap per network address per day (default 40) |

Rules enforced on the server: 10 accepted messages per session; a reply is one sentence of at most 15 words (the prompt asks for that, and the server keeps only the first real sentence and cuts it at 15 words); the 11th message gets `429 { limit: true, message: "Your message limit has been reached." }` and never reaches the AI; a message counts only after it was accepted and answered (provider errors, timeouts and empty replies give it back); same-site requests only; JSON up to 4 KB; message 1 to 300 characters; history and page name validated; 8 s timeout; nothing stored (no conversation text, no database). The browser only ever sees the reply, the counts and a signed httpOnly `SameSite=Strict` cookie.

**How strict the limit is depends on the shared counter.** With it (Upstash Redis through its REST API, which is what Vercel's Redis integration provides) the count is kept on the server under the session id and reserved with an atomic `INCR` before the AI is called, so parallel requests, other server instances, reloads and closing the chat cannot get past 10, and if the counter is unreachable nothing is accepted. Without it the count is in the signed cookie and in the memory of the running function instance, and requests of one session are handled one at a time: this stops the page, reloads and ordinary parallel requests, but a client that deliberately replays an old cookie against a different instance could get more than 10. In both modes a "session" is the cookie: a client that throws its cookie away starts a new session, which is what the per-address daily cap is for.

`node --test tests/plana-chat.test.js` runs the handler over real HTTP against a mock AI provider and a mock counter (no network, no key).

## Scrolling while she sits

A seated figure rides her seat while the page scrolls: she does not stand up because the page moved. `stage.followAnchor()` keeps her on the seat and gives it up only when it is about to leave the screen (her head reaches the top, the seat reaches the bottom, the card is gone or hidden). Then she stands up, and `director.runIn()` has her run to the nearest clear place in the visible page. Past a sticky bar or the player she is still drawn but cannot be grabbed (`.is-over`, pointer-events none), so she never catches a tap meant for a control. Scrolling also never ends her sit by itself: the timer that gets her up waits until the page has been still for 2.5 s.

## Three taps, dropped messages, music and pictures (Task 8)

- **Three quick taps (each within 450 ms of the one before) make her run** (`director.tapped()` / `runAway()`): the existing `run` clip, to a clear place in the visible page (cover at most 0.35, never on a control), in one or two legs, then a short rest and a wave or a look around. Cooldown 24 s; during it three taps are three ordinary taps. The first tap opens her menu as before, a second quick tap keeps it open, the third closes it and she runs. Reduced motion: she hops to the new place instead of running.
- **Dropped messages** (`drops.js`, css at the end of `talk.css`): a few words on a small chip beside her, about every 90 s (80 to 125 % of it, so it never feels like a timer; `?planaDebug&planaDropMs=` changes it for tests). The chip is sized to its words, has no buttons, icons or tail, `pointer-events: none`, `aria-hidden`, drops in from just above with a small bounce (no animation under reduced motion), stays 3 to 5 s (longer for longer words) and sinks out. The words are in `LINES` (113 of them, six categories). `next()` is a shuffled bag remembered for the session (sessionStorage): every line once before any twice, never the same line or category twice in a row, "unexpected" ones are rare and never first, and lines written for a moment (`music`, `scroll`, `idle`, `tab:music`, `tab:images`, `tab:notes`) are used only then. The moment comes from the archive's state only: whether a track plays, the scroll distance in the last 5 s, 45 s without input, the open tab. Nothing on the page is read. A message waits (and looks again 6 s later) while a popup, page or dialog is open, her menu or a hint is showing, she is being moved or is walking, the visitor is typing or scrolling, or a hint ended less than 12 s ago.
- **Music** (`music.js`, `director.musicStep()`): she listens to the player's audio element (play, pause, ended, ...) and only reads `dataset.entryId` and whether it is running. She never plays, pauses or seeks. When a track starts she goes to its card (`.item[data-entry-id]`), walks or runs, and sits there for as long as it plays; with the music popup open she sits on the top edge of the artwork instead. When another track starts she gets up and goes to that card; when it pauses she looks around, sits 5 to 9 s more and gets up by herself; when the popup closes she goes to the card. While a track plays no other music card is a seat. Every 70 to 150 s there is a 35 % chance of a short visit to an image card, so pictures are rarer than the playing card.
- **Pictures** (`director.tryImage()`): without music she visits an image card on about 1 in 5 decisions, sitting on its upper edge or a corner with her legs hanging (the poses that fit the room the card leaves) or standing beside it, turned to it, on clear ground.

## Showing things, and keeping quiet (Task 9)

- **Pointing, tapping, punching** (`point.js`, `director.attend(key | element, 'point' | 'tap' | 'punch')`). She shows the visitor a real control with the existing `point` and `fistbump` clips. It is movement only: nothing is clicked, focused, played or paused and no audio is touched (`tests/plana-behaviour.browser.test.js` checks the source of `music.js`, `point.js` and `drops.js` for that). Targets are looked up by name only when asked (`find()`): `play` (the music viewer's Play button when it is open, otherwise the player's own button when a song is loaded, otherwise a song's cover, otherwise the Music tab; the cards' own Play buttons are hidden in the archive today), `music`/`images`/`notes`/`all` (tabs), `tabs`, `menu`, and the menu's Learn/Studio/Support/Profile entries (or the menu button while the drawer is closed). Never by scanning the page and never by reading its text.
  - *point*: from where she stands (also when she sits on something): she turns a little towards it and the arm is aimed at it; the direction is rounded, so only a few clips are ever baked (2-10 ms each on a desktop, once, then cached).
  - *tap* / *punch*: she walks to a free place beside it (`reachSpot()`: inside her limits, cover of other controls at most 0.5) so that her fingertip / fist meets its near edge; where there is no such place (a crowded phone grid) she points instead. The reach figures are measured from the clips (`GEO` in `point.js`).
  - Reduced motion: she only looks at it. While she shows something she is not moved aside (`attendUntil`).
  - When: the FAQ answers that name a control (`point` in `faq.js`: "What can I explore?" shows the tabs, "How do I get around?" the menu) point at it once the answer is on the screen; her Music remark, when nothing is playing, points at where a song is started; and now and then (at most 3 a session, 150 s apart, never with something open on top) she nods towards the play control or another tab.
- **No waving by herself.** The waves are the one with the welcome and the two-in-five tap waves. Idle gestures are look-arounds.
- **Remarks wait for her to stand still.** A remark said while she was still walking (a page had just opened and made room) was taken away again at once yet counted as said; hints now wait up to ~6 s for her to stop. Support and Profile have a remark of their own (once a session each; six hints at most per session).
- **Turning the screen while she walks** (`Stage.resize()`, `Director.onWorld()`). A walk that was under way used to be cancelled by the resize (she then "walked" on the spot until something else moved her) or, when the resize report was replaced by a later scroll report, she walked on to a point that was off the new, narrower screen. Now a resize keeps the walk, clamps its target into the new limits and rescales the ground speed; the director also notices a changed screen size on any report, and stands her up when she has a walk clip but nowhere to walk to (`stuck`, 1.2 s). Checked in the `phone landscape` test of `tests/plana-behaviour.browser.test.js` (walk to the far edge, turn the phone, she is inside within 4 s).

## Known limits

- A modal `<dialog>` makes everything outside it inert, so she cannot be dragged or tapped while one is open (she is still drawn above it); her panels close when a dialog or page opens.
- On a narrow phone the grid leaves almost no empty space. She prefers the header-free hero image, the margins and card edges, avoids text cards and controls, but will stand over an image card when nothing else is free.
- The `sit` clip is a chair pose and is not used for resting on empty page; she sits on the top edge of something real, never on empty page (see Sitting).
- Standing positions are in screen coordinates (they do not scroll with the page); a seated figure is attached to what she sits on and follows it while the page scrolls (see Scrolling while she sits).
- Seats on the music player were only exercised with a hand-placed bar (no audio in the test browser). On a phone the player floats over the page, so she rarely finds a seat there that covers nothing.
- The artwork of the music popup is drawn in a canvas (vinyl-room.js), so there is no element to measure: `world.sleeve()` works its place out from the stage size with a ratio measured at phone, tablet, laptop and landscape sizes (within about 2 px). If vinyl-room.js is ever reframed (`FIT_SPACE`, the sleeve or record size), re-measure those two numbers. While the flat picture is showing instead of the 3D scene, the picture's own box is used.
- In a crowded two-column phone grid the playing card often has no safe edge of its own (the next card is right above it). She then takes the safest seat within about 2 card heights, and if there is none she stands beside the card. She does not cover another card's text or controls to be on her card.
- Message drops, music and image visits, running: desktop Chromium on SwiftShader only so far; not measured on a real Android phone.
- Hair is not part of the pose measure: a fixed strip 0.3 m wide and 0.45 m long hangs behind her for the cover check.

## Look and menu (polish after the first real-phone test)
- The ring above her head is black in the embed (`Stage`, after `prepareModel`): its material, which nothing else uses, loses its texture and takes flat black; the GLB is untouched and the /plana/ viewer is unchanged.
- The rows of her menu are at most 22 px tall (`.pt-opt`), so FAQ and Text Help sit close together.
