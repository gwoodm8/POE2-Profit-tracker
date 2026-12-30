// Turns copied item text into a search on the official trade page. It only builds a web address:
// the page itself runs the search, and nothing here calls the trade site's private data endpoints.
const SITE='https://www.pathofexile.com/trade2/search/poe2/';
const RANGE=/\((-?[\d.]+)\s*[-–—]\s*(-?[\d.]+)\)/g,NUMBER=/[+-]?\d+(?:\.\d+)?/g;
const CATEGORIES=[[/^helmets/,'armour.helmet'],[/^body armours/,'armour.chest'],[/^gloves/,'armour.gloves'],[/^boots/,'armour.boots'],[/^tower shields/,'armour.towershield'],[/^crest shields/,'armour.crestshield'],[/^targes/,'armour.targe'],[/^bucklers/,'armour.buckler'],[/^foc/,'armour.focus'],[/^quivers/,'armour.quiver'],
 [/^rings/,'accessory.ring'],[/^amulets/,'accessory.amulet'],[/^belts/,'accessory.belt'],[/^quarterstaves/,'weapon.warstaff'],[/^staves/,'weapon.staff'],[/^wands/,'weapon.wand'],[/^sceptres/,'weapon.sceptre'],[/^bows/,'weapon.bow'],[/^crossbows/,'weapon.crossbow'],[/^spears/,'weapon.spear'],[/^flails/,'weapon.flail'],[/^daggers/,'weapon.dagger'],[/^claws/,'weapon.claw'],[/^talismans/,'weapon.talisman'],
 [/^one hand(ed)? mace/,'weapon.onemace'],[/^two hand(ed)? mace/,'weapon.twomace'],[/^one hand(ed)? sword/,'weapon.onesword'],[/^two hand(ed)? sword/,'weapon.twosword'],[/^one hand(ed)? axe/,'weapon.oneaxe'],[/^two hand(ed)? axe/,'weapon.twoaxe'],[/^charms/,'flask.charm'],[/^(life |mana )?flasks/,'flask'],[/^jewels/,'jewel']];
