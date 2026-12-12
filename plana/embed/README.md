# Plana in the archive (`plana/embed`)

One small transparent canvas that carries Plana over the archive. It is added to `index.html` with one import map and one `<script type="module" src="plana/embed/layer.js">`; nothing else in the archive is edited, and it does not read or change accounts, music, notes, photos or navigation. `/plana/` (the viewer) shares the model code (`plana/core.js`) and the animation system (`plana/anim/`) but is otherwise independent. `?plana=0` on any archive address leaves her out.

| file | job |
| --- | --- |
| `layer.js` | entry: the bottom-left button, session-only hide/restore, lazy loading, wiring |
| `stage.js` | the one renderer and animator; places her with a CSS transform; walking, sitting on a surface (`sitAt`, `seatBox`), being dragged |
| `world.js` | what is on the page (element boxes only), which panel is open, where she may stand, and every seat she could take (`seats`) |
| `director.js` | what she decides to do and when; reacts to panels opening |
| `layer.css` | the button, the layer, the grab area |
| `talk.js`, `talk.css` | what happens when she is tapped: the small menu, the FAQ, Text Help, Support, and one-line hints (plain HTML, no 3D) |
| `faq.js` | the FAQ questions and answers (fixed text, no AI) |
| `hints.js` | the contextual one-liners ("Nice track, huh?") |
| `../../api/plana-chat.js` | the server side of Text Help (the only AI feature), see below |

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

## Talking to her (tap menu, FAQ, Text Help, Support)

A tap on her (pointer up within 450 ms, no movement) still waves, and now also opens a very small panel next to her. It is plain HTML and CSS in the top layer, content-sized, with the archive's own paper and ink colours. Every panel has a tiny tail (a rotated corner, `data-tail`) on the side that faces her, level with her head, so it reads as her speech bubble. It is placed on whichever side of her has room, never over her, and as little as possible over what the page needs (it reuses the blockers `world.snapshot()` already has), and it stays above the on-screen keyboard (visual viewport). It closes on a tap outside, Escape, the x, a tap on her, a dialog or page opening, or when she is hidden. While it is open she stands still; when she is dragged it waits and settles beside her again. The button `Talk to Plana`, hidden until it is focused (Tab after the show / hide button), is the keyboard way in; arrow keys move between choices.

- **Menu**: `FAQ` and `Text Help` (the visitor-facing name; the spec called it "A lil Text Help", it is one string in `talk.js`). After the session's message limit: `FAQ` and `Support` (Text Help is gone).
- **FAQ** (`faq.js`): seven fixed questions, shown one at a time as a slider: swipe left / right (native scroll snap), the arrow keys, or the one `›` arrow, which goes round to the first after the last. No network, no AI, no limit. An answer can end with "Want me to take you there?": `Yes` clicks the archive's own menu item (`#jayeMenu [data-go=...]`: same route, same history entry, same animation as using the menu, so Back works), `No` removes the offer. No offer is made for the place the visitor is already in.
- **Text Help**: a tiny conversation (short history, one field, send, a loading state, close). Messages go to `/api/plana-chat`; only a message, up to six earlier turns and a page *name* from a fixed list (`music`, `learn`, ...) are sent: no page text is read. The conversation exists only in the page's memory.
- **Support** (only after the limit): "Wanna contact Cvechz?" `Yes` shows `@cvechz` as a link to Instagram (opens only when the visitor taps it), `No` closes. No AI call.
- **Hints** (`hints.js`): "Hiee, welcome in!" once ever (localStorage `plana.hi`), then a short remark when the visitor moves to Learn, Studio, a music / note / image popup or another tab. Driven by the archive's state only (nav state, selected tab), never by words on the page. At least 40 s apart, 60 s of quiet after the visitor dismisses a panel, each at most once per session (sessionStorage), five at most, none while a panel is open, none while she is hidden.

### The endpoint (`api/plana-chat.js`, a Vercel Node function)

The AI key lives only in server-side environment variables. Without `PLANA_AI_KEY` the endpoint answers `503 not_configured`, the chat says text help is not available, and nothing is consumed (the FAQ is unaffected).

| variable | |
| --- | --- |
| `PLANA_AI_KEY` | required: the provider's API key |
| `PLANA_AI_PROVIDER` | `anthropic` (default) or `openai` (any OpenAI-compatible chat completions API) |
| `PLANA_AI_MODEL` | optional; default `claude-haiku-5-5` / `gpt-4o-mini` |
| `PLANA_AI_BASE_URL` | optional provider origin (gateways, tests) |
| `PLANA_SESSION_SECRET` | recommended: signs the session cookie (derived from the key if absent) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL`, `KV_REST_API_TOKEN`) | optional: a shared counter, see below |
| `PLANA_IP_DAILY_MAX` | optional soft cap per network address per day (default 40) |

Rules enforced on the server: 10 accepted messages per session; a reply is at most 40 words (the prompt asks for 30; the server cuts at a sentence or at 40 words); the 11th message gets `429 { limit: true, message: "Your message limit has been reached." }` and never reaches the AI; a message counts only after it was accepted and answered (provider errors, timeouts and empty replies give it back); same-site requests only; JSON up to 4 KB; message 1 to 300 characters; history and page name validated; 8 s timeout; nothing stored (no conversation text, no database). The browser only ever sees the reply, the counts and a signed httpOnly `SameSite=Strict` cookie.

**How strict the limit is depends on the shared counter.** With it (Upstash Redis through its REST API, which is what Vercel's Redis integration provides) the count is kept on the server under the session id and reserved with an atomic `INCR` before the AI is called, so parallel requests, other server instances, reloads and closing the chat cannot get past 10, and if the counter is unreachable nothing is accepted. Without it the count is in the signed cookie and in the memory of the running function instance, and requests of one session are handled one at a time: this stops the page, reloads and ordinary parallel requests, but a client that deliberately replays an old cookie against a different instance could get more than 10. In both modes a "session" is the cookie: a client that throws its cookie away starts a new session, which is what the per-address daily cap is for.

`node --test tests/plana-chat.test.js` runs the handler over real HTTP against a mock AI provider and a mock counter (no network, no key).

## Known limits

- A modal `<dialog>` makes everything outside it inert, so she cannot be dragged or tapped while one is open (she is still drawn above it); her panels close when a dialog or page opens.
- On a narrow phone the grid leaves almost no empty space. She prefers the header-free hero image, the margins and card edges, avoids text cards and controls, but will stand over an image card when nothing else is free.
- The `sit` clip is a chair pose and is not used for resting on empty page; she sits on the top edge of something real, never on empty page (see Sitting).
- Standing positions are in screen coordinates (they do not scroll with the page); a seated figure is attached to what she sits on and follows it, and stands up when it leaves the screen.
- Seats on the music player were only exercised with a hand-placed bar (no audio in the test browser). On a phone the player floats over the page, so she rarely finds a seat there that covers nothing.
- The artwork of the music popup is drawn in a canvas, so its size is estimated (the top 78 % of the stage); the seat under it relies on that.
- Hair is not part of the pose measure: a fixed strip 0.3 m wide and 0.45 m long hangs behind her for the cover check.
