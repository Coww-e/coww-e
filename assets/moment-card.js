// Moment cards: turns an archive entry into a 1080 x 1920 image (story size) that can be shared or saved.
// Everything is drawn on a canvas in the browser; nothing is uploaded anywhere.
(function(){
 const W=1080,H=1920;
 const GOLD=['#67b8ff','#9fd0f6','#d0e5d0','#f3f2d2','#ffffff','#c9ccd2'];

 const loadImage=src=>new Promise(resolve=>{
  if(!src)return resolve(null);
  const img=new Image();
  // CORS mode keeps the canvas clean so it can be exported. If the image host refuses, the card is drawn without the picture.
  img.crossOrigin='anonymous';
  img.onload=()=>resolve(img);
  img.onerror=()=>resolve(null);
  img.src=src;
 });

 function roundRect(ctx,x,y,w,h,r){
  ctx.beginPath();
  ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
 }

 // Draws the picture the way CSS object-fit: cover would.
 function drawCover(ctx,img,x,y,w,h){
  const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight),sw=w/scale,sh=h/scale;
  ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,y,w,h);
 }

 // A cheap blur that works in every browser: shrink the picture, then stretch it back up smoothly.
 function blurredBackdrop(ctx,img){
  const tiny=document.createElement('canvas');tiny.width=36;tiny.height=64;
  const t=tiny.getContext('2d');t.imageSmoothingQuality='high';drawCover(t,img,0,0,36,64);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(tiny,-60,-60,W+120,H+120);
 }

 function backdrop(ctx,img){
  const base=ctx.createLinearGradient(0,0,W,H);base.addColorStop(0,'#2b2c31');base.addColorStop(1,'#0b0c0e');
  ctx.fillStyle=base;ctx.fillRect(0,0,W,H);
  if(img){blurredBackdrop(ctx,img)}
  const shade=ctx.createLinearGradient(0,0,0,H);shade.addColorStop(0,'rgba(10,11,13,.66)');shade.addColorStop(.55,'rgba(10,11,13,.8)');shade.addColorStop(1,'rgba(6,7,8,.94)');
  ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
 }

 // The frosted panel the content sits on: a light tint, a bright rim and a soft highlight in the top corner.
 function glassPanel(ctx,x,y,w,h,r){
  ctx.save();
  ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=70;ctx.shadowOffsetY=30;
  roundRect(ctx,x,y,w,h,r);
  const fill=ctx.createLinearGradient(x,y,x+w,y+h);fill.addColorStop(0,'rgba(255,255,255,.2)');fill.addColorStop(.5,'rgba(255,255,255,.07)');fill.addColorStop(1,'rgba(255,255,255,.12)');
  ctx.fillStyle=fill;ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx,x,y,w,h,r);ctx.clip();
  const glow=ctx.createRadialGradient(x+w*.1,y,0,x+w*.1,y,w*.8);glow.addColorStop(0,'rgba(255,255,255,.22)');glow.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=glow;ctx.fillRect(x,y,w,h);
  ctx.restore();
  roundRect(ctx,x+1,y+1,w-2,h-2,r-1);ctx.lineWidth=2;ctx.strokeStyle='rgba(255,255,255,.4)';ctx.stroke();
 }

 // Splits text into lines that fit, with an ellipsis if it runs past maxLines. Long words are broken, so unspaced scripts also wrap.
 function wrap(ctx,text,maxWidth,maxLines){
  const out=[];let line='';
  const push=()=>{out.push(line);line=''};
  const words=String(text||'').replace(/\s+/g,' ').trim().split(' ').filter(Boolean);
  for(const word of words){
   const test=line?line+' '+word:word;
   if(ctx.measureText(test).width<=maxWidth){line=test;continue}
   if(line)push();
   if(ctx.measureText(word).width<=maxWidth){line=word;continue}
   for(const ch of Array.from(word)){
    if(ctx.measureText(line+ch).width>maxWidth&&line)push();
    line+=ch;
   }
  }
  if(line)push();
  if(out.length>maxLines){
   out.length=maxLines;
   let last=out[maxLines-1];
   while(last.length&&ctx.measureText(last+'…').width>maxWidth)last=last.slice(0,-1);
   out[maxLines-1]=last.trimEnd()+'…';
  }
  return out;
 }

 function drawLines(ctx,lines,x,y,lineHeight){lines.forEach((l,i)=>ctx.fillText(l,x,y+i*lineHeight));return y+lines.length*lineHeight}

 function footer(ctx,family){
  ctx.textAlign='center';ctx.textBaseline='alphabetic';
  ctx.font='800 64px '+family;
  const width=ctx.measureText('Cowcos').width;
  const g=ctx.createLinearGradient(W/2-width/2,0,W/2+width/2,0);
  GOLD.forEach((c,i)=>g.addColorStop(i/(GOLD.length-1),c));
  ctx.fillStyle=g;ctx.fillText('Cowcos',W/2,1810);
 }

 function label(ctx,text,x,y,family){
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
  ctx.font='700 26px '+family;
  const w=ctx.measureText(text).width+48;
  roundRect(ctx,x,y-34,w,50,25);ctx.fillStyle='rgba(255,255,255,.14)';ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle='rgba(255,255,255,.3)';ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,.92)';ctx.fillText(text,x+24,y);
 }

 function placeholder(ctx,x,y,s,r,glyph,family){
  roundRect(ctx,x,y,s,s,r);
  const g=ctx.createLinearGradient(x,y,x+s,y+s);g.addColorStop(0,'#3a3c42');g.addColorStop(1,'#15161a');ctx.fillStyle=g;ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.55)';ctx.font='700 '+Math.round(s*.34)+'px '+family;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(glyph,x+s/2,y+s/2);ctx.textBaseline='alphabetic';
 }

 function drawMusic(ctx,entry,art,meta,family,player){
  // A compact card: the panel is sized to its content and centred above the wordmark.
  // With player=true, room is kept for a progress bar that the video version animates.
  const pw=800,px=(W-pw)/2,pad=48,s=pw-pad*2,ax=px+pad;
  ctx.font='800 62px '+family;
  const title=wrap(ctx,entry.title||'Untitled track',s,2);
  const lead=118,titleBase=lead+s+88,titleEnd=titleBase+(title.length-1)*74;
  const artistBase=entry.artist_name?titleEnd+58:titleEnd;
  const barLine=player?artistBase+62:0,lastBase=player?barLine+56:artistBase;
  const metaBase=meta?lastBase+66:lastBase;
  const ph=metaBase+52,py=Math.round(150+(1560-ph)/2);
  glassPanel(ctx,px,py,pw,ph,56);
  label(ctx,'MUSIC',ax,py+84,family);
  const ay=py+lead;
  if(art){ctx.save();roundRect(ctx,ax,ay,s,s,40);ctx.clip();drawCover(ctx,art,ax,ay,s,s);ctx.restore();roundRect(ctx,ax,ay,s,s,40);ctx.lineWidth=2;ctx.strokeStyle='rgba(255,255,255,.35)';ctx.stroke()}
  else placeholder(ctx,ax,ay,s,40,'\u266a',family);
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
  ctx.fillStyle='#fff';ctx.font='800 62px '+family;
  drawLines(ctx,title,ax,py+titleBase,74);
  if(entry.artist_name){ctx.fillStyle='rgba(255,255,255,.78)';ctx.font='500 38px '+family;ctx.fillText(wrap(ctx,entry.artist_name,s,1)[0],ax,py+artistBase)}
  if(meta){ctx.fillStyle='rgba(255,255,255,.55)';ctx.font='500 28px '+family;ctx.fillText(wrap(ctx,meta,s,1)[0],ax,py+metaBase)}
  return {ax,s,barY:py+barLine,timeY:py+barLine+50,eqRight:px+pw-pad,eqY:py+84};
 }

 function drawNote(ctx,entry,meta,family){
  const px=80,py=230,pw=W-160,ph=1290,ax=px+64,tw=pw-128;
  glassPanel(ctx,px,py,pw,ph,64);
  label(ctx,'NOTE',ax,py+84,family);
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
  ctx.fillStyle='#fff';ctx.font='800 76px '+family;
  let y=drawLines(ctx,wrap(ctx,entry.title||'Untitled note',tw,3),ax,py+210,90);
  ctx.fillStyle='rgba(255,255,255,.82)';ctx.font='400 44px '+family;
  const room=Math.max(2,Math.floor((py+ph-150-(y+40))/64));
  drawLines(ctx,wrap(ctx,entry.body||'',tw,room),ax,y+60,64);
  if(meta){ctx.fillStyle='rgba(255,255,255,.55)';ctx.font='500 30px '+family;drawLines(ctx,wrap(ctx,meta,tw,1),ax,py+ph-52,40)}
 }

 function drawPicture(ctx,entry,pic,meta,family){
  const px=80,py=230,pw=W-160,ph=1290;
  glassPanel(ctx,px,py,pw,ph,64);
  label(ctx,'IMAGE',px+56,py+84,family);
  const bx=px+56,by=py+118,bw=pw-112,bh=ph-118-250;
  if(pic){
   const k=Math.min(bw/pic.naturalWidth,bh/pic.naturalHeight),w=pic.naturalWidth*k,h=pic.naturalHeight*k,x=bx+(bw-w)/2,y=by+(bh-h)/2;
   ctx.save();roundRect(ctx,x,y,w,h,36);ctx.clip();ctx.drawImage(pic,x,y,w,h);ctx.restore();
  }else placeholder(ctx,bx+(bw-Math.min(bw,bh))/2,by,Math.min(bw,bh),36,'◐',family);
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
  ctx.fillStyle='#fff';ctx.font='800 60px '+family;
  drawLines(ctx,wrap(ctx,entry.title||'Untitled',bw,1),bx,py+ph-120,70);
  if(meta){ctx.fillStyle='rgba(255,255,255,.55)';ctx.font='500 30px '+family;drawLines(ctx,wrap(ctx,meta,bw,1),bx,py+ph-52,40)}
 }

 async function fontsReady(family){
  try{
   if(document.fonts&&document.fonts.load){
    await Promise.all(['400','500','700','800'].map(w=>document.fonts.load(w+' 40px '+family,'Aa')));
    await document.fonts.ready;
   }
  }catch(e){}
 }

 async function renderBase(entry,o,player){
  const family=(getComputedStyle(document.body).fontFamily||'sans-serif');
  const [img]=await Promise.all([loadImage(o.imageSrc),fontsReady(family)]);
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');
  backdrop(ctx,img);
  let geom=null;
  if(entry.kind==='music')geom=drawMusic(ctx,entry,img,o.meta,family,player);
  else if(entry.kind==='note')drawNote(ctx,entry,o.meta,family);
  else drawPicture(ctx,entry,img,o.meta,family);
  footer(ctx,family);
  return {canvas,geom,family};
 }

 // entry: the archive row. options: {imageSrc, meta}. Resolves with a PNG Blob.
 async function make(entry,options){
  const {canvas}=await renderBase(entry,options||{},false);
  const blob=await new Promise(res=>canvas.toBlob(res,'image/png'));
  if(!blob)throw new Error('The card could not be created.');
  return blob;
 }

 const slug=text=>String(text||'card').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,48)||'card';

 // Shares the card through the phone's share sheet where files are supported, otherwise downloads it.
 // Resolves with 'shared', 'saved' or 'cancelled'.
 async function share(entry,options){
  const blob=await make(entry,options);
  const file=new File([blob],'cowcos-'+slug(entry.title)+'.png',{type:'image/png'});
  const text=[entry.title,entry.artist_name].filter(Boolean).join(' · ');
  if(navigator.canShare&&navigator.canShare({files:[file]})){
   try{await navigator.share({files:[file],title:entry.title||'Cowcos',text:text});return 'shared'}
   catch(error){if(error&&error.name==='AbortError')return 'cancelled'}
  }
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
  return 'saved';
 }

 // ---- Story video: the music card with a moving progress bar and equaliser, plus 20-25 seconds of the song. ----
 const VW=720,VH=1280;
 // MP4 only when it is real H.264 (plain 'video/mp4' can mean VP9, which Instagram rejects); WebM is the fallback.
 const MIME=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/mp4;codecs=avc1','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
 const pickMime=()=>(window.MediaRecorder&&MediaRecorder.isTypeSupported)?MIME.find(m=>MediaRecorder.isTypeSupported(m)):'';
 const clock=t=>{t=Math.max(0,Math.floor(t));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
 const once=(target,ok,fail,ms)=>new Promise((resolve,reject)=>{
  const done=fn=>v=>{clearTimeout(timer);target.removeEventListener(ok,good);target.removeEventListener(fail,bad);fn(v)};
  const good=done(resolve),bad=done(()=>reject(new Error('The audio could not be loaded.')));
  const timer=setTimeout(()=>done(()=>reject(new Error('The audio took too long to load.')))(),ms);
  target.addEventListener(ok,good);target.addEventListener(fail,bad);
 });
 // Starts about a third of the way in (past slow intros), and never so late that the clip runs out.
 const pickStart=(duration,seconds)=>duration<=seconds+1?0:Math.floor(Math.min(duration*.3,duration-seconds-1));

 async function makeVideo(entry,options){
  const o=options||{},seconds=Math.min(25,Math.max(20,o.seconds||22));
  const mime=pickMime();
  if(!mime)throw new Error('This browser cannot record video.');
  if(!o.audioSrc)throw new Error('This track has no audio file.');
  const base=await renderBase(entry,o,true);
  const audio=new Audio();audio.crossOrigin='anonymous';audio.preload='auto';audio.src=o.audioSrc;
  await once(audio,'loadedmetadata','error',15000);
  const duration=Number.isFinite(audio.duration)?audio.duration:0,start=pickStart(duration,seconds);
  if(start>0){audio.currentTime=start;await once(audio,'seeked','error',15000)}
  const AC=window.AudioContext||window.webkitAudioContext,ac=new AC();
  const source=ac.createMediaElementSource(audio),gain=ac.createGain(),analyser=ac.createAnalyser(),sink=ac.createMediaStreamDestination();
  analyser.fftSize=64;gain.gain.value=0;
  // Routed to the recorder only, so nothing plays out loud while the card is made.
  source.connect(gain);gain.connect(analyser);analyser.connect(sink);
  const canvas=document.createElement('canvas');canvas.width=VW;canvas.height=VH;
  const ctx=canvas.getContext('2d'),k=VW/W,g=base.geom,bins=new Uint8Array(analyser.frequencyBinCount);
  const stream=new MediaStream([...canvas.captureStream(30).getVideoTracks(),...sink.stream.getAudioTracks()]);
  const chunks=[],recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3500000,audioBitsPerSecond:128000});
  recorder.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
  const stopped=new Promise(res=>{recorder.onstop=res});
  let peak=0;
  const frame=elapsed=>{
   ctx.setTransform(k,0,0,k,0,0);
   ctx.drawImage(base.canvas,0,0);
   analyser.getByteFrequencyData(bins);
   // Equaliser, top right of the panel.
   for(let i=0;i<4;i++){
    const v=bins[[1,3,6,10][i]];peak=Math.max(peak,v);const level=v/255;
    const h=8+level*38;
    roundRect(ctx,g.eqRight-(4-i)*16+4,g.eqY+8-h,8,h,4);ctx.fillStyle='rgba(255,255,255,.88)';ctx.fill();
   }
   // Progress through the whole song, like a real player.
   const total=duration||seconds,at=start+elapsed,p=Math.min(1,at/total);
   roundRect(ctx,g.ax,g.barY-4,g.s,8,4);ctx.fillStyle='rgba(255,255,255,.28)';ctx.fill();
   if(p>0){roundRect(ctx,g.ax,g.barY-4,Math.max(8,g.s*p),8,4);ctx.fillStyle='#fff';ctx.fill()}
   ctx.beginPath();ctx.arc(g.ax+g.s*p,g.barY,11,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();
   ctx.font='500 26px '+base.family;ctx.fillStyle='rgba(255,255,255,.62)';ctx.textBaseline='alphabetic';
   ctx.textAlign='left';ctx.fillText(clock(at),g.ax,g.timeY);
   ctx.textAlign='right';ctx.fillText(clock(total),g.ax+g.s,g.timeY);
  };
  const cleanup=()=>{try{audio.pause()}catch(e){}stream.getTracks().forEach(t=>t.stop());ac.close().catch(()=>{})};
  try{
   if(ac.state==='suspended')await ac.resume();
   frame(0);
   recorder.start(250);
   await audio.play();
   const t0=performance.now();
   gain.gain.setValueAtTime(0,ac.currentTime);gain.gain.linearRampToValueAtTime(1,ac.currentTime+.5);
   await new Promise(done=>{
    const tick=()=>{
     const elapsed=(performance.now()-t0)/1000;
     if(elapsed>=seconds){done();return}
     if(elapsed>seconds-1)gain.gain.value=Math.max(0,seconds-elapsed);
     frame(elapsed);if(o.onProgress)o.onProgress(elapsed,seconds);
     requestAnimationFrame(tick);
    };
    tick();
   });
   audio.pause();
   if(recorder.state!=='inactive')recorder.stop();
   await stopped;
  }finally{cleanup()}
  if(!peak)throw new Error('The song could not be read for the video (no sound reached the recorder).');
  const blob=new Blob(chunks,{type:mime.split(';')[0]});
  if(!blob.size)throw new Error('The video came out empty.');
  return blob;
 }

 async function shareVideo(entry,options){
  const blob=await makeVideo(entry,options);
  const ext=blob.type==='video/mp4'?'mp4':'webm';
  const file=new File([blob],'cowcos-'+slug(entry.title)+'.'+ext,{type:blob.type});
  const text=[entry.title,entry.artist_name].filter(Boolean).join(' · ');
  if(navigator.canShare&&navigator.canShare({files:[file]})){
   try{await navigator.share({files:[file],title:entry.title||'Cowcos',text:text});return 'shared'}
   catch(error){if(error&&error.name==='AbortError')return 'cancelled'}
  }
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),8000);
  return 'saved';
 }

 window.CowcosCard={make,share,makeVideo,shareVideo,videoSupported:()=>Boolean(pickMime())};
})();
