const {app,BrowserWindow,globalShortcut,clipboard,ipcMain,screen,Tray,Menu,protocol,net,shell}=require('electron');
const fs=require('fs'),path=require('path'),{pathToFileURL}=require('url'),native=require('./native'),trade=require('./trade'),createUpdater=require('./updater');
const GAME='Path of Exile 2',HOME='tracker://app/index.html',WIDTH=440;
const file=n=>path.join(__dirname,n),pause=ms=>new Promise(r=>setTimeout(r,ms));
let tracker,overlay,settings,tray,quitting=false,config,configPath,registered=false,busy=false,lastPress=0,game=0;
const KEYS=['buy','result','price'],defaults={buy:'F6',result:'F7',price:'F8',league:'Conquerors of Wraeclast',prices:'browser',x:null,y:null};
const hooks={engine:null};let updater=null;
let priced=null,tradeWindow=null;const open={browser:url=>shell.openExternal(url),window:showTrade};

// A fixed address keeps saved trades in place when the app is updated.
protocol.registerSchemesAsPrivileged([{scheme:'tracker',privileges:{standard:true,secure:true}}]);
if(!app.requestSingleInstanceLock())app.quit();
app.on('second-instance',()=>showTracker());

function saveConfig(){fs.writeFileSync(configPath,JSON.stringify(config,null,1))}
function showTracker(){if(!tracker)return;tracker.show();if(tracker.isMinimized())tracker.restore();tracker.focus()}
function lock(win){
 win.webContents.setWindowOpenHandler(({url})=>{if(/^https:/.test(url))shell.openExternal(url);return {action:'deny'}});
 win.webContents.on('will-navigate',e=>e.preventDefault())
}
async function ask(call,...args){return tracker.webContents.executeJavaScript('overlayBridge.'+call+'('+args.map(a=>JSON.stringify(a)).join(',')+')')}
async function backup(){
 // A second copy of the trades on disk, in case the app's browser storage is ever cleared.
 try{
  const p=path.join(app.getPath('userData'),'trades-backup.json'),text=await ask('backup');
  if(!JSON.parse(text).rows.length&&fs.existsSync(p))return;
  fs.writeFileSync(p+'.tmp',text);fs.renameSync(p+'.tmp',p)
 }catch{}
}

function place(height){
 const area=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
 const inside=config.x!==null&&config.x>=area.x&&config.x+WIDTH<=area.x+area.width&&config.y>=area.y&&config.y<area.y+area.height-80;
 const h=Math.min(height,area.height-32),x=inside?config.x:Math.round(area.x+(area.width-WIDTH)/2),y=Math.min(inside?config.y:area.y+64,area.y+area.height-h);
 overlay.setBounds({x,y,width:WIDTH,height:h})
}
function present(view){if(view)overlay.webContents.send('view',view)}
function dismiss(){
 const focused=overlay.isFocused();overlay.hide();
 if(focused&&game)native.focus(game)
}

// Price checks open the official trade page with the search filled in. The page does the searching.
function showTrade(url){
 if(!tradeWindow){
  const area=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea,width=Math.min(1100,area.width-64),height=Math.min(900,area.height-64);
  tradeWindow=new BrowserWindow({x:area.x+16,y:area.y+Math.round((area.height-height)/2),width,height,show:false,alwaysOnTop:true,title:'Trade site',backgroundColor:'#0c1016',autoHideMenuBar:true,webPreferences:{partition:'persist:trade'}});
  tradeWindow.removeMenu();tradeWindow.setAlwaysOnTop(true,'screen-saver');
  const page=tradeWindow.webContents;
  page.session.setPermissionRequestHandler((w,p,done)=>done(false));
  page.setWindowOpenHandler(({url})=>{if(/^https:/.test(url))shell.openExternal(url);return {action:'deny'}});
  page.on('will-navigate',e=>{if(!/^https:/.test(e.url))e.preventDefault()});
  page.on('before-input-event',(e,k)=>{if(k.type==='keyDown'&&k.key==='Escape')tradeWindow.close()});
  tradeWindow.on('closed',()=>{tradeWindow=null;if(game)native.focus(game)})
 }
 tradeWindow.loadURL(url).catch(()=>{});tradeWindow.showInactive();overlay.moveTop()
}
async function priceCheck(text){
 const result=trade.check(text);
 if(result.error){priced=null;return {type:'message',title:'Nothing to price check',text:result.error}}
 priced=result;
 if(result.auto)search();
 return {type:'price',title:result.auto?'Price check opened':'Choose what to search for',item:await ask('describe',text),corrupted:result.item.corrupted,filters:result.filters,unknown:result.unknown,searched:result.auto,where:config.prices,league:config.league}
}
function search(choices){
 if(!priced)return;
 for(const c of choices||[]){const f=priced.filters[c.i];if(f){f.on=!!c.on;f.min=Number.isFinite(c.min)?c.min:null}}
 open[config.prices](trade.address(priced,config.league))
}

