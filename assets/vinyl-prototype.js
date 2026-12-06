(()=>{'use strict';
const $=id=>document.getElementById(id),audio=$('prototypeAudio');
const SUPABASE_URL='https://vobfgcrkmsjbqkzhfdsu.supabase.co';
const SUPABASE_KEY='sb_publishable_QZknOPRolkaz-az8Qo62EA_EQF7ufjj';
let client=null,tracks=[],albums=[],selected=null,activeTrack=null;
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const publicUrl=path=>path&&client?client.storage.from('archive-media').getPublicUrl(path).data.publicUrl:'';
function groupAlbums(rows){
 const groups=new Map();
 rows.forEach((entry,i)=>{
  const key=(entry.title||'Untitled track')+'::'+(entry.artist_name||'Unknown artist')+'::'+(entry.image_path||'');
  if(!groups.has(key))groups.set(key,{id:key,title:entry.title||'Untitled track',artist:entry.artist_name||'Unknown artist',art:publicUrl(entry.image_path),tracks:[],sort:i});
  groups.get(key).tracks.push(entry);
 });
 return [...groups.values()];
}
function renderShelf(){
 $('libraryCount').textContent='COLLECTION / '+albums.length+' RECORDS';
 $('shelf').innerHTML=albums.map((a,i)=>'<button class="album" type="button" data-album="'+i+'" aria-label="Open '+safe(a.title)+' by '+safe(a.artist)+'">'+(a.art?'<img loading="lazy" decoding="async" src="'+safe(a.art)+'" alt="">':'<span class="no-art">COWCOS</span>')+'<span class="album-copy">'+safe(a.title)+'<small>'+safe(a.artist)+'</small></span></button>').join('');
 $('shelf').querySelectorAll('[data-album]').forEach(button=>button.addEventListener('click',()=>openAlbum(albums[Number(button.dataset.album)])));
}
function renderTrackList(){
 if(!selected)return;
 $('trackCount').textContent=String(selected.tracks.length).padStart(2,'0')+' TRACKS';
 $('trackList').innerHTML=selected.tracks.map((track,i)=>{
  const current=activeTrack?.id===track.id,playing=current&&!audio.paused&&!audio.ended;
  return '<button class="track" type="button" data-track="'+i+'" aria-current="'+current+'" aria-label="'+(playing?'Pause ':'Play ')+safe(track.title||'Untitled track')+'"><span class="track-name">'+safe(track.title||'Untitled track')+'</span><span class="track-meta"><small>'+(playing?'PLAYING':current?'SELECTED':'TRACK '+String(i+1).padStart(2,'0'))+'</small><span class="track-icon" aria-hidden="true">'+(playing?'Ⅱ':'▶')+'</span></span></button>';
 }).join('');
 $('trackList').querySelectorAll('[data-track]').forEach(button=>button.addEventListener('click',()=>chooseTrack(selected.tracks[Number(button.dataset.track)])));
}
function openAlbum(album){
 audio.pause();audio.removeAttribute('src');audio.dataset.entryId='';
 selected=album;activeTrack=album.tracks[0]||null;
 $('selectedArtwork').src=album.art||'';$('labelArtwork').src=album.art||'';
 $('albumTitle').textContent=album.title;$('albumArtist').textContent=album.artist;
 renderTrackList();$('libraryView').hidden=true;$('detailView').hidden=false;
 requestAnimationFrame(()=>$('detailView').classList.add('is-open'));
 syncState();
}
function chooseTrack(track){
 if(!track)return;
 if(activeTrack?.id===track.id&&audio.dataset.entryId===String(track.id)&&!audio.paused){audio.pause();return}
 activeTrack=track;renderTrackList();play(track);
}
async function play(track){
 if(!track?.audio_path){$('playState').textContent='AUDIO FILE UNAVAILABLE';syncState();return}
 activeTrack=track;audio.dataset.entryId=String(track.id);audio.src=publicUrl(track.audio_path);
 $('playState').textContent='LOADING';renderTrackList();
 try{await audio.play()}catch(error){$('playState').textContent='PLAYBACK UNAVAILABLE';syncState()}
}
function syncState(){
 const playing=!audio.paused&&!audio.ended&&!audio.error;
 $('detailView').classList.toggle('is-playing',playing);$('detailView').classList.toggle('is-paused',!playing);
 $('playButton').innerHTML='<span class="control-icon" aria-hidden="true">'+(playing?'Ⅱ':'▶')+'</span><span class="control-label">'+(playing?'PAUSE':'PLAY')+'</span>';
 $('playButton').setAttribute('aria-label',playing?'Pause selected track':'Play selected track');
 $('playState').textContent=audio.error?'PLAYBACK ERROR':playing?'PLAYING':activeTrack?'READY':'NO TRACK';
 if(selected)renderTrackList();
}
$('playButton').addEventListener('click',()=>{if(!activeTrack)return;if(!audio.paused&&!audio.ended)audio.pause();else if(audio.dataset.entryId===String(activeTrack.id))audio.play().catch(syncState);else play(activeTrack)});
$('backButton').addEventListener('click',()=>{audio.pause();audio.removeAttribute('src');audio.dataset.entryId='';$('detailView').classList.remove('is-open','is-playing');$('detailView').hidden=true;$('libraryView').hidden=false;selected=null;activeTrack=null;syncState()});
['play','playing','pause','ended','error','emptied','loadstart'].forEach(name=>audio.addEventListener(name,syncState));
async function load(){
 try{
  if(!window.supabase||!window.Clerk)throw new Error('Archive libraries are still loading');
  await window.Clerk.load();
  client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{accessToken:async()=>{try{return await window.Clerk.session?.getToken()??null}catch{return null}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await client.from('archive_entries').select('id,kind,title,artist_name,image_path,audio_path,created_at,published').eq('published',true).eq('kind','music').order('created_at',{ascending:false});
  if(error)throw error;
  tracks=(data||[]).filter(row=>row.audio_path);albums=groupAlbums(tracks);
  $('connection').textContent='ARCHIVE CONNECTED';
  if(!albums.length){$('libraryCount').textContent='NO PUBLISHED MUSIC';$('libraryHint').textContent='No published music entries with audio were returned.';return}
  renderShelf();$('libraryHint').textContent='Swipe or scroll the shelf to browse every record';
 }catch(error){
  console.error('[Vinyl prototype]',error);$('connection').textContent='ARCHIVE UNAVAILABLE';$('libraryCount').textContent='COULD NOT LOAD COLLECTION';$('libraryHint').textContent='The prototype could not read published music. Check sign-in, network and archive permissions.';
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load,{once:true});else load();
})();