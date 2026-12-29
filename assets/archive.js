
// Privacy-safe, in-memory browser diagnostics. Nothing is sent to a server.
const clientFaults=[];
Object.defineProperty(window,'COWCOS_DIAGNOSTICS',{value:clientFaults,configurable:false});
const recordClientFault=(type,source,line,column)=>{
 const item={type,source:String(source||'').split('?')[0].slice(-120),line:Number(line)||0,column:Number(column)||0,at:new Date().toISOString()};
 clientFaults.push(item);
 if(clientFaults.length>20)clientFaults.shift();
 console.error('[Cowcos client fault]',item);
};
window.addEventListener('error',event=>recordClientFault('error',event.filename,event.lineno,event.colno));
window.addEventListener('unhandledrejection',()=>recordClientFault('unhandledrejection','promise',0,0));

const SUPABASE_URL='https://vobfgcrkmsjbqkzhfdsu.supabase.co';
const SUPABASE_KEY='sb_publishable_QZknOPRolkaz-az8Qo62EA_EQF7ufjj';
// If neither CDN delivered the data library, the page still opens (menu, profile, wordmark) and the archive shows as unavailable.
const offlineClient=()=>{const fail=()=>Promise.resolve({data:null,error:new Error('The data library could not be loaded.'),count:null});const chain=new Proxy(function(){},{get:(t,k)=>k==='then'?(ok,no)=>fail().then(ok,no):()=>chain,apply:()=>chain});return {from:()=>chain,rpc:()=>chain,storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:''}}),upload:fail,remove:fail})}}};
// A read that gets no answer gives up after 15 s, so the page retries instead of waiting for ever. Saves and uploads are not cut off.
const timedFetch=(input,init={})=>fetch(input,/^(GET|HEAD)$/i.test(init.method||'GET')&&!init.signal&&AbortSignal.timeout?{...init,signal:AbortSignal.timeout(15000)}:init);
const client=!window.supabase?offlineClient():window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{global:{fetch:timedFetch},accessToken:async()=>{try{return await window.Clerk?.session?.getToken()??null}catch(error){console.warn('Could not read the sign-in token:',error);return null}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
let entries=[],filter='images',owner=false,currentUser=null;

const $=id=>document.getElementById(id);
function riseLetters(spans,wait){
 spans.forEach((span,i)=>span.animate([{transform:'translateY(105%)',opacity:0},{transform:'translateY(0)',opacity:1}],{duration:560,delay:wait+i*55,easing:'cubic-bezier(.18,.9,.25,1.15)',fill:'backwards'}));
}
const headerMoves=()=>!matchMedia('(prefers-reduced-motion:reduce)').matches&&Boolean(document.body.animate);
function headerSheen(){
 // a soft band of light crosses the black once; it moves by transform only, so nothing is repainted
 const band=document.querySelector('.top-sheen i');
 if(headerMoves()&&band)band.animate([{transform:'translateX(-130%) skewX(-20deg)'},{transform:'translateX(240%) skewX(-20deg)'}],{duration:1150,easing:'cubic-bezier(.4,.1,.3,1)'});
}
// One pass of light: the mark turns over like a page, the thick line redraws and a sheen crosses the black.
function headerLight(){
 if(!headerMoves())return;
 const top=document.querySelector('.top');
 top.querySelector('.brand-mark').animate([{transform:'perspective(220px) rotateY(0deg)'},{transform:'perspective(220px) rotateY(360deg)'}],{duration:850,easing:'cubic-bezier(.6,0,.2,1)'});
 headerSheen();
 // While music plays the line is showing the track, so it is left alone.
 if(!top.classList.contains('now-playing'))top.querySelector('.top-rule').animate([{transform:'scaleX(1)',transformOrigin:'100% 50%',easing:'cubic-bezier(.7,0,.3,1)'},{offset:.45,transform:'scaleX(0)',transformOrigin:'100% 50%'},{offset:.451,transform:'scaleX(0)',transformOrigin:'0% 50%',easing:'cubic-bezier(.3,0,.2,1)'},{transform:'scaleX(1)',transformOrigin:'0% 50%'}],{duration:1000});
}
// First arrival: the name (a white wordmark picture) rises with the rest of the header, then light crosses it.
(()=>{
 const top=document.querySelector('.top'),title=$('brandTitle');
 if(!headerMoves()){top.classList.remove('is-entering');return}
 // While the first entrance covers the screen the header waits; it plays as the black opens.
 const go=()=>{riseLetters([...title.children],380);setTimeout(()=>{top.classList.remove('is-entering');headerSheen()},2000)};
 document.documentElement.classList.contains('entrance-on')?addEventListener('navone:entered',go,{once:true}):go();
})();
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// A missing or unreadable date shows nothing instead of breaking the whole list.
const date=t=>{const d=new Date(t||NaN);return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('en',{day:'numeric',month:'short',year:'numeric'}).format(d)};
// A Spotify cover is a full address; everything else is a file in the archive's storage.
const remoteCover=path=>/^https:\/\//.test(path||'');
function imageUrl(path){return !path?'':remoteCover(path)?path:client.storage.from('archive-media').getPublicUrl(path).data.publicUrl}
// On the live site the cards ask Vercel for a lighter copy of an uploaded photo, sized for a card (allowed in vercel.json);
// the viewer still opens the original. If that copy cannot be had, the card loads the original instead.
const PHOTO_STORE='https://vobfgcrkmsjbqkzhfdsu.supabase.co/storage/v1/object/public/archive-media/';
function cardSource(path,width,host=location.hostname){
 const full=imageUrl(path);
 const light=host.endsWith('.vercel.app')&&full.startsWith(PHOTO_STORE)?'/_vercel/image?url='+encodeURIComponent(full)+'&w='+width+'&q=85':full;
 return 'src="'+safe(light)+'"'+(light===full?'':' data-full="'+safe(full)+'"');
}
document.addEventListener('error',event=>{const img=event.target;if(img.tagName==='IMG'&&img.dataset.full){const full=img.dataset.full;delete img.dataset.full;img.src=full}},true);
function audioUrl(path){return path?client.storage.from('archive-media').getPublicUrl(path).data.publicUrl:''}
// A music entry can be a Spotify link instead of an uploaded file: audio_path then holds "spotify:<type>:<id>".
const spotifyRef=path=>{const m=/^spotify:(track|album|playlist):([A-Za-z0-9]{22})$/.exec(path||'');return m?{type:m[1],id:m[2],url:'https://open.spotify.com/'+m[1]+'/'+m[2]}:null};
// Reads a link as Spotify shares it (also with words around it); returns '' for anything else.
const parseSpotify=text=>{const m=/(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?|spotify:)(track|album|playlist)[\/:]([A-Za-z0-9]{22})(?![A-Za-z0-9])/i.exec(String(text||''));return m?'spotify:'+m[1].toLowerCase()+':'+m[2]:''};
// Title and cover as Spotify publishes them for a link.
const spotifyInfo=async path=>(await fetch('https://open.spotify.com/oembed?url='+encodeURIComponent(spotifyRef(path).url),{signal:AbortSignal.timeout(5000)})).json();
const spotifyCover=async path=>{try{const {thumbnail_url:url}=await spotifyInfo(path);return /^https:\/\/[a-z0-9.-]+\.(scdn\.co|spotifycdn\.com)\//.test(url)?url:null}catch{return null}};
// Entries the archive's own player can play (Spotify ones play inside their own card).
const playable=entry=>entry.kind==='music'&&Boolean(entry.audio_path)&&!spotifyRef(entry.audio_path);
// ordering:start
// One order everywhere: upload time (created_at), newest first, then id.
const PAGE_SIZE=1000;
// Upload time in microseconds, read the same way on every device. Unreadable values sort last.
function uploadStamp(value){
 const match=/^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d):(\d\d)(?:\.(\d+))?(Z|[+-]\d\d(?::?\d\d)?)?$/.exec(typeof value==='string'?value:'');
 if(!match)return -Infinity;
 const [year,month,day,hour,minute,second]=match.slice(1,7).map(Number),fraction=match[7]||'',zone=match[8]||'Z';
 const utc=Date.UTC(year,month-1,day,hour,minute,second),check=new Date(utc);
 if(check.getUTCMonth()!==month-1||check.getUTCDate()!==day||hour>23||minute>59||second>59)return -Infinity;
 const offset=zone==='Z'?0:(zone[0]==='-'?-1:1)*(Number(zone.slice(1,3))*60+Number(zone.slice(3).replace(':','')));
 return (utc-offset*60000)*1000+Number(fraction.padEnd(6,'0').slice(0,6));
}
function compareEntries(a,b){
 const first=uploadStamp(a.created_at),second=uploadStamp(b.created_at);
 if(first!==second)return first>second?-1:1;
 return a.id>b.id?-1:a.id<b.id?1:0;
}
// A new array with one record per id (the later copy wins), newest first. Inputs are not changed.
function orderEntries(...lists){
 const byId=new Map();
 lists.flat().forEach(entry=>{if(entry&&entry.id!=null)byId.set(entry.id,entry)});
 return [...byId.values()].sort(compareEntries);
}
// Each page starts after the last row of the previous one, so new uploads cannot shift pages.
async function fetchEntries(){
 let all=[],last=null;
 for(;;){
  let query=client.from('archive_entries').select('id,kind,title,body,tags,image_path,created_at,updated_at,published,audio_path,show_date,show_kind,show_watermark,watermark,artist_name,card_style',{count:'exact'}).eq('published',true).order('created_at',{ascending:false,nullsFirst:false}).order('id',{ascending:false}).limit(PAGE_SIZE);
  if(last)query=last.created_at==null?query.is('created_at',null).lt('id',last.id):query.or('created_at.lt."'+last.created_at+'",and(created_at.eq."'+last.created_at+'",id.lt."'+last.id+'"),created_at.is.null');
  const {data,error,count}=await query;
  if(error)throw error;
  const before=all.length;
  all=orderEntries(all,data||[]);
  // count is how many rows match this page's filter, so this also works if the server returns smaller pages.
  const complete=!data?.length||(count==null?data.length<PAGE_SIZE:data.length>=count);
  if(complete||all.length===before)return all;
  last=data[data.length-1];
 }
}
let loadRequest=0,entriesLoaded=false,needsLoad=true;
// A failed load (weak signal, tunnel, sleeping tab) retries by itself instead of waiting for a manual refresh.
let retryTimer=0,retryCount=0;
function retryLoad(){
 if(!needsLoad||retryTimer)return;
 const wait=[3000,8000,20000,45000][Math.min(retryCount++,3)];
 retryTimer=setTimeout(()=>{retryTimer=0;if(needsLoad)load()},wait);
}
async function load(){
 const request=++loadRequest;
 let fetched;
 try{fetched=await fetchEntries()}
 catch(error){console.error(error);if(request===loadRequest){needsLoad=true;$('count').textContent='ARCHIVE UNAVAILABLE';retryLoad()}return false}
 // A slower, older request must never replace newer results.
 if(request!==loadRequest)return false;
 entries=fetched;entriesLoaded=true;needsLoad=false;retryCount=0;window.COWCOS_ARCHIVE_ENTRIES=entries;$('count').textContent='ENTRIES';
 syncPlayerWithEntries();render();
 window.dispatchEvent(new CustomEvent('cowcos:archive-updated',{detail:{entries}}));
 return true;
}
// ordering:end
addEventListener('online',()=>{if(needsLoad){clearTimeout(retryTimer);retryTimer=0;load()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&needsLoad&&!retryTimer)load()});
window.COWCOS_OPEN_ENTRY=id=>{const entry=entries.find(item=>item.id===id);if(entry)openEntryViewer(entry)};
let focusedImageId=null;
function applyImageFocus(){
 const grid=$('grid');
 const active=Boolean(focusedImageId);
 grid.classList.toggle('image-focus-mode',active);
 grid.querySelectorAll('.item').forEach(item=>{
  const selected=active&&item.dataset.entryId===focusedImageId;
  item.classList.toggle('is-focus-target',selected);
  const frame=item.querySelector('.archive-frame');
  if(frame)frame.setAttribute('aria-pressed',selected?'true':'false');
 });
}
function setImageFocus(image){
 const item=image?.closest('.item');
 if(!item?.dataset.entryId)return;
 focusedImageId=item.dataset.entryId;
 applyImageFocus();
}
function clearImageFocus(){
 if(!focusedImageId)return;
 focusedImageId=null;
 applyImageFocus();
}
// CSS grid fills the next free slot in list order, so a newer card never sits below or after an older one.
const measureCardSpan=item=>Math.ceil((item.offsetHeight+parseFloat(getComputedStyle(item).marginBottom))/4);
// Read every card's geometry before writing any grid placement. This keeps a large archive render
// from forcing one synchronous layout per card while preserving the exact existing row-span formula.
function fitCards(items){
 const measured=items.filter(item=>item.isConnected).map(item=>[item,measureCardSpan(item)]);
 measured.forEach(([item,span])=>{
  const placement='span '+span;
  if(item.style.gridRowEnd!==placement)item.style.gridRowEnd=placement;
 });
}
const cardSizes=new ResizeObserver(changes=>fitCards(changes.map(change=>change.target)));
let shownHtml='';
var gridVersion=0,syncedCards='';
function render(){
 ['images','music','all'].forEach(view=>$('archiveMain').classList.toggle(view+'-view',filter===view));
 ['images','music','all'].forEach(view=>document.body.classList.toggle(view+'-view',filter===view));
 const q=$('search').value.toLowerCase();
 const list=entries.filter(e=>(filter==='all'||(filter==='notes'?e.kind==='note':filter==='music'?e.kind==='music':e.kind==='image'))&&[e.title,e.artist_name,e.body,(e.tags||[]).join(' ')].join(' ').toLowerCase().includes(q));
 const html=list.length?list.map(e=>{
  const kindMeta=e.show_kind?safe(e.kind.toUpperCase()):'';
  const tagMeta=(e.tags||[]).length?safe(e.tags.join(' / ')):'';
  const metaLeft=[kindMeta,tagMeta].filter(Boolean).join(' · ');
  const metaRight=e.show_date?date(e.created_at):'';
  const meta=metaLeft||metaRight?'<div class="itemmeta"><span>'+metaLeft+'</span><span>'+metaRight+'</span></div>':'';
  const caption=e.title&&e.kind==='image'?'<div class="caption">'+safe(e.title)+'</div>':'';
  const watermark=e.show_watermark&&String(e.watermark||'').trim()?'<div class="entry-watermark">'+safe(String(e.watermark).trim())+'</div>':'';
  const content=e.kind==='image'
   ?'<div class="archive-frame" role="button" tabindex="0" aria-pressed="false" data-focus-image="true" aria-label="Hold for 2 seconds to focus, or press Enter: '+safe(e.title||'Archived image')+'"><img class="archive-image" loading="lazy" decoding="async" draggable="false" '+cardSource(e.image_path,1200)+' alt="'+safe(e.title||'Archived image')+'"></div>'
   :e.kind==='music'
    ?'<div class="music-entry'+(e.card_style==='black_glass'?' black-glass':'')+'"><button class="music-card-open" type="button" data-open-entry="'+safe(e.id)+'"><span class="music-card-copy"><span class="music-card-art">'+(e.image_path?'<img loading="lazy" '+cardSource(e.image_path,256)+' alt="">':'<span aria-hidden="true">♪</span>')+'</span><span class="music-copy-text"><span class="music-title">'+safe(e.title||'Untitled track')+'</span>'+(e.artist_name?'<span class="music-artist">'+safe(e.artist_name)+'</span>':'')+'</span></span></button><button class="music-card-play" type="button" data-play-entry="'+safe(e.id)+'" data-track-title="'+safe(e.title||'audio track')+'" aria-label="Play '+safe(e.title||'audio track')+'" aria-pressed="false"><span class="music-card-play-label">Play</span></button>'+(spotifyRef(e.audio_path)?'<span class="music-source">Spotify</span>':'')+'</div>'
    :'<button class="note note-card-open" type="button" data-open-entry="'+safe(e.id)+'"><h2 class="note-title">'+safe(e.title||'Untitled note')+'</h2><span class="note-card-preview">'+safe((e.body||'').slice(0,150))+'</span><span class="note-card-hint">Read note</span></button>';
  const shareBtn=e.kind==='image'&&e.card_style==='share'?'<button class="image-share" type="button" data-share-entry="'+safe(e.id)+'" aria-label="Share as a card"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg></button>':'';
  return '<article class="item" data-entry-id="'+safe(e.id)+'" data-entry-kind="'+safe(e.kind)+'">'+content+shareBtn+caption+watermark+meta+(owner?'<div class="itemtools"><button data-edit="'+safe(e.id)+'" aria-label="Edit '+safe(e.title||e.kind)+'">Edit</button><button data-del="'+safe(e.id)+'" aria-label="Delete '+safe(e.title||e.kind)+'">Delete</button></div>':'')+'</article>';
 }).join(''):entriesLoaded?'<div class="empty">No entries yet.</div>':'';
 if(html===shownHtml){applyImageFocus();return}
 shownHtml=html;
 // Hold the old height while the new cards are measured, so the page does not jump to the top.
 $('grid').style.minHeight=$('grid').offsetHeight+'px';
 endSwipe(false);
 $('grid').innerHTML=html;gridVersion++;
 cardSizes.disconnect();
 $('grid').classList.toggle('is-ordered',list.length>0);
 const cards=[...$('grid').querySelectorAll('.item')];
 fitCards(cards);
 cards.forEach(item=>cardSizes.observe(item));
 $('grid').style.minHeight='';
 if(focusedImageId&&!Array.from($('grid').querySelectorAll('.item')).some(item=>item.dataset.entryId===focusedImageId))focusedImageId=null;
 applyImageFocus();
 observeItems();
 syncPlayback();
 $('gridStatus').textContent=entriesLoaded?list.length+(list.length===1?' entry':' entries')+' shown':'';
}
// Discourage casual copying of archive media without blocking normal text selection.
document.addEventListener('contextmenu',ev=>{if(ev.target.closest('img,audio,video,.music-artwork,.archive-frame'))ev.preventDefault()});
document.addEventListener('dragstart',ev=>{if(ev.target.closest('img,.music-artwork'))ev.preventDefault()});
let saving=false,draftId='';
function modal(e){if(saving){alert('Still saving the previous entry. Please wait a moment.');return}draftId=e?.id||crypto.randomUUID();$('entryForm').reset();$('entryId').value=e?.id||'';$('kind').value=e?.kind||'note';$('title').value=e?.title||'';$('body').value=e?.body||'';$('tags').value=(e?.tags||[]).join(', ');$('artistName').value=e?.artist_name||'';$('cardStyle').value=e?.card_style||'glass';$('showDate').checked=Boolean(e?.show_date);$('showKind').checked=Boolean(e?.show_kind);$('showWatermark').checked=Boolean(e?.show_watermark);$('allowShare').checked=e?.kind==='image'&&e?.card_style==='share';$('watermark').value=e?.watermark||'';$('modalTitle').textContent=e?'Edit entry':'Add something';$('file').value='';$('audioFile').value='';$('spotifyLink').value=spotifyRef(e?.audio_path)?.url||'';toggleKind();$('entryMore').open=Boolean(e?.show_date||e?.show_kind||e?.show_watermark||e?.watermark||(e?.kind==='image'&&e?.card_style==='share'));$('editor').showModal()}
function toggleKind(){const kind=$('kind').value,music=kind==='music',linked=music&&Boolean(parseSpotify($('spotifyLink').value));$('cardStyleField').hidden=!music;$('fileField').hidden=kind!=='image'&&!music;$('fileField').querySelector('span').textContent=music?'Cover artwork (optional)':'Image';$('imageUploadHint').textContent=linked?'Optional. Left empty, Spotify’s cover is used.':music?'Optional, up to 10 MB':'Up to 10 MB';document.querySelectorAll('.kind-tabs [data-kind]').forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.kind===kind)));$('audioField').hidden=!music||linked;$('spotifyField').hidden=!music;$('artistField').hidden=!music;$('bodyField').hidden=kind!=='note';$('shareOption').hidden=kind!=='image'}
let authCheck=0;
async function checkOwner(user){
 const check=++authCheck;
 currentUser=user||null;owner=false;
 let allowed=false,failed=false;
 if(currentUser){
  try{const {data,error}=await client.rpc('archive_owner_status');if(error)throw error;allowed=data===true}
  catch(error){failed=true;console.error('Owner check failed:',error)}
 }
 // A newer sign-in or sign-out arrived while waiting.
 if(check!==authCheck)return;
 owner=allowed;
 if(failed)checkedUserId=undefined; // check again on the next Clerk update
 $('addBtn').hidden=!owner;$('manageToggle').hidden=!owner;if(!owner){document.body.classList.remove('manage-mode');$('manageToggle').setAttribute('aria-pressed','false');$('manageToggle').textContent='Manage'}
 $('ownerStatus').textContent=owner?'NavOne access is active.':failed?'NavOne access could not be checked. Please refresh.':currentUser?'No NavOne access for this account. To enable it, send this ID to NavOne: '+currentUser.id:'NavOne access';
 $('signInLink').hidden=!!currentUser;
 $('logoutBtn').hidden=!currentUser;
 render();
}
$('kind').onchange=toggleKind;$('addBtn').onclick=()=>modal();$('manageToggle').onclick=()=>{const enabled=document.body.classList.toggle('manage-mode');$('manageToggle').setAttribute('aria-pressed',String(enabled));$('manageToggle').textContent=enabled?'Done':'Manage'};$('closeModal').onclick=$('cancelEntry').onclick=()=>$('editor').close();document.querySelectorAll('.kind-tabs [data-kind]').forEach(tab=>tab.onclick=()=>{$('kind').value=tab.dataset.kind;toggleKind()});$('search').oninput=render;
function setSearch(open,refocus){
 $('searchBox').classList.toggle('is-open',open);
 $('searchToggle').setAttribute('aria-expanded',open);
 if(open){$('search').focus();return}
 if($('search').value){$('search').value='';render()}
 if(refocus)$('searchToggle').focus();
}
$('searchToggle').onclick=()=>setSearch(true);
$('searchClose').onclick=()=>setSearch(false,true);
$('search').addEventListener('keydown',ev=>{if(ev.key==='Escape'){ev.preventDefault();setSearch(false,true)}});
// Leaving an empty search closes it; a search with text stays open.
$('searchBox').addEventListener('focusout',()=>setTimeout(()=>{if($('searchBox').classList.contains('is-open')&&!$('search').value&&!$('searchBox').contains(document.activeElement))setSearch(false)},0));
let filterTransitionTimer=null;
function setActiveTab(button){document.querySelectorAll('.tab').forEach(x=>{const selected=x===button;x.classList.toggle('active',selected);x.setAttribute('aria-selected',selected?'true':'false');x.tabIndex=selected?0:-1});$('grid').setAttribute('aria-labelledby',button.id);moveTabInk(button,true)}
const TAB_SCALE=1.2;
let inkAt=null;
// The underline spans the enlarged label. It only moves by transform and opacity, so the page stays smooth while the grid changes:
// on a switch the old line fades out and the new one grows from its centre.
function moveTabInk(button,animate){
 const ink=document.querySelector('.tab-ink');
 if(!ink||!button||!button.offsetWidth)return;
 const width=button.offsetWidth*TAB_SCALE,left=button.offsetLeft+button.offsetWidth/2-width/2;
 // A size check that finds nothing moved must not cut the switch short.
 if(!animate&&inkAt&&Math.abs(inkAt.left-left)<1&&Math.abs(inkAt.width-width)<1)return;
 const place=(x,w)=>'translate3d('+x+'px,0,0) scaleX('+w+')',from=inkAt;
 inkAt={left,width};
 ink.getAnimations?.().forEach(a=>a.cancel());
 ink.style.transform=place(left,width);
 if(!animate||!from||Math.abs(from.left-left)<1||!ink.animate||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 ink.animate([
  {offset:0,opacity:1,transform:place(from.left,from.width),easing:'linear'},
  {offset:.3,opacity:0,transform:place(from.left,from.width)},
  {offset:.3,opacity:0,transform:place(left+width/2,0),easing:'cubic-bezier(.2,.8,.2,1)'},
  {offset:1,opacity:1,transform:place(left,width)}
 ],{duration:280});
}
function switchArchiveTab(button){
 const nextFilter=button.dataset.filter,grid=$('grid');
 const order=tabs.map(tab=>tab.dataset.filter);
 if(nextFilter!==filter)grid.style.setProperty('--dir',order.indexOf(nextFilter)>order.indexOf(filter)?1:-1);
 setActiveTab(button);
 clearTimeout(filterTransitionTimer);
 if(nextFilter===filter){grid.classList.remove('is-filter-transitioning');return}
 grid.classList.add('is-filter-transitioning');
 filterTransitionTimer=setTimeout(()=>{
  filter=nextFilter;
  revealed.clear();quickUntil=performance.now()+700;
  holdScroll();
  render();
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   grid.classList.remove('is-filter-transitioning');
   grid.classList.remove('is-section-arriving');
   void grid.offsetWidth;
   grid.classList.add('is-section-arriving');
   setTimeout(()=>grid.classList.remove('is-section-arriving'),620);
  }));
 },80);
}
// A shorter section must not pull the page up under the finger. Keep the page tall enough for where the reader is, and if the tabs are already out of sight, start the new section from them.
function holdScroll(){
 const shell=document.querySelector('.shell'),tabsAt=document.querySelector('.toolbar').getBoundingClientRect().top+scrollY-document.querySelector('.top').offsetHeight;
 if(scrollY>tabsAt)scrollTo({top:Math.max(0,tabsAt),behavior:'instant'});
 shell.style.minHeight=scrollY>0?Math.ceil(scrollY+innerHeight)+'px':'';
}
const tabs=[...document.querySelectorAll('.tab')];
// .word is the tab's name; .echo is a copy of it that bursts outward at the peak of a tap.
tabs.forEach(tab=>{
 const word=document.createElement('span'),echo=document.createElement('span');
 word.className='word';word.textContent=tab.textContent;
 echo.className='echo';echo.dataset.word=tab.textContent;echo.setAttribute('aria-hidden','true');
 tab.replaceChildren(word,echo);
 // The name gives way under the finger straight away.
 tab.addEventListener('pointerdown',()=>tab.classList.add('is-pressed'));
 ['pointerup','pointercancel','pointerleave','blur'].forEach(name=>tab.addEventListener(name,()=>tab.classList.remove('is-pressed')));
});
let tapMotion=[];
// One push up to the peak and one settle, with nothing left wobbling.
function tapEffect(tab,ev,wasActive){
 tab.classList.remove('is-pressed');
 if(matchMedia('(prefers-reduced-motion:reduce)').matches||!tab.animate)return;
 if(ev.detail)navigator.vibrate?.(8);
 tapMotion.forEach(a=>a.cancel());
 const from='scale('+(wasActive?1.08:.9)+')';
 tapMotion=[
  tab.querySelector('.word').animate([{transform:from,easing:'cubic-bezier(.2,.9,.3,1)'},{offset:.4,transform:'scale(1.46)',easing:'cubic-bezier(.5,0,.2,1)'},{transform:'scale(1.2)'}],{duration:460}),
  tab.querySelector('.echo').animate([{transform:'scale(1.46)',opacity:.32},{transform:'scale(2.35)',opacity:0}],{duration:440,delay:180,easing:'cubic-bezier(.15,.75,.3,1)'})
 ];
}
tabs.forEach(b=>{b.onclick=ev=>{const wasActive=b.classList.contains('active');switchArchiveTab(b);tapEffect(b,ev,wasActive)}});
setActiveTab(tabs.find(b=>b.classList.contains('active')));
// Keep the block in place when sizes change (rotation, late fonts).
const placeInk=()=>moveTabInk(tabs.find(tab=>tab.classList.contains('active')),false);
addEventListener('resize',placeInk);
document.fonts?.ready.then(placeInk);
if(window.ResizeObserver){const watch=new ResizeObserver(placeInk);watch.observe(document.querySelector('.tabs'))}
// Arrow, Home and End keys move between sections.
document.querySelector('.tabs').addEventListener('keydown',ev=>{
 const at=tabs.indexOf(ev.target),to={ArrowRight:at+1,ArrowLeft:at-1,Home:0,End:tabs.length-1}[ev.key];
 if(at<0||to===undefined)return;
 ev.preventDefault();
 const next=tabs[(to+tabs.length)%tabs.length];next.focus();switchArchiveTab(next);
});

