const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('overlay',{
 onView:f=>ipcRenderer.on('view',(e,v)=>f(v)),
 onStatus:f=>ipcRenderer.on('tradeStatus',(e,s)=>f(s)),
 act:a=>ipcRenderer.send('act',a),
 hide:()=>ipcRenderer.send('hide'),
 height:h=>ipcRenderer.send('height',h),
 keys:()=>ipcRenderer.invoke('keys'),
 setKeys:k=>ipcRenderer.invoke('setKeys',k)
});
