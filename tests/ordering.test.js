// Regression tests for the archive's newest-first order. No dependencies: node --test tests/*.test.js
const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const source=fs.readFileSync(path.join(__dirname,'..','assets','archive.js'),'utf8');
const code=source.slice(source.indexOf('// ordering:start'),source.indexOf('// ordering:end'));

// Runs the real ordering and loading code from assets/archive.js against a fake database.
function page(client){
 const labels={count:{textContent:''}},renders=[];
 const api=new Function('client','$','syncPlayerWithEntries','render','console','window',
  'let entries=[];'+code+';return{uploadStamp,compareEntries,orderEntries,fetchEntries,load,entries:()=>entries,PAGE_SIZE}')
  (client,id=>labels[id],()=>{},()=>renders.push(1),{error(){},warn(){}},{dispatchEvent(){return true}});
 return{...api,labels,renders};
}
// Understands the same query calls the page makes, including the page cursor.
function database(rows,{maxRows=1000,afterPage,delays=[],fail=[]}={}){
 const log=[];
 const from=()=>{const q={eq:[],lt:[],orders:[],or:null,limit:Infinity};
  const b={select(c,o){q.count=o?.count;return b},eq(k,v){q.eq.push([k,v]);return b},is(k,v){q.eq.push([k,v]);return b},lt(k,v){q.lt.push([k,v]);return b},
   order(k,o){q.orders.push([k,o.ascending,o.nullsFirst]);return b},limit(n){q.limit=n;return b},or(v){q.or=v;return b},
   then(res,rej){const call=log.length;log.push(q);
    let out=rows.filter(r=>q.eq.every(([k,v])=>r[k]===v)&&q.lt.every(([k,v])=>r[k]<v));
    if(q.or){const [,t,t2,id]=/^created_at\.lt\."([^"]*)",and\(created_at\.eq\."([^"]*)",id\.lt\."([^"]*)"\),created_at\.is\.null$/.exec(q.or);assert.strictEqual(t,t2);
     out=out.filter(r=>r.created_at==null||r.created_at<t||(r.created_at===t&&r.id<id))}
    out=[...out].sort((a,b)=>{for(const [k,asc] of q.orders){if(a[k]===b[k])continue;if(a[k]==null)return 1;if(b[k]==null)return -1;return(a[k]<b[k]?-1:1)*(asc?1:-1)}return 0});
    const count=out.length,data=out.slice(0,Math.min(q.limit,maxRows)).map(r=>({...r}));
    const answer=fail.includes(call)?{data:null,error:{message:'down'}}:{data,error:null,count:q.count?count:null};
    afterPage?.(call,rows);
    return new Promise(r=>setTimeout(r,delays[call]||0,answer)).then(res,rej)}};return b};
 return{from,log};
}
const row=(id,created_at,extra={})=>({id,created_at,published:true,...extra});
const ids=list=>list.map(r=>r.id).join();
const at=n=>new Date(Date.UTC(2026,0,1,0,0,n)).toISOString().replace('.000Z','+00:00');
const many=n=>Array.from({length:n},(_,i)=>row('id'+String(i).padStart(5,'0'),at(Math.floor(i/3))));
const newestFirst=rows=>[...rows].reverse();
const {orderEntries,uploadStamp}=page();

