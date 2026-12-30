// Drives the real app against a stand-in game window that copies an item on Ctrl+C.
const {app,BrowserWindow,clipboard,ipcMain}=require('electron'),fs=require('fs'),os=require('os'),path=require('path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'overlay-'));app.setPath('userData',dir);
const native=require('../native'),main=require('../main'),win=process.platform==='win32',shots=path.join(__dirname,'shots');
const pause=ms=>new Promise(r=>setTimeout(r,ms));let failed=0,held='';
const ok=(name,value,extra='')=>{if(!value)failed++;console.log(value?'OK  ':'FAIL',name,value?'':extra)};
function hammer({sockets=3,dmg=230,aps=10,quality=0,level=82,corrupt=false,enchant='',note=''}={}){
 return ['Item Class: Two Hand Maces','Rarity: Unique','The Hammer of Faith','Giant Maul','--------',...(quality?['Quality: +'+quality+'% (augmented)']:[]),'Physical Damage: 200-300 (augmented)','--------','Requires: Level 61, 86 Str','--------','Sockets: '+'S '.repeat(sockets),'--------','Item Level: '+level,'--------',
 ...(enchant?['{ Corruption Enhancement }',enchant,'--------']:[]),'{ Unique Modifier — Damage, Physical }',dmg+'(200-250)% increased Physical Damage','{ Unique Modifier — Speed }',aps+'(5-10)% reduced Attack Speed',...(corrupt?['--------','Corrupted']:[]),...(note?['--------','Note: '+note]:[])].join('\r\n')
}
// A stand-in for the release server, so the button can be tested without a real update.
const engine=Object.assign(new (require('events'))(),{newer:false,broken:false,restarted:0,async checkForUpdates(){await pause(150);if(this.broken)throw Error('offline');return {isUpdateAvailable:this.newer,updateInfo:{version:'9.9.9'}}},async downloadUpdate(){this.emit('download-progress',{percent:42.7});await pause(600);if(this.broken)throw Error('offline')},quitAndInstall(){this.restarted++}});
main.hooks.engine=engine;
main.ready.then(async()=>{
 fs.mkdirSync(shots,{recursive:true});
 const {tracker,overlay}=main.windows();
 const game=new BrowserWindow({width:1100,height:760,title:'Path of Exile 2',backgroundColor:'#30281f',webPreferences:{nodeIntegration:true,contextIsolation:false}});
 game.on('page-title-updated',e=>e.preventDefault());
 await game.loadURL('data:text/html,<body tabindex=0 style="color:white;font:20px sans-serif">Stand-in game window<script>const {ipcRenderer}=require("electron");let n=0;document.onkeydown=e=>{if(e.ctrlKey&&e.code==="KeyC"&&!e.repeat){e.preventDefault();ipcRenderer.send("copied")}}</script>');
 let copies=0;ipcMain.on('copied',async()=>{copies++;if(held){await clipboard.writeText(held);if(native.stub)native.stub.seq++}});
 const front=async()=>{game.show();game.moveTop();game.focus();if(native.stub)native.stub.title='Path of Exile 2';await pause(700)};
 if(native.stub)native.stub.copy=()=>{for(const type of ['keyDown','keyUp'])game.webContents.sendInputEvent({type,keyCode:'C',modifiers:['control']})};
 const VK={F6:0x75,F7:0x76,F8:0x77,F9:0x78};
 const js=(w,code)=>w.webContents.executeJavaScript(code);
 const row=i=>js(tracker,'JSON.parse(JSON.stringify(db.rows['+i+']||null))'),count=()=>js(tracker,'db.rows.length');
 async function key(which,item){
  held=item;await front();
  if(win){const vk=VK[main.config()[which]];native.press([[vk,vk-0x75+0x40,0],[vk,vk-0x75+0x40,2]])}else main.pressed(which);
  await pause(1300);return js(overlay,'document.body.innerText')
 }
 const click=async text=>{await js(overlay,'[...document.querySelectorAll("button")].find(b=>b.textContent.includes('+JSON.stringify(text)+')).click()');await pause(500);return js(overlay,'document.body.innerText')};
 const shot=async(w,n)=>fs.writeFileSync(path.join(shots,n+'.png'),(await w.webContents.capturePage()).toPNG());
 if(win){await front();const f=native.foreground();console.log('front window:',JSON.stringify(f.title));if(f.title!=='Path of Exile 2')ok('stand-in game can take focus',false,f.title)}

 await clipboard.writeText('my own text');
 let t=await key('buy',hammer({note:'~b/o 14 divine'}));await shot(overlay,'bought');
 let r=await row(0);
 ok('buy key saves with the listed price',r&&r.buy===14&&r.bc==='Div'&&r.outcome==='Unrolled'&&r.q===20&&!/Note:/.test(r.raw),t);
 ok('one Ctrl+C per key press',copies===1,copies);
 ok('clipboard text is put back',await clipboard.readText()==='my own text',await clipboard.readText());
 ok('overlay does not take focus from the game',!overlay.isFocused()&&overlay.isVisible());
 t=await key('buy',hammer({quality:20}));ok('same item is not saved twice',/Already saved/.test(t)&&await count()===1,t);
 t=await click('Save another one');ok('a real twin can be saved',await count()===2,t);await click('Undo');ok('undo removes it',await count()===1);
 t=await key('buy',hammer({dmg:215,aps:8}));await shot(overlay,'no-price');ok('no price asks for one',/Enter what you paid/.test(t)&&/Same as last time: 14 div/.test(t),t);
 await js(overlay,'(()=>{const i=document.querySelector("input");i.value="12.5";document.querySelector("form").requestSubmit()})()');await pause(400);
 r=await row(0);ok('typed price is saved',r.buy===12.5&&r.note==='',JSON.stringify(r));
 await key('buy',hammer({dmg:240,aps:7,level:79,note:'~price 300 chaos'}));r=await row(0);ok('chaos price',r.buy===300&&r.bc==='Chaos');

 t=await key('result',hammer({quality:20}));ok('uncorrupted item with the result key',/not corrupted yet/.test(t),t);
 t=await key('result',hammer({sockets:4,quality:20,corrupt:true}));await shot(overlay,'confirm');
 ok('match asks to confirm',/Is this the outcome/.test(t)&&/3 → 4 sockets/.test(t)&&/14 div/.test(t),t);
 ok('nothing saved before confirming',(await row(2)).outcome==='Unrolled');
 t=await click('Yes, save it');await shot(overlay,'done');r=await row(2);
 ok('extra socket saved to the right hammer',r.outcome==='Extra socket'&&r.buy===14&&r.vaals===1&&r.q===20&&/Sockets: S S S \r?\n/.test(r.before),JSON.stringify(r));
 await click('Undo');r=await row(2);ok('undo restores the hammer',r.outcome==='Unrolled'&&r.vaals===0&&!r.before,JSON.stringify(r));
 await key('result',hammer({sockets:4,quality:20,corrupt:true}));await click('Yes, save it');
 t=await key('result',hammer({sockets:4,quality:20,corrupt:true}));ok('same result is not recorded twice',/Already recorded/.test(t),t);
 t=await key('result',hammer({dmg:221,aps:8,quality:20,corrupt:true}));await shot(overlay,'pick');
 const first=await js(overlay,'document.querySelector(".options button").innerText');
 ok('rerolled item shows the list, likeliest first',/Which one was it/.test(t)&&/12\.5 div/.test(first)&&(t.match(/item level 7|Different item level/g)||[]).length>0&&!/14 div 3 sockets/.test(t),t);
 await js(overlay,'document.querySelector(".options button").click()');await pause(500);r=await row(1);
 ok('choice from the list is saved as a reroll',r.outcome==='Stat reroll'&&r.buy===12.5,JSON.stringify(r));
 t=await key('result',hammer({dmg:240,aps:7,level:79,quality:15,corrupt:true,enchant:'20(15-25)% increased Damage'}));t=await click('Yes, save it');r=await row(0);
 ok('added modifier, real quality used',r.outcome==='Added modifier'&&r.q===15,JSON.stringify(r));
 t=await key('result',hammer({dmg:201,corrupt:true}));ok('nothing left to match',/No saved The Hammer of Faith/.test(t),t);
 await click('Add it as a new item');ok('can add it as new',await count()===4);
 await key('buy',hammer({dmg:205,note:'~b/o 14 divine'}));await click('Save');await key('buy',hammer({dmg:205,note:'~b/o 15 divine'}));await click('Save another one');
 t=await key('result',hammer({dmg:205,corrupt:true}));ok('identical twins show a list',/2 saved items have these exact stats/.test(t),t);
 t=await key('buy','');ok('nothing hovered',/No item found/.test(t),t);
 await pause(6500);ok('messages close by themselves',!overlay.isVisible());

 // Price checks: no request leaves this test, the address is captured instead.
 const opened=[];main.open.browser=u=>opened.push(u);main.open.window=u=>opened.push('window '+u);
 const query=()=>JSON.parse(new URL(opened.at(-1)).searchParams.get('q')).query,had=await count();
 t=await key('price',hammer({sockets:4,quality:20,corrupt:true}));await shot(overlay,'price-unique');let q=query();
 ok('unique price check opens straight away',opened.length===1&&q.name==='The Hammer of Faith'&&q.type==='Giant Maul'&&q.filters.equipment_filters.filters.rune_sockets.min===4&&q.filters.misc_filters.filters.corrupted.option==='true'&&!q.stats[0].filters.length&&q.stats.length===1,JSON.stringify(q)+t);
 ok('league is in the address',new URL(opened[0]).origin==='https://www.pathofexile.com'&&/\/poe2\/Conquerors%20of%20Wraeclast$/.test(new URL(opened[0]).pathname));
 await js(overlay,'(()=>{const f=[...document.querySelectorAll(".filter")];f[1].querySelector("[type=checkbox]").checked=true;const n=f[1].querySelector("[type=number]");n.value=225})()');await click('Search again');q=query();
 ok('ticked stat and typed minimum are searched',JSON.stringify(q.stats[0].filters)==='[{"id":"explicit.stat_1509134228","value":{"min":225}}]',JSON.stringify(q));
 const monarch=['Item Class: Helmets','Rarity: Unique','The Hallowed Monarch','Lavish Crown','--------','Sockets: S','--------','Item Level: 80','--------','{ Corruption Enhancement }','+25(20-30) to Spirit','--------','{ Unique Modifier }','+12(10-15) to all Attributes','--------','Corrupted'].join('\r\n');
 await key('price',monarch);q=query();ok('corruption modifier is searched, either version',q.stats[1]?.type==='count'&&q.stats[1].filters.every(f=>/^enchant\./.test(f.id)&&f.value.min===22)||/^enchant\./.test(q.stats[0].filters[0]?.id)&&q.stats[0].filters[0].value.min===22,JSON.stringify(q));
 const ring=['Item Class: Rings','Rarity: Rare','Doom Loop','Sapphire Ring','--------','Item Level: 81','--------','{ Implicit Modifier }','+25(20-30)% to Cold Resistance','--------','{ Prefix Modifier "Hale" (Tier: 5) — Life }','+80(70-84) to maximum Life','{ Suffix Modifier "of the Fox" (Tier: 3) }','+33(31-35)% to Fire Resistance'].join('\r\n'),n0=opened.length;
 t=await key('price',ring);await shot(overlay,'price-rare');ok('rare lets you choose first',opened.length===n0&&/Choose what to search for/.test(t)&&/maximum Life/.test(t)&&/Fire Resistance/.test(t),t);
 await js(overlay,'document.querySelectorAll(".filter [type=checkbox]").forEach(b=>b.checked=true)');await click('Search trade site');q=query();
 ok('rare search uses its category and stats',q.filters.type_filters.filters.category.option==='accessory.ring'&&q.filters.type_filters.filters.rarity.option==='nonunique'&&q.stats[0].filters.length===3&&q.stats[0].filters.some(f=>f.id==='implicit.stat_4220027924'&&f.value.min===22),JSON.stringify(q));
 t=await key('price','Item Class: Stackable Currency\r\nRarity: Currency\r\nVaal Orb\r\n--------\r\nStack Size: 1/20');ok('currency is explained',/Bulk Item Exchange/.test(t),t);
 ok('price checks do not change trades',await count()===had);

 const says=()=>js(tracker,'document.getElementById("appUpdate").textContent'),push=async ms=>{await js(tracker,'document.getElementById("appUpdate").click()');await pause(ms);return says()};
 await pause(300);ok('update button is there',await says()==='Check for updates',await says());
 ok('says when up to date',await push(500)==='Up to date',await says());
 engine.broken=true;ok('says when a check fails',/failed/.test(await push(500)),await says());engine.broken=false;
 engine.newer=true;ok('offers a newer version',await push(500)==='Update to 9.9.9',await says());
 ok('shows download progress',await push(200)==='Downloading 42%',await says());await pause(800);
 ok('waits for you before restarting',await says()==='Restart to update'&&engine.restarted===0);
 const small=tracker.getSize();tracker.setSize(500,800);tracker.show();await pause(300);ok('header fits a narrow window',await js(tracker,'document.documentElement.scrollWidth<=innerWidth'));tracker.setSize(...small);await pause(300);await shot(tracker,'update');
 await push(400);ok('restarts into the update',engine.restarted===1);

 // Editing in the tracker while the overlay adds an item must not change the wrong trade.
 await js(tracker,'openTrade(1)');const edited=(await row(1)).raw;await key('buy',hammer({dmg:249,note:'~b/o 9 divine'}));
 await js(tracker,'$("note").value="edited";$("trade").requestSubmit()');r=await row(2);ok('open editor still saves the right trade',r.note==='edited'&&r.raw===edited);

 const before=copies;main.windows().overlay.hide();
 if(win){game.hide();tracker.show();tracker.focus();await pause(700);native.press([[0x75,0x40,0],[0x75,0x40,2]]);await pause(600);ok('keys do nothing outside the game',copies===before)}
 main.openSettings();await pause(900);const s=main.settingsWindow();await shot(s,'settings');
 ok('duplicate keys refused',/different/.test(await js(s,'overlay.setKeys({buy:"F9",result:"F9",price:"F8",league:"X",prices:"browser"})')));
 ok('keys can be changed',await js(s,'overlay.setKeys({buy:"F9",result:"F7",price:"F8",league:"Conquerors of Wraeclast",prices:"browser"})')===''&&main.config().buy==='F9');
 s.close();await key('buy',hammer({dmg:244,note:'~b/o 8 divine'}));ok('new key works',(await row(0)).buy===8);
 await pause(300);ok('backup file written',JSON.parse(fs.readFileSync(path.join(dir,'trades-backup.json'))).rows.length>4);
 tracker.show();await pause(400);await shot(tracker,'tracker');
 console.log(failed?failed+' FAILED':'ALL PASSED');app.exit(failed?1:0)
}).catch(e=>{console.error(e);app.exit(1)});
setTimeout(()=>{console.log('TIMED OUT');app.exit(1)},150000);
