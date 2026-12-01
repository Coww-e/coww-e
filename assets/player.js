// Controls for the glass music player. The page's own script still owns what plays (see startAudio and stopPlayer).
(()=>{
 const box=document.getElementById('persistentPlayer'),audio=document.getElementById('persistentAudio');
 const toggle=document.getElementById('playerToggle'),mute=document.getElementById('playerMute'),seek=document.getElementById('playerSeek');
 const elapsed=document.getElementById('playerElapsed'),artist=document.getElementById('playerTrackArtist');
 if(!box||!audio)return;
 // Time played so far: 0:07, 3:42 or 1:02:03.
 function clock(seconds){
  const s=Math.max(0,Math.floor(seconds||0)),h=Math.floor(s/3600),m=Math.floor(s%3600/60),two=n=>String(n).padStart(2,'0');
  return h?h+':'+two(m)+':'+two(s%60):m+':'+two(s%60);
 }
 const current=()=>entries.find(entry=>entry.id===audio.dataset.entryId);
 let seeking=false;
 function showPosition(){
  const length=audio.duration,known=Number.isFinite(length)&&length>0;
  const time=clock(audio.currentTime);
  if(elapsed.textContent!==time)elapsed.textContent=time;
  seek.disabled=!known;
  if(!seeking)seek.value=known?Math.round(audio.currentTime/length*1000):0;
  seek.style.setProperty('--p',seek.value/10+'%');
  // Screen readers hear the time played, not a share of the length.
  seek.setAttribute('aria-valuetext',time+' played');
 }
 function show(){
  const state=playbackState(),playing=state==='playing'||state==='loading';
  box.dataset.state=state==='idle'?'paused':state;
  toggle.setAttribute('aria-label',playing?'Pause':state==='error'?'Try again':'Play');
  const by=current()?.artist_name||'';
  if(artist.textContent!==by)artist.textContent=by;
  mute.setAttribute('aria-pressed',audio.muted?'true':'false');
  mute.setAttribute('aria-label',audio.muted?'Unmute':'Mute');
  showPosition();
 }
 ['play','playing','pause','waiting','ended','emptied','error','loadedmetadata','durationchange','volumechange','seeked','loadstart'].forEach(name=>audio.addEventListener(name,show));
 audio.addEventListener('timeupdate',showPosition);
 toggle.addEventListener('click',()=>{
  const entry=current();
  if(audio.error){if(entry)startAudio(entry);return}
  if(!audio.paused&&!audio.ended){audio.pause();return}
  if(entry)startAudio(entry);
 });
 mute.addEventListener('click',()=>{audio.muted=!audio.muted});
 const jump=()=>{
  if(Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=seek.value/1000*audio.duration;
  showPosition();
 };
 seek.addEventListener('input',()=>{seeking=true;jump()});
 ['change','pointerup','pointercancel','blur'].forEach(name=>seek.addEventListener(name,()=>{seeking=false}));
 // Arrow keys move five seconds at a time.
 seek.addEventListener('keydown',ev=>{
  const step={ArrowLeft:-5,ArrowDown:-5,ArrowRight:5,ArrowUp:5}[ev.key];
  if(!step||!Number.isFinite(audio.duration))return;
  ev.preventDefault();
  audio.currentTime=Math.max(0,Math.min(audio.duration,audio.currentTime+step));
 });
 // The title can change without a media event, when an entry is renamed.
 new MutationObserver(show).observe(document.getElementById('playerTrackTitle'),{childList:true});

 // Liquid lens: a map that bends the page behind the rounded edge, redrawn when the player changes size.
 // Only Chromium browsers can apply it to a backdrop; others keep the frosted glass.
 if(!/Chrome\//.test(navigator.userAgent)||matchMedia('(prefers-reduced-transparency:reduce)').matches)return;
 const NS='http://www.w3.org/2000/svg';
 const make=(name,attributes,parent)=>{const node=document.createElementNS(NS,name);Object.entries(attributes).forEach(([key,value])=>node.setAttribute(key,value));parent?.append(node);return node};
 const svg=make('svg',{width:0,height:0,'aria-hidden':'true',focusable:'false',style:'position:absolute;pointer-events:none'},document.body);
 const filter=make('filter',{id:'jaye-lens',filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB',x:0,y:0},svg);
 const map=make('feImage',{x:0,y:0,preserveAspectRatio:'none',result:'map'},filter);
 // Red, green and blue bend by slightly different amounts, which gives the edge its faint prism.
 [['r','1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0',43],['g','0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0',40],['b','0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0',37]].forEach(([channel,matrix,scale])=>{
  make('feDisplacementMap',{in:'SourceGraphic',in2:'map',scale,xChannelSelector:'R',yChannelSelector:'G',result:channel+'-bent'},filter);
  make('feColorMatrix',{in:channel+'-bent',type:'matrix',values:matrix,result:channel},filter);
 });
 make('feBlend',{in:'r',in2:'g',mode:'screen',result:'rg'},filter);
 make('feBlend',{in:'rg',in2:'b',mode:'screen'},filter);
 let drawn='';
 function drawLens(){
  const width=box.offsetWidth,height=box.offsetHeight;
  if(!width||!height||drawn===width+'x'+height)return;
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const pen=canvas.getContext('2d');if(!pen)return;
  const image=pen.createImageData(width,height),data=image.data;
  const radius=Math.min(30,height/2),rim=Math.min(24,height/2);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const dx=x+.5-width/2,dy=y+.5-height/2,qx=Math.abs(dx)-(width/2-radius),qy=Math.abs(dy)-(height/2-radius);
   const corner=qx>0&&qy>0,length=Math.hypot(qx,qy);
   const depth=radius-(corner?length:Math.max(qx,qy));
   const strength=depth<rim?Math.pow(1-Math.max(0,depth)/rim,2):0;
   const nx=corner?qx/length*Math.sign(dx):qx>qy?Math.sign(dx):0,ny=corner?qy/length*Math.sign(dy):qx>qy?0:Math.sign(dy);
   const at=(y*width+x)*4;
   data[at]=128-nx*strength*127;data[at+1]=128-ny*strength*127;data[at+2]=128;data[at+3]=255;
  }
  pen.putImageData(image,0,0);
  [filter,map].forEach(node=>{node.setAttribute('width',width);node.setAttribute('height',height)});
  map.setAttribute('href',canvas.toDataURL());
  drawn=width+'x'+height;
  box.classList.add('is-lensed');
 }
 if(window.ResizeObserver)new ResizeObserver(drawLens).observe(box);
})();
