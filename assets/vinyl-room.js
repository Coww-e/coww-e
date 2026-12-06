(()=>{'use strict';
const $=id=>document.getElementById(id),dialog=$('vinylRoom');
if(!dialog||window.CowcosVinylRoom)return;
let current=null,api=null;
const time=n=>!Number.isFinite(n)||n<0?'0:00':Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
const text=(id,value)=>{const el=$(id);if(el)el.textContent=value||''};
function paint(entry,tracks){
 current=entry;
 const artwork=$('vinylArtworkImage'),url=entry.image_path?api?.imageUrl?.(entry.image_path):'';
 if(artwork){if(url){artwork.src=url;artwork.hidden=false}else{artwork.removeAttribute('src');artwork.hidden=true}}
 text('vinylTitle',entry.title||'Untitled track');
 text('vinylArtist',entry.artist_name||'');
 const index=tracks.findIndex(x=>x.id===entry.id);
 dialog.dataset.trackIndex=index>=0?String(index):'';
}
function open(entry,context){
 api=context;paint(entry,context.tracks||[]);
 if(!dialog.open)dialog.showModal();
 const audio=$('persistentAudio');
 const mine=audio.dataset.entryId===entry.id;
 sync({id:mine?entry.id:'',state:mine?(audio.paused?'idle':'playing'):'idle',progress:mine&&audio.duration?audio.currentTime/audio.duration:0,currentTime:mine?audio.currentTime:0,duration:mine?audio.duration:0,tracks:context.tracks||[],loop:audio.loop});
}
function sync(s){
 if(!dialog.open)return;
 const mine=Boolean(current&&s.id===current.id),playing=mine&&s.state==='playing';
 $('vinylObject').classList.toggle('is-playing',playing);
 $('vinylObject').classList.toggle('is-loading',mine&&s.state==='loading');
 const play=$('vinylPlay');
 play.dataset.state=playing?'playing':'paused';
 play.setAttribute('aria-label',playing?'Pause':mine&&s.state==='loading'?'Loading':'Play');
 text('vinylElapsed',time(mine?s.currentTime:0));
 text('vinylDuration',time(mine?s.duration:0));
 const seek=$('vinylSeek');
 seek.value=String(mine?Math.round((s.progress||0)*1000):0);
 seek.disabled=!mine||!s.duration;
 seek.style.setProperty('--progress',(Number(seek.value)/10)+'%');
 const tracks=s.tracks||api?.tracks||[],at=tracks.findIndex(x=>x.id===(current&&current.id));
 $('vinylPrev').disabled=at<=0;
 $('vinylNext').disabled=at<0||at>=tracks.length-1;
}
function changeTrack(step){
 if(!current||!api)return;
 const next=api.trackBeside(current.id,step);
 if(!next)return;
 open(next,api);
 api.startAudio(next);
}
$('vinylClose').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
$('vinylPlay').addEventListener('click',()=>{if(current&&api)api.toggleAudio(current)});
$('vinylPrev').addEventListener('click',()=>changeTrack(-1));
$('vinylNext').addEventListener('click',()=>changeTrack(1));
$('vinylSeek').addEventListener('input',e=>{
 const audio=$('persistentAudio');
 if(audio.dataset.entryId===current?.id&&Number.isFinite(audio.duration)){
  audio.currentTime=audio.duration*Number(e.target.value)/1000;
  e.target.style.setProperty('--progress',(Number(e.target.value)/10)+'%');
 }
});
window.CowcosVinylRoom={open,sync};
})();