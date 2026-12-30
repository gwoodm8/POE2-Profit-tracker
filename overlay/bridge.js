// Runs inside the tracker page and uses its own functions, so the overlay and the tracker share one trade list.
window.overlayBridge=(()=>{
 const ids=new WeakMap();let next=1,undo=null;
 const idOf=r=>{if(!ids.has(r))ids.set(r,next++);return ids.get(r)};
 const byId=id=>db.rows.find(r=>ids.get(r)===id);
 const levelOf=raw=>Number(raw.match(/^Item Level:\s*(\d+)/im)?.[1]||0);
 const withoutNote=raw=>raw.replace(/\r?\n-{3,}[ \t]*\r?\nNote:.*\s*$/i,'').trim();
 const rolls=raw=>[...readMods(raw).own.values()];
 const priceText=r=>r.buy>0?r.buy+' '+r.bc.toLowerCase():'No price';
 function describe(raw,r){
  const p=parse(raw),quality=qualityOf(raw),level=levelOf(raw);
  return {name:r?.item||p.name,icon:itemIcon({item:r?.item||p.name,raw}),facts:[p.count?p.count+(p.count===1?' socket':' sockets'):'',quality?quality+'% quality':'',level?'item level '+level:''].filter(Boolean).join(', ')}
 }
 function save(){persist();$('ledger').dispatchEvent(new Event('overlaysaved'))}
 const waiting=name=>db.rows.filter(r=>r.item===name&&r.outcome==='Unrolled'&&r.status!=='Sold'&&!parse(r.raw).corrupted);
 const problem=(title,text)=>({type:'message',title,text});
 function read(raw){const p=parse(raw);return p.name&&/^Item Class:/im.test(raw)?p:null}

 function buy(text,again=false){
  text=text.replace(/\r\n/g,'\n');
  const p=read(text);
  if(!p)return problem('No item found','Hover over an item in game and press the key again.');
  if(p.corrupted)return problem(p.name+' is already corrupted','Use the result key to record what the Vaal Orb did.');
  const raw=withoutNote(text);
  const twin=waiting(p.name).find(r=>r.raw&&sameItem(r.raw,raw)&&levelOf(r.raw)===levelOf(raw));
  if(twin&&!again)return {type:'duplicate',title:'Already saved',text:'A '+p.name+' with the same stats is waiting to be corrupted.',item:describe(raw),source:text};
  const listing=listingFromText(text),known=listing&&!listing.unsupported,kind=qualityKind(p.name,raw);
  const last=db.rows.find(r=>r.item===p.name&&r.buy>0);
  const r={item:p.name,raw,buy:known?listing.price:0,bc:known?listing.currency:'Div',price:0,sc:'Div',vaals:0,cr:db.cr,vr:db.vr,note:known?'':'Buy price missing',batch:'',outcome:'Unrolled',status:'Held'};
  if(p.count)r.base=p.count;
  if(kind){r.q=Math.max(0,20-qualityOf(raw));r.qr=kind==='scrap'?db.ar:db.wr}
  db.rows.unshift(r);if(editing>=0&&$('editor').open)editing++;
  undo=()=>{const i=db.rows.indexOf(r);if(i>=0)db.rows.splice(i,1)};
  save();return bought(r,last)
 }
 function bought(r,last){
  return {type:'bought',title:'Saved before corrupting',item:describe(r.raw,r),id:idOf(r),buy:r.buy,bc:r.bc,needsPrice:!(r.buy>0),
   last:!(r.buy>0)&&last?{buy:last.buy,bc:last.bc}:null,rolls:rolls(r.raw),cost:r.buy>0?fmt(cost(r)):'',quality:r.q>0?qualityWords(r):'',left:waiting(r.item).length}
 }
 function setPrice(id,buy,bc){
  const r=byId(id);if(!r)return problem('That trade has changed','Open the tracker to edit it.');
  if(!(Number.isFinite(buy)&&buy>0)||!['Div','Chaos'].includes(bc))return bought(r);
  r.buy=buy;r.bc=bc;if(r.note==='Buy price missing')r.note='';
  save();return bought(r)
 }

 // Same rolls and item level, and no fewer sockets than it started with.
 const matches=(r,raw)=>r.raw&&sameItem(r.raw,raw)&&readMods(raw).own.size>0&&levelOf(r.raw)===levelOf(raw)&&[0,1].includes(parse(raw).count-parse(r.raw).count);
 function option(r,raw){
  const now=new Set(rolls(raw)),level=levelOf(r.raw);
  const d=detect(raw,r.base||parse(r.raw).count,r.raw);
  return {id:idOf(r),price:priceText(r),batch:r.batch,facts:r.raw?describe(r.raw,r).facts:'No stats saved',otherLevel:!!r.raw&&level!==levelOf(raw),
   rolls:r.raw?rolls(r.raw).map(text=>({text,same:now.has(text)})):[],outcome:d.outcome,detail:d.detail}
 }
 function result(text){
  text=text.replace(/\r\n/g,'\n');
  const p=read(text);
  if(!p)return problem('No item found','Hover over an item in game and press the key again.');
  if(!p.corrupted)return problem(p.name+' is not corrupted yet','Use the buy key to save it, then press the result key after the Vaal Orb.');
  if(db.rows.some(r=>r.raw&&parse(r.raw).corrupted&&withoutNote(r.raw)===withoutNote(text)))return {type:'duplicate',result:true,title:'Already recorded',text:'A '+p.name+' with this exact result is in the tracker.',item:describe(text),source:text};
  return candidates(text)
 }
 function candidates(text,all=false){
  const p=parse(text),open=waiting(p.name),same=open.filter(r=>matches(r,text)),item=describe(text);
  if(same.length===1&&!all)return {type:'confirm',title:'Is this the outcome?',item,option:option(same[0],text),source:text};
  // Items that could not have become this one (other item level) stay in the list, but last.
  const score=r=>{const o=option(r,text);return (matches(r,text)?1000:0)+(o.otherLevel?0:100)+o.rolls.filter(x=>x.same).length};
  const list=[...open].sort((a,b)=>score(b)-score(a)).map(r=>option(r,text));
  return {type:'pick',title:list.length?'Which one was it?':'No saved '+p.name+' to match',
   text:!list.length?'None are waiting to be corrupted. You can still add this one.':same.length>1?same.length+' saved items have these exact stats. They are listed first.':all?'Choose the item you corrupted.':'No saved item has the same stats. The Vaal Orb may have rerolled them. Different stats are orange.',item,options:list,source:text}
 }
 function choose(id,text){
  const r=byId(id);
  if(!r||r.outcome!=='Unrolled')return problem('That trade has changed','Press the result key again.');
  const old={...r},before=r.raw,p=parse(text),kind=qualityKind(r.item,text);
  const d=detect(text,r.base||parse(before).count||baseOf({item:r.item,raw:text}),before);
  if(before){
   r.before=before;
   // Replace the estimate to 20% with the quality that was really added. Keep a number typed by hand.
   const start=qualityOf(before);
   if(kind&&(r.q===undefined||r.q===Math.max(0,20-start))){r.q=Math.max(0,qualityOf(text)-start);r.qr??=kind==='scrap'?db.ar:db.wr}
  }
  finish(r,text,d);
  undo=()=>{for(const k of Object.keys(r))delete r[k];Object.assign(r,old)};
  save();return done(r)
 }
 function addNew(text){
  const p=parse(text),kind=qualityKind(p.name,text),r={item:p.name,raw:text,buy:0,bc:'Div',price:0,sc:'Div',vaals:0,cr:db.cr,vr:db.vr,note:'Buy price missing',batch:'',outcome:'Unrolled',status:'Held'};
  if(kind){r.q=qualityOf(text);r.qr=kind==='scrap'?db.ar:db.wr}
  finish(r,text,detected(r));
  db.rows.unshift(r);if(editing>=0&&$('editor').open)editing++;
  undo=()=>{const i=db.rows.indexOf(r);if(i>=0)db.rows.splice(i,1)};
  save();return done(r)
 }
 function finish(r,text,d){
  r.raw=text.trim();r.outcome=d.outcome;r.vaals=Math.max(1,r.vaals);
  const listing=listingFromText(text);
  if(listing&&!listing.unsupported){r.status='Listed';r.price=listing.price;r.sc=listing.currency}
 }
 function done(r){
  const d=detected(r);
  return {type:'done',source:r.raw,title:r.outcome,detail:d.outcome===r.outcome?d.detail:'',item:describe(r.raw,r),id:idOf(r),needsPrice:!(r.buy>0),buy:r.buy,bc:r.bc,cost:r.buy>0?fmt(cost(r)):'',left:waiting(r.item).length}
 }
 function setPriceDone(id,buy,bc){const v=setPrice(id,buy,bc);const r=byId(id);return v.type==='message'?v:done(r)}
 function revert(){if(!undo)return problem('Nothing to undo','');undo();undo=null;save();return problem('Undone','The tracker is back to how it was.')}
 function act(a){
  if(a.do==='buyAgain')return buy(a.source,true);
  if(a.do==='price')return a.after?setPriceDone(a.id,a.buy,a.bc):setPrice(a.id,a.buy,a.bc);
  if(a.do==='choose')return choose(a.id,a.source);
  if(a.do==='list')return candidates(a.source,true);
  if(a.do==='recordAnyway')return candidates(a.source);
  if(a.do==='addNew')return addNew(a.source);
  if(a.do==='undo')return revert();
  return null
 }
 return {buy,result,act,describe:text=>describe(text),backup:()=>JSON.stringify(db)}
})();
// The update button sits beside Exchange rates. Only the app has it, not the website.
if(window.appUpdate&&!$('appUpdate')){
 const b=document.createElement('button');b.id='appUpdate';b.type='button';b.style.fontVariantNumeric='tabular-nums';
 const words={idle:()=>'Check for updates',checking:()=>'Checking…',latest:()=>'Up to date',available:s=>'Update to '+s.version,downloading:s=>'Downloading '+s.percent+'%',ready:()=>'Restart to update',failed:()=>'Update failed. Try again'};
 b.onclick=()=>appUpdate.press();$('rates').before(b);
 const said=document.createElement('span');said.setAttribute('role','status');said.style.cssText='position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden';b.after(said);
 appUpdate.onState(s=>{
  b.textContent=words[s.step](s);b.title='You have version '+s.current;b.disabled=s.step==='checking'||s.step==='downloading';
  b.style.borderColor=['available','ready'].includes(s.step)?'var(--accent)':'';if(s.step!=='downloading'&&s.step!=='idle')said.textContent=b.textContent
 })
}true
