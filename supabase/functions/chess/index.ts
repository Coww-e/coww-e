import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { Chess } from "npm:chess.js@1.4.0";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CLERK_ISSUER = "https://enhanced-reindeer-8887.clerk.accounts.dev";
const CLERK_JWKS = createRemoteJWKSet(new URL(CLERK_ISSUER + "/.well-known/jwks.json"));
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-chess-guest",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const fail = (message: string, status = 400) => reply({ error: message }, status);
const now = () => new Date().toISOString();
const expiry = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString();

function randomInvite() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  bytes.forEach(byte => binary += String.fromCharCode(byte));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function hashInvite(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes)).map(byte => byte.toString(16).padStart(2, "0")).join("");
}
function constantEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}
// Two kinds of player. A signed-in one is whoever Clerk says. A guest arrived by invite link and
// holds a random secret in their browser; their id is a hash of it, so seeing the id in a room
// does not let anyone act as them. Guests can join and play, never create a room.
async function authenticate(req: Request) {
  const header = req.headers.get("Authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    const secret = req.headers.get("x-chess-guest") || "";
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(secret)) throw new Error("No player identity.");
    return { id: "guest_" + (await hashInvite(secret)).slice(0, 40), guest: true };
  }
  const verified = await jwtVerify(match[1], CLERK_JWKS, { issuer: CLERK_ISSUER });
  const subject = typeof verified.payload.sub === "string" ? verified.payload.sub : "";
  if (!subject || subject.length > 255) throw new Error("The sign-in token has no valid user identity.");
  return { id: subject, guest: false };
}
// Tells both browsers to ask for the latest state. The message carries nothing about the game,
// and the player who acted does not wait for it to be delivered.
function ping(roomId: string) {
  const sent = fetch(SUPABASE_URL + "/realtime/v1/api/broadcast", {
    method: "POST",
    headers: { apikey: SERVICE_ROLE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ topic: "chess-" + roomId, event: "changed", payload: {}, private: false }] })
  }).then(response => response.body?.cancel(), error => console.warn("[NavOne Chess] ping failed", error));
  (globalThis as any).EdgeRuntime?.waitUntil(sent);
}
// With "since", only what arrived after that moment, so a long chat is not sent again with every move.
async function recentMessages(roomId: string, since?: string) {
  let query = admin.from("chess_messages").select("id,room_id,sender_id,body,created_at").eq("room_id", roomId);
  if (since) query = query.gt("created_at", since);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(150);
  if (error) throw new Error("Could not load the chat.");
  return (data || []).reverse();
}
async function getRoom(id: string) {
  const { data, error } = await admin.from("chess_rooms").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load the private room.");
  if (!data) throw new Error("This private room no longer exists.");
  return data;
}
function member(room: any, user: string) {
  return room.player_white === user || room.player_black === user;
}
async function updateVersioned(room: any, patch: Record<string, unknown>) {
  const { data, error } = await admin.from("chess_rooms").update({
    ...patch,
    version: room.version + 1,
    updated_at: now(),
    expires_at: expiry(24 * 30)
  }).eq("id", room.id).eq("version", room.version).select("*").maybeSingle();
  if (error) throw new Error("The game could not be saved.");
  if (!data) throw new Error("The board changed on the other device. The latest position has been loaded; try again.");
  return data;
}

