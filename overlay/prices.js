// Reads the hourly price file that this repo's Prices workflow builds from poe.ninja. Uncorrupted uniques only.
const FILE='https://raw.githubusercontent.com/gwoodm8/POE2-Profit-tracker/prices/prices.json';
module.exports=function createPrices(load=async()=>{const r=await fetch(FILE,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error(r.status);return r.json()}){
 let data=null,asked=0,waiting=null;
 function refresh(){
  if(waiting||Date.now()-asked<15*60e3)return waiting;
  asked=Date.now();return waiting=load().then(d=>{data=d}).catch(()=>{asked=Date.now()-14*60e3}).finally(()=>{waiting=null})
 }
 const show=v=>v>=1||!data.chaos?+v.toFixed(2)+' div':+(v*data.chaos).toFixed(1)+' chaos';
 async function find(item,league){
  if(item.rarity!=='unique')return null;
  const busy=refresh();if(!data&&busy)await Promise.race([busy,new Promise(r=>setTimeout(r,1500))]);
  const found=data&&data.league===league&&data.uniques[item.name+'|'+item.base];if(!found)return null;
  const values=found.map(f=>f[0]),low=Math.min(...values),high=Math.max(...values),listed=found.reduce((n,f)=>n+f[1],0),minutes=Math.max(0,Math.round((Date.now()-Date.parse(data.updated))/60e3));
  return {price:low===high?show(low):show(low)+' to '+show(high),listed:listed.toLocaleString('en-AU'),age:minutes<90?minutes+' min':Math.round(minutes/60)+' hours'}
 }
 return {refresh,find}
};