// One key press sends one Ctrl+C, the same as copying the item by hand.
async function copyItem(){
 const count=native.clipboardCount(),had=await clipboard.has('text/plain').catch(()=>false)?await clipboard.readText().catch(()=>null):null;
 if(!native.sendCopy())return '';
 for(let i=0;i<40;i++){
  await pause(20);
  if(native.clipboardCount()===count)continue;
  await pause(20);
  const text=await clipboard.readText().catch(()=>'');
  if(/^Item Class:/im.test(text)){if(had)await clipboard.writeText(had).catch(()=>{});return text}
 }
 return ''
}
async function pressed(which){
 const now=Date.now(),repeat=now-lastPress<400;lastPress=now;
 if(repeat||busy)return;
 const front=native.foreground();if(front.title!==GAME)return;
 busy=true;game=front.handle;
 try{const text=await copyItem();present(which==='price'?await priceCheck(text):await ask(which,text))}
 catch(e){present({type:'message',title:'Something went wrong',text:String(e.message||e)})}
 finally{busy=false}
}
function register(){
 const failed=[];
 for(const which of KEYS){try{if(!globalShortcut.register(config[which],()=>pressed(which)))failed.push(which)}catch{failed.push(which)}}
 registered=true;return failed
}
// The keys belong to the overlay only while the game is in front. Everywhere else they work as normal.
function watchGame(){
 const inGame=native.foreground().title===GAME;
 if(inGame&&!registered){
  const failed=register();
  if(failed.length)present({type:'message',title:'Key bind unavailable',text:'Another program is using '+failed.map(k=>config[k]).join(' and ')+'. Choose a different key in the tracker under Overlay.'})
 }else if(!inGame&&registered){globalShortcut.unregisterAll();registered=false}
}

function openSettings(){
 if(settings){settings.focus();return}
 settings=new BrowserWindow({width:480,height:680,resizable:false,parent:tracker,modal:false,title:'Overlay settings',backgroundColor:'#0c1016',autoHideMenuBar:true,webPreferences:{preload:file('preload.js')}});
 settings.removeMenu();lock(settings);settings.loadFile(file('settings.html'));settings.on('closed',()=>settings=null)
}