let imageHoldTimer=null,imageHoldTarget=null,imageHoldPointerId=null;
function cancelImageHold(ev){
 if(ev&&typeof ev.pointerId==='number'&&imageHoldPointerId!==null&&ev.pointerId!==imageHoldPointerId)return;
 if(imageHoldTimer!==null){clearTimeout(imageHoldTimer);imageHoldTimer=null}
 imageHoldTarget=null;
 imageHoldPointerId=null;
}
$('grid').addEventListener('pointerdown',ev=>{
 const image=ev.target.closest('[data-focus-image]');
 if(!image||ev.button!==0||ev.isPrimary===false)return;
 cancelImageHold(); imageHoldTarget=image;
 imageHoldPointerId=ev.pointerId;
 imageHoldTimer=setTimeout(()=>{
  if(imageHoldTarget===image&&image.isConnected)setImageFocus(image);
  cancelImageHold();
 },2000);
});
document.addEventListener('pointerup',cancelImageHold,{capture:true,passive:true});
document.addEventListener('pointercancel',cancelImageHold,{capture:true,passive:true});
document.addEventListener('pointermove',ev=>{ if(!imageHoldTarget||ev.pointerId!==imageHoldPointerId)return;
 const current=document.elementFromPoint(ev.clientX,ev.clientY);
 if(current?.closest('[data-focus-image]')!==imageHoldTarget)cancelImageHold(ev);
},{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelImageHold()});
// A regular tap never opens a viewer or changes focus. Outside image cards, focus clears.
document.addEventListener('click',ev=>{
 const card=ev.target.closest('.item');
 if(!card||!card.querySelector('img.archive-image'))clearImageFocus();
},true);

