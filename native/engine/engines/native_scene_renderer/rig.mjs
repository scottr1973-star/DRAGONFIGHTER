// Metres, right handed. Heading zero looks down -Z, positive yaw turns left.
export const modes=['chase','cockpit','hood'];
export function createCameraRig({mode='chase',onHUD=()=>{},sweep=(_,to)=>to}={}){
 function select(next){
  if(!modes.includes(next))throw Error('Unknown camera mode');
  mode=next;onHUD({mode,showBody:mode==='chase',showHood:mode==='hood',crosshair:mode!=='chase'});
 }
 select(mode);
 return {select,get mode(){return mode},
  view(position,yaw=0,pitch=0){
   if(position.length!==3||![...position,yaw,pitch].every(Number.isFinite))throw Error('Camera pose');
   const offset=(d,h)=>[position[0]-Math.sin(yaw)*d,position[1]+h,position[2]-Math.cos(yaw)*d];
   const origin=offset(0,1.45);
   const eye=mode==='chase'?sweep(origin,offset(-6,3.4),.18):mode==='hood'?sweep(origin,offset(1.4,1.18),.08):origin;
   const tilt=Math.max(-1.48,Math.min(1.48,pitch-(mode==='chase'?.16:0)));
   const dir=[-Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt),-Math.cos(yaw)*Math.cos(tilt)];
   return {eye,target:eye.map((v,i)=>v+dir[i]),near:mode==='chase'?.09:.035,far:650,fov:mode==='chase'?58:69};
  }
 };
}
// Opt-in to avoid exposing scene mutation in retail releases.
export function installQA(target,{camera,teleport,realm,telemetry}){
 if([camera,teleport,realm,telemetry].some(fn=>typeof fn!=='function'))throw Error('Incomplete QA hooks');
 if('moonskaiQA' in target)throw Error('QA already installed');
 const qa=Object.freeze({camera,teleport,realm,telemetry});
 Object.defineProperty(target,'moonskaiQA',{value:qa,configurable:true});
 return ()=>{if(target.moonskaiQA===qa)delete target.moonskaiQA};
}
