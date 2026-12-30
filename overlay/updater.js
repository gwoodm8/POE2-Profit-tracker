// Update button: looks for a newer release on GitHub, downloads it when asked, and restarts into it when asked.
// electron-updater checks the download against the checksum published with the release.
module.exports=function createUpdater({current,show,beforeRestart,engine}){
 let state={step:'idle',current};
 const set=(step,more={})=>{state={step,current,...more};show(state)};
 engine.autoDownload=false;engine.autoInstallOnAppQuit=true;
 engine.on('error',()=>{});
 engine.on('download-progress',p=>{if(state.step==='downloading')set('downloading',{version:state.version,percent:Math.floor(p.percent)})});
 async function check(asked){
  if(['checking','downloading','ready'].includes(state.step))return;
  const before=state;if(asked)set('checking');
  try{
   const found=await engine.checkForUpdates();
   if(found?.isUpdateAvailable)set('available',{version:found.updateInfo.version});
   else set(asked?'latest':'idle')
  }catch{
   // A quiet background check should not bother anyone about a lost connection.
   if(asked)set('failed',{retry:'check'});else show(state=before)
  }
 }
 async function download(){
  const {version}=state;set('downloading',{version,percent:0});
  try{await engine.downloadUpdate();set('ready',{version})}catch{set('failed',{retry:'download',version})}
 }
 async function press(){
  if(state.step==='available'||state.step==='failed'&&state.retry==='download')return download();
  if(state.step==='ready'){await beforeRestart();engine.quitAndInstall(true,true);return}
  return check(true)
 }
 return {check,press,state:()=>state}
};
