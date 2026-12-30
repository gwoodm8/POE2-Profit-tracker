// The only Windows calls the overlay makes: which window is in front, one Ctrl+C, and whether the clipboard changed.
// It never reads game memory, moves the mouse or clicks.
if(process.platform!=='win32'){
 const stub={title:'',seq:0,copy(){}};
 module.exports={stub,foreground:()=>({handle:1,title:stub.title}),clipboardCount:()=>stub.seq,sendCopy:()=>{stub.copy();return true},focus(){}};
}else{
 const koffi=require('koffi'),user32=koffi.load('user32.dll');
 const GetForegroundWindow=user32.func('intptr_t __stdcall GetForegroundWindow()');
 const GetWindowTextW=user32.func('int __stdcall GetWindowTextW(intptr_t hwnd, _Out_ uint16_t *text, int max)');
 const GetClipboardSequenceNumber=user32.func('uint32_t __stdcall GetClipboardSequenceNumber()');
 const GetAsyncKeyState=user32.func('int16_t __stdcall GetAsyncKeyState(int key)');
 const SetForegroundWindow=user32.func('bool __stdcall SetForegroundWindow(intptr_t hwnd)');
 const SendInput=user32.func('uint32_t __stdcall SendInput(uint32_t count, void *inputs, int size)');
 const SIZE=40,UP=2;
 function press(keys){
  const b=Buffer.alloc(SIZE*keys.length);
  keys.forEach(([vk,scan,flags],i)=>{const o=i*SIZE;b.writeUInt32LE(1,o);b.writeUInt16LE(vk,o+8);b.writeUInt16LE(scan,o+10);b.writeUInt32LE(flags,o+12)});
  return SendInput(keys.length,b,SIZE)===keys.length
 }
 module.exports={
  foreground(){const handle=GetForegroundWindow(),b=Buffer.alloc(512),n=GetWindowTextW(handle,b,256);return {handle,title:b.toString('utf16le',0,n*2)}},
  clipboardCount:()=>GetClipboardSequenceNumber(),
  sendCopy(){
   // Let go of Shift or Alt first if they are part of the key bind, so the game sees a plain Ctrl+C.
   const held=[[0x10,0x2a],[0x12,0x38]].filter(([vk])=>GetAsyncKeyState(vk)<0).map(([vk,scan])=>[vk,scan,UP]);
   return press([...held,[0x11,0x1d,0],[0x43,0x2e,0],[0x43,0x2e,UP],[0x11,0x1d,UP]])
  },
  press,focus:handle=>SetForegroundWindow(handle)
 }
}
