import {applyRigControls} from './controls.mjs';
import {decodeCharacterGlb,readCharacterAccessor} from '../character_audit/index.mjs';
import {rigTransform} from '../moonstone/transforms.mjs';
import {nativeMatrixMultiply} from '../native_scene/index.mjs';

const identity=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function interpolate(a,b,t,rotation){
 if(!rotation)return a.map((x,i)=>x+(b[i]-x)*t);
 let dot=a.reduce((s,x,i)=>s+x*b[i],0);
 if(dot<0){dot=-dot;b=b.map(x=>-x);}
 const angle=Math.acos(Math.min(1,dot));
 const f=x=>angle<.001?x:Math.sin(x*angle)/Math.sin(angle);
 const q=a.map((x,i)=>x*f(1-t)+b[i]*f(t)),length=Math.hypot(...q);
 if(length<1e-7)throw Error('Invalid rotation');
 return q.map(x=>x/length);
}
export function characterRig(bytes,{allowEmpty=false}={}){
 const {json:g,bin}=decodeCharacterGlb(bytes);
 if(!g.nodes?.length||g.nodes.length>2048||g.buffers?.length!==1||g.buffers[0].uri)throw Error('Expected an embedded GLB scene');
 const cache=new Map();
 function data(id){
  if(!cache.has(id))cache.set(id,readCharacterAccessor(g,bin,id));
  return cache.get(id);
 }
 const row=(a,i)=>Array.from({length:a.width},(_,k)=>a.get(i,k));
 const parents=new Map();
 for(const [i,node] of g.nodes.entries())for(const child of node.children??[]){
  if(!g.nodes[child]||parents.has(child))throw Error('Invalid node hierarchy');
  parents.set(child,i);
 }
 const visible=new Set();
 function visit(i){
  if(visible.has(i)||!g.nodes[i])throw Error('Invalid scene hierarchy');
  visible.add(i);for(const child of g.nodes[i].children??[])visit(child);
 }
 for(const i of g.scenes[g.scene??0].nodes)visit(i);
 const parts=[...visible].filter(i=>g.nodes[i].mesh!==undefined);
 if(!allowEmpty&&!parts.length)throw Error('No meshes');
 const skins=(g.skins??[]).map(s=>{
  if(!s.joints.length||s.joints.length>128||s.joints.some(i=>!g.nodes[i]))throw Error('Unsupported skeleton');
  const inv=s.inverseBindMatrices===undefined?null:data(s.inverseBindMatrices);
  return s.joints.map((index,k)=>({index,inverse:inv?row(inv,k):identity()}));
 });
 const clips=(g.animations??[]).map((a,id)=>{
  let duration=0;
  const tracks=a.channels.map(ch=>{
   const {node,path}=ch.target,s=a.samplers[ch.sampler];
   if(!g.nodes[node]||!['translation','rotation','scale','weights'].includes(path)||!['STEP','LINEAR','CUBICSPLINE'].includes(s.interpolation??'LINEAR'))throw Error('Unsupported animation channel');
   const times=data(s.input),values=data(s.output);
   if(!times.count||times.width!==1||!values.count||values.count%times.count)throw Error('Invalid key count');
   for(let j=0;j<times.count;j++)if(!Number.isFinite(times.get(j))||(j&&times.get(j)<=times.get(j-1)))throw Error('Invalid key times');
   const cubic=s.interpolation==='CUBICSPLINE',stride=values.count/times.count/(cubic?3:1);
   if(!Number.isInteger(stride)||stride<1)throw Error('Invalid spline key count');
   if(path!=='weights'&&(stride!==1||values.width!==(path==='rotation'?4:3)))throw Error('Invalid track width');
   duration=Math.max(duration,times.get(times.count-1));
   const read=(k,offset=0)=>Array.from({length:stride},(_,j)=>row(values,(cubic?3*k+1+offset:k)*stride+j)).flat();
   return (nodes,t)=>{
    let low=0,high=times.count-1;
    while(low+1<high){const mid=(low+high)>>1;if(times.get(mid)<=t)low=mid;else high=mid;}
    const first=t<=times.get(0),last=t>=times.get(high);
    if(cubic&&!first&&!last){
     // glTF stores incoming tangent, value and outgoing tangent per key in units per second.
     const dt=times.get(high)-times.get(low),u=(t-times.get(low))/dt,v=1-u;
     const a=read(low),b=read(high),out=read(low,1),incoming=read(high,-1);
     const sample=a.map((x,i)=>x*v*v*(1+2*u)+b[i]*u*u*(1+2*v)+dt*u*v*(v*out[i]-u*incoming[i]));
     if(path==='rotation'){
      const length=Math.hypot(...sample);
      if(length<1e-8)throw Error('Degenerate quaternion spline');
      nodes[node][path]=sample.map(x=>x/length);
     }else nodes[node][path]=sample;
     return;
    }
    nodes[node][path]=first?read(0):last?read(high):s.interpolation==='STEP'?read(low):
     interpolate(read(low),read(high),(t-times.get(low))/(times.get(high)-times.get(low)),path==='rotation');
   };
  });
  return {name:a.name||'Clip '+(id+1),duration,tracks};
 });
 function pose(clip=-1,time=0,controls=null,bones=null){
  if(!Number.isFinite(time)||time<0||!Number.isInteger(clip)||clip< -1||clip>=clips.length)throw RangeError('Invalid playback position');
  const nodes=g.nodes.map(n=>({...n}));
  if(clip>=0)for(const track of clips[clip].tracks)track(nodes,Math.min(time,clips[clip].duration));
  if(controls)applyRigControls(g,nodes,controls);
  const done=new Map(),pending=new Set();
  function world(i){
   if(done.has(i))return done.get(i);
   if(pending.has(i))throw Error('Circular hierarchy');
   pending.add(i);
   const n=nodes[i],m=n.matrix??rigTransform({position:n.translation??[0,0,0],rotation:n.rotation??[0,0,0,1],scale:n.scale??[1,1,1]});
   const result=parents.has(i)?nativeMatrixMultiply(world(parents.get(i)),m):m;
   pending.delete(i);done.set(i,result);return result;
  }
  if(bones){
   const ids=new Set(skins.flatMap(s=>s.map(j=>j.index)));
   for(const i of ids)if(ids.has(parents.get(i)))bones.push([world(parents.get(i)).slice(12,15),world(i).slice(12,15)]);
  }
  const palettes=skins.map(s=>new Float32Array(s.flatMap(j=>nativeMatrixMultiply(world(j.index),j.inverse))));
  return parts.map(index=>{
   const n=nodes[index];
   return {matrix:world(index),palette:palettes[n.skin],weights:n.weights??g.meshes[n.mesh].weights??[]};
  });
 }
 return {g,bin,data,clips,parts,pose,skins};
}
