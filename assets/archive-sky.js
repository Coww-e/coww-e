// The archive sky on the profile: every published entry is a star, entries of one kind are joined into a constellation,
// and the moon shows today's real phase. It is a single still SVG: no animation, no canvas, nothing to download.
(()=>{
 const KINDS=[['image','Images',108,128],['music','Music',248,218],['note','Notes',118,298]];
 const MOON_MONTH=29.530588853,NEW_MOON=Date.UTC(2000,0,6,18,14);
 // The same entry always lands on the same spot, so the sky keeps its shape as the archive grows.
 function seeded(text){
  let h=2166136261;
  for(const c of String(text)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}
  return()=>{h=Math.imul(h^(h>>>15),2246822507);h=Math.imul(h^(h>>>13),3266489909);h^=h>>>16;return(h>>>0)/4294967296};
 }
 function place(items){
  const stars=[],gap=Math.max(7,Math.min(22,150/Math.sqrt(items.length||1)));
  const oldestFirst=items.slice().sort((a,b)=>(Date.parse(a.created_at)||0)-(Date.parse(b.created_at)||0)||String(a.id).localeCompare(String(b.id)));
  for(const item of oldestFirst){
   const region=KINDS.find(k=>k[0]===item.kind)||KINDS[2],next=seeded(item.id);
   let x=region[2],y=region[3],spread=1;
   for(let tries=0;tries<60;tries++){
    const angle=next()*6.2832,far=Math.sqrt(next())*spread;
    x=Math.min(344,Math.max(16,region[2]+Math.cos(angle)*84*far));
    y=Math.min(352,Math.max(38,region[3]+Math.sin(angle)*58*far));
    if(Math.hypot(x-292,y-64)>40&&stars.every(s=>Math.hypot(s.x-x,s.y-y)>=gap))break;
    spread+=.02;
   }
   stars.push({item,region,x,y});
  }
  return stars;
 }
 // Each star joins its nearest already joined neighbour of the same kind, which draws a constellation shape.
 function join(stars){
  let lines='';
  for(const [kind] of KINDS){
   const rest=stars.filter(s=>s.region[0]===kind),done=rest.splice(0,1);
   while(rest.length){
    let best=null;
    for(const a of done)for(let i=0;i<rest.length;i++){const d=(a.x-rest[i].x)**2+(a.y-rest[i].y)**2;if(!best||d<best.d)best={a,i,d}}
    const b=rest.splice(best.i,1)[0];done.push(b);
    lines+='M'+best.a.x.toFixed(1)+' '+best.a.y.toFixed(1)+'L'+b.x.toFixed(1)+' '+b.y.toFixed(1);
   }
  }
  return lines;
 }
 function moon(now){
  const age=(((now-NEW_MOON)/864e5/MOON_MONTH)%1+1)%1,waxing=age<.5,turn=Math.cos(age*6.2832),x=292,y=64,r=21;
  const edge=waxing?(turn>0?0:1):(turn>0?1:0);
  const lit='M'+x+' '+(y-r)+'A'+r+' '+r+' 0 0 '+(waxing?1:0)+' '+x+' '+(y+r)+'A'+(r*Math.abs(turn)).toFixed(2)+' '+r+' 0 0 '+edge+' '+x+' '+(y-r)+'Z';
  const names=['new moon','waxing crescent','first quarter','waxing gibbous','full moon','waning gibbous','last quarter','waning crescent'];
  return{name:names[Math.round(age*8)%8],svg:'<circle cx="'+x+'" cy="'+y+'" r="44" fill="url(#skyGlow)" opacity="'+(.15+.35*(1-turn)/2).toFixed(2)+'"/><circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#17181b"/><path d="'+lit+'" fill="#ecebe4"/>'};
 }
 function markup(items,now=Date.now()){
  const stars=place(items),tonight=moon(now),dust=seeded('navone-sky');
  let far='';
  for(let i=0;i<110;i++)far+='<circle cx="'+(dust()*360).toFixed(1)+'" cy="'+(dust()*368).toFixed(1)+'" r="'+(.25+dust()*.55).toFixed(2)+'" opacity="'+(.18+dust()*.4).toFixed(2)+'"/>';
  let sea='';
  for(let i=0;i<34;i++){const y=388+dust()**1.4*50,w=4+dust()*(y-380)*.5,x=292+(dust()-.5)*(y-372);sea+='M'+(x-w/2).toFixed(1)+' '+y.toFixed(1)+'h'+w.toFixed(1)}
  const newest=stars.length-1;
  const points=stars.map((s,i)=>{
   const at='cx="'+s.x.toFixed(1)+'" cy="'+s.y.toFixed(1)+'"',label=safe((s.item.title||s.region[1]+' entry').trim());
   return '<g class="sky-star" data-star="'+safe(s.item.id)+'" role="button" tabindex="0" aria-label="'+label+'">'+
    (i===newest?'<circle '+at+' r="15" fill="url(#skyGlow)"/>':'')+'<circle class="sky-ring" '+at+' r="9" fill="transparent"/><circle '+at+' r="'+(i===newest?3.6:2.3)+'" fill="#f4f3ee"/></g>';
  }).join('');
  const labels=KINDS.map(k=>{const own=stars.filter(s=>s.region===k);if(!own.length)return'';const low=Math.max(...own.map(s=>s.y));return '<text x="'+k[2]+'" y="'+Math.min(368,low+19).toFixed(1)+'" text-anchor="middle" font-size="12" opacity=".75">'+k[1]+'</text>'}).join('');
  return '<div class="jp-zone jp-sky"><svg viewBox="0 0 360 470" role="group" aria-label="Archive sky, '+stars.length+' stars, '+tonight.name+'">'+
   '<defs><radialGradient id="skyGlow"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'+
   '<linearGradient id="skyFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#060607"/><stop offset="1" stop-color="#24262a"/></linearGradient></defs>'+
   '<rect width="360" height="382" fill="url(#skyFade)"/><g fill="#e9e8e2" pointer-events="none">'+far+'</g>'+tonight.svg+
   '<path d="'+join(stars)+'" fill="none" stroke="#f2f1ec" stroke-opacity=".24" stroke-width=".7" pointer-events="none"/>'+labels+points+
   '<rect y="382" width="360" height="88" fill="#09090a"/><path d="M0 382H360" stroke="#55575c" stroke-width=".6"/><path d="'+sea+'" stroke="#d8d7d0" stroke-opacity=".32" stroke-width="1" stroke-linecap="round"/>'+
   '<path d="M70 401l13 0 -4 6h-14zM72 400l3-12 4 12z" fill="#cfcec7" opacity=".8"/>'+
   '<text x="16" y="448" font-size="17">Archive sky</text><text x="16" y="462" font-size="10.5" opacity=".65">'+stars.length+(stars.length===1?' star':' stars')+', '+tonight.name+' tonight</text>'+
   '<text x="344" y="462" text-anchor="end" font-size="12" opacity=".8">made by Jaye</text></svg></div>';
 }
 function open(ev){
  const star=ev.target.closest?.('[data-star]');if(!star)return;
  if(ev.type==='keydown'){if(ev.key!=='Enter'&&ev.key!==' ')return;ev.preventDefault()}
  const entry=archiveEntry(star.dataset.star);if(entry)openEntryViewer(entry);
 }
 const archiveEntry=id=>typeof entries!=='undefined'?entries.find(e=>String(e.id)===id):null;
 document.addEventListener('click',open);
 document.addEventListener('keydown',open);
 window.NAVONE_SKY={markup};
})();