test('newest upload first, oldest last',()=>{
 assert.strictEqual(ids(orderEntries([row('old','2026-01-01T00:00:00Z'),row('new','2026-03-01T00:00:00Z'),row('mid','2026-02-01T00:00:00Z')])),'new,mid,old');
});
test('the original array is not changed',()=>{
 const input=[row('a',at(1)),row('b',at(2))],copy=[...input],out=orderEntries(input);
 assert.deepStrictEqual(input,copy);assert.notStrictEqual(out,input);
});
test('equal upload times give one fixed order whatever order rows arrive in',()=>{
 const t=at(5),list=['a1','c3','b2'].map(id=>row(id,t));
 for(const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]])assert.strictEqual(ids(orderEntries(order.map(i=>list[i]))),'c3,b2,a1');
});
test('editing or viewing an entry never moves it',()=>{
 assert.strictEqual(ids(orderEntries([row('old',at(1),{updated_at:at(999),viewed_at:at(999)}),row('new',at(2),{updated_at:at(2)})])),'new,old');
});
test('merging removes duplicate ids and keeps the latest copy',()=>{
 const out=orderEntries([row('a',at(1),{title:'before'}),row('b',at(2))],[row('a',at(1),{title:'after'}),row('c',at(3))]);
 assert.strictEqual(ids(out),'c,b,a');assert.strictEqual(out[2].title,'after');
});
test('times are compared as instants, to the microsecond',()=>{
 assert.strictEqual(uploadStamp('2026-11-20T15:30:00+05:30'),uploadStamp('2026-11-20T10:00:00+00:00'));
 assert.strictEqual(uploadStamp('2026-11-20 10:00:00+00'),uploadStamp('2026-11-20T10:00:00Z'));
 assert.ok(uploadStamp('2026-11-20T10:00:00.000002+00:00')>uploadStamp('2026-11-20T10:00:00.000001+00:00'));
 assert.ok(uploadStamp('2026-11-20T10:00:00.1+00:00')>uploadStamp('2026-11-20T10:00:00.09+00:00'));
});
test('the result is the same on devices in any time zone',()=>{
 const before=process.env.TZ,seen=new Set();
 for(const zone of ['UTC','Asia/Kolkata','America/Los_Angeles','Pacific/Chatham']){process.env.TZ=zone;seen.add([uploadStamp('2026-03-08T02:30:00'),uploadStamp('2026-03-08T02:30:00Z'),uploadStamp('2026-03-08T02:30:00+05:30')].join())}
 if(before===undefined)delete process.env.TZ;else process.env.TZ=before;
 assert.strictEqual(seen.size,1);
});
test('missing or malformed upload times go to the bottom, never the top',()=>{
 const bad=[null,undefined,'','yesterday','2026-13-01T00:00:00Z','2026-02-30T00:00:00Z','2026-01-01T25:00:00Z',1893456000000];
 const out=orderEntries([...bad.map((v,i)=>row('bad'+i,v)),row('oldest','1999-01-01T00:00:00Z')]);
 assert.strictEqual(out[0].id,'oldest');assert.strictEqual(out.length,bad.length+1);
});
test('the database is asked for upload time, then id, newest first',async()=>{
 const db=database(many(3));await page(db).fetchEntries();
 assert.deepStrictEqual(db.log[0].orders,[['created_at',false,false],['id',false,undefined]]);
 assert.deepStrictEqual(db.log[0].eq,[['published',true]]);assert.strictEqual(db.log.length,1,'one request when everything fits');
});
test('several pages: every entry once, in order, with ties across page edges',async()=>{
 const rows=many(2500),db=database(rows),out=await page(db).fetchEntries();
 assert.strictEqual(ids(out),ids(newestFirst(rows)));assert.strictEqual(db.log.length,3);assert.ok(db.log[1].or,'later pages use a cursor');
});
test('smaller server pages still load everything',async()=>{
 const rows=many(95),out=await page(database(rows,{maxRows:10})).fetchEntries();assert.strictEqual(ids(out),ids(newestFirst(rows)));
});
test('uploads and deletes between pages neither skip nor repeat entries',async()=>{
 const rows=many(30),start=ids(newestFirst(rows));
 const db=database(rows,{maxRows:10,afterPage:(call,list)=>{if(call===0){list.push(row('id99999',at(500)));list.splice(list.findIndex(r=>r.id==='id00029'),1)}}});
 const out=await page(db).fetchEntries();
 assert.strictEqual(ids(out),start,'the page already received is kept, older pages are unshifted');
});
test('entries without an upload time load last across pages',async()=>{
 const rows=[...many(12),...['n1','n2','n3'].map(id=>row(id,null))],out=await page(database(rows,{maxRows:4})).fetchEntries();
 assert.strictEqual(out.length,15);assert.strictEqual(ids(out.slice(-3)),'n3,n2,n1');
});
test('a slow older response cannot replace a newer one',async()=>{
 const rows=[row('a',at(1))],p=page(database(rows,{delays:[60,0]}));
 const slow=p.load();rows.push(row('b',at(2)));const fast=p.load();
 assert.deepStrictEqual(await Promise.all([slow,fast]),[false,true]);assert.strictEqual(ids(p.entries()),'b,a');assert.strictEqual(p.renders.length,1);
});
test('a failed refresh keeps what is on screen',async()=>{
 const p=page(database(many(3),{fail:[1]}));await p.load();const shown=ids(p.entries());
 assert.strictEqual(await p.load(),false);assert.strictEqual(ids(p.entries()),shown);assert.strictEqual(p.labels.count.textContent,'ARCHIVE UNAVAILABLE');
});
test('the upload time is only sent when an entry is first created',()=>{
 const sent=source.match(/created_at:new Date\(\)\.toISOString\(\)/g)||[];assert.strictEqual(sent.length,1);
 assert.match(source,/insert\(\{\.\.\.row,created_at:new Date\(\)\.toISOString\(\)\}\)/);
 assert.doesNotMatch(source.slice(source.indexOf('const row={id,kind'),source.indexOf('const uploaded=[]')),/created_at/);
});