async function start(){
 configPath=path.join(app.getPath('userData'),'overlay-settings.json');
 try{config={...defaults,...JSON.parse(fs.readFileSync(configPath,'utf8'))}}catch{config={...defaults}}
 protocol.handle('tracker',r=>new URL(r.url).pathname==='/index.html'?net.fetch(pathToFileURL(file('app/index.html')).href):new Response('',{status:404}));
 const engine=hooks.engine||(app.isPackaged?require('electron-updater').autoUpdater:null);
 if(engine)updater=createUpdater({engine,current:app.getVersion(),show:s=>{if(tracker&&!tracker.isDestroyed())tracker.webContents.send('updateState',s)},
  beforeRestart:async()=>{await backup();tracker.webContents.session.flushStorageData();quitting=true}});
 ipcMain.on('updateHello',e=>{if(updater&&e.sender===tracker.webContents)e.sender.send('updateState',updater.state())});
 ipcMain.on('update',e=>{if(updater&&e.sender===tracker.webContents)updater.press()});
 const menu=[{label:'Open tracker',click:showTracker},{label:'Key binds and price checks',click:openSettings},{label:'Check for updates',click:()=>{showTracker();updater?.check(true)}},{type:'separator'},{label:'Quit',click:()=>{quitting=true;app.quit()}}];
 Menu.setApplicationMenu(Menu.buildFromTemplate([{label:'Overlay',submenu:menu.slice(1)},{role:'editMenu'},{label:'View',submenu:[{role:'zoomIn'},{role:'zoomOut'},{role:'resetZoom'}]}]));
 tracker=new BrowserWindow({width:1280,height:900,title:'PoE 2 profit tracker',icon:file('icon.png'),backgroundColor:'#0c1016',webPreferences:{preload:file('tracker-preload.js'),backgroundThrottling:false}});
 lock(tracker);
 tracker.on('close',e=>{if(!quitting){e.preventDefault();tracker.hide()}});
 tracker.webContents.on('did-finish-load',()=>tracker.webContents.executeJavaScript(fs.readFileSync(file('bridge.js'),'utf8')).then(backup));
 overlay=new BrowserWindow({width:WIDTH,height:200,show:false,frame:false,resizable:false,skipTaskbar:true,alwaysOnTop:true,fullscreenable:false,title:'Tracker overlay',backgroundColor:'#0c1016',webPreferences:{preload:file('preload.js'),backgroundThrottling:false}});
 overlay.setAlwaysOnTop(true,'screen-saver');lock(overlay);
 overlay.on('close',e=>{if(!quitting){e.preventDefault();overlay.hide()}});
 let moving=false;overlay.on('will-move',()=>moving=true);
 overlay.on('moved',()=>{if(!moving)return;moving=false;[config.x,config.y]=overlay.getPosition();saveConfig()});
 ipcMain.on('height',(e,h)=>{if(e.sender!==overlay.webContents)return;place(Math.ceil(h));if(!overlay.isVisible())overlay.showInactive()});
 ipcMain.on('hide',e=>{if(e.sender===overlay.webContents)dismiss()});
 ipcMain.on('act',async(e,a)=>{
  if(e.sender!==overlay.webContents)return;
  if(a.do==='search'){search(a.choices);return}
  if(a.do==='check'){try{present(await priceCheck(a.source))}catch(err){present({type:'message',title:'Something went wrong',text:String(err.message||err)})}return}
  try{present(await ask('act',a));backup()}catch(err){present({type:'message',title:'Something went wrong',text:String(err.message||err)})}
  if(a.done&&overlay.isFocused()&&game)native.focus(game)
 });
 ipcMain.handle('keys',()=>Object.fromEntries([...KEYS,'league','prices'].map(k=>[k,config[k]])));
 ipcMain.handle('setKeys',(e,k)=>{
  if(!KEYS.every(x=>k[x]))return 'Choose a key for each action.';
  if(new Set(KEYS.map(x=>k[x])).size<KEYS.length)return 'Use a different key for each action.';
  if(!k.league.trim())return 'Enter the league name shown on the trade site.';
  const old={...config};globalShortcut.unregisterAll();
  for(const x of KEYS)config[x]=k[x];config.league=k.league.trim();config.prices=k.prices==='window'?'window':'browser';const failed=register();globalShortcut.unregisterAll();registered=false;
  if(failed.length){const bad=failed.map(x=>k[x]).join(' and ');Object.assign(config,old);return bad+' cannot be used. Another program may be using it.'}
  saveConfig();return ''
 });
 await Promise.all([tracker.loadURL(HOME),overlay.loadFile(file('overlay.html'))]);
 tray=new Tray(file('icon.png'));tray.setToolTip('PoE 2 profit tracker');tray.setContextMenu(Menu.buildFromTemplate(menu));tray.on('click',showTracker);
 setInterval(watchGame,300);setInterval(backup,60000);
 if(updater){setTimeout(()=>updater.check(false),3000);setInterval(()=>updater.check(false),6*3600e3)}
}
app.on('before-quit',()=>{quitting=true});
app.on('will-quit',()=>globalShortcut.unregisterAll());
app.on('window-all-closed',()=>app.quit());
const ready=app.whenReady().then(start);
module.exports={ready,hooks,updater:()=>updater,windows:()=>({tracker,overlay}),pressed,config:()=>config,open,tradeWindow:()=>tradeWindow,openSettings,settingsWindow:()=>settings};
