// Moonskai Game Engine Suite 0.1 | input
// Source-derived portable extraction; independent browser qualification pending.
export function createInputEngine({window:win=globalThis.window,document:doc=globalThis.document,enabled=()=>true,keys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyQ','KeyE'],onPress=()=>{}}={}){
 const accepted=new Set(keys),heldKeys=new Set(),pointers=new Map(),listeners=[];let disposed=false;
 const on=(t,n,f,o)=>{t.addEventListener(n,f,o);listeners.push(()=>t.removeEventListener(n,f,o));};
 const clear=()=>{heldKeys.clear();pointers.clear();};const release=e=>pointers.delete(e.pointerId);
 on(win,'keydown',e=>{if(!accepted.has(e.code)||!enabled()||e.ctrlKey||e.altKey||e.metaKey||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName||'')||e.target?.isContentEditable)return;e.preventDefault();if(e.repeat&&!heldKeys.has(e.code))return;heldKeys.add(e.code);if(!e.repeat)onPress(e.code,e);},true);
 on(win,'keyup',e=>heldKeys.delete(e.code),true);on(win,'blur',clear);on(win,'pagehide',clear);on(doc,'visibilitychange',()=>{if(doc.hidden)clear();});
 on(win,'pointerup',release,true);on(win,'pointercancel',release,true);on(win,'pointermove',e=>{if(e.pointerType==='mouse'&&e.buttons===0)release(e);},true);
 function bind(button,code){if(disposed)throw new Error('Input disposed');on(button,'pointerdown',e=>{if(!enabled()||e.button!==0)return;e.preventDefault();try{button.setPointerCapture(e.pointerId);pointers.set(e.pointerId,code);}catch{release(e);}});for(const n of ['pointerup','pointercancel','lostpointercapture'])on(button,n,release);}
 return {held:code=>enabled()&&(heldKeys.has(code)||[...pointers.values()].includes(code)),bind,clear,dispose(){disposed=true;clear();listeners.splice(0).forEach(f=>f());}};
}
