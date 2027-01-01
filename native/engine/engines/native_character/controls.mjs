import {nativeQuaternionFromEuler} from '../native_scene/index.mjs';
import {Quaternion} from '../moonstone/transforms.mjs';

export function rigControls(g){
 const joints=[...new Set((g.skins??[]).flatMap(s=>s.joints))].filter(i=>!g.nodes[i].matrix)
  .map(index=>({index,name:g.nodes[index].name??'Joint '+index}));
 const morphs=[];
 for(const [node,n] of g.nodes.entries()){
  const mesh=g.meshes?.[n.mesh];if(!mesh)continue;
  const names=mesh.extras?.targetNames??[];
  const size=mesh.primitives[0]?.targets?.length??0;
  for(let i=0;i<size;i++)morphs.push({node,index:i,name:names[i]??'Target '+i});
 }
 return {joints,morphs};
}
// Apply local offsets after animation sampling, always relative to the source pose.
export function applyRigControls(g,nodes,controls){
 if(!controls||typeof controls!=='object'||Array.isArray(controls)||
    Object.keys(controls).some(k=>!['joints','morphs'].includes(k)))throw Error('Invalid pose');
 for(const name of ['joints','morphs'])if(name in controls&&
   (!controls[name]||typeof controls[name]!=='object'||Array.isArray(controls[name])))throw Error('Invalid '+name);
 const available=rigControls(g);
 for(const [id,v] of Object.entries(controls.joints??{})){
  if(!available.joints.some(j=>String(j.index)===id)||!Array.isArray(v)||v.length!==3||
    !v.every(x=>Number.isFinite(x)&&Math.abs(x)<=180))throw Error('Invalid joint '+id);
  const n=nodes[id],offset=new Quaternion(...nativeQuaternionFromEuler(...v.map(x=>x*Math.PI/180)));
  n.rotation=new Quaternion(...(n.rotation??[0,0,0,1])).multiply(offset).normalize().toArray();
 }
 for(const [id,v] of Object.entries(controls.morphs??{})){
  const entry=available.morphs.find(m=>m.node+'/'+m.index===id);
  if(!entry||!Number.isFinite(v)||v<0||v>1)throw Error('Invalid morph '+id);
  const n=nodes[entry.node],m=g.meshes[n.mesh];
  n.weights=[...(n.weights??m.weights??Array(m.primitives[0].targets.length).fill(0))];
  n.weights[entry.index]=v;
 }
}
export function exportRigPose(rig,controls){
 const g=structuredClone(rig.g);
 applyRigControls(g,g.nodes,controls);
 const json=new TextEncoder().encode(JSON.stringify(g)),size=Math.ceil(json.length/4)*4;
 const bin=new Uint8Array(rig.bin.buffer,rig.bin.byteOffset,rig.bin.byteLength);
 const length=Math.ceil(bin.byteLength/4)*4;
 if(28+size+length>=10000000)throw Error('Posed GLB exceeds 10 MB');
 const bytes=new Uint8Array(28+size+length),v=new DataView(bytes.buffer);
 [0x46546c67,2,bytes.length,size,0x4e4f534a].forEach((x,i)=>v.setUint32(i*4,x,true));
 bytes.fill(32,20,20+size);bytes.set(json,20);
 v.setUint32(20+size,length,true);v.setUint32(24+size,0x004e4942,true);bytes.set(bin,28+size);
 return bytes;
}
