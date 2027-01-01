// Structural regression checks for the isolated NavOne Chess integration.
// Runtime chess rules are delegated to chess.js; multiplayer authorization is enforced by the Edge Function and RLS.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const pieceIds = ["wk","wq","wr","wb","wn","wp","bk","bq","br","bb","bn","bp"];

test("Chess is registered in the existing navigation stack only", () => {
  const nav = read("assets/jaye.js");
  const html = read("index.html");
  assert.match(nav, /\['chess','Chess'\]/);
  assert.match(nav, /const chess=page\('jayeChess'/);
  assert.match(nav, /pages=\{studio,learn,support,agent,room,chess\}/);
  assert.match(nav, /\[menu,profile,studio,learn,support,agent,room,chess\]/);
  assert.match(html, /assets\/chess\/chess\.css/);
  assert.match(html, /assets\/chess\/chess\.js/);
});

test("all twelve piece images, the board and the lobby picture are local", () => {
  const webp = name => {
    const file = fs.readFileSync(path.join(__dirname, "..", "assets/chess/set", name + ".webp"));
    assert.equal(file.toString("latin1", 8, 12), "WEBP", name);
    assert.ok(file.length < 40000, name + " must stay small on a phone");
  };
  [...pieceIds, "board", "hero"].forEach(webp);
});

test("the board uses chess.js and delegates every committed move to the server", () => {
  const client = read("assets/chess/chess.js");
  const server = read("supabase/functions/chess/index.ts");
  assert.match(client, /import\("https:\/\/cdn\.jsdelivr\.net\/npm\/chess\.js@1\.4\.0\/\+esm"\)/);
  assert.match(client, /await loadChessEngine\(\)/, "the engine must load before the first board render");
  assert.match(client, /window\.Clerk\?\.loaded === true/, "signed-out users must not be mistaken for an uninitialized Clerk SDK");
  assert.match(client, /new ChessClass\(s\.room\.fen\)/, "the client must construct games with the loaded engine");
  assert.match(client, /call\("resume"/, "members must resume rooms after refresh");
  assert.match(client, /call\("join"/, "non-members must use the single-use invitation");
  assert.match(client, /order\("created_at",\{ascending:false\}\)\.limit\(150\)/, "chat reload should fetch the newest messages");
  assert.match(client, /expected_version/);
  assert.match(server, /from "npm:chess\.js@1\.4\.0"/);
  assert.match(server, /game\.move\(moveInput\)/);
  assert.match(server, /game\.isCheckmate\(\)/);
  assert.match(server, /game\.isStalemate\(\)/);
  assert.match(server, /game\.isDraw\(\)/);
  assert.match(server, /expected_version/);
});

test("private invitations are stored as hashes and membership is checked server-side", () => {
  const server = read("supabase/functions/chess/index.ts");
  const migration = read("supabase/migrations/20261231010000_add_private_chess.sql");
  assert.match(server, /hashInvite/);
  assert.match(server, /token_hash/);
  assert.match(server, /member\(room, user\)/);
  assert.match(migration, /public\.chess_invites/);
  assert.match(migration, /private\.is_chess_room_member/);
  assert.match(migration, /using \(private\.is_chess_room_member\(id\)\)/);
  assert.match(migration, /using \(private\.is_chess_room_member\(room_id\)\)/);
});

test("clients cannot directly write chess state and chat is member-scoped", () => {
  const migration = read("supabase/migrations/20261231010000_add_private_chess.sql");
  assert.match(migration, /alter table public\.chess_rooms enable row level security/i);
  assert.match(migration, /alter table public\.chess_messages enable row level security/i);
  assert.match(migration, /revoke all on public\.chess_rooms from anon, authenticated/i);
  assert.match(migration, /grant select on public\.chess_rooms to authenticated/i);
  assert.match(migration, /grant select, insert on public\.chess_messages to authenticated/i);
  assert.match(migration, /sender_id = \(select auth\.jwt\(\) ->> 'sub'\)/i);
  // Clerk signs the tokens, so the platform check (Supabase keys only) is off and the function does its own.
  assert.match(read("supabase/config.toml"), /\[functions\.chess\]\nverify_jwt = false/);
  const server = read("supabase/functions/chess/index.ts");
  assert.match(server, /jwtVerify\(match\[1\], CLERK_JWKS, \{ issuer: CLERK_ISSUER \}\)/);
  assert.ok(server.indexOf("await authenticate(req)") < server.indexOf("await req.json()"), "nobody unverified reaches an action");
});

test("room and chat subscriptions are separate and are cleaned up on exit", () => {
  const client = read("assets/chess/chess.js");
  assert.match(client, /chess-room-/);
  assert.match(client, /chess-chat-/);
  assert.match(client, /table:"chess_rooms"/);
  assert.match(client, /table:"chess_messages"/);
  assert.match(client, /function stopSubscriptions/);
  assert.match(client, /removeChannel/);
  assert.match(client, /MutationObserver/);
});

test("mobile layout keeps the board full width and stacks chat below it", () => {
  const css = read("assets/chess/chess.css");
  assert.match(css, /@media\(max-width:760px\)/);
  assert.match(css, /\.nc-layout\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css, /aspect-ratio:1/);
});

test("an invite link opens the Chess page", () => {
  assert.match(read("assets/jaye.js"), /URLSearchParams\(location\.search\)\.has\('chess'\)/);
});
