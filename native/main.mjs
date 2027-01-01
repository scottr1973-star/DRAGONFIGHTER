import {flightCamera,poseFlight} from './flight.mjs';
import {buildFoliageAtlas} from './engine/engines/native_scene_renderer/photo_forest.mjs';
import {createCinematicRenderer} from './engine/engines/native_scene_renderer/cinematic.mjs';
import {importRuntimeGlb} from './engine/engines/native_scene/vehicle.mjs';
import {nativeComposeTransform,nativeMatrixMultiply,nativeQuaternionFromEuler} from './engine/engines/native_scene/index.mjs';
import {REALMS,createWorld,terrainSupport,supportAt,walkStep,landingAt,blocked,updateForestLOD} from './world.mjs';
const $=s=>document.querySelector(s),canvas=$('canvas'),status=$('#status');
const params=new URLSearchParams(location.search);
const photographic=params.get('photo')==='1';
const asset=path=>new URL('../assets/'+path,import.meta.url);
const linear=x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4};
async function image(path,{limit=1024,dimensions=null,crop=null}={}){
 const r=await fetch(asset(path));if(!r.ok)throw Error('Asset missing: '+path);
 const bitmap=await createImageBitmap(await r.blob());
 try{
  const scale=Math.min(1,limit/Math.max(bitmap.width,bitmap.height));
  const c=document.createElement('canvas');[c.width,c.height]=dimensions??[Math.max(1,Math.round(bitmap.width*scale)),Math.max(1,Math.round(bitmap.height*scale))];
  const ctx=c.getContext('2d',{willReadFrequently:true});if(crop){const [x,y,w,h]=crop;ctx.drawImage(bitmap,x*bitmap.width,y*bitmap.height,w*bitmap.width,h*bitmap.height,0,0,c.width,c.height);}else ctx.drawImage(bitmap,0,0,c.width,c.height);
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
 const [terrain,stone,roof,bark,sky,crypt]=await Promise.all([
  material(cfg.ground,9,.075),material(cfg.masonry,3.4,.065),
  image('textures/'+cfg.roof+'.jpg'),image('fantasy/tree_oak_real.png',{crop:[280/640,435/640,55/640,95/640],dimensions:[128,256]}),
  image('textures/'+cfg.sky+'.jpg',{dimensions:[1024,512]}),material('tex_fortress_stone',3,.075)
 ]);
 const tiled=(a,tile)=>({...a,mode:'triplanar',tile});
 const barkSurface=new Uint8Array(bark.pixels.length);
 for(let i=0;i<barkSurface.length;i+=4){barkSurface.set([Math.round(.21*bark.pixels[i]+.72*bark.pixels[i+1]+.07*bark.pixels[i+2]),237,255,255],i);bark.pixels[i+3]=255;}
 const barkMaterial={...tiled(bark,.85),surface:barkSurface,relief:.045};
 const env=new Float32Array(sky.pixels.length);for(let i=0;i<env.length;i++)env[i]=i%4===3?1:linear(sky.pixels[i])*1.4;
 const textures={terrain,mound:terrain,stone,roof:tiled(roof,3),eave:tiled(roof,3),gable:tiled(roof,3),wood:cfg.structure==='pagoda'||cfg.structure==='stave'?stone:barkMaterial,timber:barkMaterial,'carved-stone':stone,column:cfg.structure==='pagoda'||cfg.structure==='stave'?barkMaterial:stone,dungeon:crypt,boulder:crypt};
 for(let variant=0;variant<2;variant++)for(let lod=0;lod<3;lod++)textures['bark-'+variant+'-'+lod]=barkMaterial;
 let photoSpecs=[];
 if(photographic){
  const [a,b,shrub]=await Promise.all([cfg.tree,cfg.second,cfg.shrub].map(n=>image('fantasy/'+n+'.png')));
  const foliage=[a,b].map(src=>({...buildFoliageAtlas(src),mode:'uv',alphaCutoff:.29}));
  photoSpecs=foliage.map(({sourceAspect,bounds})=>({sourceAspect,bounds}));
  for(let variant=0;variant<2;variant++)for(let lod=0;lod<3;lod++)textures['crown-'+variant+'-'+lod]=foliage[variant];
  textures.understory={...shrub,mode:'uv',alphaCutoff:.29};
 }
 return {textures,photoSpecs,envMap:{width:sky.width,height:sky.height,pixels:env}};
}

let state=null,renderer=null,model=null,world=null,elapsed=0,loading=false,keys=new Set(),look=[0,0],raf=0,drag=null,metrics=null;
let lodAt=-1;
const settings={quality:new URLSearchParams(location.search).has('qa')?0:2};
function resetInput(){keys.clear();drag=null}
window.addEventListener('blur',resetInput);document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInput()});
function action(code){
 if(!state||loading)return;
 if(code==='KeyE'){
  if(state.mounted){const y=supportAt(world,state.pos[0],state.pos[2],state.pos[1]+.25);if(Number.isFinite(y)&&Math.abs(y-state.pos[1])<.3&&!blocked(world,state.pos[0],y,state.pos[2])){state.mounted=false;state.airborne=false;state.pos[1]=y;state.parkYaw=state.yaw;const p=state.pos,dx=-Math.sin(state.yaw)*3.5,dz=-Math.cos(state.yaw)*3.5;for(const sign of [-1,1]){const x=p[0]+dx*sign,z=p[2]+dz*sign;if(Math.abs(supportAt(world,x,z,y+.15)-y)<.15&&!blocked(world,x,y,z,.45,1.9)){state.dragon=[x,y,z];break;}}status.textContent='On foot · explore';}else status.textContent='Land safely before dismounting';}
  else if(Math.hypot(state.pos[0]-state.dragon[0],state.pos[1]-state.dragon[1],state.pos[2]-state.dragon[2])<5){state.mounted=true;status.textContent='Mounted · Space to ascend';}
  else status.textContent='Return within five metres of your dragon';
 }
 if(code==='KeyR'){state.pos=[0,22,24];state.dragon=[...state.pos];state.mounted=true;state.airborne=true;state.yaw=0;state.bank=state.pitch=0;look=[0,0];}
 if(code==='KeyF'&&state.mounted){state.breath=1.1}
}
document.addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(!e.repeat)action(e.code);keys.add(e.code)});
document.addEventListener('keyup',e=>keys.delete(e.code));
canvas.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(!drag||!state)return;state.reveal=false;state.yaw-=(e.clientX-drag[0])*.004;look[1]=Math.max(-.65,Math.min(.65,look[1]-(e.clientY-drag[1])*.004));drag=[e.clientX,e.clientY]});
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
 loading=true;qaCamera=null;cancelAnimationFrame(raf);resetInput();status.textContent='Constructing '+REALMS[key].title+'…';
 renderer?.dispose();model?.dispose();renderer=null;model=null;world=null;state=null;metrics=null;
 try{
  const cfg=REALMS[key], [art,dragonBytes]=await Promise.all([renderedAssets(cfg),fetch(asset('models/'+cfg.dragon+'.glb')).then(r=>{if(!r.ok)throw Error('Dragon asset unavailable');return r.arrayBuffer()})]);
  world=createWorld(key,{photographic,photoSpecs:art.photoSpecs});model=await importRuntimeGlb(dragonBytes);
  renderer=createCinematicRenderer(canvas,{pixelRatio:Math.min(1.5,devicePixelRatio),preserveDrawingBuffer:true,projectedTextures:art.textures,envMap:art.envMap,foliage:['understory',...Array.from({length:6},(_,i)=>'crown-'+Math.floor(i/3)+'-'+i%3)],sun:cfg.sun,shadowSize:1024,clearColor:[.30,.43,.56],exposure:1.08});
  state={key,pos:[0,22,24],dragon:[0,22,24],yaw:0,parkYaw:0,bank:0,pitch:0,reveal:true,mounted:true,airborne:true,breath:0};lodAt=-1;
  look=[0,0];elapsed=0;$('#realm').value=key;$('#title').textContent=cfg.title;status.textContent='In flight · explore the realm';loading=false;last=performance.now();raf=requestAnimationFrame(frame);
 }catch(e){loading=false;status.textContent='Native world failed: '+e.message;console.error(e);window.__dragonError=String(e)}
}
$('#realm').addEventListener('change',e=>loadRealm(e.target.value));
$('#quality').addEventListener('change',e=>settings.quality=Number(e.target.value));
let last=0;
function step(dt){
 const s=state;
 if(keys.size||drag)s.reveal=false;
 poseFlight(s,dt,Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight')),Number(keys.has('Space'))-Number(keys.has('ShiftLeft')||keys.has('ShiftRight')));
 if(keys.has('ArrowLeft'))s.yaw+=dt*1.6;
 if(keys.has('ArrowRight'))s.yaw-=dt*1.6;
 const f=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
 const speed=s.mounted?(s.airborne?25:9):5.4;
 const dx=(-Math.sin(s.yaw)*f+Math.cos(s.yaw)*side)*speed*dt,dz=(-Math.cos(s.yaw)*f-Math.sin(s.yaw)*side)*speed*dt;
 if(s.mounted&&(s.airborne||keys.has('Space'))){
  const p=s.pos,nx=Math.max(-180,Math.min(180,p[0]+dx)),nz=Math.max(-180,Math.min(180,p[2]+dz));const up=Number(keys.has('Space'))-Number(keys.has('ShiftLeft')||keys.has('ShiftRight'));
  const ny=Math.max(-8,Math.min(95,p[1]+up*13*dt)),floor=landingAt(world,nx,nz,p[1],ny);
  if(floor!==null&&up<0){s.pos=[nx,floor,nz];s.airborne=false;status.textContent='Landed · dismount to explore'}
  else if(ny>=terrainSupport(nx,nz)&&!blocked(world,nx,ny,nz,.75,2.2)){s.pos=[nx,ny,nz];s.airborne=true}
  if(up>0)s.airborne=true;
 }else s.pos=walkStep(world,s.pos,dx,dz,dt);
 if(s.mounted)s.dragon=[...s.pos];
 s.breath=Math.max(0,s.breath-dt);
}
let qaCamera=null;
function camera(){return qaCamera??flightCamera(state,look[1],elapsed)}
function render(){
 const s=state;
 const cam=camera();
 if(elapsed>=lodAt){updateForestLOD(world,cam.eye,settings.quality);lodAt=elapsed+.65;}
 const dragonDistance=Math.hypot(...s.dragon.map((v,i)=>v-cam.eye[i]));
 const vehicles=s.mounted||dragonDistance>4.5?[{model,matrix:matrix([s.dragon[0],s.dragon[1]+1.05+(s.airborne?.16*Math.sin(elapsed*4.9-.65):0),s.dragon[2]],1.24,s.mounted?s.yaw:s.parkYaw,s.pitch,s.bank),nodeMatrices:wings(model,elapsed,s.airborne)}]:[];
 const surfacePresets={terrain:'terrain',mound:'terrain',river:'river',boulder:'basalt',understory:'foliage'};
 for(let variant=0;variant<2;variant++)for(let lod=0;lod<3;lod++)surfacePresets['crown-'+variant+'-'+lod]='foliage';
 metrics=renderer.render(world.graph,cam,{vehicles,quality:settings.quality,seconds:elapsed,wind:.17,shadows:true,cascadedShadows:settings.quality>0,shadowCenter:s.pos,shadowRadius:100,mist:world.cfg.mist,finish:{profile:'cinema'},temporal:false,realm:'alpine',clouds:[86,30,.32],airDensity:.0018,focus:0,contactBounce:.48,anamorphicFlare:0,lights:world.lights,lightColors:world.lights.map(([,y])=>y<0?[1,.58,.26,13]:[1,.69,.37,9]),surfacePresets,waterDepth:2.4});
 const nearest=world.landmarks.map(l=>({...l,d:Math.hypot(l.position[0]-s.pos[0],l.position[2]-s.pos[2])})).sort((a,b)=>a.d-b.d)[0];
 if(!s.mounted&&status.textContent.startsWith('In flight'))status.textContent='On foot · explore';
 if(s.mounted&&status.textContent!=='Land safely before dismounting')status.textContent=s.airborne?'In flight':'Landed · dismount to explore';
 $('#location').textContent=nearest.d<25?nearest.name:'Wilderness';
 $('#altitude').textContent=(s.mounted?'Mounted':'On foot')+' · '+Math.round(s.pos[1])+' m';
}
function frame(now){
 if(!state||loading)return;const dt=Math.min(.05,(now-last)/1000);last=now;elapsed+=dt;
 try{step(dt);render();raf=requestAnimationFrame(frame)}catch(e){status.textContent='Render stopped: '+e.message;console.error(e);window.__dragonError=String(e)}
}
// Diagnostic surface is read-only unless explicit QA mode; not used by the game.
window.__dragonQA={snapshot:()=>state?{realm:state.key,photographic:world.photographic,position:[...state.pos],mounted:state.mounted,airborne:state.airborne,metrics,forest:world.forest.reduce((a,t)=>(a[t.lod]++,a),[0,0,0]),camera:camera(),webglError:canvas.getContext('webgl2').getError()}:null};
if(new URLSearchParams(location.search).has('qa')){
 Object.assign(window.__dragonQA,{pause:()=>cancelAnimationFrame(raf),loadRealm,treeView:(above=false,angle=0)=>{
  // Reproducible close-up of a specific actual forest tree in each realm.
  const t=world.forest.filter(t=>Math.hypot(t.x,t.z+42)>42).sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0];
  const h=world.graph.node(t.crown).transform.scale[1];
  const x=t.x+Math.sin(angle)*h*.95,z=t.z+Math.cos(angle)*h*.95;
  qaCamera={eye:[x,above?t.y+h*1.8:Math.max(t.y+1.65,terrainSupport(x,z)+1.65),z],target:[t.x,t.y+h*.62,t.z],fov:56,near:.1,far:430};
  lodAt=-1;render();
 },clearView:()=>{qaCamera=null;lodAt=-1;render()},place:(p,mounted=true)=>{qaCamera=null;state.reveal=false;state.pos=[...p];state.dragon=mounted?[...p]:[0,0,8];state.mounted=mounted;state.airborne=mounted;lodAt=-1;render()},step:(dt,codes)=>{keys=new Set(codes);step(dt);keys.clear();render()},action,render});
}
loadRealm(new URLSearchParams(location.search).get('realm') in REALMS?new URLSearchParams(location.search).get('realm'):'european');
