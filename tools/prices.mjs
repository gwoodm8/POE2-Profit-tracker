// Runs hourly on GitHub. Collects unique item prices from poe.ninja's documented economy feed into one small file,
// so the app reads that file and never calls poe.ninja from a user's PC, as poe.ninja asks (https://poe.ninja/docs/api).
import {writeFileSync} from 'node:fs';
const API='https://poe.ninja/poe2/api/economy/',headers={'User-Agent':'POE2-Profit-tracker/1 (+https://github.com/gwoodm8/POE2-Profit-tracker)'};
const get=async path=>{const r=await fetch(API+path,{headers});if(!r.ok)throw Error(path+' answered '+r.status);return r.json()};
const league=(await get('leagues'))[0].id,where='league='+encodeURIComponent(league)+'&type=',uniques={};
const rates=(await get('exchange/current/overview?'+where+'Currency')).core;
if(rates.primary!=='divine')throw Error('Prices are now in '+rates.primary);
for(const type of ['UniqueWeapons','UniqueArmours','UniqueAccessories','UniqueJewels','UniqueFlasks','UniqueCharms']){
 const data=await get('stash/current/item/overview?'+where+type);
 if(data.core&&data.core.primary!=='divine')throw Error('Prices are now in '+data.core.primary);
 for(const l of data.lines){
  // Some uniques have several versions. Keep them apart rather than guess which one an item is.
  if(!l.corrupted&&l.primaryValue>0)(uniques[l.name+'|'+l.baseType]??=[]).push([l.primaryValue,l.listingCount,l.variant||''])
 }
 await new Promise(r=>setTimeout(r,1500))
}
if(Object.keys(uniques).length<50)throw Error('Too few prices');
writeFileSync(process.argv[2]||'prices.json',JSON.stringify({league,updated:new Date().toISOString(),chaos:rates.rates.chaos,uniques}));
console.log(league,Object.keys(uniques).length,'uniques',JSON.stringify(uniques['The Hallowed Monarch|Lavish Crown']));
