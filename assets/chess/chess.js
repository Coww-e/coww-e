let ChessClass = null;
let chessLoadPromise = null;
const loadChessEngine = async () => {
  if (ChessClass) return ChessClass;
  if (!chessLoadPromise) {
    chessLoadPromise = import("https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm")
      .then(module => {
        if (typeof module.Chess !== "function") throw new Error("The chess engine could not be loaded.");
        ChessClass = module.Chess;
        return ChessClass;
      })
      .catch(error => { chessLoadPromise = null; throw error; });
  }
  return chessLoadPromise;
};

(() => {
  const root = document.getElementById("navoneChessRoot");
  if (!root || root.dataset.ready) return;
  root.dataset.ready = "true";
  const page = document.getElementById("jayeChess");
  const URL_BASE = "https://vobfgcrkmsjbqkzhfdsu.supabase.co";
  const API_KEY = "sb_publishable_QZknOPRolkaz-az8Qo62EA_EQF7ufjj";
  const ART = "/assets/chess/set/";
  const PENDING_INVITE = "navone-chess-invite";
  const names = { k:"king", q:"queen", r:"rook", b:"bishop", n:"knight", p:"pawn" };
  const worth = { p:1, n:3, b:3, r:5, q:9, k:0 };
  const s = { db:null, user:null, signedIn:false, room:null, game:null, last:null, channel:null, clock:null, moves:[], selected:null, legal:[], orientation:"white", messages:[], tab:"chat", unread:0, busy:false };

  const svg = path => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
  const tool = (id, label, inner) => '<button type="button" class="nc-tool" id="' + id + '" aria-label="' + label + '" title="' + label + '">' + inner + '</button>';
  const player = id => '<div class="nc-player" id="' + id + '"><span class="nc-avatar"></span><div class="nc-who"><b class="nc-player-name"></b><span class="nc-captured"></span></div><span class="nc-turn" role="status"></span><time class="nc-clock" hidden>0:00</time></div>';
  root.innerHTML =
    '<section class="nc-lobby" id="ncLobby">' +
      '<img class="nc-hero" src="' + ART + 'hero.webp" width="780" height="463" loading="lazy" alt="A white knight and a black knight facing each other on a stone board">' +
      '<fieldset class="nc-times" id="ncTimes"><legend>Time for each player</legend>' + [[3,"3 min"],[7,"7 min"],[10,"10 min"],[0,"No clock"]].map(([v,t]) => '<label><input type="radio" name="nc-minutes" value="' + v + '"><span>' + t + '</span></label>').join("") + '</fieldset>' +
      '<button class="nc-primary" id="ncCreate" type="button">Start a game</button>' +
      '<a class="nc-primary" id="ncSignIn" href="signin.html" hidden>Sign in to start a game</a>' +
      '<div class="nc-join"><input id="ncInvite" type="url" aria-label="Invite link" placeholder="Paste an invite link"><button id="ncJoin" type="button">Join</button></div>' +
      '<p class="nc-status" id="ncStatus" role="status">Checking sign-in…</p>' +
    '</section>' +
    '<section class="nc-match" id="ncMatch" hidden><div class="nc-layout">' +
      '<div class="nc-play">' + player("ncTopPlayer") +
        '<div class="nc-board-frame"><div class="nc-board" id="ncBoard" role="grid" aria-label="Chess board"></div>' +
          '<div class="nc-card" id="ncWaiting" hidden><p id="ncWaitingText"></p><input id="ncWaitingLink" readonly aria-label="Private invite link"><div><button type="button" class="nc-primary" id="ncShare">Share link</button><button type="button" id="ncWaitingCopy">Copy</button></div></div>' +
          '<div class="nc-card" id="ncEnd" hidden><p id="ncEndText"></p><div><button type="button" class="nc-primary" id="ncRematch">Rematch</button><button type="button" id="ncReview">See board</button></div></div>' +
          '<div class="nc-card nc-promotion" id="ncPromotion" hidden role="dialog" aria-label="Choose promotion piece"><p>Promote to</p><div id="ncPromotionChoices"></div></div>' +
        '</div>' + player("ncBottomPlayer") +
      '</div>' +
      '<aside class="nc-side">' +
        '<div class="nc-toolbar"><div class="nc-tabs" role="tablist"><button type="button" role="tab" id="ncTabChat" aria-selected="true">Chat<i id="ncUnread" hidden></i></button><button type="button" role="tab" id="ncTabMoves" aria-selected="false">Moves <span id="ncMoveCount">0</span></button></div>' +
          '<div class="nc-actions">' + tool("ncFlip", "Flip board", svg("M7 4v15M7 19l-3-3M7 19l3-3M17 20V5M17 5l-3 3M17 5l3 3")) + tool("ncDraw", "Offer draw", "<b>½</b>") + tool("ncResign", "Resign", svg("M6 21V4M6 5h11l-2.500 4L17 13H6")) + tool("ncLeave", "Leave room", svg("M14 4H6v16h8M11 12h10M18 9l3 3-3 3")) + tool("ncView", "View options", svg("M4 8h9M19 8h1M4 16h1M11 16h9M16 5.500v5M8 13.500v5")) + '<button type="button" class="nc-back" id="ncShowBoard">Show board</button></div></div>' +
        '<p class="nc-note" id="ncNote" role="status" hidden></p>' +
        '<div class="nc-offer" id="ncOffer" hidden><span>Your opponent offers a draw</span><button type="button" id="ncAccept">Accept</button></div>' +
        '<div class="nc-chat" id="ncChatPane"><ol class="nc-messages" id="ncMessages" aria-live="polite"></ol><form class="nc-compose" id="ncChatForm"><input id="ncChatInput" maxlength="1000" aria-label="Write a message" placeholder="Message" autocomplete="off" enterkeyhint="send" required><button type="submit" aria-label="Send">' + svg("M4 12h15M13 6l6 6-6 6") + '</button></form></div>' +
        '<div class="nc-moves" id="ncMovesPane" hidden><ol id="ncMoves"></ol></div>' +
      '</aside>' +
      '<div class="nc-view" id="ncViewPanel" role="dialog" aria-label="View options" hidden>' +
        '<label><span>Header</span><input type="checkbox" role="switch" id="ncShowHeader"></label>' +
        '<label><span>Player names</span><input type="checkbox" role="switch" id="ncShowNames"></label>' +
        '<label><span>Board size</span><input type="range" id="ncBoardSize" min="60" max="100" step="5"></label>' +
        '<button type="button" class="nc-primary" id="ncFullChat">Full screen chat</button>' +
      '</div>' +
    '</div></section>';

  const el = id => root.querySelector("#" + id);
  let noteTimer = 0;
  const note = message => { el("ncNote").textContent = message; el("ncNote").hidden = !message; clearTimeout(noteTimer); if (message) noteTimer = setTimeout(() => note(""), 4000); };
  const status = (message, error) => { el("ncStatus").textContent = message; el("ncStatus").classList.toggle("is-error", !!error); if (s.room) note(message); };
  const jwt = async () => { try { return await window.Clerk?.session?.getToken() || null; } catch { return null; } };
  const waitClerk = async () => { for (let i=0;i<80;i++) { if (window.Clerk?.loaded === true) return true; await new Promise(r=>setTimeout(r,250)); } return false; };
  // Someone invited by link plays without an account: this secret, kept in their browser, is their seat.
  const GUEST = "navone-chess-guest";
  let guestSecret = "";
  const guestKey = () => {
    if (guestSecret) return guestSecret;
    try { guestSecret = localStorage.getItem(GUEST) || ""; } catch {}
    if (!/^[A-Za-z0-9_-]{43}$/.test(guestSecret)) {
      guestSecret = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
      try { localStorage.setItem(GUEST, guestSecret); } catch {}
    }
    return guestSecret;
  };
  const call = async (action, payload) => {
    const access = await jwt();
    if (!access && s.signedIn) throw new Error("Your sign-in session has expired. Sign in again.");
    const headers = { "Content-Type":"application/json", "apikey":API_KEY };
    if (access) headers.Authorization = "Bearer " + access; else headers["x-chess-guest"] = guestKey();
    const sent = performance.now();
    let response;
    try { response = await fetch(URL_BASE + "/functions/v1/chess", { method:"POST", headers, body:JSON.stringify({ action, ...payload }), signal:AbortSignal.timeout(15000) }); }
    catch (error) { throw new Error(error.name === "TimeoutError" ? "The connection is too slow. Try again." : "You seem to be offline. Try again."); }
    const data = await response.json().catch(()=>({})); if (!response.ok) throw new Error(data.error || "The chess request could not be completed.");
    if (data.you) s.user = data.you;
    // the server's times were true about halfway through the round trip
    if (data.room?.clock) data.room.clock.at = (sent + performance.now()) / 2;
    return data;
  };
  const pieceSrc = (color,type) => ART + color + type + ".webp";
  const pieceName = (color,type) => (color==="w"?"White ":"Black ") + names[type];
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const copy = async value => { try { await navigator.clipboard.writeText(value); return true; } catch { const input=document.createElement("textarea"); input.value=value; root.append(input); input.select(); const ok=document.execCommand("copy"); input.remove(); return ok; } };
  const inviteUrl = (id,secret) => { const u=new URL(location.origin+location.pathname); u.searchParams.set("chess",id); u.searchParams.set("invite",secret); return u.href; };
  const setAddress = (id,secret) => { const u=new URL(location.href); u.searchParams.delete("chess"); u.searchParams.delete("invite"); if(id)u.searchParams.set("chess",id); if(secret)u.searchParams.set("invite",secret); history.replaceState(history.state,"",u.pathname+u.search+u.hash); };
  const myColor = () => s.room.player_white===s.user?"w":"b";
  const replay = pgn => { const game=new ChessClass(); try { if(pgn) game.loadPgn(pgn); } catch {} return game; };

  // What to show while playing. The choices are remembered on this device.
  const VIEW = "navone-chess-view";
  const view = { header:true, names:true, size:100 };
  try { Object.assign(view, JSON.parse(localStorage.getItem(VIEW)) || {}); } catch {}
  function applyView() {
    page?.classList.toggle("no-header", !view.header);
    page?.classList.toggle("no-names", !view.names);
    page?.style.setProperty("--nc-size", String(Math.min(100, Math.max(60, Number(view.size) || 100)) / 100));
    el("ncShowHeader").checked = !!view.header; el("ncShowNames").checked = !!view.names; el("ncBoardSize").value = view.size;
  }
  function setView(key, value) { view[key] = value; applyView(); try { localStorage.setItem(VIEW, JSON.stringify(view)); } catch {} }
  function viewPanel(open) { el("ncViewPanel").hidden = !open; el("ncView").setAttribute("aria-expanded", String(open)); }
  function fullChat(on) {
    page?.classList.toggle("is-chat-full", on); viewPanel(false); paintClocks();
    if (on) showTab("chat");
    el("ncMessages").scrollTop = el("ncMessages").scrollHeight;
  }
  applyView();

  // The 64 buttons are made once; a redraw only touches what changed.
  const squares = [];
  for (let i=0;i<64;i++) {
    const b=document.createElement("button"); b.type="button"; b.setAttribute("role","gridcell");
    b.innerHTML='<span class="nc-rank"></span><span class="nc-file"></span><img class="nc-piece" alt="" draggable="false" hidden>';
    el("ncBoard").append(b); squares.push(b);
  }
  function renderBoard() {
    if (!s.game) return;
    const white = s.orientation==="white";
    const ranks = white ? [8,7,6,5,4,3,2,1] : [1,2,3,4,5,6,7,8];
    const files = white ? "abcdefgh" : "hgfedcba";
    const check = s.game.isCheck(), locked = !s.room || s.room.status!=="active";
    squares.forEach((button,i) => {
      const file=files[i%8], rank=ranks[i/8|0], sq=file+rank, p=s.game.get(sq);
      const move=s.legal.find(m=>m.to===sq);
      let cls="nc-square "+((file.charCodeAt(0)-97+rank)%2===0?"is-dark":"is-light");
      if(s.selected===sq)cls+=" is-selected";
      if(move)cls+=move.captured?" is-capture":" is-legal";
      if(s.last&&(s.last.from===sq||s.last.to===sq))cls+=" is-last";
      if(check&&p&&p.type==="k"&&p.color===s.game.turn())cls+=" is-check";
      button.className=cls; button.dataset.square=sq; button.disabled=locked;
      button.setAttribute("aria-label", sq+(p?", "+pieceName(p.color,p.type):""));
      const [rankLabel,fileLabel,img]=button.children;
      rankLabel.textContent=i%8===0?rank:""; fileLabel.textContent=i>=56?file:"";
      const src=p?pieceSrc(p.color,p.type):"";
      if((img.getAttribute("src")||"")!==src){ if(src)img.setAttribute("src",src); else img.removeAttribute("src"); }
      img.alt=p?pieceName(p.color,p.type):""; img.hidden=!p;
    });
  }

  function renderHistory() {
    const pairs=[];
    for(let i=0;i<s.moves.length;i+=2) pairs.push('<li><span>'+(i/2+1)+'</span><b>'+escapeHtml(s.moves[i].san)+'</b><b>'+escapeHtml(s.moves[i+1]?.san||"")+'</b></li>');
    el("ncMoveCount").textContent=String(s.moves.length);
    el("ncMoves").innerHTML=pairs.join("")||'<li class="nc-empty">No moves yet. White starts.</li>';
    el("ncMovesPane").scrollTop=el("ncMovesPane").scrollHeight;
  }

  function renderPlayers() {
    const r=s.room, turn=s.game.turn();
    const takenBy=c=>s.moves.filter(m=>m.color===c&&m.captured).map(m=>m.captured);
    const taken={ w:takenBy("w"), b:takenBy("b") };
    const score=c=>taken[c].reduce((n,t)=>n+worth[t],0);
    const bottomColor=s.orientation==="white"?"w":"b", topColor=bottomColor==="w"?"b":"w";
    const yours=r.status==="active"&&turn===myColor();
    root.querySelector(".nc-board-frame").classList.toggle("is-your-turn",yours);
    el("ncShowBoard").classList.toggle("is-your-turn",yours);
    [["ncTopPlayer",topColor],["ncBottomPlayer",bottomColor]].forEach(([id,color])=>{
      const box=el(id), who=color==="w"?r.player_white:r.player_black, mine=who===s.user, other=color==="w"?"b":"w";
      box.dataset.color=color;
      box.querySelector(".nc-player-name").textContent=mine?"You":who?"Opponent":"Waiting for your friend";
      const avatar=box.querySelector(".nc-avatar");
      if(avatar.dataset.color!==color){ avatar.dataset.color=color; avatar.innerHTML='<img src="'+pieceSrc(color,"n")+'" alt="'+(color==="w"?"White":"Black")+'">'; }
      const lead=score(color)-score(other);
      box.querySelector(".nc-captured").innerHTML=taken[color].toSorted((a,b)=>worth[a]-worth[b]).map(t=>'<img src="'+pieceSrc(other,t)+'" alt="'+pieceName(other,t)+'">').join("")+(lead>0?'<em>+'+lead+'</em>':"")||(color==="w"?"White":"Black");
      const active=r.status==="active"&&turn===color;
      box.classList.toggle("is-turn",active);
      box.querySelector(".nc-turn").textContent=active?(mine?"Your move":"Thinking…"):"";
    });
  }

  // One timer, set for the next moment a figure changes: once a second, ten times a second at the very end.
  let clockTimer = 0;
  const left = side => Math.max(0, s.clock[side] - (s.clock.running === side ? performance.now() - s.clock.at : 0));
  const figures = ms => { if (ms < 10000) return (Math.floor(ms / 100) / 10).toFixed(1); const t = Math.ceil(ms / 1000); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };
  function paintClocks() {
    clearTimeout(clockTimer);
    for (const id of ["ncTopPlayer", "ncBottomPlayer"]) {
      const box = el(id), face = box.querySelector(".nc-clock"), side = box.dataset.color;
      face.hidden = !s.clock;
      if (!s.clock || !side) continue;
      const ms = left(side), text = figures(ms);
      if (face.firstChild.nodeValue !== text) face.firstChild.nodeValue = text;
      face.classList.toggle("is-running", s.clock.running === side);
      face.classList.toggle("is-low", ms < 20000);
    }
    if (page.classList.contains("is-chat-full")) el("ncShowBoard").dataset.clock = s.clock && s.room ? figures(left(myColor())) : "";
    if (!s.clock?.running || document.hidden || page.hidden) return;
    const ms = left(s.clock.running);
    if (ms <= 0) { resync(); clockTimer = setTimeout(paintClocks, 1000); return; }     // the server ends the game
    clockTimer = setTimeout(paintClocks, ms < 10000 ? 100 : (ms % 1000 || 1000) + 5);
  }

  function endText() {
    const r=s.room;
    if(r.termination==="timeout") return r.result==="1/2-1/2"?"Draw: time ran out, too few pieces to mate":(r.result==="1-0")===(myColor()==="w")?"You won on time":"You lost on time";
    if(r.result==="1/2-1/2") return r.termination==="stalemate"?"Draw by stalemate":r.termination==="agreement"?"Draw agreed":"Draw";
    const won=(r.result==="1-0")===(myColor()==="w");
    return (won?"You won":"You lost")+(r.termination==="checkmate"?" by checkmate":won?". Your opponent resigned":". You resigned");
  }

  function renderRoom() {
    if(!s.room)return;
    s.game=new ChessClass(s.room.fen);s.selected=null;s.legal=[];
    const r=s.room, ended=r.status==="completed", paired=!!r.player_black;
    s.moves=replay(r.pgn).history({verbose:true});s.last=s.moves.at(-1)??null;s.clock=r.clock??null;
    page?.classList.toggle("is-timed",!!s.clock);
    el("ncWaitingText").textContent=s.clock?"Send your friend this link for a "+(r.time_limit_ms/60000)+" minute game":"Send this link to your friend";
    el("ncLobby").hidden=true;el("ncMatch").hidden=false;page?.classList.add("is-playing");fit();
    el("ncWaiting").hidden=paired;
    el("ncEnd").hidden=!ended||s.reviewed===r.id;
    if(ended)el("ncEndText").textContent=endText();
    el("ncChatInput").disabled=!paired;
    el("ncChatInput").placeholder=paired?"Message":"Chat opens when your friend joins";
    el("ncChatForm").querySelector("button").disabled=!paired;
    el("ncDraw").disabled=ended||!paired||!!r.draw_offer_by;
    el("ncDraw").title=r.draw_offer_by===s.user?"Draw offered":"Offer draw";
    el("ncResign").disabled=ended||!paired;
    el("ncOffer").hidden=ended||!r.draw_offer_by||r.draw_offer_by===s.user;
    renderBoard();renderHistory();renderPlayers();paintClocks();renderMessages();
  }

  const timeOfDay = new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit"});
  const bubbles = new Map();
  function bubble(x) {
    let li = bubbles.get(x.id);
    if (li) return li;
    li = document.createElement("li");
    li.className = (x.sender_id===s.user?"is-mine":"is-theirs")+(x.pending?" is-pending":"");
    const text = document.createElement("p"), when = document.createElement("time");
    text.textContent = x.body; when.textContent = x.pending ? "Sending" : timeOfDay.format(new Date(x.created_at));
    li.append(text, when); bubbles.set(x.id, li);
    return li;
  }
  function renderMessages() {
    const list = el("ncMessages");
    if (!s.messages.length) { list.innerHTML = '<li class="nc-empty">'+(s.room?.player_black?"Say hello.":"Messages show up here.")+'</li>'; return; }
    const wanted = s.messages.map(bubble), keep = new Set(wanted);
    for (const li of [...list.children]) if (!keep.has(li)) li.remove();
    wanted.forEach((li, i) => { if (list.children[i] !== li) list.insertBefore(li, list.children[i] ?? null); });   // only what moved
    list.scrollTop = list.scrollHeight;
  }
  function addMessage(m) {
    if(!m||s.messages.some(x=>x.id===m.id))return;
    s.messages = [...s.messages, m].toSorted((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)).slice(-150);
    renderMessages();
  }
  // The server's list is the truth; messages still on their way stay at the end.
  // A partial list holds only what is newer than the last message we have.
  function takeMessages(list = [], quiet, partial) {
    const known = new Set(s.messages.map(x=>x.id));
    const fresh = list.filter(m=>!known.has(m.id));
    const theirs = fresh.filter(m=>m.sender_id!==s.user).length;
    if (!quiet && theirs && s.tab!=="chat") { s.unread+=theirs; el("ncUnread").textContent=s.unread; el("ncUnread").hidden=false; }
    const sent = s.messages.filter(x=>!x.pending), waiting = s.messages.filter(x=>x.pending);
    const next = [...(partial ? [...sent, ...fresh].toSorted((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)) : list).slice(-150), ...waiting];
    if (next.map(x=>x.id).join() === s.messages.map(x=>x.id).join()) { if (!s.messages.length) renderMessages(); return; }
    s.messages = next; renderMessages();
  }
  function showTab(tab) {
    s.tab=tab;
    el("ncChatPane").hidden=tab!=="chat";el("ncMovesPane").hidden=tab!=="moves";
    el("ncTabChat").setAttribute("aria-selected",String(tab==="chat"));el("ncTabMoves").setAttribute("aria-selected",String(tab==="moves"));
    if(tab==="chat"){s.unread=0;el("ncUnread").hidden=true;el("ncMessages").scrollTop=el("ncMessages").scrollHeight;}
    else el("ncMovesPane").scrollTop=el("ncMovesPane").scrollHeight;
  }
  // Fetches the game and chat: on every ping (new messages only), on waking up, and on a slow timer
  // in case a ping was missed (everything).
  let syncing = false, again = null;
  async function resync(full) {
    if(!s.room||!page||page.hidden)return;
    if(syncing){again = again || full === true;return;}
    syncing=true;
    const id=s.room.id;
    const since = full === true ? undefined : s.messages.findLast(x=>!x.pending&&x.sender_id!==s.user)?.created_at;
    try {
      const state=await call("resume",{room_id:id,since});
      if(s.room?.id===id){
        if(state.room.rematch_room_id){
          const next=await call("resume",{room_id:state.room.rematch_room_id});
          if(s.room?.id===id)await openRoom(next);
        }else{
          if(state.room.version>s.room.version){s.room=state.room;renderRoom();}
          else if(!s.busy&&state.room.version===s.room.version){s.room=state.room;s.clock=state.room.clock??null;paintClocks();}
          takeMessages(state.messages,false,state.partial);
        }
      }
    } catch {}
    finally { syncing=false; if(again!==null){const next=again;again=null;resync(next);} }
  }
  let timer = 0, live = false;
  function poll() {
    clearTimeout(timer);
    // rarely while pings arrive, often when the live connection is down
    timer=setTimeout(()=>{ if(!document.hidden)resync(true); poll(); }, live ? 30000 : 5000);
  }
  function stopSubscriptions() {
    clearTimeout(timer);clearTimeout(clockTimer);timer=0;live=false;
    if(s.channel)s.db.removeChannel(s.channel);
    s.channel=null;
  }
  // The server sends an empty "changed" ping on the room's channel; the details are then asked for.
  function subscribeRoom() {
    stopSubscriptions();if(!s.db||!s.room||document.getElementById("jayeChess")?.hidden)return;
    s.channel=s.db.channel("chess-"+s.room.id).on("broadcast",{event:"changed"},()=>resync()).subscribe(state=>{
      live = state==="SUBSCRIBED"; poll();
      if(live){ resync(true); if(el("ncNote").textContent==="Reconnecting…")note(""); }
      else if(state==="CHANNEL_ERROR"||state==="TIMED_OUT") note("Reconnecting…");
    });
    poll();paintClocks();
  }
  async function openRoom(state, inviteToken) {
    const room=state.room, invite=inviteToken&&room.player_white===s.user?inviteToken:"";
    status("");
    s.room=room;s.orientation=room.player_white===s.user?"white":"black";s.messages=[];s.unread=0;bubbles.clear();
    setAddress(room.id,invite);
    el("ncWaitingLink").value=invite?inviteUrl(room.id,invite):"";
    el("ncPromotion").hidden=true;el("ncUnread").hidden=true;note("");showTab("chat");
    renderRoom();takeMessages(state.messages,true,false);subscribeRoom();
  }
  function leave() {
    stopSubscriptions();s.room=null;s.game=null;s.clock=null;s.messages=[];bubbles.clear();setAddress();note("");
    el("ncMatch").hidden=true;el("ncLobby").hidden=false;viewPanel(false);page?.classList.remove("is-playing","is-typing","is-chat-full","is-timed");
  }

  let starting = false;
  let ready = false;
  async function start() {
    if (starting || ready || !page || page.hidden) return;
    starting = true;
    try {
      const engine = loadChessEngine(), clerk = waitClerk();
      await engine;
      if (!window.supabase?.createClient) { status("Chess data service is unavailable. Refresh and try again.", true); return; }
      const params = new URLSearchParams(location.search);
      let roomId = params.get("chess"), inviteToken = params.get("invite");
      // An invited friend needs no account, so a sign-in service that will not load is no reason to stop them.
      if (!(await clerk) && !roomId) { status("Sign-in could not be checked. Refresh the page.", true); return; }
      if (page.hidden) return;
      s.signedIn = !!(window.Clerk?.user && await jwt());
      s.user = s.signedIn ? window.Clerk.user.id : null;
      el("ncCreate").hidden=!s.signedIn;el("ncTimes").hidden=!s.signedIn;el("ncSignIn").hidden=s.signedIn;
      (window.requestIdleCallback ?? setTimeout)(() => ["w","b"].forEach(c => [..."kqrbnp"].forEach(t => { new Image().src = pieceSrc(c, t); })));
      s.db = window.supabase.createClient(URL_BASE, API_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      ready = true;
      status(s.signedIn ? "" : "Joining with an invite link needs no sign-in.");
      // an invite opened before signing in was set aside for this moment
      try {
        const saved = sessionStorage.getItem(PENDING_INVITE);
        if (s.signedIn) sessionStorage.removeItem(PENDING_INVITE);
        if (!roomId && saved) { const u = new URL(saved); roomId = u.searchParams.get("chess"); inviteToken = u.searchParams.get("invite"); }
      } catch {}

      if (roomId) {
        status("Opening the game…");
        try {
          await openRoom(await call("resume", { room_id: roomId }), inviteToken);
        } catch (resumeError) {
          if (!inviteToken) { status(resumeError.message || "This private room could not be restored.", true); return; }
          try { await openRoom(await call("join", { room_id: roomId, invite_token: inviteToken })); }
          catch (joinError) { status(joinError.message || "This invitation could not be used.", true); }
        }
      }
    } catch (error) {
      status(error.message || "Chess could not start.", true);
    } finally {
      starting = false;
    }
  }

  // While a game is open the page is exactly as tall as what is visible, so the keyboard never covers the chat.
  const viewport = window.visualViewport;
  let tall = 0, wide = 0;
  function fit() {
    if (!page?.classList.contains("is-playing") || !viewport || viewport.scale > 1.01) return;
    if (viewport.width !== wide) { wide = viewport.width; tall = 0; }
    tall = Math.max(tall, viewport.height);
    // Judged by the height actually lost, not by focus alone: closing the keyboard can leave the box focused.
    page.classList.toggle("is-typing", document.activeElement === el("ncChatInput") && viewport.height < tall - 140);
    page.style.setProperty("--nc-vh", Math.round(viewport.height) + "px");
    page.style.setProperty("--nc-top", Math.round(viewport.offsetTop) + "px");
    el("ncMessages").scrollTop = el("ncMessages").scrollHeight;
  }
  viewport?.addEventListener("resize", fit);
  viewport?.addEventListener("scroll", fit);
  el("ncChatInput").addEventListener("blur", () => page?.classList.remove("is-typing"));

  el("ncSignIn").addEventListener("click",()=>{ try { if (new URLSearchParams(location.search).has("chess")) sessionStorage.setItem(PENDING_INVITE, location.href); } catch {} });
  const MINUTES = "navone-chess-minutes";
  let chosen = "10";
  try { chosen = localStorage.getItem(MINUTES) ?? chosen; } catch {}
  (root.querySelector('input[name="nc-minutes"][value="' + Number(chosen) + '"]') ?? root.querySelector('input[name="nc-minutes"][value="10"]')).checked = true;
  el("ncTimes").addEventListener("change",event=>{ try { localStorage.setItem(MINUTES, event.target.value); } catch {} });
  el("ncCreate").addEventListener("click",async()=>{
    el("ncCreate").disabled=true;status("Setting up the board…");
    try{const result=await call("create",{minutes:Number(root.querySelector('input[name="nc-minutes"]:checked').value)});status("");await openRoom(result,result.invite_token);}
    catch(e){status(e.message,true);}finally{el("ncCreate").disabled=false;}
  });
  el("ncJoin").addEventListener("click",async()=>{
    let u;try{u=new URL(el("ncInvite").value.trim());}catch{status("Paste a valid invite link.",true);return;}
    if(u.origin!==location.origin){status("That invite is not for this NavOne site.",true);return;}
    const id=u.searchParams.get("chess"),secret=u.searchParams.get("invite");
    if(!id||!secret){status("That invite link is incomplete.",true);return;}
    el("ncJoin").disabled=true;
    try{const result=await call("join",{room_id:id,invite_token:secret});status("");el("ncInvite").value="";await openRoom(result);}
    catch(e){status(e.message,true);}finally{el("ncJoin").disabled=false;}
  });
  el("ncWaitingCopy").addEventListener("click",async()=>{if(await copy(el("ncWaitingLink").value))note("Link copied.");});
  el("ncShare").addEventListener("click",async()=>{
    const url=el("ncWaitingLink").value;
    if(navigator.share){try{await navigator.share({title:"Chess on NavOne",url});}catch{}return;}
    if(await copy(url))note("Link copied.");
  });
  el("ncLeave").addEventListener("click",leave);
  el("ncView").addEventListener("click",()=>viewPanel(el("ncViewPanel").hidden));
  el("ncShowHeader").addEventListener("change",event=>setView("header",event.target.checked));
  el("ncShowNames").addEventListener("change",event=>setView("names",event.target.checked));
  el("ncBoardSize").addEventListener("input",event=>setView("size",Number(event.target.value)));
  el("ncFullChat").addEventListener("click",()=>fullChat(true));
  el("ncShowBoard").addEventListener("click",()=>fullChat(false));
  el("ncMatch").addEventListener("pointerdown",event=>{ if(!el("ncViewPanel").hidden&&!event.target.closest("#ncViewPanel, #ncView"))viewPanel(false); });
  el("ncFlip").addEventListener("click",()=>{s.orientation=s.orientation==="white"?"black":"white";renderRoom();});
  el("ncTabChat").addEventListener("click",()=>showTab("chat"));
  el("ncTabMoves").addEventListener("click",()=>showTab("moves"));
  el("ncReview").addEventListener("click",()=>{s.reviewed=s.room.id;el("ncEnd").hidden=true;note(endText());});
  async function act(action) {
    try{const r=await call(action,{room_id:s.room.id,expected_version:s.room.version});s.room=r.room;renderRoom();}
    catch(e){status(e.message,true);resync(true);}
  }
  el("ncDraw").addEventListener("click",async()=>{await act("offer_draw");if(s.room?.draw_offer_by===s.user)note("Draw offered.");});
  el("ncAccept").addEventListener("click",()=>act("accept_draw"));
  let armed = 0;
  const disarm = () => { clearTimeout(armed); armed = 0; el("ncResign").classList.remove("is-armed"); };
  el("ncResign").addEventListener("click",()=>{
    if(!armed){ el("ncResign").classList.add("is-armed"); note("Tap the flag again to resign."); armed=setTimeout(disarm,4000); return; }
    disarm();note("");act("resign");
  });
  el("ncRematch").addEventListener("click",async()=>{el("ncRematch").disabled=true;try{await openRoom(await call("rematch",{room_id:s.room.id}));}catch(e){status(e.message,true);}finally{el("ncRematch").disabled=false;}});

  // The piece moves at once; the server's answer confirms it or puts it back.
  async function sendMove(from,to,promotion) {
    const room=s.room, local=replay(room.pgn);
    try{s.last=local.move(promotion?{from,to,promotion}:{from,to});s.game=local;}catch{}
    s.busy=true;s.selected=null;s.legal=[];renderBoard();
    if(s.clock){s.clock={w:left("w"),b:left("b"),running:local.turn(),at:performance.now()};paintClocks();}
    try{const r=await call("move",{room_id:room.id,from:from,to:to,promotion:promotion,expected_version:room.version});if(s.room?.id===room.id){s.room=r.room;renderRoom();}}
    catch(e){status(e.message,true);renderRoom();resync(true);}
    finally{s.busy=false;}
  }
  function chooseSquare(square) {
    if(!s.game||s.busy||s.room?.status!=="active")return;
    const color=myColor();
    if(s.game.turn()!==color)return;
    const p=s.game.get(square),valid=s.legal.find(m=>m.to===square);
    if(s.selected&&valid){
      const from=s.selected;
      if(valid.promotion){
        el("ncPromotionChoices").innerHTML=["q","r","b","n"].map(t=>'<button type="button" data-promotion="'+t+'" aria-label="Promote to '+names[t]+'"><img src="'+pieceSrc(color,t)+'" alt=""></button>').join("");
        el("ncPromotion").hidden=false;el("ncPromotionChoices").dataset.from=from;el("ncPromotionChoices").dataset.to=square;
        s.selected=null;s.legal=[];renderBoard();
      }else sendMove(from,square);
      return;
    }
    if(p&&p.color===color&&s.selected!==square){s.selected=square;s.legal=s.game.moves({square:square,verbose:true});}
    else{s.selected=null;s.legal=[];}
    renderBoard();
  }
  el("ncPromotionChoices").addEventListener("click",event=>{
    const b=event.target.closest("[data-promotion]");if(!b)return;
    const from=el("ncPromotionChoices").dataset.from,to=el("ncPromotionChoices").dataset.to;
    el("ncPromotion").hidden=true;sendMove(from,to,b.dataset.promotion);
  });
  el("ncBoard").addEventListener("click",event=>{const square=event.target.closest("[data-square]")?.dataset.square;if(square)chooseSquare(square);});

  // tapping Send must not take focus from the box, or the phone keyboard closes after every message
  el("ncChatForm").querySelector("button").addEventListener("pointerdown",event=>event.preventDefault());
  el("ncChatForm").addEventListener("submit",async event=>{
    event.preventDefault();const input=el("ncChatInput"),body=input.value.trim();
    if(!body||!s.room||!s.room.player_black)return;
    const roomId=s.room.id, draft={id:"draft-"+Math.random(),sender_id:s.user,body,created_at:new Date().toISOString(),pending:true};
    input.value="";addMessage(draft);
    const drop=()=>{s.messages=s.messages.filter(x=>x!==draft);};
    try {
      const {message}=await call("chat",{room_id:roomId,body});
      drop();if(s.room?.id===roomId){addMessage(message);renderMessages();}
    } catch {
      drop();renderMessages();
      if(!input.value)input.value=body;
      note("Message not sent. Check your connection and try again.");
    }
  });
  const visibility = new MutationObserver(() => {
    const visible = page && !page.hidden;
    if (visible && !ready) start();
    else if (visible && s.room && !s.channel) { fit(); subscribeRoom(); }
    if (!visible && s.channel) stopSubscriptions();
  });
  if (page) {
    visibility.observe(page, { attributes: true, attributeFilter: ["hidden"] });
    if (!page.hidden) start();
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && page && !page.hidden) {
      if (!ready) start();
      else if (s.room) { if (!s.channel) subscribeRoom(); else { paintClocks(); resync(true); } }
    }
  });
})();
