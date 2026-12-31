// Owner-editable public profile for the existing Jaye popup.
// Uses the site's existing Clerk session and Supabase client; no separate auth system.
(()=>{
 const config=window.JAYE_PROFILE||{name:'Jaye',links:[]};
 const dialog=document.getElementById('jayeProfile');
 const card=dialog?.querySelector('.jp-card');
 if(!dialog||!card)return;
 const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const platforms=['Instagram','X','YouTube','GitHub','Website'];
 const languageOptions=['English','Hindi','Hindi & English','Urdu','Bengali'];
 const defaultLinks=Array.isArray(config.links)?config.links.filter(x=>x&&x.url).map(x=>({label:x.label||'Website',url:x.url})).slice(0,5):[];
 let profile={display_name:config.name||'Jaye',bio:config.bio||'Creator of Jaye',gender:config.gender||'none',language:config.language||'',avatar_path:config.avatar_path||null,social_links:defaultLinks,use_avatar_as_logo:false};
 let isOwner=false,ownerId=null,avatarFile=null,previewUrl=null,removeAvatar=false,saving=false,profileExists=false,profileLoaded=false;
 const genderSymbol=gender=>gender==='male'?'♂':gender==='female'?'♀':gender==='star'?'★':'';
 const iconFor=label=>{
  const key=String(label||'').toLowerCase();
  const paths={
   instagram:'<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor" stroke="none"/>',
   x:'<path d="M5 4h3.3l10.7 16h-3.3L5 4zM19 4l-6.5 7.5M5 20l6.5-7.5"/>',
   youtube:'<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none"/>',
   github:'<path d="M9 19c-4.5 1.4-4.5-2.5-6.3-3m12.6 5v-3.1a2.7 2.7 0 0 0-.8-2.1c2.7-.3 5.5-1.3 5.5-6A4.7 4.7 0 0 0 18.7 6.5 4.3 4.3 0 0 0 18.6 3S17.6 2.7 15 4.4a12.5 12.5 0 0 0-6 0C6.4 2.7 5.4 3 5.4 3a4.3 4.3 0 0 0-.1 3.5 4.7 4.7 0 0 0-1.3 3.3c0 4.7 2.8 5.7 5.5 6a2.7 2.7 0 0 0-.8 2.1V21"/>',
   website:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>'
  };
  const svg=paths[key]||paths.website;
  return '<svg class="jp-social-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+svg+'</svg>';
 };
 const safeHttps=value=>{
  try{const url=new URL(value);return url.protocol==='https:'&&url.hostname?url.href:''}catch{return ''}
 };
 const getLinks=()=>Array.isArray(profile.social_links)?profile.social_links:[];
 const avatarUrl=path=>{
  if(!path)return '';
  try{return client.storage.from('archive-media').getPublicUrl(path).data.publicUrl||''}catch{return ''}
 };
 // The archive overview is derived from the same published entries already loaded for the Feed.
 // It adds no profile fields and makes no extra database request.
 const archiveItems=()=>{
  try{return typeof entries!=='undefined'&&Array.isArray(entries)?entries.filter(item=>item&&item.published!==false):[]}
  catch{return []}
 };
 const archiveDate=value=>{
  if(!value)return '—';
  const stamp=new Date(value);
  return Number.isFinite(stamp.getTime())?new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric'}).format(stamp).toUpperCase():'—';
 };
 // the Feed's own rule: a Spotify cover is already a full address, everything else is a file in storage
 const archiveImageUrl=path=>{try{return imageUrl(path)}catch{return ''}};
 function archiveMarkup(){
  const items=archiveItems();
  const total=items.length;
  let images=0,music=0,notes=0,newest=null,oldest=null,newestTime=-Infinity,oldestTime=Infinity,lastUpdated=0;
  for(const item of items){
   if(item.kind==='image')images++;
   else if(item.kind==='music')music++;
   else if(item.kind==='note')notes++;
   const created=Date.parse(item.created_at);
   const createdTime=Number.isFinite(created)?created:0;
   if(!newest||createdTime>newestTime){newest=item;newestTime=createdTime}
   const olderTime=Number.isFinite(created)?created:Infinity;   // an entry with no valid date is never the first one
   if(!oldest||olderTime<oldestTime){oldest=item;oldestTime=olderTime}
   const updated=Date.parse(item.updated_at||item.created_at);
   if(Number.isFinite(updated)&&updated>lastUpdated)lastUpdated=updated;
  }
  const percent=value=>total?Math.round(value/total*100):0;
  const newestTitle=newest?(String(newest.title||'').trim()||((newest.kind||'entry').toUpperCase()+' ENTRY')):'No entries yet';
  const newestKind=newest?String(newest.kind||'entry').toUpperCase():'—';
  const newestImage=newest?archiveImageUrl(newest.image_path):'';
  const latestVisual=newestImage
   ?'<span class="jp-latest-thumb"><img src="'+esc(newestImage)+'" alt="" loading="lazy"></span>'
   :'<span class="jp-latest-thumb jp-latest-placeholder" aria-hidden="true">'+(newestKind==='MUSIC'?'♫':newestKind==='NOTE'?'Aa':'＋')+'</span>';
  const room=roomSettings();
  window.JAYE_ROOM=room;
  const bar=[['image',images],['note',notes],['music',music]].map(([kind,value])=>'<span class="jp-fingerprint-'+kind+'" style="width:'+percent(value)+'%"></span>').join('');
  return '<section class="jp-archive" aria-label="Archive overview">'+
   '<div class="jp-zone jp-index"><div class="jp-archive-heading"><span>ARCHIVE INDEX</span><strong>'+String(total).padStart(2,'0')+' ENTRIES</strong></div>'+
   '<div class="jp-archive-stats" aria-label="Published archive counts">'+
    '<div class="jp-archive-stat"><strong>'+images+'</strong><span>IMAGES</span></div>'+
    '<div class="jp-archive-stat"><strong>'+music+'</strong><span>MUSIC</span></div>'+
    '<div class="jp-archive-stat"><strong>'+notes+'</strong><span>NOTES</span></div>'+
   '</div>'+
   '<div class="jp-fingerprint"><div class="jp-section-label"><span>COLLECTION FINGERPRINT</span><span>100% TOTAL</span></div>'+
    '<div class="jp-fingerprint-bar" role="img" aria-label="Collection mix: '+percent(images)+' percent visual, '+percent(notes)+' percent text, '+percent(music)+' percent sound">'+bar+'</div>'+
    '<div class="jp-fingerprint-legend">'+
     '<span><i class="jp-legend-image"></i>VISUAL '+percent(images)+'%</span>'+
     '<span><i class="jp-legend-note"></i>TEXT '+percent(notes)+'%</span>'+
     '<span><i class="jp-legend-music"></i>SOUND '+percent(music)+'%</span>'+
    '</div></div></div>'+
   '<div class="jp-zone jp-latest"><div class="jp-section-label"><span>LATEST ADDITION</span><span>'+(newest?archiveDate(newest.created_at):'—')+'</span></div>'+
    '<div class="jp-latest-card">'+latestVisual+'<div class="jp-latest-copy"><span>'+esc(newestKind)+'</span><strong>'+esc(newestTitle)+'</strong></div></div>'+
    (room.enabled?'<div class="jp-room-wrap"><button type="button" class="jp-room" data-go="room">'+esc(room.label)+'</button></div>':'')+(isOwner?'<div class="jp-room-edit-wrap"><button type="button" class="jp-room-edit" data-edit-room>Edit room</button></div>':'')+'</div>'+
   (window.NAVONE_SKY?window.NAVONE_SKY.markup(items):'')+
   '<div class="jp-zone jp-chronology">'+
    '<div><span>FIRST ENTRY</span><strong>'+(oldest?archiveDate(oldest.created_at):'—')+'</strong></div>'+
    '<div><span>LAST UPDATED</span><strong>'+(lastUpdated?archiveDate(lastUpdated):'—')+'</strong></div>'+
   '</div></section>';
 }
 // "Visit in room": the label, whether it shows, and the room's pages are set in assets/profile.js (config.room).
 // A saved profile may carry the same shape later as profile.room, which then takes priority.
 const roomSettings=()=>{
  const base=config.room&&typeof config.room==='object'?config.room:{};
  const saved=profile.room&&typeof profile.room==='object'?profile.room:{};
  const merged={...base,...saved};
  return {enabled:merged.enabled!==false,label:String(merged.label||'').trim().slice(0,40)||'Visit in room',pages:Array.isArray(merged.pages)?merged.pages:[]};
 };

 // Owner-only Room editor. Drafts remain local until the dedicated RPC accepts them.
 const roomEditor=document.createElement('dialog');
 roomEditor.id='jayeRoomEditor';roomEditor.className='jp-editor jp-room-editor';roomEditor.setAttribute('aria-labelledby','jpRoomEditorTitle');
 roomEditor.innerHTML='<form class="jp-editor-form" novalidate><header class="jp-editor-head"><h2 id="jpRoomEditorTitle">Edit room</h2><button type="button" class="jp-editor-close" data-room-cancel aria-label="Close">×</button></header><div class="jp-panel"><label class="jp-field"><span>Room button label</span><input id="jrLabel" maxlength="40" required></label><label class="jp-brand-toggle"><input id="jrEnabled" type="checkbox"><span>Show room on profile</span></label></div><div id="jrPages"></div><button type="button" id="jrAddPage" class="jp-text-action">+ Add page</button><p class="jp-editor-error" id="jrError" role="alert" hidden></p><footer class="jp-editor-foot"><button type="button" class="jp-cancel" data-room-cancel>Cancel</button><button type="submit" class="jp-save">Save room</button></footer></form>';
 document.body.append(roomEditor);
 const roomForm=roomEditor.querySelector('form'),roomRows=roomEditor.querySelector('#jrPages'),roomError=roomEditor.querySelector('#jrError'),roomSave=roomEditor.querySelector('.jp-save');
 const roomLabel=roomEditor.querySelector('#jrLabel'),roomEnabled=roomEditor.querySelector('#jrEnabled');
 const roomEsc=esc;
 const roomFields=(page,index)=>'<details class="jr-edit-page" name="jr-page" data-room-page><summary><strong>Page '+(index+1)+'</strong><span data-page-name>'+roomEsc(page.title||'')+'</span></summary><label class="jp-field"><span>Title</span><input data-title maxlength="100" value="'+roomEsc(page.title||'')+'" required></label><div class="jr-media-edit"><div class="jr-thumb" data-thumb hidden></div><div class="jp-avatar-actions"><label class="jp-file-label">Choose photo<input class="jr-file" type="file" data-upload="image" accept="image/jpeg,image/png,image/webp,image/avif,image/gif"></label><label class="jp-file-label">Choose video<input class="jr-file" type="file" data-upload="video" accept="video/mp4"></label><button type="button" class="jp-text-action" data-clear-media>Remove</button><small data-media-note>Video: MP4, up to 30 MB</small></div></div><details class="jr-link"><summary>Use a link instead</summary><label class="jp-field"><span>Image path or HTTPS URL</span><input data-image maxlength="2048" value="'+roomEsc(page.image||'')+'" placeholder="/assets/... or https://..."></label><label class="jp-field"><span>Video path or HTTPS URL</span><input data-video maxlength="2048" value="'+roomEsc(page.video||'')+'" placeholder="/assets/... or https://..."></label></details><label class="jp-field"><span>Caption</span><input data-caption maxlength="240" value="'+roomEsc(page.caption||'')+'"></label><label class="jp-field"><span>Text</span><textarea data-text maxlength="5000" rows="3">'+roomEsc(page.text||'')+'</textarea></label><div class="jr-page-tools"><button type="button" data-up aria-label="Move page up">↑</button><button type="button" data-down aria-label="Move page down">↓</button><button type="button" class="jr-delete" data-remove-page>Delete page</button></div></details>';
 function roomDraftFromUI(){
  const pages=[...roomRows.querySelectorAll('[data-room-page]')].map(row=>({
   title:row.querySelector('[data-title]').value.trim(),
   image:row.querySelector('[data-image]').value.trim(),
   video:row.querySelector('[data-video]').value.trim(),
   caption:row.querySelector('[data-caption]').value.trim(),
   text:row.querySelector('[data-text]').value
  }));
  if(pages.length>12)throw new Error('A Room can have at most 12 pages.');
  if(!roomLabel.value.trim())throw new Error('Add a Room button label.');
  for(const [i,p] of pages.entries()){
   if(!p.title)throw new Error('Add a title to page '+(i+1)+'.');
   if(p.image&&p.video)throw new Error('Use either an image or a video on page '+(i+1)+', not both.');
   for(const value of [p.image,p.video])if(value){if(value.startsWith('/')){if(value.startsWith('//')||value.includes('..')||value.includes('\\'))throw new Error('Use a safe site-relative media path.')}else{let url;try{url=new URL(value)}catch{throw new Error('Media must use a site path or HTTPS URL.')}if(url.protocol!=='https:'||!url.hostname||url.username||url.password)throw new Error('Media must use a safe HTTPS URL.')}}
  }
  return {enabled:roomEnabled.checked,label:roomLabel.value.trim(),pages};
 }
 // Files chosen here go to archive-media/room/. One that ends up in no saved page is removed again.
 const roomUploads=new Set();
 let roomSession=0,roomBusy=false,roomTried=false;
 const roomFolder=()=>{try{return client.storage.from('archive-media').getPublicUrl('room/').data.publicUrl}catch{return ''}};
 const roomPaths=pages=>{
  const folder=roomFolder();
  return !folder?[]:(pages||[]).flatMap(page=>[page?.image,page?.video]).filter(url=>typeof url==='string'&&url.startsWith(folder)).map(url=>'room/'+url.slice(folder.length));
 };
 async function removeRoomFiles(paths){
  if(!paths.length)return;
  try{const {error}=await client.storage.from('archive-media').remove(paths);if(error)throw error}
  catch(error){console.warn('Unused Room files could not be removed:',error)}
 }
 function showRoomMedia(row){
  const box=row.querySelector('[data-thumb]'),image=row.querySelector('[data-image]').value.trim(),video=row.querySelector('[data-video]').value.trim();
  box.hidden=!image&&!video;
  box.innerHTML=image?'<img src="'+roomEsc(image)+'" alt="">':video?'<video src="'+roomEsc(video)+'" muted playsinline preload="metadata"></video>':'';
  row.querySelector('[data-clear-media]').hidden=box.hidden;
 }
 function setRoomBusy(busy){
  roomBusy=busy;
  roomForm.querySelectorAll('[data-upload],[data-clear-media],[data-up],[data-down],[data-remove-page],#jrAddPage,.jp-save').forEach(control=>control.disabled=busy);
 }
 async function uploadRoomFile(input){
  const file=input.files?.[0];if(!file||roomBusy)return;
  const row=input.closest('[data-room-page]'),note=row.querySelector('[data-media-note]'),hint=note.textContent,kind=input.dataset.upload,session=roomSession;
  const types=kind==='video'?{'video/mp4':'mp4'}:{'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif','image/gif':'gif'};
  const fail=message=>{roomError.textContent=message;roomError.hidden=false};
  roomError.hidden=true;
  if(!types[file.type]){input.value='';fail(kind==='video'?'Choose an MP4 video.':'Choose a JPG, PNG, WebP, AVIF or GIF photo.');return}
  if(file.size>30*1024*1024){input.value='';fail('The file must be 30 MB or smaller.');return}
  setRoomBusy(true);note.textContent='Uploading…';
  try{
   const bytes=await file.arrayBuffer().catch(()=>{throw new Error('This phone could not read that file. Pick it again from the gallery.')});
   let media=new Blob([bytes],{type:file.type});
   if(kind==='image'&&file.type!=='image/gif')media=await shrinkPhoto(media,1600);
   const token=globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
   const path='room/'+token+'.'+types[media.type];
   const upload=await client.storage.from('archive-media').upload(path,media,{cacheControl:'3600',upsert:false,contentType:media.type});
   if(upload.error)throw new Error('The upload failed. ('+upload.error.message+')');
   if(session!==roomSession){removeRoomFiles([path]);return}            // the editor was closed meanwhile
   roomUploads.add(path);
   row.querySelector('[data-image]').value=kind==='image'?client.storage.from('archive-media').getPublicUrl(path).data.publicUrl:'';
   row.querySelector('[data-video]').value=kind==='video'?client.storage.from('archive-media').getPublicUrl(path).data.publicUrl:'';
   showRoomMedia(row);
  }catch(error){console.error('Room upload failed:',error);if(session===roomSession)fail(error?.message||'The upload failed. Please try again.')}
  finally{input.value='';note.textContent=hint;if(session===roomSession)setRoomBusy(false)}
 }
 roomRows.addEventListener('change',event=>{
  if(event.target.matches('[data-upload]'))uploadRoomFile(event.target);
  else if(event.target.matches('[data-image],[data-video]'))showRoomMedia(event.target.closest('[data-room-page]'));
 });
 roomRows.addEventListener('input',event=>{
  if(event.target.matches('[data-title]'))event.target.closest('[data-room-page]').querySelector('[data-page-name]').textContent=event.target.value;
 });
 roomRows.addEventListener('click',event=>{
  const clear=event.target.closest('[data-clear-media]');if(!clear)return;
  const row=clear.closest('[data-room-page]');
  row.querySelector('[data-image]').value='';row.querySelector('[data-video]').value='';showRoomMedia(row);
 });
 roomEditor.addEventListener('close',()=>{
  roomSession++;
  // After a save that failed, the server may still have taken it, so the files stay.
  if(!roomTried)removeRoomFiles([...roomUploads]);
  roomUploads.clear();setRoomBusy(false);
 });
 function renderRoomRows(pages){
  roomRows.innerHTML=pages.map(roomFields).join('');
  roomRows.querySelectorAll('[data-room-page]').forEach(showRoomMedia);
  roomRows.querySelectorAll('[data-up]').forEach(button=>button.addEventListener('click',()=>{const row=button.closest('[data-room-page]');if(row.previousElementSibling)row.parentNode.insertBefore(row,row.previousElementSibling);renumberRoomRows()}));
  roomRows.querySelectorAll('[data-down]').forEach(button=>button.addEventListener('click',()=>{const row=button.closest('[data-room-page]');if(row.nextElementSibling)row.parentNode.insertBefore(row.nextElementSibling,row);renumberRoomRows()}));
  roomRows.querySelectorAll('[data-remove-page]').forEach(button=>button.addEventListener('click',()=>{button.closest('[data-room-page]').remove();renumberRoomRows()}));
 }
 function renumberRoomRows(){roomRows.querySelectorAll('[data-room-page] summary strong').forEach((node,i)=>node.textContent='Page '+(i+1))}
 // An editor filled with the stand-in values would overwrite the saved profile on Save, so it opens only once the real one is here.
 let opening=false;
 async function whenLoaded(open){
  if(opening)return;                                      // a second tap while the profile is on its way
  opening=true;
  try{
   if(!profileLoaded){
    await loadProfile();
    if(!dialog.open)return;                               // closed while waiting
    if(!profileLoaded){alert('Your saved profile could not be loaded. Check your connection and try again.');return}
   }
   open();
  }finally{opening=false}
 }
 function openRoomEditor(){
  if(!isOwner)return;
  const current=roomSettings();
  roomLabel.value=current.label;roomEnabled.checked=current.enabled;
  renderRoomRows(current.pages);
  if(current.pages.length===1)roomRows.firstElementChild.open=true;
  roomError.hidden=true;roomError.textContent='';roomTried=false;
  roomEditor.showModal();
 }
 card.addEventListener('click',event=>{if(event.target.closest('[data-edit-room]'))whenLoaded(openRoomEditor)});
 roomEditor.querySelectorAll('[data-room-cancel]').forEach(button=>button.addEventListener('click',()=>roomEditor.close()));
 roomEditor.addEventListener('click',event=>{if(event.target===roomEditor)roomEditor.close()});
 roomEditor.querySelector('#jrAddPage').addEventListener('click',()=>{
  if(roomRows.children.length>=12){roomError.textContent='A Room can have at most 12 pages.';roomError.hidden=false;return}
  const pages=[...roomRows.querySelectorAll('[data-room-page]')].map(row=>({title:row.querySelector('[data-title]').value,image:row.querySelector('[data-image]').value,video:row.querySelector('[data-video]').value,caption:row.querySelector('[data-caption]').value,text:row.querySelector('[data-text]').value}));
  pages.push({title:'',image:'',video:'',caption:'',text:''});renderRoomRows(pages);
  roomRows.lastElementChild.open=true;roomRows.lastElementChild.scrollIntoView({block:'nearest'});
 });
 roomForm.addEventListener('submit',async event=>{
  event.preventDefault();if(saving||roomBusy||!isOwner||!ownerId)return;
  let draft;try{draft=roomDraftFromUI()}catch(error){
   roomError.textContent=error.message;roomError.hidden=false;
   const wrong=roomRows.children[Number(/page (\d+)/i.exec(error.message)?.[1])-1];if(wrong)wrong.open=true;   // show the page the message is about
   return}
  saving=true;roomSave.disabled=true;roomSave.textContent='Saving…';roomError.hidden=true;
  const before=roomPaths(profile.room?.pages);roomTried=true;
  try{
   const result=await client.rpc('save_archive_room',{p_room:draft,p_display_name:(profile.display_name||config.name||'Jaye').trim().slice(0,40)});
   if(result.error)throw result.error;
   profileVersion++;profile.room=result.data;profileExists=true;
   const used=new Set(roomPaths(draft.pages));
   removeRoomFiles([...new Set([...before,...roomUploads])].filter(path=>!used.has(path)));
   roomUploads.clear();render();roomEditor.close();
  }catch(error){console.error('Room save failed:',error);roomError.textContent=error?.message||'Room could not be saved. Please try again.';roomError.hidden=false}
  finally{saving=false;roomSave.disabled=false;roomSave.textContent='Save room'}
 });

 const headerMark=document.querySelector('.top .brand-mark');
 function syncHeaderLogo(image){
  if(!headerMark)return;
  const enabled=profile.use_avatar_as_logo===true&&Boolean(image);
  headerMark.classList.toggle('is-profile-photo',enabled);
  let photo=headerMark.querySelector('.brand-mark-photo');
  if(enabled){
   if(!photo){
    photo=document.createElement('img');
    photo.className='brand-mark-photo';
    photo.alt='';
    photo.setAttribute('aria-hidden','true');
    photo.draggable=false;
    headerMark.append(photo);
   }
   if(photo.getAttribute('src')!==image)photo.src=image;
  }else if(photo){
   photo.remove();
  }
 }

 function render(){
  const name=profile.display_name||config.name||'Jaye';
  const initial=Array.from(name.trim())[0]?.toUpperCase()||'J';
  const image=avatarUrl(profile.avatar_path);
  syncHeaderLogo(image);
  const gender=genderSymbol(profile.gender);
  const links=getLinks().filter(link=>link&&safeHttps(link.url)).slice(0,5);
  const instagram=links.find(link=>String(link.label||'').toLowerCase()==='instagram');
  const socialAnchor=(link,extraClass='')=>'<a class="jp-link '+extraClass+'" href="'+esc(safeHttps(link.url))+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(link.label||'Website')+'" title="'+esc(link.label||'Website')+'">'+iconFor(link.label)+'</a>';
  // Every link sits in the top row; Instagram stays next to the close button.
  const topLinks=links.filter(link=>link!==instagram).map(link=>socialAnchor(link)).join('')+(instagram?socialAnchor(instagram,'jp-instagram-top'):'');
  const extraFacts=[config.status?'<div class="jp-row"><dt>Status</dt><dd>'+esc(config.status)+'</dd></div>':'',...(Array.isArray(config.extras)?config.extras.map(item=>item&&item.label&&item.value?'<div class="jp-row"><dt>'+esc(item.label)+'</dt><dd>'+esc(item.value)+'</dd></div>':''):[])].join('');
  card.innerHTML=
   (topLinks?'<div class="jp-links jp-top-links" aria-label="Social links">'+topLinks+'</div>':'')+
   '<button type="button" class="jn-x" data-close aria-label="Close profile">'+
    '<svg class="jn-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button>'+
   '<button type="button" class="jp-edit" data-edit-profile '+(isOwner?'':'hidden')+' aria-label="Edit profile">Edit</button>'+
   '<section class="jp-zone jp-identity-zone">'+(image?'<img class="jp-wash" src="'+esc(image)+'" alt="" aria-hidden="true">':'')+'<div class="jp-head"><span class="jp-avatar" aria-hidden="true">'+(image?'<img src="'+esc(image)+'" alt="">':'<span>'+esc(initial)+'</span>')+'</span>'+
    '<div class="jp-identity"><div class="jp-name-row"><h2>'+esc(name)+'</h2>'+(gender?'<span class="jp-gender" aria-label="'+(profile.gender==='male'?'Male':profile.gender==='star'?'Prefers not to say':'Female')+'">'+gender+'</span>':'')+'</div>'+
    (profile.language?'<p class="jp-language">'+esc(profile.language)+'</p>':'')+
     '</div></div>'+
   (profile.bio?'<p class="jp-bio">'+esc(profile.bio)+'</p>':'')+
   (extraFacts?'<dl class="jp-facts">'+extraFacts+'</dl>':'')+
   '</section>'+
   archiveMarkup();
 }
 function linksForEditor(){
  const current=getLinks();
  return current.length?current.map(x=>({label:platforms.includes(x.label)?x.label:'Website',url:x.url||''})): [];
 }
 const editor=document.createElement('dialog');
 editor.id='jayeProfileEditor';editor.className='jp-editor';editor.setAttribute('aria-labelledby','jpEditorTitle');
 editor.innerHTML=
  '<form class="jp-editor-form" novalidate>'+
   '<header class="jp-editor-head"><h2 id="jpEditorTitle">Edit profile</h2><button type="button" class="jp-editor-close" data-cancel aria-label="Close">×</button></header>'+
   '<div class="jp-panel"><section class="jp-editor-avatar"><span class="jp-preview" id="jpPreview"><span id="jpPreviewInitial">J</span></span><div class="jp-avatar-actions"><label class="jp-file-label" for="jpAvatarFile">Change picture</label><input id="jpAvatarFile" type="file" accept="image/jpeg,image/png,image/webp,image/avif"><button type="button" id="jpRemoveAvatar" class="jp-text-action">Remove</button></div></section>'+
   '<label class="jp-brand-toggle"><input id="jpUseAvatarAsLogo" type="checkbox"><span>Use profile photo as logo</span><small>Shows your photo in the header</small></label></div>'+
   '<div class="jp-panel">'+
   '<label class="jp-field"><span>Display name</span><input id="jpDisplayName" maxlength="40" required autocomplete="name"></label>'+
   '<label class="jp-field"><span>Bio</span><textarea id="jpBio" maxlength="160" rows="2" placeholder="A short introduction"></textarea></label>'+
   '<div class="jp-pair"><label class="jp-field"><span>Gender symbol</span><select id="jpGender"><option value="none">Hidden</option><option value="male">Male ♂</option><option value="female">Female ♀</option><option value="star">Rather not say ★</option></select></label>'+
   '<label class="jp-field"><span>Language</span><select id="jpLanguage"><option value="">Not specified</option><option>English</option><option>Hindi</option><option>Hindi &amp; English</option><option>Urdu</option><option>Bengali</option><option value="Other">Other</option></select><input id="jpLanguageOther" class="jp-language-other" maxlength="60" placeholder="Enter language" hidden></label></div></div>'+
   '<section class="jp-social-editor jp-panel"><div class="jp-social-head"><span>Social links</span><button type="button" id="jpAddLink">+ Add link</button></div><div id="jpLinkRows"></div></section>'+
   '<p class="jp-editor-error" id="jpEditorError" role="alert" hidden></p>'+
   '<footer class="jp-editor-foot"><button type="button" class="jp-cancel" data-cancel>Cancel</button><button type="submit" class="jp-save">Save changes</button></footer>'+
  '</form>';
 document.body.append(editor);
 const form=editor.querySelector('form'),rows=editor.querySelector('#jpLinkRows'),fileInput=editor.querySelector('#jpAvatarFile');
 const errorBox=editor.querySelector('#jpEditorError'),preview=editor.querySelector('#jpPreview');
 const displayName=editor.querySelector('#jpDisplayName'),bio=editor.querySelector('#jpBio'),gender=editor.querySelector('#jpGender');
 const language=editor.querySelector('#jpLanguage'),languageOther=editor.querySelector('#jpLanguageOther');
 const useAvatarAsLogo=editor.querySelector('#jpUseAvatarAsLogo');
 const saveButton=editor.querySelector('.jp-save'),addLink=editor.querySelector('#jpAddLink');
 function setError(message){errorBox.textContent=message||'';errorBox.hidden=!message}
 function clearPreviewUrl(){if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null}}
 function showPreview(url){
  const current=url||(removeAvatar?'':avatarUrl(profile.avatar_path));
  preview.innerHTML=current?'<img src="'+esc(current)+'" alt="">':'<span id="jpPreviewInitial">'+esc((displayName.value.trim()[0]||profile.display_name||'J').toUpperCase())+'</span>';
 }
 function addLinkRow(link){
  if(rows.children.length>=5)return;
  const row=document.createElement('div');row.className='jp-social-edit-row';
  const select=document.createElement('select');select.setAttribute('aria-label','Social platform');
  platforms.forEach(label=>{const option=document.createElement('option');option.value=label;option.textContent=label;select.append(option)});
  select.value=platforms.includes(link?.label)?link.label:'Website';
  const input=document.createElement('input');input.type='url';input.inputMode='url';input.placeholder='https://';input.setAttribute('aria-label','Social link URL');input.value=link?.url||'';
  const remove=document.createElement('button');remove.type='button';remove.className='jp-remove-link';remove.textContent='×';remove.setAttribute('aria-label','Remove link');
  remove.addEventListener('click',()=>{row.remove();addLink.disabled=rows.children.length>=5});
  row.append(select,input,remove);rows.append(row);addLink.disabled=rows.children.length>=5;
 }
 function populateEditor(){
  displayName.value=profile.display_name||config.name||'Jaye';bio.value=profile.bio||'';
  gender.value=['male','female','star'].includes(profile.gender)?profile.gender:'none';
  useAvatarAsLogo.checked=profile.use_avatar_as_logo===true;
  const currentLanguage=profile.language||'';
  if(languageOptions.includes(currentLanguage)){language.value=currentLanguage;languageOther.hidden=true;languageOther.value=''}
  else if(currentLanguage){language.value='Other';languageOther.hidden=false;languageOther.value=currentLanguage}
  else{language.value='';languageOther.hidden=true;languageOther.value=''}
  rows.replaceChildren();linksForEditor().forEach(addLinkRow);
  clearPreviewUrl();fileInput.value='';avatarFile=null;removeAvatar=false;setError('');showPreview('');
 }
 function openEditor(){
  if(!isOwner)return;
  populateEditor();
  if(!editor.open)editor.showModal();
 }
 dialog.addEventListener('click',event=>{if(event.target.closest('[data-edit-profile]'))whenLoaded(openEditor)});
 dialog.addEventListener('close',()=>{if(editor.open)editor.close()});
 editor.querySelectorAll('[data-cancel]').forEach(button=>button.addEventListener('click',()=>editor.close()));
 editor.addEventListener('click',event=>{if(event.target===editor)editor.close()});
 editor.addEventListener('cancel',()=>setError(''));
 editor.addEventListener('close',()=>{clearPreviewUrl();avatarFile=null;});
 addLink.addEventListener('click',()=>{addLinkRow({label:'Instagram',url:''});setError('')});
 language.addEventListener('change',()=>{languageOther.hidden=language.value!=='Other';if(language.value!=='Other')languageOther.value=''});
 displayName.addEventListener('input',()=>{if(!avatarFile&&!profile.avatar_path&&!removeAvatar)showPreview('')});
 fileInput.addEventListener('change',()=>{
  const file=fileInput.files?.[0];if(!file)return;
  const allowed=['image/jpeg','image/png','image/webp','image/avif'];
  if(!allowed.includes(file.type)){fileInput.value='';setError('Choose a JPG, PNG, WebP or AVIF image.');return}
  if(file.size>30*1024*1024){fileInput.value='';setError('The image must be 30 MB or smaller.');return}
  // Read now, while the phone still lets this page open the file: a photo from a cloud-backed gallery can
  // become unreadable later, and the upload then fails without ever reaching the server.
  avatarFile=file.arrayBuffer().then(bytes=>new Blob([bytes],{type:file.type}));avatarFile.catch(()=>{});
  removeAvatar=false;
  clearPreviewUrl();previewUrl=URL.createObjectURL(file);showPreview(previewUrl);setError('');
 });
 editor.querySelector('#jpRemoveAvatar').addEventListener('click',()=>{
  avatarFile=null;fileInput.value='';removeAvatar=true;useAvatarAsLogo.checked=false;showPreview('');setError('');
 });
 function collectLinks(){
  const result=[];
  rows.querySelectorAll('.jp-social-edit-row').forEach(row=>{
   const label=row.querySelector('select').value,raw=row.querySelector('input').value.trim();
   if(!raw)return;
   const candidate=/^[a-z][a-z0-9+.-]*:/i.test(raw)?raw:'https://'+raw;
   const normalized=safeHttps(candidate);
   if(!normalized)throw new Error('Enter a valid HTTPS URL for '+label+'.');
   result.push({label,url:normalized});
  });
  return result;
 }
 // A phone camera photo is often past the 5 MB limit and far bigger than the profile ever shows, so it is scaled
 // down before it is sent. A small picture, or one this browser cannot redraw, goes up as it is.
 async function shrinkPhoto(file,side=1024){
  try{
   const bitmap=await createImageBitmap(file);
   const scale=Math.min(1,side/Math.max(bitmap.width,bitmap.height));
   if(scale===1&&file.size<=1024*1024){bitmap.close();return file}
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
   bitmap.close();
   const smaller=await new Promise(done=>canvas.toBlob(done,'image/webp',.86));
   return smaller&&smaller.size<file.size?smaller:file;
  }catch{return file}
 }
 async function save(){
  if(saving)return;
  if(!isOwner||!ownerId){setError('NavOne access is required to save profile changes.');return}
  const name=displayName.value.trim(),about=bio.value.trim();
  if(!name){setError('Add a display name before saving.');displayName.focus();return}
  let socialLinks,lang;
  try{socialLinks=collectLinks();lang=language.value==='Other'?languageOther.value.trim():language.value}
  catch(error){setError(error.message);return}
  if(lang.length>60){setError('Language must be 60 characters or fewer.');return}
  saving=true;saveButton.disabled=true;saveButton.textContent='Saving…';setError('');
  // Read the whole form before the first wait: closing and reopening the editor refills it.
  const sex=gender.value,asLogo=useAvatarAsLogo.checked;
  let uploadedPath=null,keepUpload=false;
  const oldAvatar=profile.avatar_path||null;
  let nextAvatar=removeAvatar?null:oldAvatar;
  try{
   if(avatarFile){
    const picked=await avatarFile.catch(()=>{throw new Error('This phone could not read that photo. Pick it again from the gallery.')});
    const photo=await shrinkPhoto(picked);
    if(photo.size>5*1024*1024)throw new Error('This photo could not be made smaller than 5 MB. Choose another one.');
    const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif'}[photo.type];
    const imageToken=globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
    uploadedPath='profile/avatar-'+imageToken+'.'+ext;
    const upload=await client.storage.from('archive-media').upload(uploadedPath,photo,{cacheControl:'3600',upsert:false,contentType:photo.type});
    if(upload.error)throw /row-level security|unauthorized/i.test(upload.error.message||'')?new Error('The database is not allowing photo uploads yet, so nothing was saved.'):new Error('The photo upload failed, so nothing was saved. ('+upload.error.message+')');
    nextAvatar=uploadedPath;
   }
   if(asLogo&&!nextAvatar)throw new Error('Add a profile picture before using it as the header logo.');
   let {data:saved,error}=await client.rpc('save_archive_profile',{
    p_display_name:name,
    p_bio:about,
    p_gender:sex,
    p_language:lang,
    p_avatar_path:nextAvatar,
    p_social_links:socialLinks,
    p_use_avatar_as_logo:asLogo
   });
   // No database code means the reply may have been lost after the save: look before removing the new photo.
   if(error&&uploadedPath&&!error.code){
    const check=await client.from('archive_profiles').select('display_name,bio,gender,language,avatar_path,social_links,use_avatar_as_logo').limit(1).maybeSingle();
    if(check.error){keepUpload=true;throw new Error('The save could not be confirmed. Check your connection and refresh before trying again.')}
    if(check.data?.avatar_path===uploadedPath){saved=check.data;error=null}
   }
   if(error)throw error;
   // The reply has no Room in it, so it is laid over what is already here.
   profileVersion++;profile={...profile,...saved};profileExists=true;
   if(oldAvatar&&oldAvatar!==nextAvatar&&oldAvatar.startsWith('profile/')){
    const removed=await client.storage.from('archive-media').remove([oldAvatar]);
    if(removed.error)console.warn('Old profile image could not be removed:',removed.error);
   }
   render();editor.close();
  }catch(error){
   if(uploadedPath&&!keepUpload){
    try{
     const cleanup=await client.storage.from('archive-media').remove([uploadedPath]);
     if(cleanup.error)console.warn('Temporary profile image could not be removed after save failure.');
    }catch{console.warn('Temporary profile image cleanup failed after save failure.')}
   }
   console.error('Profile save failed:',error);
   setError(/archive_profiles_gender_check/.test(error?.message||'')?'The star option is not switched on in the database yet.':error?.message||'Profile could not be saved. Please try again.');
  }finally{
   saving=false;saveButton.disabled=false;saveButton.textContent='Save changes';
  }
 }
 form.addEventListener('submit',event=>{event.preventDefault();save()});
 let ownerCheckSequence=0,checkedUserId;
 async function syncOwner(user){
  // Clerk calls its listeners again on every session refresh, every few seconds. The same person keeps what they have open.
  // undefined means Clerk is mid-transition.
  if(user===undefined||(user?.id??null)===checkedUserId)return;
  checkedUserId=user?.id??null;
  const sequence=++ownerCheckSequence;
  ownerId=user?.id||null;
  isOwner=false;
  if(editor.open)editor.close();
  if(roomEditor.open)roomEditor.close();
  render();
  if(ownerId){
   try{
    const result=await client.rpc('archive_owner_status');
    if(sequence!==ownerCheckSequence)return;
    isOwner=!result.error&&result.data===true;
    if(result.error)checkedUserId=undefined;              // ask again at Clerk's next call
   }catch(error){
    if(sequence!==ownerCheckSequence)return;
    checkedUserId=undefined;
    console.warn('Profile owner check failed:',error);
   }
  }
  if(sequence!==ownerCheckSequence)return;
  if(!isOwner&&editor.open)editor.close();
  if(!isOwner&&roomEditor.open)roomEditor.close();
  render();
 }
 // One read at a time: every caller shares the request in flight. A read that was overtaken by a save is thrown away.
 let profileRequest=null,profileVersion=0;
 function loadProfile(){
  if(profileRequest)return profileRequest;
  const version=profileVersion;
  profileRequest=(async()=>{
   try{
    const result=await client.from('archive_profiles').select('display_name,bio,gender,language,avatar_path,social_links,use_avatar_as_logo,room').limit(1).maybeSingle();
    if(result.error)throw result.error;
    if(result.data&&version===profileVersion){profile={...profile,...result.data};profileExists=true;}
    profileLoaded=true;
   }catch(error){console.warn('Saved profile is not available yet; using the current profile defaults.',error)}
   finally{profileRequest=null}
   render();
  })();
  return profileRequest;
 }
 loadProfile();
 // Back online while a doomed read is still in flight: let it end, then try again.
 window.addEventListener('online',()=>{Promise.resolve(profileRequest).then(()=>{if(!profileLoaded)loadProfile()})});
 // Keep the profile overview in sync with the Feed's published-entry list.
 window.addEventListener('cowcos:archive-updated',render);
 window.addEventListener('load',render,{once:true});
 window.addEventListener('load',async()=>{
  try{
   await window.Clerk.load();
   // Subscribe before the first owner RPC so account changes cannot be missed.
   window.Clerk.addListener(({user})=>{syncOwner(user).catch(error=>console.error('Profile auth update failed:',error))});
   await syncOwner(window.Clerk.user||null);
  }catch(error){console.warn('Profile editing is unavailable until sign-in is ready.',error)}
 },{once:true});
 render();
})();