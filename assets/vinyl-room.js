(()=>{'use strict';
const $=id=>document.getElementById(id),dialog=$('vinylRoom');
if(!dialog||window.CowcosVinylRoom)return;
let current=null,api=null,lastState='idle';
const time=n=>!Number.isFinite(n)||n<0?'0:00':Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
const safeText=(id,value)=>{const el=$(id);if(el)el.textContent=value||''};
function paint(entry,tracks){
 current=entry;
 const cover=entry.image_path?window.CowcosImageUrl?.(entry.image_path):null;
 // Artwork URLs are supplied by the archive API, never synthesized here.
 const img=$('vinylCover'),label=$('vinylLabelArt');
 if(img){img.hidden=!entry.image_url; if(entry.image_url)img.src=entry.image_url;else img.removeAttribute('src')}
 if(label){if(entry.image_url)label.src=entry.image_url;else label.removeAttribute('src')}
 safeText('vinylTitle',entry.title||'Untitled track');
 safeText('vinylArtist',entry.artist_name||'Jaye Archive');
 const at=tracks.findIndex(x=>x.id===entry.id);
 safeText('vinylIndex',at>=0?String(at+1).padStart(2,'0')+' / '+String(tracks.length).padStart(2,'0'):'');
}
function open(entry,context){
 api=context;paint({...entry,image_url:entry.image_path?context.imageUrl?.(entry.image_path):null},context.tracks||[]);
 if(!dialog.open)dialog.showModal();
 sync({id:entry.id,state:'idle',progress:0,currentTime:0,duration:0,loop:false,entry,tracks:context.tracks||[]});
}
function sync(s){
 if(!dialog.open)return;
 const mine=Boolean(current&&s.id===current.id),playing=mine&&s.state==='playing';
 $('vinylObject').classList.toggle('is-playing',playing);
 $('vinylObject').classList.toggle('is-loading',mine&&s.state==='loading');
 const btn=$('vinylPlay');
 btn.dataset.state=playing?'playing':'paused';
 btn.setAttribute('aria-label',playing?'Pause':mine&&s.state==='loading'?'Loading':'Play');
 safeText('vinylElapsed',time(mine?s.currentTime:0));
 safeText('vinylDuration',time(mine?s.duration:0));
 const seek=$('vinylSeek');seek.value=String(mine?Math.round((s.progress||0)*1000):0);seek.disabled=!mine||!s.duration;
 seek.style.setProperty('--progress',(Number(seek.value)/10)+'%');
 $('vinylRepeat').setAttribute('aria-pressed',String(Boolean(s.loop)));
 const tracks=s.tracks||[],at=tracks.findIndex(x=>x.id===(current&&current.id));
 $('vinylPrev').disabled=at<=0;$('vinylNext').disabled=at<0||at>=tracks.length-1;
 safeText('vinylStatus',mine?(s.state==='playing'?'PLAYING':s.state==='loading'?'BUFFERING':'PAUSED'):'READY');
 lastState=s.state;
}
$('vinylClose').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
$('vinylPlay').addEventListener('click',()=>{if(current&&api)api.toggleAudio(current)});
$('vinylPrev').addEventListener('click',()=>{if(!current||!api)return;const back=api.trackBeside(current.id,-1);if(back){open(back,api);api.startAudio(back)}});
$('vinylNext').addEventListener('click',()=>{if(!current||!api)return;const next=api.trackBeside(current.id,1);if(next){open(next,api);api.startAudio(next)}});
$('vinylRepeat').addEventListener('click',()=>{const audio=$('persistentAudio');audio.loop=!audio.loop;sync({id:audio.dataset.entryId,state:audio.paused?'idle':'playing',progress:audio.duration?audio.currentTime/audio.duration:0,currentTime:audio.currentTime,duration:audio.duration,loop:audio.loop,tracks:api?.tracks||[]})});
$('vinylSeek').addEventListener('input',e=>{const audio=$('persistentAudio');if(audio.dataset.entryId===current?.id&&Number.isFinite(audio.duration))audio.currentTime=audio.duration*Number(e.target.value)/1000});
window.CowcosVinylRoom={open,sync};
})();