const lookup=new Map();
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
for(const [text,negate,value,ids] of require('./stats.json')){
 const key=text.replace(NUMBER,'#');
 if(!lookup.has(key))lookup.set(key,[]);
 lookup.get(key).push({text,negate,value,ids})
}
function findStat(line,kind){
 const text=line.replace(RANGE,'').replace(/\s*\((implicit|enchant|fractured|desecrated|crafted|corrupted)\)$/i,'').trim();
 for(const s of lookup.get(text.replace(NUMBER,'#'))||[]){
  const m=text.match(new RegExp('^'+escape(s.text).replace(/#/g,'([+-]?\\d+(?:\\.\\d+)?)')+'$'));if(!m)continue;
  const ids=(s.ids[kind]||[]).map(id=>kind+'.'+id),plain=ids.length||kind==='enchant'?[]:(s.ids.explicit||[]).map(id=>'explicit.'+id),all=ids.length?ids:plain;
  if(!all.length)continue;
  const numbers=m.slice(1).map(Number);let value=numbers.length?numbers.reduce((a,b)=>a+b)/numbers.length:s.value??null;
  if(value!==null&&s.negate)value=-value;
  return {text,ids:all,value}
 }
 return {text,ids:[],value:null}
}
function readItem(raw){
 const lines=raw.split(/\r?\n/).map(l=>l.trim()),grab=re=>raw.match(re)?.[1]?.trim()||'';
 const at=lines.findIndex(l=>/^Rarity:/i.test(l)),head=[];
 for(let i=at+1;at>=0&&i<lines.length&&!/^-{3,}$/.test(lines[i]);i++)if(lines[i])head.push(lines[i].replace(/^(Superior|Exceptional) /,''));
 const item={itemClass:grab(/^Item Class:(.+)$/im),rarity:grab(/^Rarity:(.+)$/im).toLowerCase(),name:head[0]||'',base:head[1]||'',corrupted:/^Corrupted$/im.test(raw),unidentified:/^Unidentified$/im.test(raw),sockets:(grab(/^Sockets:(.+)$/im).match(/\S/g)||[]).length,mods:[]};
 item.category=CATEGORIES.find(([re])=>re.test(item.itemClass.toLowerCase()))?.[1]||'';
 // Mods come after the item level. A line in braces says what kind the next lines are.
 let past=false,kind='',held=[];
 const flush=()=>{
  if(held.length&&kind){const joined=held.length>1&&findStat(held.join('\n'),kind);item.mods.push(...(joined&&joined.ids.length?[{...joined,kind}]:held.map(l=>({...findStat(l,kind),kind}))))}
  held=[]
 };
 for(const l of lines){
  if(/^-{3,}$/.test(l)){flush();kind='';continue}
  if(/^Item Level:/i.test(l)){past=true;continue}
  if(!past||!l)continue;
  if(l[0]==='{'){flush();kind=/corrupt|enchant/i.test(l)?'enchant':/rune|augment|skill/i.test(l)?'':/implicit/i.test(l)?'implicit':/fractured/i.test(l)?'fractured':/desecrated/i.test(l)?'desecrated':/crafted/i.test(l)?'crafted':'explicit';continue}
  if(/\((rune|augment)\)$|^(Corrupted|Unidentified|Mirrored|Sanctified)$|^(Note:|Grants Skill)/i.test(l))continue;
  const tag=l.match(/\((implicit|enchant|fractured|desecrated|crafted)\)$/i)?.[1].toLowerCase();
  if(tag){flush();kind=tag;held=[l];flush();kind='';continue}
  if(kind){held.push(l);continue}
  // Text copied without the headings: keep only lines the trade site knows as stats.
  const s=findStat(l,'explicit');if(s.ids.length)item.mods.push({...s,kind:'explicit'})
 }
 flush();return item
}
// Allow rolls up to 10% worse than this item's.
const nearly=v=>{const x=v-Math.abs(v)*.1;return Number.isInteger(v)?Math.floor(x+1e-9):Math.floor(x*10+1e-9)/10};
function check(raw){
 const item=readItem(raw);
 if(!item.name)return {error:'Hover over an item in game and press the key again.'};
 const unique=item.rarity==='unique';
 if(!item.category&&!unique||!['normal','magic','rare','unique'].includes(item.rarity))return {error:'Price checks work on gear, jewels, charms and flasks. Use the Bulk Item Exchange on the trade site for currency.'};
 const filters=[];
 if(item.sockets&&!/^(accessory|jewel|flask)/.test(item.category))filters.push({type:'sockets',text:'Sockets',min:item.sockets,on:unique});
 for(const m of item.mods)if(m.ids.length)filters.push({type:'stat',ids:m.ids,text:m.text,min:m.value===null?null:nearly(m.value),on:unique&&m.kind==='enchant',added:m.kind==='enchant'});
 return {item,filters,unknown:item.mods.filter(m=>!m.ids.length).map(m=>m.text),auto:unique&&!item.unidentified}
}
function address(result,league){
 const {item,filters}=result,on=filters.filter(f=>f.on),query={status:{option:'securable'},stats:[{type:'and',filters:[]}],filters:{}};
 const set=(group,key,value)=>{(query.filters[group]??={filters:{}}).filters[key]=value};
 if(item.rarity==='unique'){
  if(item.base){query.name=item.name;query.type=item.base}else{query.type=item.name;set('type_filters','rarity',{option:'unique'})}
 }else{
  if(item.rarity==='normal')query.type=item.name;else set('type_filters','category',{option:item.category});
  set('type_filters','rarity',{option:item.rarity==='normal'?'normal':'nonunique'})
 }
 set('misc_filters','corrupted',{option:String(item.corrupted)});
 for(const f of on){
  const number=f.min===null||!Number.isFinite(f.min)?{}:{value:{min:f.min}};
  if(f.type==='sockets')set('equipment_filters','rune_sockets',{min:f.min});
  else if(f.ids.length===1)query.stats[0].filters.push({id:f.ids[0],...number});
  else query.stats.push({type:'count',value:{min:1},filters:f.ids.map(id=>({id,...number}))})
 }
 return SITE+encodeURIComponent(league)+'?q='+encodeURIComponent(JSON.stringify({query,sort:{price:'asc'}}))
}
module.exports={check,address,readItem};