// ---------- clocks ----------
const MINUTES = [3, 7, 10];
const sideToMove = (room: any): "w" | "b" => room.fen.split(" ")[1] === "b" ? "b" : "w";
// What each side has left right now, and whose time is running.
function clockOf(room: any) {
  if (!room.time_limit_ms) return null;
  const clock = { w: room.white_ms as number, b: room.black_ms as number, running: null as "w" | "b" | null };
  if (room.status === "active" && room.turn_started_at) {
    const side = sideToMove(room);
    clock[side] = Math.max(0, clock[side] - (Date.now() - Date.parse(room.turn_started_at)));
    clock.running = side;
  }
  return clock;
}
const view = (room: any) => ({ ...room, clock: clockOf(room) });
// The patch that freezes both clocks when a game ends.
function stopped(room: any) {
  const clock = clockOf(room);
  return clock ? { white_ms: Math.round(clock.w), black_ms: Math.round(clock.b), turn_started_at: null } : {};
}
// A side cannot win on time with nothing that could ever give mate.
function canMate(fen: string, color: "w" | "b") {
  const own = [...fen.split(" ")[0]].filter(c => /[pnbrq]/i.test(c) && (c === c.toUpperCase()) === (color === "w"));
  return own.length > 1 || (own.length === 1 && !/[nb]/i.test(own[0]));
}
// Nobody has to claim a flag: whoever asks next finds the game already ended.
async function settle(room: any) {
  const clock = clockOf(room);
  if (!clock?.running || clock[clock.running] > 0) return room;
  const winner = clock.running === "w" ? "b" : "w";
  const result = !canMate(room.fen, winner) ? "1/2-1/2" : winner === "w" ? "1-0" : "0-1";
  try {
    const ended = await updateVersioned(room, { ...stopped(room), status: "completed", result, termination: "timeout", ended_at: now(), draw_offer_by: null });
    ping(room.id);
    return ended;
  } catch { return await getRoom(room.id); }
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail("Method not allowed.", 405);

  let player: { id: string; guest: boolean };
  try { player = await authenticate(req); }
  catch { return fail("Your sign-in session is invalid or has expired. Sign in again.", 401); }

  let input: any;
  try { input = await req.json(); } catch { return fail("Invalid request body."); }
  const action = String(input?.action || "");
  const user = player.id;

  try {
    if (action === "create") {
      if (player.guest) return fail("Sign in to start a game.", 401);
      const secret = randomInvite();
      const hash = await hashInvite(secret);
      const minutes = Number(input.minutes || 0);
      if (minutes && !MINUTES.includes(minutes)) return fail("Choose 3, 7 or 10 minutes.");
      const limit = minutes ? minutes * 60000 : null;
      const { data: room, error } = await admin.from("chess_rooms").insert({
        player_white: user, status: "waiting", expires_at: expiry(24), time_limit_ms: limit, white_ms: limit, black_ms: limit
      }).select("*").single();
      if (error || !room) throw new Error("A private room could not be created.");
      const { error: inviteError } = await admin.from("chess_invites").insert({
        room_id: room.id, token_hash: hash, created_by: user, expires_at: expiry(24)
      });
      if (inviteError) {
        await admin.from("chess_rooms").delete().eq("id", room.id);
        throw new Error("The private invitation could not be created.");
      }
      return reply({ room: view(room), invite_token: secret, you: user });
    }

    if (action === "join") {
      const id = String(input.room_id || "");
      const secret = String(input.invite_token || "");
      if (!/^[0-9a-f-]{36}$/i.test(id) || secret.length < 32 || secret.length > 128) return fail("This invitation link is invalid.");
      const room = await getRoom(id);
      if (room.player_white === user) return fail("The room creator cannot join as the second player.", 409);
      if (room.player_black) return fail("This private room already has two players.", 409);
      if (room.status !== "waiting" || new Date(room.expires_at).getTime() < Date.now()) return fail("This invitation has expired.", 410);
      const { data: invite, error } = await admin.from("chess_invites").select("token_hash,expires_at").eq("room_id", id).maybeSingle();
      if (error || !invite || new Date(invite.expires_at).getTime() < Date.now()) return fail("This invitation has expired or is invalid.", 403);
      const suppliedHash = await hashInvite(secret);
      if (!constantEqual(suppliedHash, invite.token_hash)) return fail("This invitation has expired or is invalid.", 403);
      const { data: joined, error: joinError } = await admin.from("chess_rooms").update({
        player_black: user, status: "active", version: room.version + 1, updated_at: now(), expires_at: expiry(24 * 30)
      }).eq("id", id).eq("status", "waiting").eq("version", room.version).is("player_black", null).select("*").maybeSingle();
      if (joinError || !joined) return fail("Someone else joined this room first, or the invitation expired.", 409);
      await admin.from("chess_invites").delete().eq("room_id", id);
      ping(id);
      return reply({ room: view(joined), you: user });
    }

    const roomId = String(input.room_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(roomId)) return fail("A valid room is required.");
    let room = await getRoom(roomId);
    if (!member(room, user)) return fail("You are not a member of this private room.", 403);
    room = await settle(room);

    if (action === "resume") {
      const since = typeof input.since === "string" && !Number.isNaN(Date.parse(input.since)) ? input.since : undefined;
      return reply({ room: view(room), messages: await recentMessages(room.id, since), partial: !!since, you: user });
    }

    if (action === "chat") {
      if (!room.player_black) return fail("Chat opens when your friend joins.", 409);
      const body = String(input.body || "").trim();
      if (!body || body.length > 1000) return fail("A message needs 1 to 1000 characters.");
      const { data: message, error } = await admin.from("chess_messages")
        .insert({ room_id: room.id, sender_id: user, body }).select("id,room_id,sender_id,body,created_at").single();
      if (error || !message) throw new Error("The message could not be sent.");
      ping(room.id);
      return reply({ message });
    }

    if (action === "move") {
      if (room.status !== "active" || !room.player_black) return fail("This match is not active.", 409);
      if (!Number.isSafeInteger(input.expected_version) || input.expected_version !== room.version) return fail("The board changed. Wait for the latest position and try again.", 409);
      const from = String(input.from || ""), to = String(input.to || ""), promotion = input.promotion ? String(input.promotion) : undefined;
      if (!/^[a-h][1-8]$/.test(from) || !/^[a-h][1-8]$/.test(to) || (promotion && !["q","r","b","n"].includes(promotion))) return fail("That move is invalid.");
      const game = new Chess();
      try {
        if (room.pgn) game.loadPgn(room.pgn);
        else game.load(room.fen);
      } catch { return fail("The saved game position could not be read.", 500); }
      if (game.fen() !== room.fen) game.load(room.fen);
      const expectedColor = room.player_white === user ? "w" : "b";
      if (game.turn() !== expectedColor) return fail("It is not your turn.", 403);
      const moving = game.get(from);
      if (!moving || moving.color !== expectedColor) return fail("You can only move your own piece.", 403);
      if (moving.type === "p" && (to.endsWith("1") || to.endsWith("8")) && !promotion) return fail("Choose a piece for pawn promotion.");
      let move: any;
      try { const moveInput: { from: string; to: string; promotion?: "q" | "r" | "b" | "n" } = { from, to }; if (promotion) moveInput.promotion = promotion as "q" | "r" | "b" | "n"; move = game.move(moveInput); }
      catch { return fail("That is not a legal chess move.", 422); }
      if (!move) return fail("That is not a legal chess move.", 422);

      let status = "active";
      let result: string | null = null;
      let termination: string | null = null;
      let ended_at: string | null = null;
      if (game.isCheckmate()) {
        status = "completed"; result = game.turn() === "b" ? "1-0" : "0-1"; termination = "checkmate"; ended_at = now();
      } else if (game.isStalemate()) {
        status = "completed"; result = "1/2-1/2"; termination = "stalemate"; ended_at = now();
      } else if (game.isDraw()) {
        status = "completed"; result = "1/2-1/2"; termination = "draw"; ended_at = now();
      }
      // White's first move is free; from then on the mover pays for the turn and the other side's clock starts.
      let timing: Record<string, unknown> = {};
      if (room.time_limit_ms) {
        const clock = clockOf(room)!;
        timing = { white_ms: Math.round(clock.w), black_ms: Math.round(clock.b), turn_started_at: status === "active" ? now() : null };
      }
      const updated = await updateVersioned(room, {
        ...timing, fen: game.fen(), pgn: game.pgn(), status, result, termination, ended_at, draw_offer_by: null
      });
      ping(room.id);
      return reply({ room: view(updated), move: { san: move.san, from: move.from, to: move.to, captured: move.captured || null } });
    }

    if (action === "resign") {
      if (room.status !== "active" || !room.player_black) return fail("This match is not active.", 409);
      if (input.expected_version !== room.version) return fail("The board changed. Try again.", 409);
      const result = room.player_white === user ? "0-1" : "1-0";
      const updated = await updateVersioned(room, { ...stopped(room), status: "completed", result, termination: "resignation", ended_at: now(), draw_offer_by: null });
      ping(room.id);
      return reply({ room: view(updated) });
    }

    if (action === "offer_draw") {
      if (room.status !== "active" || !room.player_black) return fail("This match is not active.", 409);
      if (input.expected_version !== room.version) return fail("The board changed. Try again.", 409);
      if (room.draw_offer_by && room.draw_offer_by !== user) return fail("Your opponent has offered a draw. Accept it instead.", 409);
      const updated = await updateVersioned(room, { draw_offer_by: user });
      ping(room.id);
      return reply({ room: view(updated) });
    }

    if (action === "accept_draw") {
      if (room.status !== "active" || !room.draw_offer_by || room.draw_offer_by === user) return fail("There is no draw offer from your opponent.", 409);
      if (input.expected_version !== room.version) return fail("The game changed. Try again.", 409);
      const updated = await updateVersioned(room, { ...stopped(room), status: "completed", result: "1/2-1/2", termination: "agreement", ended_at: now(), draw_offer_by: null });
      ping(room.id);
      return reply({ room: view(updated) });
    }

    if (action === "rematch") {
      if (room.status !== "completed" || !room.player_black) return fail("Finish the current game before starting a rematch.", 409);
      if (room.rematch_room_id) return reply({ room: view(await getRoom(room.rematch_room_id)), you: user });
      const { data: existing } = await admin.from("chess_rooms").select("*").eq("rematch_of", room.id).maybeSingle();
      if (existing) return reply({ room: view(existing), you: user });
      const { data: next, error } = await admin.from("chess_rooms").insert({
        player_white: room.player_black, player_black: room.player_white, status: "active",
        time_limit_ms: room.time_limit_ms, white_ms: room.time_limit_ms, black_ms: room.time_limit_ms,
        rematch_of: room.id, expires_at: expiry(24 * 30)
      }).select("*").single();
      if (error || !next) {
        const { data: raced } = await admin.from("chess_rooms").select("*").eq("rematch_of", room.id).maybeSingle();
        if (raced) return reply({ room: view(raced), you: user });
        throw new Error("The rematch could not be created.");
      }
      const { data: parent } = await admin.from("chess_rooms").update({ rematch_room_id: next.id, version: room.version + 1, updated_at: now() }).eq("id", room.id).eq("version", room.version).is("rematch_room_id", null).select("id").maybeSingle();
      if (!parent) {
        await admin.from("chess_rooms").delete().eq("id", next.id);
        const latest = await getRoom(room.id);
        if (latest.rematch_room_id) return reply({ room: view(await getRoom(latest.rematch_room_id)), you: user });
        throw new Error("The rematch changed on the other device. Try again.");
      }
      ping(room.id);
      return reply({ room: view(next), you: user });
    }

    return fail("Unknown chess action.", 404);
  } catch (error) {
    console.error("[NavOne Chess]", error);
    return fail(error instanceof Error ? error.message : "The chess request failed.", 500);
  }
});
