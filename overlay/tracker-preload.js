// The tracker page can only ask for the update button to be pressed and hear what it should say.
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('appUpdate',{press:()=>ipcRenderer.send('update'),onState:f=>{ipcRenderer.on('updateState',(e,s)=>f(s));ipcRenderer.send('updateHello')}});
