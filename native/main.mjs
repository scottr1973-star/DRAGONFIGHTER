import {createCinematicRenderer} from './engine/engines/native_scene_renderer/cinematic.mjs';
import {importRuntimeGlb} from './engine/engines/native_scene/vehicle.mjs';
import {nativeComposeTransform,nativeMatrixMultiply,nativeQuaternionFromEuler} from './engine/engines/native_scene/index.mjs';
import {REALMS,createWorld,terrainSupport,supportAt,walkStep,landingAt,blocked} from './world.mjs';
const $=s=>document.querySelector(s),canvas=$('canvas'),status=$('#status');
const asset=path=>new URL('../assets/'+path,import.meta.url);
const linear=x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4};
async function image(path,{limit=1024,dimensions=null}={}){
 const r=await fetch(asset(path));if(!r.ok)throw Error('Asset missing: '+path);
 const bitmap=await createImageBitmap(await r.blob());
 try{
  const scale=Math.min(1,limit/Math.max(bitmap.width,bitmap.height));
  const c=document.createElement('canvas');[c.width,c.height]=dimensions??[Math.max(1,Math.round(bitmap.width*scale)),Math.max(1,Math.round(bitmap.height*scale))];
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,c.width,c.height);
  return {width:c.width,height:c.height,pixels:new Uint8Array(ctx.getImageData(0,0,c.width,c.height).data)};
 }finally{bitmap.close()}
}
async function material(name,tile,relief=.12){
 const a=await image('textures/'+name+'_albedo.jpg');
 const [orm,normal]=await Promise.all(['orm','normal'].map(k=>image('textures/'+name+'_'+k+'.jpg',{dimensions:[a.width,a.height]})));
 const packed=new Uint8Array(a.pixels.length);
 const surface=new Uint8Array(a.pixels.length);
 for(let i=0;i<surface.length;i+=4){
  // The engine's height-derived relief channel is deliberately distinct from glTF normal maps.
  surface[i]=Math.round(.2126*a.pixels[i]+.7152*a.pixels[i+1]+.0722*a.pixels[i+2]);surface[i+1]=orm.pixels[i+1];surface[i+2]=orm.pixels[i];surface[i+3]=255;packed.set([normal.pixels[i],normal.pixels[i+1],orm.pixels[i+2],orm.pixels[i]],i);
 }
 return {...a,mode:'triplanar',tile,relief,surface,pbr:packed};
}
async function renderedAssets(cfg){
 const [terrain,stone,roof,foliage,foliage2,understory,sky,crypt]=await Promise.all([
  material(cfg.ground,9,.13),material(cfg.masonry,3.4,.09),
  image('textures/'+cfg.roof+'.jpg'),image('fantasy/'+cfg.tree+'.png'),image('fantasy/'+cfg.second+'.png'),image('fantasy/'+cfg.shrub+'.png'),image('textures/'+cfg.sky+'.jpg',{dimensions:[1024,512]}),material('tex_fortress_stone',3,.13)
 ]);
 const cut=a=>({...a,mode:'uv',alphaCutoff:.38});
 const env=new Float32Array(sky.pixels.length);for(let i=0;i<env.length;i++)env[i]=i%4===3?1:linear(sky.pixels[i])*1.4;
 return {textures:{terrain,stone,roof:{...roof,mode:'triplanar',tile:3},eave:{...roof,mode:'triplanar',tile:3},wood:{...stone,mode:'triplanar',tile:2.4},dungeon:crypt,foliage:cut(foliage),foliage2:cut(foliage2),understory:cut(understory)},envMap:{width:sky.width,height:sky.height,pixels:env}};
}
let state=null,renderer=null,model=null,world=null,elapsed=0,loading=false,keys=new Set(),look=[0,0],raf=0,drag=null,metrics=null;
const settings={quality:new URLSearchParams(location.search).has('qa')?0:2};
function resetInput(){keys.clear();drag=null}
window.addEventListener('blur',resetInput);document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInput()});
function action(code){
 if(!state||loading)return;
 if(code==='KeyE'){
  if(state.mounted){const y=supportAt(world,state.pos[0],state.pos[2],state.pos[1]+.25);if(Number.isFinite(y)&&Math.abs(y-state.pos[1])<.3&&!blocked(world,state.pos[0],y,state.pos[2])){state.mounted=false;state.pos[1]=y;status.textContent='On foot · explore';}else status.textContent='Land safely before dismounting';}
  else if(Math.hypot(state.pos[0]-state.dragon[0],state.pos[1]-state.dragon[1],state.pos[2]-state.dragon[2])<5){state.mounted=true;status.textContent='Mounted · Space to ascend';}
  else status.textContent='Return within five metres of your dragon';
 }
 if(code==='KeyR'){state.pos=[0,terrainSupport(0,8),8];state.dragon=[...state.pos];state.mounted=true;}
 if(code==='KeyF'&&state.mounted){state.breath=1.1}
}
document.addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(!e.repeat)action(e.code);keys.add(e.code)});
document.addEventListener('keyup',e=>keys.delete(e.code));
canvas.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(!drag||!state)return;state.yaw-=(e.clientX-drag[0])*.004;look[1]=Math.max(-.65,Math.min(.65,look[1]-(e.clientY-drag[1])*.004));drag=[e.clientX,e.clientY]});
for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,()=>drag=null);
for(const b of document.querySelectorAll('[data-key]')){
 const key=b.dataset.key;b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(key);action(key)});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,()=>keys.delete(key));
}
const matrix=(p,scale,yaw=0,pitch=0,roll=0)=>nativeComposeTransform({position:p,scale:[scale,scale,scale],rotation:nativeQuaternionFromEuler(pitch,yaw,roll)});
function wings(model,time,fly){
 const matrices=new Map();
 for(const i of model.order){
  const n=model.nodes[i];let p=0,q=0,r=0;
  if(/wing.?l/i.test(n.name))r=Math.sin(time*4.9)*.48*(fly?1:.12);
  if(/wing.?r/i.test(n.name))r=-Math.sin(time*4.9)*.48*(fly?1:.12);
  if(/tail/i.test(n.name))q=Math.sin(time*2.7-i*.4)*.14;
  if(/lowerjaw/i.test(n.name))p=state.breath>0?.32:0;
  if(p||q||r)matrices.set(i,nativeMatrixMultiply(n.matrix,matrix([0,0,0],1,q,p,r)));
 }return matrices;
}
async function loadRealm(key){
 if(loading)return;
 loading=true;cancelAnimationFrame(raf);resetInput();status.textContent='Constructing '+REALMS[key].title+'…';
 renderer?.dispose();model?.dispose();renderer=null;model=null;world=null;state=null;metrics=null;
 try{
  const cfg=REALMS[key], [art,dragonBytes]=await Promise.all([renderedAssets(cfg),fetch(asset('models/'+cfg.dragon+'.glb')).then(r=>{if(!r.ok)throw Error('Dragon asset unavailable');return r.arrayBuffer()})]);
  world=createWorld(key);model=await importRuntimeGlb(dragonBytes);
  renderer=createCinematicRenderer(canvas,{pixelRatio:Math.min(1.5,devicePixelRatio),preserveDrawingBuffer:true,projectedTextures:art.textures,envMap:art.envMap,foliage:['foliage','foliage2','understory'],sun:cfg.sun,shadowSize:1024,clearColor:[.34,.46,.55],exposure:1.0});
  let y=supportAt(world,0,8);state={key,pos:[0,y,8],dragon:[0,y,8],yaw:0,mounted:true,airborne:false,breath:0};
  look=[0,0];elapsed=0;$('#realm').value=key;$('#title').textContent=cfg.title;status.textContent='Mounted · explore the realm';loading=false;last=performance.now();raf=requestAnimationFrame(frame);
 }catch(e){loading=false;status.textContent='Native world failed: '+e.message;console.error(e);window.__dragonError=String(e)}
}
$('#realm').addEventListener('change',e=>loadRealm(e.target.value));
$('#quality').addEventListener('change',e=>settings.quality=Number(e.target.value));
let last=0;
function step(dt){
 const s=state;
 if(keys.has('ArrowLeft'))s.yaw+=dt*1.6;
 if(keys.has('ArrowRight'))s.yaw-=dt*1.6;
 const f=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
 const speed=s.mounted?(s.airborne?25:9):5.4;
 const dx=(-Math.sin(s.yaw)*f+Math.cos(s.yaw)*side)*speed*dt,dz=(-Math.cos(s.yaw)*f-Math.sin(s.yaw)*side)*speed*dt;
 if(s.mounted&&(s.airborne||keys.has('Space'))){
  const p=s.pos,nx=Math.max(-180,Math.min(180,p[0]+dx)),nz=Math.max(-180,Math.min(180,p[2]+dz));const up=Number(keys.has('Space'))-Number(keys.has('ShiftLeft')||keys.has('ShiftRight'));
  const ny=Math.max(-8,Math.min(95,p[1]+up*13*dt)),floor=landingAt(world,nx,nz,p[1],ny);
  if(floor!==null&&up<0){s.pos=[nx,floor,nz];s.airborne=false}
  else if(ny>=terrainSupport(nx,nz)&&!blocked(world,nx,ny,nz,.75,2.2)){s.pos=[nx,ny,nz];s.airborne=true}
  if(up>0)s.airborne=true;
 }else s.pos=walkStep(world,s.pos,dx,dz,dt);
 if(s.mounted)s.dragon=[...s.pos];
 s.breath=Math.max(0,s.breath-dt);
}
function camera(){
 const s=state,[x,y,z]=s.pos,dir=[-Math.sin(s.yaw),-Math.cos(s.yaw)];
 if(!s.mounted)return {eye:[x,y+1.65,z],target:[x+dir[0]*10,y+1.65+look[1]*10,z+dir[1]*10],fov:68,near:.08,far:430};
 return {eye:[x-dir[0]*9,y+5.1+look[1]*5,z-dir[1]*9],target:[x+dir[0]*8,y+1.7+look[1]*7,z+dir[1]*8],fov:63,near:.15,far:480};
}
function render(){
 const s=state;
 const vehicles=[{model,matrix:matrix([s.dragon[0],s.dragon[1]+1.05,s.dragon[2]],1.6,s.yaw),nodeMatrices:wings(model,elapsed,s.airborne)}];
 metrics=renderer.render(world.graph,camera(),{vehicles,quality:settings.quality,seconds:elapsed,wind:.32,shadows:true,cascadedShadows:settings.quality>0,shadowCenter:s.pos,shadowRadius:100,mist:world.cfg.mist,finish:{profile:'cinema'},temporal:false,realm:'alpine',clouds:[42,24,.45],airDensity:.07,focus:0,contactBounce:.55,anamorphicFlare:0,lights:world.lights,surfacePresets:{terrain:'terrain',river:'river'},waterDepth:2.4});
 const nearest=world.landmarks.map(l=>({...l,d:Math.hypot(l.position[0]-s.pos[0],l.position[2]-s.pos[2])})).sort((a,b)=>a.d-b.d)[0];
 $('#location').textContent=nearest.d<25?nearest.name:'Wilderness';
 $('#altitude').textContent=(s.mounted?'Mounted':'On foot')+' · '+Math.round(s.pos[1])+' m';
}
function frame(now){
 if(!state||loading)return;const dt=Math.min(.05,(now-last)/1000);last=now;elapsed+=dt;
 try{step(dt);render();raf=requestAnimationFrame(frame)}catch(e){status.textContent='Render stopped: '+e.message;console.error(e);window.__dragonError=String(e)}
}
// Diagnostic surface is read-only unless explicit QA mode; not used by the game.
window.__dragonQA={snapshot:()=>state?{realm:state.key,position:[...state.pos],mounted:state.mounted,airborne:state.airborne,metrics,webglError:canvas.getContext('webgl2').getError()}:null};
if(new URLSearchParams(location.search).has('qa')){
 Object.assign(window.__dragonQA,{pause:()=>cancelAnimationFrame(raf),loadRealm,place:(p,mounted=true)=>{state.pos=[...p];state.dragon=[...p];state.mounted=mounted;state.airborne=mounted;render()},step:(dt,codes)=>{keys=new Set(codes);step(dt);keys.clear();render()},action,render});
}
loadRealm(new URLSearchParams(location.search).get('realm') in REALMS?new URLSearchParams(location.search).get('realm'):'european');
