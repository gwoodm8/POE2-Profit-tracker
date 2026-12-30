// Installs nothing itself: presses the update button in the installed app and checks it becomes the released version.
// Usage: node test/update.js "<path to the installed exe>" <expected version>
const {spawn,execFileSync}=require('child_process'),pause=ms=>new Promise(r=>setTimeout(r,ms)),[,,exe,expected]=process.argv,PORT=9333;
const version=()=>{try{return execFileSync('powershell',['-NoProfile','-Command',`(Get-Item '${exe}').VersionInfo.ProductVersion`]).toString().trim().split('.').slice(0,3).join('.')}catch{return ''}};
const stop=()=>{try{execFileSync('taskkill',['/F','/T','/IM','PoE 2 Profit Tracker.exe'])}catch{}};
async function connect(){
 for(let i=0;i<40;i++){
  try{
   const page=(await(await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(p=>p.url.startsWith('tracker://'));
   if(page){
    const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no});let n=0;
    return expression=>new Promise(done=>{const id=++n,f=e=>{const m=JSON.parse(e.data);if(m.id===id){ws.removeEventListener('message',f);done(m.result?.result?.value)}};ws.addEventListener('message',f);ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}))})
   }
  }catch{}
  await pause(1000)
 }
 throw Error('The app did not open')
}
const label='document.getElementById("appUpdate")?.textContent||""';
async function until(run,re,seconds){let t='';for(let i=0;i<seconds;i++){t=await run(label);if(re.test(t)){console.log('Button:',t);return}await pause(1000)}throw Error('Button stayed at "'+t+'", expected '+re)}
(async()=>{
 console.log('Installed version:',version());
 spawn(exe,['--remote-debugging-port='+PORT],{detached:true,stdio:'ignore'}).unref();
 let run=await connect();await until(run,/./,30);
 await run('db.rows.unshift({item:"Update test",raw:"",buy:1,bc:"Div",price:0,sc:"Div",vaals:0,cr:20,vr:80,note:"",batch:"",outcome:"Unrolled",status:"Held"});persist()');
 await until(run,new RegExp('^Update to '+expected.replace(/\./g,'\\.')+'$'),60);
 await run('document.getElementById("appUpdate").click()');await until(run,/^Restart to update$/,180);
 await run('document.getElementById("appUpdate").click()').catch(()=>{});
 for(let i=0;i<90&&version()!==expected;i++)await pause(1000);
 console.log('Version after restart:',version());if(version()!==expected)throw Error('The app did not update');
 await pause(12000);
 const running=execFileSync('tasklist').toString().includes('PoE 2 Profit Tracker');console.log('Reopened by itself:',running);if(!running)throw Error('The app did not reopen');
 stop();await pause(2000);
 spawn(exe,['--remote-debugging-port='+PORT],{detached:true,stdio:'ignore'}).unref();run=await connect();await pause(2000);
 const kept=await run('db.rows.filter(r=>r.item==="Update test").length');console.log('Trades kept:',kept);if(kept!==1)throw Error('Trades were lost');
 stop();console.log('UPDATE PASSED');process.exit(0)
})().catch(e=>{console.error('UPDATE FAILED',e.message);stop();process.exit(1)});
