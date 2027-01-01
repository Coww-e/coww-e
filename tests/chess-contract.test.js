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
  assert.doesNotMatch(html, /assets\/chess\//, "visitors who never open Chess must not download it");
  assert.match(nav, /if\(top==='chess'\)loadChess\(\);/);
  assert.match(nav, /style\.href|add\('stylesheet','assets\/chess\/chess\.css'\)/);
  assert.match(nav, /import\('\.\/chess\/chess\.js'\)/);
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
  assert.match(client, /const engine = loadChessEngine\(\), clerk = waitClerk\(\);\s*await engine;/, "the engine must load before the first board render");
  assert.match(client, /window\.Clerk\?\.loaded === true/, "signed-out users must not be mistaken for an uninitialized Clerk SDK");
  assert.match(client, /new ChessClass\(s\.room\.fen\)/, "the client must construct games with the loaded engine");
  assert.match(client, /call\("resume"/, "members must resume rooms after refresh");
  assert.match(client, /call\("join"/, "non-members must use the single-use invitation");
  assert.match(server, /order\("created_at", \{ ascending: false \}\)\.limit\(150\)/, "chat reload should fetch the newest messages");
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
});

test("browsers have no direct access to any chess table", () => {
  const migration = read("supabase/migrations/20261231010000_add_private_chess.sql");
  for (const table of ["chess_rooms", "chess_messages", "chess_invites"]) {
    assert.match(migration, new RegExp("alter table public\\." + table + " enable row level security", "i"));
    assert.match(migration, new RegExp("revoke all on public\\." + table + " from [a-z, ]*anon, authenticated", "i"));
  }
  assert.doesNotMatch(migration, /create policy/i);
  assert.doesNotMatch(migration, /grant [^;]* to [^;]*\b(anon|authenticated|public)\b/i);
  assert.doesNotMatch(read("assets/chess/chess.js"), /\.from\(/, "every read and write goes through the function");
  // Clerk signs the tokens, so the platform check (Supabase keys only) is off and the function does its own.
  assert.match(read("supabase/config.toml"), /\[functions\.chess\]\nverify_jwt = false/);
  const server = read("supabase/functions/chess/index.ts");
  assert.match(server, /jwtVerify\(match\[1\], CLERK_JWKS, \{ issuer: CLERK_ISSUER \}\)/);
  assert.ok(server.indexOf("await authenticate(req)") < server.indexOf("await req.json()"), "nobody unverified reaches an action");
});

test("the room channel only carries a ping, and is cleaned up on exit", () => {
  const client = read("assets/chess/chess.js");
  const server = read("supabase/functions/chess/index.ts");
  assert.match(client, /channel\("chess-"\+s\.room\.id\)\.on\("broadcast",\{event:"changed"\}/);
  assert.match(server, /topic: "chess-" \+ roomId, event: "changed", payload: \{\}/);
  assert.match(client, /function stopSubscriptions/);
  assert.match(client, /clearTimeout\(timer\);clearTimeout\(clockTimer\)/, "both timers must stop with the room");
  assert.match(client, /removeChannel/);
  assert.match(client, /MutationObserver/);
});

test("an invited guest can play without an account but cannot create rooms", () => {
  const client = read("assets/chess/chess.js");
  const server = read("supabase/functions/chess/index.ts");
  assert.match(server, /if \(player\.guest\) return fail\("Sign in to start a game\.", 401\)/);
  assert.match(server, /"guest_" \+ \(await hashInvite\(secret\)\)/, "a guest's public id must not be the secret");
  assert.match(client, /crypto\.getRandomValues\(new Uint8Array\(32\)\)/);
});

test("3, 7 and 10 minute clocks are kept by the server", () => {
  const client = read("assets/chess/chess.js");
  const server = read("supabase/functions/chess/index.ts");
  const migration = read("supabase/migrations/20261231010000_add_private_chess.sql");
  assert.match(server, /const MINUTES = \[3, 7, 10\];/);
  assert.match(migration, /time_limit_ms in \(180000,420000,600000\)/);
  assert.match(migration, /'timeout'/);
  assert.match(server, /room = await settle\(room\);/, "a fallen flag is settled before any action");
  assert.match(server, /termination: "timeout"/);
  assert.match(client, /call\("create",\{minutes:/);
  assert.match(client, /performance\.now\(\)/, "the countdown must not follow the phone's wall clock");
  assert.doesNotMatch(client, /requestAnimationFrame\(paintClocks\)|setInterval\(/, "no loop that runs while nothing changes");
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
