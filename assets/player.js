// Controls for the glass music player: play or pause, the title and the artist (closing is handled by the page's own script). The page's own script still owns what plays (see startAudio and stopPlayer).
(()=>{
 const box=document.getElementById('persistentPlayer'),audio=document.getElementById('persistentAudio');
 const toggle=document.getElementById('playerToggle'),artist=document.getElementById('playerTrackArtist');
 if(!box||!audio||!toggle||!artist)return;
 const current=()=>entries.find(entry=>entry.id===audio.dataset.entryId);
 function show(){
  const state=playbackState(),playing=state==='playing'||state==='loading';
  box.dataset.state=state==='idle'?'paused':state;
  toggle.setAttribute('aria-label',playing?'Pause':state==='error'?'Try again':'Play');
  const by=current()?.artist_name||'';
  if(artist.textContent!==by)artist.textContent=by;
 }
 ['play','playing','pause','waiting','ended','emptied','error','loadstart'].forEach(name=>audio.addEventListener(name,show));
 toggle.addEventListener('click',()=>{
  const entry=current();
  if(audio.error){if(entry)startAudio(entry);return}
  if(!audio.paused&&!audio.ended){audio.pause();return}
  if(entry)startAudio(entry);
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
   // The player sits against the right edge of the screen: its left end is round, its right end is square.
   const dx=x+.5-width/2,dy=y+.5-height/2,round=dx<0?radius:0,qx=Math.abs(dx)-(width/2-round),qy=Math.abs(dy)-(height/2-round);
   const corner=qx>0&&qy>0,length=Math.hypot(qx,qy);
   const depth=round-(corner?length:Math.max(qx,qy));
   const strength=depth<rim?Math.pow(1-Math.max(0,depth)/rim,2):0;
   const nx=corner?qx/length*Math.sign(dx):qx>qy?Math.sign(dx):0,ny=corner?qy/length*Math.sign(dy):qx>qy?0:Math.sign(dy);
   // The right and bottom edges are the screen's own edges, so nothing bends there.
   const bendX=dx<0?nx:0,bendY=dy<0?ny:0;
   const at=(y*width+x)*4;
   data[at]=128-bendX*strength*127;data[at+1]=128-bendY*strength*127;data[at+2]=128;data[at+3]=255;
  }
  pen.putImageData(image,0,0);
  [filter,map].forEach(node=>{node.setAttribute('width',width);node.setAttribute('height',height)});
  map.setAttribute('href',canvas.toDataURL());
  drawn=width+'x'+height;
  box.classList.add('is-lensed');
 }
 if(window.ResizeObserver)new ResizeObserver(drawLens).observe(box);
})();
