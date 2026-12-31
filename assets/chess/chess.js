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
  const names = { k:"king", q:"queen", r:"rook", b:"bishop", n:"knight", p:"pawn" };
  const s = { db:null, user:null, room:null, game:null, channel:null, chat:null, selected:null, legal:[], orientation:"white", messages:[] };
  root.innerHTML =
    '<section class="nc-lobby" id="ncLobby"><div class="nc-intro"><span class="nc-kicker">NAVONE / TWO PLAYERS</span><h2>A game between two people.</h2><p>Private rooms, shared moves, and a quiet place to talk while you play.</p></div>' +
    '<div class="nc-lobby-actions"><button class="nc-primary" id="ncCreate" type="button">Create private match <span>↗</span></button><div class="nc-join"><label for="ncInvite">Have an invitation?</label><input id="ncInvite" type="url" placeholder="Paste a private invitation link"><button id="ncJoin" type="button">Join room</button></div></div>' +
    '<p class="nc-status" id="ncStatus" role="status">Checking sign-in…</p><div class="nc-invite" id="ncInviteResult" hidden><span>PRIVATE INVITATION</span><input id="ncInviteLink" readonly aria-label="Invitation link"><button id="ncCopyInvite" type="button">Copy link</button></div></section>' +
    '<section class="nc-match" id="ncMatch" hidden><header class="nc-match-head"><div><span class="nc-kicker">PRIVATE MATCH</span><p id="ncMatchStatus">Waiting for the second player</p></div><button type="button" class="nc-text-button" id="ncLeave">Leave room</button></header>' +
    '<div class="nc-layout"><section class="nc-play"><div class="nc-playerline" id="ncTopPlayer"><span class="nc-player-dot"></span><span class="nc-player-name">Opponent</span></div><div class="nc-board-frame"><div class="nc-board" id="ncBoard" role="grid" aria-label="Chess board"></div></div><div class="nc-playerline nc-bottom-player" id="ncBottomPlayer"><span class="nc-player-dot"></span><span class="nc-player-name">You</span></div>' +
    '<div class="nc-controls"><button type="button" id="ncFlip">Flip board</button><button type="button" id="ncDraw">Offer draw</button><button type="button" id="ncResign">Resign</button></div><div class="nc-end" id="ncEnd" hidden><p id="ncEndText"></p><button type="button" id="ncRematch">Play rematch</button></div>' +
    '<div class="nc-history"><div class="nc-subhead"><span>Moves</span><span id="ncMoveCount">0</span></div><ol id="ncMoves"></ol></div><div class="nc-captured"><span>Captured</span><div id="ncCaptured"></div></div></section>' +
    '<aside class="nc-chat"><div class="nc-chat-head"><div><span class="nc-kicker">ROOM CHAT</span><h3>Messages</h3></div><span class="nc-connection" id="ncConnection">Connecting</span></div><ol class="nc-messages" id="ncMessages" aria-live="polite"></ol><form class="nc-compose" id="ncChatForm"><label class="nc-sr" for="ncChatInput">Write a message</label><input id="ncChatInput" maxlength="1000" placeholder="Write a message…" autocomplete="off" required><button type="submit">Send</button></form></aside></div>' +
    '<div class="nc-waiting" id="ncWaiting" hidden><p>Waiting for your opponent to join.</p><span>Share the private invitation link with one person.</span><div class="nc-waiting-link"><input id="ncWaitingLink" readonly aria-label="Private invitation link"><button type="button" id="ncWaitingCopy">Copy</button></div></div></section>' +
    '<div class="nc-promotion" id="ncPromotion" hidden role="dialog" aria-label="Choose promotion piece"><span>Promote pawn to</span><div id="ncPromotionChoices"></div></div>';

  const el = id => root.querySelector("#" + id);
  const status = (message, error) => { el("ncStatus").textContent = message; el("ncStatus").classList.toggle("is-error", !!error); };
  const jwt = async () => { try { return await window.Clerk?.session?.getToken() || null; } catch { return null; } };
  const waitClerk = async () => { for (let i=0;i<80;i++) { if (window.Clerk?.loaded === true) return true; await new Promise(r=>setTimeout(r,250)); } return false; };
  const call = async (action, payload) => {
    const access = await jwt(); if (!access) throw new Error("Your sign-in session has expired. Sign in again.");
    const response = await fetch(URL_BASE + "/functions/v1/chess", { method:"POST", headers:{ "Content-Type":"application/json", "Authorization":"Bearer "+access, "apikey":API_KEY }, body:JSON.stringify(Object.assign({action:action},payload||{})) });
    const data = await response.json().catch(()=>({})); if (!response.ok) throw new Error(data.error || "The chess request could not be completed."); return data;
  };
  const pieceSrc = (color,type) => "/assets/chess/sahne/" + color + type + ".svg";
  const pieceName = (color,type) => (color==="w"?"White ":"Black ") + names[type];
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const copy = async value => { try { await navigator.clipboard.writeText(value); return true; } catch { const input=document.createElement("textarea"); input.value=value; root.append(input); input.select(); const ok=document.execCommand("copy"); input.remove(); return ok; } };
  const inviteUrl = (id,secret) => { const u=new URL(location.href); u.searchParams.set("chess",id); u.searchParams.set("invite",secret); return u.href; };
  const connection = (label,bad) => { el("ncConnection").textContent=label; el("ncConnection").classList.toggle("is-error",!!bad); };

  function renderBoard() {
    if (!s.game || !el("ncBoard")) return;
    const squares = [];
    const ranks = s.orientation==="white" ? [8,7,6,5,4,3,2,1] : [1,2,3,4,5,6,7,8];
    const files = s.orientation==="white" ? "abcdefgh" : "hgfedcba";
    const history = new ChessClass();
    try { if (s.room?.pgn) history.loadPgn(s.room.pgn); } catch {}
    const last = history.history({verbose:true}).slice(-1)[0];
    const check = s.game.isCheck();
    let kingSquare = null;
    if (check) for (const rank of ranks) for (const file of files) { const sq=file+rank,p=s.game.get(sq); if(p&&p.type==="k"&&p.color===s.game.turn()) kingSquare=sq; }
    for (let ri=0;ri<8;ri++) for (let fi=0;fi<8;fi++) {
      const file=files[fi],rank=ranks[ri],sq=file+rank,p=s.game.get(sq);
      const light=(file.charCodeAt(0)-97+rank)%2===0;
      const move=s.legal.find(m=>m.to===sq);
      let cls="nc-square "+(light?"is-light":"is-dark");
      if(s.selected===sq)cls+=" is-selected";
      if(move)cls+=move.captured?" is-capture":" is-legal";
      if(last&&(last.from===sq||last.to===sq))cls+=" is-last";
      if(kingSquare===sq)cls+=" is-check";
      const img=p?'<img class="nc-piece'+(p.type==="p"?' is-pawn':'')+'" src="'+pieceSrc(p.color,p.type)+'" alt="'+pieceName(p.color,p.type)+'" draggable="false">':"";
      const rankLabel=fi===0?'<span class="nc-rank">'+rank+'</span>':"";
      const fileLabel=ri===7?'<span class="nc-file">'+file+'</span>':"";
      squares.push('<button type="button" class="'+cls+'" data-square="'+sq+'" role="gridcell" aria-label="'+sq+(p?", "+pieceName(p.color,p.type):"")+'" '+(!s.room||s.room.status!=="active"?"disabled":"")+'>'+img+rankLabel+fileLabel+'</button>');
    }
    el("ncBoard").innerHTML=squares.join("");
  }

  function renderHistory() {
    const history=new ChessClass();
    try { if(s.room.pgn) history.loadPgn(s.room.pgn); } catch {}
    const moves=history.history(),pairs=[];
    for(let i=0;i<moves.length;i+=2) pairs.push('<li><span>'+(Math.floor(i/2)+1)+'.</span><b>'+escapeHtml(moves[i])+'</b><b>'+escapeHtml(moves[i+1]||"…")+'</b></li>');
    el("ncMoveCount").textContent=String(moves.length);
    el("ncMoves").innerHTML=pairs.join("")||'<li class="nc-no-moves">The first move is yours.</li>';
    const captured={w:[],b:[]};
    history.history({verbose:true}).forEach(m=>{if(m.captured)captured[m.color==="w"?"b":"w"].push(m.captured);});
    el("ncCaptured").innerHTML=["w","b"].map(c=>'<span class="nc-capture-side">'+captured[c].map(t=>'<img src="'+pieceSrc(c,t)+'" alt="'+pieceName(c,t)+'">').join("")+'</span>').join("");
  }

  function renderRoom() {
    if(!s.room)return;
    s.game=new ChessClass(s.room.fen);s.selected=null;s.legal=[];
    const r=s.room,me=r.player_white===s.user?"w":"b",turn=s.game.turn()===me,ended=r.status==="completed";
    el("ncLobby").hidden=true;el("ncMatch").hidden=false;el("ncWaiting").hidden=!!r.player_black;
    el("ncMatchStatus").textContent=ended?(r.result==="1/2-1/2"?"Draw":"Match complete"):r.player_black?(turn?"Your move":"Opponent’s move"):"Waiting for the second player";
    const top=s.orientation==="white"?r.player_black:r.player_white,bottom=s.orientation==="white"?r.player_white:r.player_black;
    el("ncTopPlayer").querySelector(".nc-player-name").textContent=top===s.user?"You · White":top?"Opponent · "+(top===r.player_white?"White":"Black"):"Waiting for player";
    el("ncBottomPlayer").querySelector(".nc-player-name").textContent=bottom===s.user?"You · "+(me==="w"?"White":"Black"):bottom?"Opponent":"Waiting for player";
    el("ncDraw").textContent=r.draw_offer_by&&r.draw_offer_by!==s.user?"Accept draw":r.draw_offer_by===s.user?"Draw offered":"Offer draw";
    el("ncChatInput").disabled=!r.player_black;
    el("ncChatInput").placeholder=r.player_black?"Write a message…":"Chat opens when both players join";
    el("ncChatForm").querySelector("button").disabled=!r.player_black;
    el("ncDraw").disabled=ended||!r.player_black||r.draw_offer_by===s.user;
    el("ncResign").disabled=ended||!r.player_black;
    el("ncEnd").hidden=!ended;
    if(ended)el("ncEndText").textContent=r.termination==="checkmate"?(r.result==="1-0"?"White wins by checkmate":"Black wins by checkmate"):r.termination==="resignation"?"A player resigned":r.termination==="stalemate"?"Draw by stalemate":"The game is drawn";
    renderBoard();renderHistory();
  }

  function addMessage(m) {
    if(!m||s.messages.some(x=>x.id===m.id))return;
    s.messages.push(m);s.messages.sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
    if(s.messages.length>150)s.messages=s.messages.slice(-150);
    el("ncMessages").innerHTML=s.messages.map(x=>'<li class="'+(x.sender_id===s.user?"is-mine":"is-theirs")+'"><span>'+(x.sender_id===s.user?"You":"Opponent")+'</span><p>'+escapeHtml(x.body)+'</p><time>'+new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit"}).format(new Date(x.created_at))+'</time></li>').join("");
    el("ncMessages").scrollTop=el("ncMessages").scrollHeight;
  }
  async function loadMessages() {
    if(!s.db||!s.room)return;
    const {data,error}=await s.db.from("chess_messages").select("id,room_id,sender_id,body,created_at").eq("room_id",s.room.id).order("created_at",{ascending:false}).limit(150);
    if(error){connection("Chat unavailable",true);return;}
    (data||[]).reverse().forEach(addMessage);
  }
  function stopSubscriptions() {
    if(s.channel)s.db.removeChannel(s.channel);
    if(s.chat)s.db.removeChannel(s.chat);
    s.channel=null;s.chat=null;
  }
  function subscribeRoom() {
    stopSubscriptions();if(!s.db||!s.room||document.getElementById("jayeChess")?.hidden)return;
    const id=s.room.id;
    s.channel=s.db.channel("chess-room-"+id).on("postgres_changes",{event:"UPDATE",schema:"public",table:"chess_rooms",filter:"id=eq."+id},async payload=>{
      if(payload.new&&payload.new.version>(s.room?.version??-1)){s.room=payload.new;renderRoom();if(payload.new.rematch_room_id&&payload.new.rematch_room_id!==s.room?.id){const {data}=await s.db.from("chess_rooms").select("*").eq("id",payload.new.rematch_room_id).maybeSingle();if(data)openRoom(data);}}
    }).subscribe(st=>{if(st==="SUBSCRIBED")connection("Live");else if(["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(st))connection("Reconnecting…",true);});
    s.chat=s.db.channel("chess-chat-"+id).on("postgres_changes",{event:"INSERT",schema:"public",table:"chess_messages",filter:"room_id=eq."+id},payload=>addMessage(payload.new)).subscribe(st=>{if(st==="SUBSCRIBED")connection("Live");else if(["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(st))connection("Reconnecting…",true);});
  }
  async function openRoom(room, inviteToken) {
    s.room=room;s.orientation=room.player_white===s.user?"white":"black";s.messages=[];
    const roomUrl=new URL(location.href);roomUrl.searchParams.set("chess",room.id);
    if(inviteToken&&room.player_white===s.user)roomUrl.searchParams.set("invite",inviteToken);else roomUrl.searchParams.delete("invite");
    history.replaceState(history.state,"",roomUrl.pathname+roomUrl.search+roomUrl.hash);
    const link=inviteToken&&room.player_white===s.user?inviteUrl(room.id,inviteToken):"";
    el("ncInviteResult").hidden=!link;
    if(link){el("ncInviteLink").value=link;el("ncWaitingLink").value=link;}
    renderRoom();subscribeRoom();await loadMessages();
  }
  let starting = false;
  let ready = false;
  async function start() {
    if (starting || ready || !page || page.hidden) return;
    starting = true;
    try {
      await loadChessEngine();
      if (!window.supabase?.createClient) { status("Chess data service is unavailable. Refresh and try again.", true); return; }
      if (!(await waitClerk())) { status("Sign-in could not be checked. Refresh the page.", true); return; }
      if (page.hidden) return;
      s.user = window.Clerk?.user?.id || null;
      if (!s.user || !(await jwt())) { status("Sign in to create or join a private match."); return; }
      s.db = window.supabase.createClient(URL_BASE, API_KEY, {
        accessToken: jwt,
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
      ready = true;
      status("Ready for a private match.");

      const params = new URLSearchParams(location.search);
      const roomId = params.get("chess");
      const inviteToken = params.get("invite");
      if (roomId) {
        try {
          const resumed = await call("resume", { room_id: roomId });
          await openRoom(resumed.room, inviteToken);
          status("Private match restored.");
        } catch (resumeError) {
          if (!inviteToken) {
            status(resumeError.message || "This private room could not be restored.", true);
            return;
          }
          try {
            const joined = await call("join", { room_id: roomId, invite_token: inviteToken });
            await openRoom(joined.room);
            status("You joined the private match.");
          } catch (joinError) {
            status(joinError.message || "This invitation could not be used.", true);
          }
        }
      }
    } catch (error) {
      status(error.message || "Chess could not start.", true);
    } finally {
      starting = false;
    }
  }

  el("ncCreate").addEventListener("click",async()=>{
    el("ncCreate").disabled=true;
    try{const result=await call("create");const link=inviteUrl(result.room.id,result.invite_token);result.room.invite_url=link;await openRoom(result.room,result.invite_token);status("Private room created. Send the invitation to one person.");}
    catch(e){status(e.message,true);}finally{el("ncCreate").disabled=false;}
  });
  el("ncJoin").addEventListener("click",async()=>{
    let u;try{u=new URL(el("ncInvite").value.trim());}catch{status("Paste a valid private invitation link.",true);return;}
    if(u.origin!==location.origin){status("That invitation is not for this NavOne site.",true);return;}
    const id=u.searchParams.get("chess"),secret=u.searchParams.get("invite");
    if(!id||!secret){status("The invitation link is incomplete.",true);return;}
    el("ncJoin").disabled=true;
    try{const result=await call("join",{room_id:id,invite_token:secret});const clean=new URL(location.href);clean.searchParams.delete("chess");clean.searchParams.delete("invite");history.replaceState(history.state,"",clean.pathname+clean.search+clean.hash);await openRoom(result.room);status("You joined the private match.");}
    catch(e){status(e.message,true);}finally{el("ncJoin").disabled=false;}
  });
  el("ncCopyInvite").addEventListener("click",async()=>{if(await copy(el("ncInviteLink").value))status("Invitation link copied.");});
  el("ncWaitingCopy").addEventListener("click",async()=>{if(await copy(el("ncWaitingLink").value))status("Invitation link copied.");});
  el("ncLeave").addEventListener("click",()=>{stopSubscriptions();s.room=null;s.game=null;s.messages=[];const clean=new URL(location.href);clean.searchParams.delete("chess");clean.searchParams.delete("invite");history.replaceState(history.state,"",clean.pathname+clean.search+clean.hash);el("ncMatch").hidden=true;el("ncLobby").hidden=false;el("ncInviteResult").hidden=true;status("You left the room.");});
  el("ncFlip").addEventListener("click",()=>{s.orientation=s.orientation==="white"?"black":"white";renderRoom();});
  el("ncDraw").addEventListener("click",async()=>{try{const action=s.room.draw_offer_by&&s.room.draw_offer_by!==s.user?"accept_draw":"offer_draw";const r=await call(action,{room_id:s.room.id,expected_version:s.room.version});s.room=r.room;renderRoom();}catch(e){status(e.message,true);}});
  el("ncResign").addEventListener("click",async()=>{if(!confirm("Resign this match?"))return;try{const r=await call("resign",{room_id:s.room.id,expected_version:s.room.version});s.room=r.room;renderRoom();}catch(e){status(e.message,true);}});
  el("ncRematch").addEventListener("click",async()=>{el("ncRematch").disabled=true;try{const r=await call("rematch",{room_id:s.room.id});await openRoom(r.room);}catch(e){status(e.message,true);}finally{el("ncRematch").disabled=false;}});
  async function sendMove(from,to,promotion) {
    try{const r=await call("move",{room_id:s.room.id,from:from,to:to,promotion:promotion,expected_version:s.room.version});s.room=r.room;renderRoom();}
    catch(e){status(e.message,true);renderRoom();}
  }
  function chooseSquare(square) {
    if(!s.game||s.room?.status!=="active")return;
    const color=s.room.player_white===s.user?"w":"b";
    if(s.game.turn()!==color)return;
    const p=s.game.get(square),valid=s.legal.find(m=>m.to===square);
    if(s.selected&&valid){
      const from=s.selected;
      if(valid.promotion){
        el("ncPromotionChoices").innerHTML=["q","r","b","n"].map(t=>'<button type="button" data-promotion="'+t+'" aria-label="Promote to '+names[t]+'"><img src="'+pieceSrc(color,t)+'" alt=""></button>').join("");
        el("ncPromotion").hidden=false;el("ncPromotionChoices").dataset.from=from;el("ncPromotionChoices").dataset.to=square;
      }else sendMove(from,square);
      s.selected=null;s.legal=[];renderBoard();return;
    }
    if(p&&p.color===color){s.selected=square;s.legal=s.game.moves({square:square,verbose:true});}
    else{s.selected=null;s.legal=[];}
    renderBoard();
  }
  el("ncPromotionChoices").addEventListener("click",event=>{
    const b=event.target.closest("[data-promotion]");if(!b)return;
    const from=el("ncPromotionChoices").dataset.from,to=el("ncPromotionChoices").dataset.to;
    el("ncPromotion").hidden=true;sendMove(from,to,b.dataset.promotion);
  });
  el("ncBoard").addEventListener("click",event=>{const square=event.target.closest("[data-square]")?.dataset.square;if(square)chooseSquare(square);});
  el("ncChatForm").addEventListener("submit",async event=>{
    event.preventDefault();const input=el("ncChatInput"),body=input.value.trim();
    if(!body||!s.room||!s.room.player_black)return;
    input.disabled=true;
    try {
      const {error}=await s.db.from("chess_messages").insert({room_id:s.room.id,sender_id:s.user,body});
      if(error)throw error;
      input.value="";input.focus();
    } catch {
      status("Message could not be sent. Check your connection and try again.",true);
    } finally { input.disabled=false; }
  });
  const visibility = new MutationObserver(() => {
    const visible = page && !page.hidden;
    if (visible && !ready) start();
    else if (visible && s.room && !s.channel) { subscribeRoom(); loadMessages(); }
    if (!visible && s.channel) stopSubscriptions();
  });
  if (page) {
    visibility.observe(page, { attributes: true, attributeFilter: ["hidden"] });
    if (!page.hidden) start();
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && page && !page.hidden) {
      if (!ready) start();
      else if (s.room && !s.channel) { subscribeRoom(); loadMessages(); }
    }
  });
})();