function confirmArchiveDelete(){
 return new Promise(resolve=>{
  const dialog=$('deleteConfirm');
  const cancel=$('cancelDelete'),accept=$('acceptDelete');
  if(dialog.open){resolve(false);return}
  let settled=false;
  const finish=value=>{
   if(settled)return;
   settled=true;
   cancel.removeEventListener('click',onCancel);
   accept.removeEventListener('click',onAccept);
   dialog.removeEventListener('close',onCancel);
   if(dialog.open)dialog.close();
   resolve(value);
  };
  // 'close' covers Escape and the phone's back gesture as well.
  const onCancel=()=>finish(false),onAccept=()=>finish(true);
  cancel.addEventListener('click',onCancel);
  accept.addEventListener('click',onAccept);
  dialog.addEventListener('close',onCancel);
  dialog.showModal();
 });
}

// Removes uploaded files; a failure is logged and never undoes a saved change.
async function removeMedia(...paths){
 for(const path of paths.filter(path=>path&&!spotifyRef(path)&&!remoteCover(path))){
  try{const {data,error}=await client.storage.from('archive-media').remove([path]);if(error)throw error;if(data&&!data.length)console.warn('File was not removed and may need manual cleanup:',path)}
  catch(error){console.warn('Could not remove a file, it may need manual cleanup:',path,error)}
 }
}
const deleting=new Set();
async function deleteEntry(id){
 if(deleting.has(id))return;
 deleting.add(id);
 try{
  // Ask for the deleted row back: with no row returned, nothing was deleted and no file may be touched.
  const {data,error}=await client.from('archive_entries').delete().eq('id',id).select('id,image_path,audio_path');
  if(error||!data?.length){alert(error?'Could not delete this entry: '+error.message:'This entry was not deleted. Refresh the page and try again.');await load();return}
  entries=entries.filter(x=>x.id!==id);syncPlayerWithEntries();render();
  await removeMedia(data[0].image_path,data[0].audio_path);
  await load();
 }catch(error){console.error(error);alert('Could not delete this entry: '+error.message);await load()}
 finally{deleting.delete(id)}
}
$('grid').addEventListener('pointerdown',ev=>{const play=ev.target.closest('[data-play-entry]');if(play)warmTrack(entries.find(x=>x.id===play.dataset.playEntry))},{passive:true});
$('grid').onclick=async ev=>{
 if(ev.target.closest('[data-focus-image]'))return;
 const shareBtn=ev.target.closest('[data-share-entry]');
 if(shareBtn){const entry=entries.find(x=>x.id===shareBtn.dataset.shareEntry);if(entry)shareCard(entry,shareBtn,false);return}
 const play=ev.target.closest('[data-play-entry]');
 if(play){const entry=entries.find(x=>x.id===play.dataset.playEntry);if(entry)toggleAudio(entry);return}
 const open=ev.target.closest('[data-open-entry]');
 if(open){const entry=entries.find(x=>x.id===open.dataset.openEntry);if(entry)openEntryViewer(entry);return}
 if(!ev.target.closest('[data-edit],[data-del]'))clearImageFocus();
 const edit=ev.target.dataset.edit,del=ev.target.dataset.del;
 if(edit&&owner){const entry=entries.find(x=>x.id===edit);if(entry)modal(entry)}
 if(del&&owner&&await confirmArchiveDelete())await deleteEntry(del);
};
const persistentAudio=$('persistentAudio');
let audioBuffering=false;
// While a track plays, the header's small line names it and the thick line follows it.
const headerLine=document.querySelector('.top .brand small'),tagline=headerLine.textContent;
function nameInHeader(text){
 if(headerLine.textContent===text)return;
 headerLine.textContent=text;header.classList.toggle('now-playing',text!==tagline);
 if(headerMoves())headerLine.animate([{transform:'translateY(110%)',opacity:0},{transform:'none',opacity:1}],{duration:460,easing:'cubic-bezier(.2,.9,.25,1)'});
}
// The audio element is the only source of truth; cards and the viewer follow it.
function playbackState(){
 if(!persistentAudio.dataset.entryId)return 'idle';
 if(persistentAudio.error)return 'error';
 if(persistentAudio.paused||persistentAudio.ended)return 'idle';
 return audioBuffering?'loading':'playing';
}
function audioTime(value){if(!Number.isFinite(value)||value<0)return '0:00';const m=Math.floor(value/60),sec=Math.floor(value%60);return m+':'+String(sec).padStart(2,'0')}
function syncPlayback(){
 const id=persistentAudio.dataset.entryId||'',state=playbackState(),busy=state==='playing'||state==='loading';
 const duration=persistentAudio.duration;
 const progress=!persistentAudio.ended&&Number.isFinite(duration)&&duration>0?Math.max(0,Math.min(1,persistentAudio.currentTime/duration)):0;
 // Changing the text of the existing node is far cheaper than replacing it: a replaced node makes the browser restyle the whole page.
 const label=(el,text)=>{if(!el||el.textContent===text)return;const node=el.firstChild;if(node&&node===el.lastChild&&node.nodeType===3)node.data=text;else el.textContent=text};
 const word=state==='loading'?'Loading':'Playing';
 document.body.classList.toggle('is-audio-playing',state==='playing');
 const playingEntry=busy&&entries.find(x=>x.id===id);
 nameInHeader(playingEntry?'♫ '+(playingEntry.title||'Untitled track'):tagline);
 header.style.setProperty('--played',playingEntry?progress.toFixed(4):'1');
 // The card pass touches every music card, so it runs only when the track, its state or the cards change; a playback tick leaves them alone.
 const cardKey=gridVersion+'|'+id+'|'+state;
 if(cardKey!==syncedCards){
  syncedCards=cardKey;
  const titles=new Map(entries.map(x=>[x.id,x.title]));
  document.querySelectorAll('.item[data-entry-kind="music"]').forEach(item=>{
   const mine=Boolean(id)&&item.dataset.entryId===id,button=item.querySelector('[data-play-entry]');
   item.querySelector('.music-entry')?.classList.toggle('is-playing',mine&&state==='playing');
   label(button?.querySelector('.music-card-play-label'),mine&&busy?'Playing':mine&&state==='idle'?'Stopped':'Play');
   button?.setAttribute('aria-label',(mine&&busy?'Playing ':mine&&state==='idle'?'Stopped ':'Play ')+(titles.get(item.dataset.entryId)||'audio track'));
   button?.setAttribute('aria-pressed',mine&&busy?'true':'false');
  });
 }
 const viewer=$('entryViewer'),mine=Boolean(id)&&viewer.dataset.entryId===id;
 // Nothing below can be seen while the viewer is closed; opening a track syncs it again.
 if(!viewer.open)return;
 const viewerButton=$('viewerPlay');
 if(viewerButton){viewerButton.dataset.state=mine&&busy?'playing':'paused';viewerButton.setAttribute('aria-label',mine&&state==='loading'?'Loading':mine&&busy?'Pause':'Play');viewerButton.setAttribute('aria-pressed',mine&&busy?'true':'false')}
 viewer.classList.toggle('is-playing',mine&&state==='playing');
 const slider=$('viewerProgress'),mediaDuration=Number.isFinite(persistentAudio.duration)?persistentAudio.duration:0;
 if(slider){slider.value=String(mediaDuration>0&&mine?Math.round(persistentAudio.currentTime/mediaDuration*1000):0);slider.disabled=!mine||mediaDuration<=0;slider.setAttribute('aria-valuetext',audioTime(mine?persistentAudio.currentTime:0)+' of '+audioTime(mine?mediaDuration:0))}
 const elapsed=$('viewerElapsed'),total=$('viewerDuration');
 label(elapsed,audioTime(mine?persistentAudio.currentTime:0));
 label(total,audioTime(mine?mediaDuration:0));
 if(slider)slider.style.setProperty('--p',(Number(slider.value)/10)+'%');
 const eid=viewer.dataset.entryId,prevBtn=$('viewerPrev'),nextBtn=$('viewerNext');
 if(prevBtn)prevBtn.disabled=!(mine||trackBeside(eid,-1));
 if(nextBtn)nextBtn.disabled=!trackBeside(eid,1);
}
// Previous and next follow the same order as the Feed and the automatic next track.
function trackBeside(id,step){const tracks=entries.filter(playable),at=tracks.findIndex(x=>x.id===id);return at<0?null:tracks[at+step]||null}
function showAudioProblem(){audioBuffering=false;$('playerTrackTitle').textContent='Couldn’t play this track';syncPlayback()}
function stopPlayer(){
 persistentAudio.pause();persistentAudio.dataset.entryId='';delete persistentAudio.dataset.path;delete persistentAudio.dataset.warm;
 persistentAudio.removeAttribute('src');persistentAudio.load();
 audioBuffering=false;$('persistentPlayer').hidden=true;syncPlayback();
}
// Stop a track that was deleted or had its file replaced.
function syncPlayerWithEntries(){
 const id=persistentAudio.dataset.entryId;
 if(!id)return;
 const entry=entries.find(x=>x.id===id);
 if(!entry||entry.audio_path!==persistentAudio.dataset.path)stopPlayer();
 else if(!persistentAudio.error)$('playerTrackTitle').textContent=entry.title||'Untitled track';
}
// Starting to fetch a track before Play is pressed (viewer opened, finger down on Play) hides most of the network wait.
// Only an empty player, or one holding a track that was only prepared, is touched, so a paused track keeps its place.
function loadTrack(entry){
 persistentAudio.pause();
 persistentAudio.dataset.entryId=entry.id;persistentAudio.dataset.path=entry.audio_path;
 audioBuffering=true;persistentAudio.preload='auto';
 persistentAudio.src=audioUrl(entry.audio_path);
 persistentAudio.load();
}
function warmTrack(entry){
 if(!entry||!playable(entry))return;
 const d=persistentAudio.dataset;
 if(d.entryId&&d.warm!=='1')return;
 if(d.entryId===entry.id&&d.path===entry.audio_path&&!persistentAudio.error)return;
 loadTrack(entry);d.warm='1';
}
async function startAudio(entry){
 if(!entry.audio_path){console.warn('This music entry has no audio file.');return}
 const spotify=spotifyRef(entry.audio_path);
 if(spotify){openSpotify(entry);return}
 $('persistentPlayer').hidden=false;
 // A new track, a replaced file or a failed one is (re)loaded.
 if(persistentAudio.dataset.entryId!==entry.id||persistentAudio.dataset.path!==entry.audio_path||persistentAudio.error)loadTrack(entry);
 delete persistentAudio.dataset.warm;
 $('playerTrackTitle').textContent=entry.title||'Untitled track';
 syncPlayback();
 try{await persistentAudio.play()}
 catch(error){
  // AbortError only means a pause or another track took over.
  if(error.name==='AbortError'||persistentAudio.dataset.entryId!==entry.id)return;
  console.error('Audio playback failed:',error);
  if(error.name==='NotSupportedError'||persistentAudio.error)showAudioProblem();else syncPlayback();
 }
}
async function toggleAudio(entry){
 const audio=$('persistentAudio');
 if(audio.dataset.entryId===entry.id&&!audio.paused&&!audio.ended){audio.pause();return}
 await startAudio(entry);
}
// A Spotify song opens full screen with Spotify's own player and nothing else: it has the cover, title and controls, and our
// record could not turn to a sound the archive cannot hear. It is loaded only while this is open. Only one thing sounds at a time.
function openSpotify(entry){
 const dialog=$('entryViewer'),ref=spotifyRef(entry.audio_path);
 persistentAudio.pause();
 dialog.dataset.entryId=entry.id;
 dialog.classList.add('music-view','spotify-view');dialog.classList.remove('note-view','is-playing');
 $('viewerType').textContent='Music';
 $('viewerContent').innerHTML='<iframe class="spotify-player" title="Spotify player: '+safe(entry.title||'Untitled track')+'" src="https://open.spotify.com/embed/'+ref.type+'/'+ref.id+'" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe><a class="spotify-open" href="https://open.spotify.com/'+ref.type+'/'+ref.id+'" target="_blank" rel="noopener noreferrer">Open in Spotify</a>';
 if(!dialog.open)dialog.showModal();
}
persistentAudio.addEventListener('play',()=>{const viewer=$('entryViewer');if(viewer.open&&viewer.classList.contains('spotify-view'))viewer.close()});
persistentAudio.addEventListener('play',()=>{audioBuffering=persistentAudio.readyState<3;syncPlayback()});
persistentAudio.addEventListener('waiting',()=>{audioBuffering=true;syncPlayback()});
persistentAudio.addEventListener('playing',()=>{audioBuffering=false;syncPlayback()});
['pause','ended','emptied','loadedmetadata','durationchange','timeupdate','seeked'].forEach(name=>persistentAudio.addEventListener(name,syncPlayback));
persistentAudio.addEventListener('error',()=>{if(persistentAudio.dataset.entryId&&persistentAudio.getAttribute('src'))showAudioProblem()});
const wordCount=text=>{const n=(text||'').split(/\s+/).filter(Boolean).length;return n+(n===1?' WORD':' WORDS')};
function animateTrackSwitch(oldSheet,direction){
 const content=$('viewerContent');
 const fresh=content.querySelector('.sheet');
 const leaving=oldSheet&&oldSheet.querySelector('.heading'),arriving=fresh&&fresh.querySelector('.heading');
 if(!leaving||!arriving||matchMedia('(prefers-reduced-motion: reduce)').matches){oldSheet?.remove();return}
 // Only the words change place, one after the other. The cover dissolves inside the 3D scene (assets/vinyl-room.js), and the keys,
 // the ruler and the list stay exactly where they are, so nothing is ever drawn twice or shifted over itself.
 content.scrollTop=0;
 const layer=document.createElement('div');
 layer.className='track-transition-old';
 layer.setAttribute('aria-hidden','true');
 layer.inert=true;
 leaving.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
 layer.appendChild(leaving);
 layer.style.top=(arriving.getBoundingClientRect().top-content.getBoundingClientRect().top+content.scrollTop)+'px';
 content.appendChild(layer);
 const easing='cubic-bezier(.22,.72,.18,1)',drift=14;
 leaving.animate([{opacity:1,transform:'translate3d(0,0,0)'},{opacity:0,transform:'translate3d('+(-direction*drift)+'px,0,0)'}],{duration:150,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'}).onfinish=()=>layer.remove();
 arriving.animate([{opacity:0,transform:'translate3d('+(direction*drift)+'px,0,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],{duration:300,delay:150,easing,fill:'backwards'});
 fresh.querySelector('.vinyl-queue-item[aria-current="true"]')?.animate([{opacity:.3},{opacity:1}],{duration:380,delay:80,easing,fill:'backwards'});
}
function openEntryViewer(entry){
 if(entry.kind==='music'&&spotifyRef(entry.audio_path)){openSpotify(entry);return}
 const dialog=$('entryViewer');
 dialog.classList.remove('spotify-view');
 $('viewerContent').querySelectorAll('.track-transition-old').forEach(node=>node.remove());
 const switchingTrack=dialog.open&&dialog.classList.contains('music-view')&&dialog.dataset.entryId!==entry.id;
 const oldSheet=switchingTrack?dialog.querySelector('#viewerContent .sheet')?.cloneNode(true):null;
 const keepLive=Boolean(oldSheet&&oldSheet.querySelector('.vinyl-stage[data-view="ready"]')); // the 3D picture is showing: the next song continues on it

 const tracks=entries.filter(playable);
 const previousIndex=tracks.findIndex(item=>item.id===dialog.dataset.entryId),nextIndex=tracks.findIndex(item=>item.id===entry.id);
 const switchDirection=nextIndex>=0&&previousIndex>=0&&nextIndex<previousIndex?-1:1;

 $('entryViewer').dataset.entryId=entry.id;
 $('entryViewer').classList.toggle('music-view',entry.kind==='music');
 $('entryViewer').classList.toggle('note-view',entry.kind==='note');
 if(entry.kind==='music'&&entry.image_path)$('entryViewer').style.setProperty('--viewer-art','url("'+imageUrl(entry.image_path).replace(/["\\\r\n]/g,'')+'")');else $('entryViewer').style.removeProperty('--viewer-art');
 $('viewerType').textContent=entry.kind==='music'?'Music':'NOTES';
 $('viewerContent').innerHTML=entry.kind==='music'?'<div class="sheet"><section class="plate" aria-label="Selected track"><div class="vinyl-stage" id="vinylStage" data-view="'+(keepLive?'ready':'loading')+'"><canvas id="vinylCanvas" role="img" aria-label="Album sleeve with a vinyl record sliding out of it"></canvas><div class="vinyl-stage-fallback" id="vinylFallback">'+(entry.image_path?'<img src="'+safe(imageUrl(entry.image_path))+'" alt="">':'<div class="vinyl-stage-noart"></div>')+'</div></div><div class="heading"><div><h2 class="viewer-title">'+safe(entry.title||'Untitled track')+'</h2>'+(entry.artist_name?'<p class="viewer-music-artist">'+safe(entry.artist_name)+'</p>':'')+'</div></div><div class="ruler"><span class="ruler-time" id="viewerElapsed">0:00</span><input id="viewerProgress" class="viewer-progress" type="range" min="0" max="1000" value="0" aria-label="Track position" disabled><span class="ruler-time" id="viewerDuration">0:00</span></div><div class="controls" role="group" aria-label="Playback"><div class="keys"><button class="viewer-play" type="button" id="viewerPlay" aria-pressed="false" aria-label="Play" data-state="paused"><span class="cap"></span><span class="legend"><span class="lbl-play">Play</span><span class="lbl-pause">Pause</span></span></button></div><div class="keys"><button class="viewer-ctl viewer-prev" type="button" id="viewerPrev" aria-label="Previous track"><span class="cap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h3v16H5zM20 4.5v15L9 12z"/></svg></span></button><button class="viewer-ctl viewer-next" type="button" id="viewerNext" aria-label="Next track"><span class="cap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 4h3v16h-3zM4 4.5v15L15 12z"/></svg></span></button></div></div></section><section class="catalogue" aria-label="Details and tracks"><dl class="meta" id="vinylFacts"></dl><div class="vinyl-queue-head"><span>Tracks</span><span id="vinylQueueCount"></span></div><div class="vinyl-queue" id="vinylTracklist" aria-label="Tracks"></div></section><p class="vinyl-live" id="vinylLiveState" role="status"></p></div>':'<article class="viewer-note-page"><div class="viewer-note-kicker"><span>MY NOTES</span><span class="viewer-note-date">'+(entry.show_date?date(entry.created_at):'PERSONAL NOTE')+'</span></div><h2 class="viewer-title">'+safe(entry.title||'Untitled note')+'</h2><div class="viewer-note-body">'+safe(entry.body||'')+'</div><div class="viewer-note-end"><span class="viewer-note-end-mark"></span><span>END OF NOTE</span></div></article>';
 $('viewerMeta').textContent=[...(entry.tags||[]),...(entry.kind==='note'?[wordCount(entry.body)]:[]),...(entry.show_date?[date(entry.created_at)]:[])].filter(Boolean).join('  ·  ');
 if(entry.kind==='music'){
  const queue=entries.filter(playable);
    $('vinylQueueCount').textContent=String(queue.length);
  $('vinylFacts').innerHTML=[['Added',entry.show_date?date(entry.created_at):''],['Tags',(entry.tags||[]).join(', ')]].filter(fact=>fact[1]).map(fact=>'<dt>'+fact[0]+'</dt><dd>'+safe(fact[1])+'</dd>').join('');
  $('vinylTracklist').innerHTML=queue.map((item,index)=>'<button class="vinyl-queue-item" type="button" data-queue-entry="'+safe(item.id)+'" aria-current="'+(item.id===entry.id)+'"><span class="vinyl-queue-index" aria-hidden="true">'+(index+1)+'</span><span class="vinyl-queue-copy"><strong>'+safe(item.title||'Untitled track')+'</strong>'+(item.artist_name?'<small>'+safe(item.artist_name)+'</small>':'')+'</span></button>').join('');
  $('vinylTracklist').onclick=ev=>{const button=ev.target.closest('[data-queue-entry]');if(!button)return;const target=queue.find(item=>item.id===button.dataset.queueEntry);if(target){openEntryViewer(target);startAudio(target)}};
 }
 if(!$('entryViewer').open)$('entryViewer').showModal();
 if(entry.kind==='music'){
  // The 3D viewer (assets/vinyl-room.js) listens for this; it is sent once the dialog is open and its markup is in place.
  window.dispatchEvent(new CustomEvent('cowcos:music-open',{detail:{art:entry.image_path?imageUrl(entry.image_path):'',title:entry.title||'Untitled track'}}));
  {const list=$('vinylTracklist'),now=list.querySelector('[aria-current="true"]'),box=list.scrollHeight>list.clientHeight?list:list.closest('.catalogue');if(now&&box&&box.scrollHeight>box.clientHeight)box.scrollTop+=now.getBoundingClientRect().top-box.getBoundingClientRect().top-(box.clientHeight-now.offsetHeight)/2} // long lists: bring the open track into view
  warmTrack(entry);
  $('viewerPlay').onclick=()=>toggleAudio(entry);
  const go=target=>{openEntryViewer(target);startAudio(target)};
  $('viewerNext').onclick=()=>{const next=trackBeside(entry.id,1);if(next)go(next)};
  $('viewerPrev').onclick=()=>{const mine=persistentAudio.dataset.entryId===entry.id,back=trackBeside(entry.id,-1);if(mine&&(persistentAudio.currentTime>3||!back)){persistentAudio.currentTime=0;return}if(back)go(back)};
  $('viewerProgress').addEventListener('input',ev=>{const duration=persistentAudio.duration;if(Number.isFinite(duration)&&duration>0&&persistentAudio.dataset.entryId===entry.id)persistentAudio.currentTime=duration*(Number(ev.target.value)/1000)});
  syncPlayback();
  if(switchingTrack)animateTrackSwitch(oldSheet,switchDirection);
 }
}
// Makes the card image and hands it to the share sheet.
async function shareCard(entry,btn){
 if(!window.CowcosCard||btn.disabled)return;
 const dateText=entry.show_date?date(entry.created_at):'',tagText=(entry.tags||[]).join(' / ');
 const meta=entry.kind==='image'?[tagText,dateText].filter(Boolean).join('  ·  '):$('viewerMeta').textContent;
 const options={imageSrc:entry.image_path?imageUrl(entry.image_path):'',meta};
 btn.disabled=true;btn.classList.add('is-busy');
 try{
  const out=await CowcosCard.share(entry,options);
  if(out==='saved')viewerToast('Card saved');
 }catch(err){console.error(err);viewerToast('Could not make the card')}
 finally{btn.disabled=false;btn.classList.remove('is-busy')}
}
const viewerEntry=()=>entries.find(e=>e.id===$('entryViewer').dataset.entryId);
$('shareViewer').onclick=()=>{const entry=viewerEntry();if(entry)shareCard(entry,$('shareViewer'))};
function viewerToast(text,sticky){
 let t=$('viewerToast');
 if(!t){t=document.createElement('div');t.id='viewerToast';t.className='viewer-toast';t.setAttribute('role','status')}
 // inside the open viewer (a modal covers everything else), otherwise on the page: sharing also starts from a picture card
 const host=$('entryViewer').open?$('entryViewer'):document.body;
 if(t.parentNode!==host)host.appendChild(t);
 t.style.position=host===document.body?'fixed':'';
 t.textContent=text;t.classList.add('show');clearTimeout(viewerToast.t);viewerToast.t=setTimeout(()=>t.classList.remove('show'),sticky?1200:2200);
}
$('closeViewer').onclick=()=>$('entryViewer').close();
$('entryViewer').addEventListener('close',()=>{window.dispatchEvent(new CustomEvent('cowcos:music-close'));if($('entryViewer').classList.contains('spotify-view'))$('viewerContent').replaceChildren()});   // emptying it stops Spotify
$('entryViewer').addEventListener('click',ev=>{if(ev.target===$('entryViewer'))$('entryViewer').close()});
$('closePlayer').onclick=stopPlayer;
$('grid').addEventListener('keydown',ev=>{
 const image=ev.target.closest('[data-focus-image]');
 if(image&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();setImageFocus(image)}
});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&focusedImageId)clearImageFocus()});
const MAX_IMAGE_BYTES=10*1024*1024;
const ALLOWED_IMAGE_TYPES=new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif']);
function validateImage(file){
 if(!file)return;
 if(!ALLOWED_IMAGE_TYPES.has(file.type))throw new Error('Choose a JPEG, PNG, WebP, GIF or AVIF image.');
 if(file.size>MAX_IMAGE_BYTES)throw new Error('Image must be 10 MB or smaller.');
}
const MAX_AUDIO_BYTES=30*1024*1024;
const MEDIA_CACHE='604800';   // one week; not longer, so a deleted file does not linger in caches for months
const ALLOWED_AUDIO_TYPES=new Set(['audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/wav','audio/flac','audio/x-m4a']);
function validateAudio(file){if(!file)return;if(!ALLOWED_AUDIO_TYPES.has(file.type))throw new Error('Choose an MP3, M4A, AAC, OGG, WAV or FLAC audio file.');if(file.size>MAX_AUDIO_BYTES)throw new Error('Audio must be 30 MB or smaller.');}
async function uploadAudio(file){
 validateAudio(file);
 const ext=({'audio/mpeg':'mp3','audio/mp4':'m4a','audio/aac':'aac','audio/ogg':'ogg','audio/wav':'wav','audio/flac':'flac','audio/x-m4a':'m4a'})[file.type];
 const path=currentUser.id+'/'+crypto.randomUUID()+'.'+ext;
 const {error}=await client.storage.from('archive-media').upload(path,file,{cacheControl:MEDIA_CACHE,upsert:false,contentType:file.type});
 if(error)throw error;
 return path;
}
// A PNG or JPEG is redrawn as WebP before it is sent (at most 2560px on the long side): much smaller, and it looks the same.
// An animated PNG, anything this browser cannot redraw, or a picture that would not get smaller goes up as it is.
async function toWebp(file){
 if(file.type!=='image/jpeg'&&file.type!=='image/png')return file;
 try{
  if(file.type==='image/png'&&(await file.slice(0,65536).text()).includes('acTL'))return file;
  const bitmap=await createImageBitmap(file),scale=Math.min(1,2560/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  const webp=await new Promise(done=>canvas.toBlob(done,'image/webp',.9));
  return webp&&webp.type==='image/webp'&&webp.size<file.size?webp:file;
 }catch{return file}
}
async function uploadImage(original){
 validateImage(original);
 const file=await toWebp(original);
 const ext=({ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif' })[file.type];
 const path=currentUser.id+'/'+crypto.randomUUID()+'.'+ext;
 const {error}=await client.storage.from('archive-media').upload(path,file,{cacheControl:MEDIA_CACHE,upsert:false,contentType:file.type});
 if(error)throw error;
 return path;
}
const savedRow=async id=>{const {data,error}=await client.from('archive_entries').select('image_path,audio_path,updated_at').eq('id',id).maybeSingle();if(error)throw error;return data};
// Writes the row. Returns the files it replaced, when that differs from what the page knew.
async function writeEntry(row,editing){
 let previous=null;
 if(!editing){
  // created_at fixes an entry's place in the archive: it is sent on first upload only.
  const {error}=await client.from('archive_entries').insert({...row,created_at:new Date().toISOString()});
  if(!error)return previous;
  if(error.code!=='23505')throw error;
  // This form was already saved (the reply got lost), so update that row and keep its upload time.
  previous=await savedRow(row.id);
 }
 const {data,error}=await client.from('archive_entries').update(row).eq('id',row.id).select('id');
 if(error)throw error;
 if(!data?.length)throw new Error('This entry was not updated. Refresh the page and try again.');
 return previous;
}
function setSaving(on){
 saving=on;
 const button=$('entryForm').querySelector('button[type="submit"]');
 button.disabled=on;button.textContent=on?'Saving…':'Save entry';
 $('entryForm').setAttribute('aria-busy',on?'true':'false');
}
// A pasted link fills in an empty title from Spotify. Best effort: without it the title is typed by hand.
let lookedUp='';
$('spotifyLink').addEventListener('input',async()=>{
 toggleKind();
 const path=parseSpotify($('spotifyLink').value),ref=spotifyRef(path),entry=draftId;
 if(!ref||ref.url+entry===lookedUp||$('title').value.trim())return;
 lookedUp=ref.url+entry;
 try{
  const {title}=await spotifyInfo(path);
  if(title&&draftId===entry&&!$('title').value.trim())$('title').value=String(title).slice(0,120);
 }catch{lookedUp=''}
});
$('entryForm').onsubmit=async ev=>{
 ev.preventDefault();
 if(saving)return;
 if(!owner||!currentUser){alert('NavOne sign-in required');return}
 // Read the whole form before the first wait, so later changes to it cannot leak into this save.
 const editing=Boolean($('entryId').value),id=$('entryId').value||draftId,old=entries.find(e=>e.id===id),kind=$('kind').value;
 const link=kind==='music'?$('spotifyLink').value.trim():'',spotify=parseSpotify(link);
 const selectedFile=kind==='image'||kind==='music'?$('file').files[0]:null,selectedAudio=kind==='music'&&!spotify?$('audioFile').files[0]:null;
 const row={id,kind,title:$('title').value.trim(),body:kind==='note'?$('body').value.trim():'',image_path:null,audio_path:null,tags:$('tags').value.split(',').map(x=>x.trim()).filter(Boolean),artist_name:kind==='music'?$('artistName').value.trim():null,card_style:kind==='music'?$('cardStyle').value:(kind==='image'&&$('allowShare').checked?'share':'glass'),show_date:$('showDate').checked,show_kind:$('showKind').checked,show_watermark:$('showWatermark').checked,watermark:$('watermark').value.trim(),updated_at:new Date().toISOString(),published:true,owner_id:currentUser.id};
 if(kind==='image'&&!selectedFile&&!old?.image_path){alert('Choose an image first.');return}
 if(link&&!spotify){alert('That is not a Spotify song, album or playlist link. In Spotify, use Share, then Copy link.');return}
 if(kind==='music'&&!selectedAudio&&!spotify&&!(old&&playable(old))){alert('Paste a Spotify link or choose an audio file first.');return}
 const uploaded=[];
 let keepUploads=false;
 setSaving(true);
 try{
  if(selectedFile){validateImage(selectedFile);uploaded.push(row.image_path=await uploadImage(selectedFile))}
  else if(spotify&&(!old?.image_path||(remoteCover(old.image_path)&&old.audio_path!==spotify)))row.image_path=await spotifyCover(spotify);
  else if(kind==='image'||kind==='music')row.image_path=old?.image_path||null;
  if(selectedAudio){validateAudio(selectedAudio);uploaded.push(row.audio_path=await uploadAudio(selectedAudio))}
  else if(spotify)row.audio_path=spotify;
  else if(kind==='music')row.audio_path=old.audio_path;
  let previous=null;
  try{previous=await writeEntry(row,editing)}
  catch(error){
   // The reply may have been lost after the database saved it: check before removing any file.
   let found;
   try{found=await savedRow(id)}
   catch(checkError){keepUploads=true;throw new Error('The save could not be confirmed. Check your connection and refresh before trying again. ('+error.message+')')}
   const landed=found&&(Date.parse(found.updated_at)===Date.parse(row.updated_at)||uploaded.some(path=>path===found.image_path||path===found.audio_path));
   if(!landed)throw error;
  }
  // Saved. Only now remove files the entry no longer uses.
  const kept=[row.image_path,row.audio_path];
  await removeMedia(...new Set([old?.image_path,old?.audio_path,previous?.image_path,previous?.audio_path].filter(path=>path&&!kept.includes(path))));
  $('editor').close();await load();
 }catch(error){
  if(!keepUploads)await removeMedia(...uploaded);
  console.error(error);alert('Could not save this entry: '+error.message)
 }finally{setSaving(false)}
};
// The card grows out of the About button: first across, then down, and its contents set themselves in order.
const calmAbout=matchMedia('(prefers-reduced-motion:reduce)');
let aboutCloseTimer,aboutMotion=[];
function stopAboutMotion(){aboutMotion.forEach(a=>a.cancel());aboutMotion=[];$('aboutTitle').textContent='About'}
const move=(element,frames,options)=>{const animation=element.animate(frames,options);aboutMotion.push(animation);return animation};
function aboutShapes(){
 const box=$('aboutDialog').getBoundingClientRect(),from=$('aboutBtn').getBoundingClientRect();
 const width=Math.min(from.width,box.width),height=Math.min(from.height,box.height);
 return{
  button:{transform:'translate('+(from.right-box.right)+'px,'+(from.top-box.top)+'px)',clipPath:'inset(0px 0px '+(box.height-height)+'px '+(box.width-width)+'px)'},
  bar:{transform:'translate(0px,0px)',clipPath:'inset(0px 0px '+(box.height-height)+'px 0px)'},
  // The negative inset leaves room for the shadow.
  card:{transform:'translate(0px,0px)',clipPath:'inset(-90px -90px -90px -90px)'}
 };
}
const aboutParts=()=>[...$('aboutDialog').querySelectorAll('.about-intro>*,.about-access>*,.about-legal,.about-copy')];
function playAboutOpen(){
 const dialog=$('aboutDialog'),{button,bar,card}=aboutShapes();
 move(dialog,[{...button,easing:'cubic-bezier(.6,0,.2,1)'},{...bar,offset:.4,easing:'cubic-bezier(.2,.9,.2,1)'},card],{duration:640});
 const title=$('aboutTitle');
 title.replaceChildren(...[...'About'].map(ch=>{const key=document.createElement('span');key.className='about-title-key';key.setAttribute('aria-hidden','true');key.textContent=ch;return key}));
 [...title.children].forEach((key,i)=>move(key,[{transform:'translateY(112%) rotate(7deg)'},{transform:'translateY(0) rotate(0deg)'}],{duration:620,delay:300+i*55,easing:'cubic-bezier(.18,.9,.25,1.2)',fill:'backwards'}));
 title.lastElementChild.getAnimations()[0]?.finished.then(()=>{if(dialog.open&&!dialog.classList.contains('is-closing'))title.textContent='About'}).catch(()=>{});
 const draw=(selector,empty,full,delay)=>{const element=dialog.querySelector(selector);if(element&&element.offsetHeight)move(element,[{backgroundSize:empty},{backgroundSize:full}],{duration:560,delay,easing:'cubic-bezier(.76,0,.18,1)',fill:'backwards'})};
 draw('.about-head','0% 3px','100% 3px',330);
 draw('.about-intro','0% 1px','100% 1px',420);
 draw('.about-access','0% 1px','100% 1px',500);
 draw('.about-legal','0% 1px','100% 1px',560);
 move($('closeAbout'),[{opacity:0,transform:'rotate(-135deg) scale(.4)'},{opacity:1,transform:'none'}],{duration:520,delay:420,easing:'cubic-bezier(.18,.9,.25,1.2)',fill:'backwards'});
 aboutParts().forEach((part,i)=>{
  const mark=part.classList.contains('brand-mark');
  move(part,[{opacity:0,transform:mark?'scale(.35) rotate(-90deg)':'translateY(18px)'},{opacity:1,transform:'none'}],{duration:mark?620:460,delay:380+i*52,easing:mark?'cubic-bezier(.18,.9,.25,1.25)':'cubic-bezier(.2,.8,.2,1)',fill:'backwards'});
 });
}
const closeAboutDialog=()=>{
 const dialog=$('aboutDialog');
 if(!dialog.open||dialog.classList.contains('is-closing'))return;
 dialog.classList.add('is-closing');
 const finish=()=>{
  clearTimeout(aboutCloseTimer);
  if(!dialog.classList.contains('is-closing'))return;
  if(dialog.open)dialog.close();
  dialog.classList.remove('is-closing');
  stopAboutMotion();
 };
 if(calmAbout.matches||!dialog.animate){finish();return}
 stopAboutMotion();
 const {button,bar,card}=aboutShapes();
 [...dialog.querySelector('.about-card').children].forEach(part=>move(part,[{opacity:1},{opacity:0}],{duration:150,fill:'forwards'}));
 move(dialog,[{...card,easing:'cubic-bezier(.6,0,.3,1)'},{...bar,offset:.55,easing:'cubic-bezier(.5,0,.2,1)'},{...button,opacity:.2}],{duration:380,fill:'forwards'});
 aboutCloseTimer=setTimeout(finish,380);
};
$('aboutBtn').onclick=()=>{
 const dialog=$('aboutDialog');
 clearTimeout(aboutCloseTimer);
 dialog.classList.remove('is-closing');
 stopAboutMotion();
 dialog.showModal();
 dialog.scrollTop=0;
 if(!calmAbout.matches&&dialog.animate)playAboutOpen();
};
$('closeAbout').onclick=closeAboutDialog;
$('aboutDialog').addEventListener('cancel',ev=>{ev.preventDefault();closeAboutDialog()});
$('aboutDialog').addEventListener('click',ev=>{if(ev.target===$('aboutDialog'))closeAboutDialog()});
$('aboutDialog').addEventListener('close',()=>{if(!$('aboutDialog').open){$('aboutDialog').classList.remove('is-closing');stopAboutMotion()}});
$('logoutBtn').onclick=async()=>{
 const button=$('logoutBtn');button.disabled=true;
 try{await window.Clerk.signOut();await syncAuth(window.Clerk.user??null)}
 catch(error){console.error(error);$('ownerStatus').textContent='Sign-out did not finish. Please try again.'}
 finally{button.disabled=false}
};
let checkedUserId;
async function syncAuth(user){
 // undefined means Clerk is mid-transition; the same ID means nothing changed
 if(user===undefined||(user?.id??null)===checkedUserId)return;
 checkedUserId=user?.id??null;
 await checkOwner(user);
}
async function initClerk(){
 try{
  await window.Clerk.load({ui:{ClerkUI:window.__internal_ClerkUICtor}});
  // Start listening before waiting for the owner check, so a sign-out during it is not missed.
  const firstCheck=syncAuth(window.Clerk.user??null);
  window.Clerk.addListener(({user})=>{syncAuth(user).catch(console.error)});
  await firstCheck;
 }catch(error){
  console.error('Clerk initialization failed:',error);
  $('ownerStatus').textContent='Sign-in is temporarily unavailable. Please refresh.';
  $('signInLink').hidden=true;
 }
 // If the first fetch failed, try once more now that start-up has finished.
 if(!await firstLoad&&!entriesLoaded)await load();
}
window.addEventListener('load',initClerk,{once:true});
let ticking=false;
const stage=document.querySelector('.archive-stage-space'),stageVideo=stage.querySelector('video'),calmMotion=matchMedia('(prefers-reduced-motion:reduce)');
let headerShift=-1;
const header=document.querySelector('.top');
function pageMotion(){
 // Measure first, then write, so scrolling never forces an extra layout.
 const condense=calmMotion.matches?Number(scrollY>45):Math.min(1,Math.max(0,scrollY/90));
 if(condense!==headerShift){headerShift=condense;header.style.setProperty('--c',condense.toFixed(3));header.classList.toggle('is-stuck',scrollY>4)}
 // The feed video keeps its size and its picture while the page scrolls; only the header condenses.
 ticking=false;
}
addEventListener('scroll',()=>{if(!ticking){requestAnimationFrame(pageMotion);ticking=true}},{passive:true});pageMotion();
// Keep the decorative feed video idle when it cannot be seen, motion is not wanted, or a dialog (the music viewer covers the whole screen) is open over it.
let stageInView=false;
function syncStagePlayback(){
 const shouldPlay=stageInView&&!document.hidden&&!calmMotion.matches&&!document.querySelector('dialog[open]')&&!document.documentElement.classList.contains('jv-lock');
 if(!shouldPlay){if(!stageVideo.paused)stageVideo.pause();return}
 if(stageVideo.paused){
  const attempt=stageVideo.play();
  if(attempt&&typeof attempt.catch==='function')attempt.catch(()=>{});
 }
}
// Studio, Learn and the other pages are not dialogs; they lock the page with a class on <html>.
new MutationObserver(syncStagePlayback).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
if('IntersectionObserver' in window){
 const stagePlaybackObserver=new IntersectionObserver(records=>{
  stageInView=records.some(record=>record.isIntersecting);
  syncStagePlayback();
 },{threshold:0});
 stagePlaybackObserver.observe(stage);
}else{
 const updateStageVisibility=()=>{
  const bounds=stage.getBoundingClientRect();
  stageInView=bounds.bottom>0&&bounds.top<innerHeight;
  syncStagePlayback();
 };
 addEventListener('scroll',updateStageVisibility,{passive:true});
 addEventListener('resize',updateStageVisibility,{passive:true});
 updateStageVisibility();
}
document.addEventListener('visibilitychange',syncStagePlayback);
if(calmMotion.addEventListener)calmMotion.addEventListener('change',syncStagePlayback);
else calmMotion.addListener(syncStagePlayback);
syncStagePlayback();
new MutationObserver(syncStagePlayback).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
// Each card is revealed as it scrolls into view, and re-armed once it drops well below the screen.
const revealed=new Map();
var quickUntil=0;
function reveal(item,delay){
 const quick=performance.now()<quickUntil;
 if(quick)delay=Math.round(delay*.3);
 item.style.setProperty('--d',delay+'ms');item.classList.toggle('is-quick',quick);item.classList.add('is-visible');
 revealed.set(item.dataset.entryId,{at:performance.now(),delay,quick});
}
const revealObserver=new IntersectionObserver(records=>{
 records.filter(record=>record.isIntersecting&&!record.target.classList.contains('is-visible'))  .sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top||a.boundingClientRect.left-b.boundingClientRect.left)
  .forEach((record,index)=>{
   const item=record.target,img=item.querySelector('img.archive-image');
   // Wait for the picture, so the shutter never opens onto an empty box.
   const show=()=>{if(item.isConnected&&!item.classList.contains('is-visible')&&item.getBoundingClientRect().top<innerHeight)reveal(item,Math.min(index,3)*(performance.now()<quickUntil?30:120))};
   if(!img||img.complete)show();else{img.addEventListener('load',show,{once:true});img.addEventListener('error',show,{once:true})}
  });
},{rootMargin:'0px 0px -8% 0px',threshold:.04});
const rearmObserver=new IntersectionObserver(records=>records.forEach(({target,isIntersecting,boundingClientRect,rootBounds})=>{ if(!isIntersecting&&rootBounds&&boundingClientRect.top>=rootBounds.bottom){target.classList.remove('is-visible');revealed.delete(target.dataset.entryId)}
}),{rootMargin:'0px 0px 120px 0px'});
function observeItems(){
 revealObserver.disconnect();rearmObserver.disconnect();
 document.querySelectorAll('.item').forEach(item=>{
  // A card rebuilt mid-reveal picks up where it was.
  const seen=revealed.get(item.dataset.entryId);
  if(seen){item.style.setProperty('--d',(seen.delay-(performance.now()-seen.at))+'ms');item.classList.toggle('is-quick',!!seen.quick);item.classList.add('is-visible')}
  revealObserver.observe(item);rearmObserver.observe(item);
 });
 document.querySelectorAll('.item img').forEach(img=>{const ready=()=>img.classList.add('image-loaded');if(img.complete&&img.naturalWidth)ready();else{img.addEventListener('load',ready,{once:true});img.addEventListener('error',ready,{once:true})}});
}
// Swipe left or right across the entries to move between sections.
var swipe=null;   // var: render() may ask endSwipe() before this line has run
const SWIPE_DISTANCE=64;
function endSwipe(commit){
 const done=swipe;swipe=null;
 if(!done||!done.locked)return;
 const grid=$('grid');
 grid.classList.remove('is-dragging');grid.classList.add('is-released');
 grid.style.translate='';
 setTimeout(()=>grid.classList.remove('is-released'),360);
 if(!commit||Math.abs(done.dx)<SWIPE_DISTANCE)return;
 const next=tabs[tabs.findIndex(tab=>tab.classList.contains('active'))+(done.dx<0?1:-1)];
 if(!next)return;
 clearImageFocus();
 switchArchiveTab(next);
 tapEffect(next,{detail:0});navigator.vibrate?.(8);
}
// Zoomed in, a sideways drag is for looking round a picture, not for changing section.
const zoomed=()=>(window.visualViewport?.scale||1)>1.01;
window.visualViewport?.addEventListener('resize',()=>document.documentElement.classList.toggle('is-zoomed',zoomed()),{passive:true});
$('archiveMain').addEventListener('touchstart',ev=>{
 if(ev.touches.length!==1){endSwipe(false);return}
 if(zoomed())return;
 const touch=ev.touches[0];
 // The screen edges belong to the phone's own back gesture.
 if(touch.clientX<24||touch.clientX>innerWidth-24)return;
 swipe={x:touch.clientX,y:touch.clientY,dx:0,locked:false,id:touch.identifier};
},{passive:true});
$('archiveMain').addEventListener('touchmove',ev=>{
 if(!swipe)return;
 if(ev.touches.length!==1){endSwipe(false);return}
 const touch=ev.touches[0],dx=touch.clientX-swipe.x,dy=touch.clientY-swipe.y;
 if(!swipe.locked){
  if(Math.abs(dy)>12&&Math.abs(dy)>=Math.abs(dx)){swipe=null;return}
  if(Math.abs(dx)<16||Math.abs(dx)<Math.abs(dy)*1.5)return;
  swipe.locked=true;cancelImageHold();$('grid').classList.add('is-dragging');
 }
 swipe.dx=dx;
 // The entries follow the finger, and resist when there is no section on that side.
 const there=tabs[tabs.findIndex(tab=>tab.classList.contains('active'))+(dx<0?1:-1)];
 if(!matchMedia('(prefers-reduced-motion:reduce)').matches)$('grid').style.translate=(dx*(there?.32:.08))+'px 0';
},{passive:true});
$('archiveMain').addEventListener('touchend',()=>endSwipe(true),{passive:true});
$('archiveMain').addEventListener('touchcancel',()=>endSwipe(false),{passive:true});

// Music keeps going through the archive, and the phone's lock screen shows what is playing.
function neighbourTrack(step){
 const tracks=entries.filter(playable),at=tracks.findIndex(x=>x.id===persistentAudio.dataset.entryId);
 return at<0?null:tracks[at+step]||null;
}
// Play another track; a viewer that is showing the current one moves with it.
// autoMove remembers a track the queue moved to by itself (or from the lock screen), so that a file which will not play is passed over.
let autoMove=null,skipped=0;
function followTrack(next,step=1){
 if(!next)return;
 autoMove={id:next.id,step};
 const viewer=$('entryViewer');
 if(viewer.open&&viewer.classList.contains('music-view')&&viewer.dataset.entryId===persistentAudio.dataset.entryId)openEntryViewer(next);
 startAudio(next);
}
persistentAudio.addEventListener('ended',()=>followTrack(neighbourTrack(1)));
persistentAudio.addEventListener('playing',()=>{autoMove=null;skipped=0});
// Offline every file fails, so nothing is skipped then; and never more than three in a row.
persistentAudio.addEventListener('error',()=>{
 const id=persistentAudio.dataset.entryId,move=autoMove;
 if(!move||move.id!==id)return;
 autoMove=null;
 if(navigator.onLine===false||skipped>=3)return;
 const next=trackBeside(id,move.step);
 if(next){skipped++;followTrack(next,move.step)}
});
if(navigator.mediaSession&&window.MediaMetadata){
 const session=navigator.mediaSession;
 const on=(action,handler)=>{try{session.setActionHandler(action,handler)}catch{}};
 // Keep lock-screen metadata in sync with the selected archive entry, including its real cover.
 function updateMediaMetadata(entry){
  if(!entry)return;
  const cover=entry.image_path?imageUrl(entry.image_path):new URL('assets/app-icon-512.png',location.href).href;
  try{
   session.metadata=new MediaMetadata({
    title:entry.title||'Untitled track',
    artist:entry.artist_name||'Jaye Archive',
    album:'Jaye Archive',
    artwork:[{src:cover}]
   });
  }catch(error){console.warn('Could not update media metadata:',error)}
 }
 function updateMediaPosition(){
  const duration=persistentAudio.duration;
  if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(persistentAudio.currentTime))return;
  try{session.setPositionState({duration,playbackRate:persistentAudio.playbackRate||1,position:Math.min(duration,persistentAudio.currentTime)})}catch{}
 }
 persistentAudio.addEventListener('playing',()=>{
  const entry=entries.find(x=>x.id===persistentAudio.dataset.entryId);
  if(!entry)return;
  updateMediaMetadata(entry);
  try{session.playbackState='playing'}catch{}
  on('nexttrack',()=>followTrack(neighbourTrack(1)));
  updateMediaPosition();
 });
 persistentAudio.addEventListener('play',()=>{try{session.playbackState='playing'}catch{}});
 persistentAudio.addEventListener('pause',()=>{try{session.playbackState=persistentAudio.dataset.entryId?'paused':'none'}catch{}});
 ['loadedmetadata','durationchange','timeupdate','seeked'].forEach(name=>persistentAudio.addEventListener(name,updateMediaPosition));
 on('previoustrack',()=>{const back=neighbourTrack(-1);if(persistentAudio.currentTime>3||!back)persistentAudio.currentTime=0;else followTrack(back,-1)});
 on('play',()=>persistentAudio.play().catch(console.warn));
 on('pause',()=>persistentAudio.pause());
 on('stop',stopPlayer);
 on('seekto',details=>{if(Number.isFinite(details.seekTime))persistentAudio.currentTime=details.seekTime});
 persistentAudio.addEventListener('emptied',()=>{if(!persistentAudio.getAttribute('src')){session.metadata=null;try{session.playbackState='none'}catch{}}});
}
document.querySelector('.top .brand-lockup').addEventListener('click',headerLight);
document.querySelector('.top .brand-lockup').addEventListener('click',()=>scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}));
// The archive is public, so it loads once straight away; sign-in is checked when Clerk is ready.
const firstLoad=load();
// A page restored from the back/forward cache fetches again.
addEventListener('pageshow',ev=>{if(ev.persisted)load()});
