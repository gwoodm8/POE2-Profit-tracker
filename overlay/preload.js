const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('overlay',{
 onView:f=>ipcRenderer.on('view',(e,v)=>f(v)),
 act:a=>ipcRenderer.send('act',a),
 hide:()=>ipcRenderer.send('hide'),
 height:h=>ipcRenderer.send('height',h),
 keys:()=>ipcRenderer.invoke('keys'),
 setKeys:k=>ipcRenderer.invoke('setKeys',k)
});
