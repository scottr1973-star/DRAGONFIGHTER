import {validateNativeScene,nativeCamera} from './index.mjs';
import {decodeStaticContainer,importStaticPrimitiveSet,exportMeshGlb} from '../mesh_authoring/index.mjs';

const limit=10000000;
const label=(s,fallback)=>typeof s==='string'&&s.length?s.slice(0,100):fallback;
function requireValue(v,message){if(!v)throw Error('Static scene GLB: '+message)}
export function importSceneGlb(bytes){
 const {g,bin}=decodeStaticContainer(bytes);
 requireValue(g.scenes?.length===1&&(g.scene??0)===0&&g.nodes?.length<=20000&&g.meshes?.length<=1024,'expected one bounded scene');
 requireValue(!g.animations?.length&&!g.skins?.length&&!g.extensions&&!g.images?.length&&!g.textures?.length&&!g.cameras?.length,
  'use the original editor for animation, textures, extensions or cameras');
 const nodes=[],meshes=[],visited=new Set(),resources=new Map();
 let totalFaces=0;
 function visit(i,parentId,depth){
  requireValue(Number.isInteger(i)&&g.nodes[i]&&!visited.has(i)&&depth<128,'invalid hierarchy');
  const n=g.nodes[i],id='node-'+i;visited.add(i);
  requireValue(!n.matrix&&!n.extensions&&n.camera===undefined&&n.skin===undefined&&!n.weights,'expected static TRS nodes');
  let meshId=null;
  if(n.mesh!==undefined){
   const src=g.meshes[n.mesh];requireValue(Number.isInteger(n.mesh)&&src&&!src.extensions,'invalid mesh');
   if(!resources.has(n.mesh)){
    const materials=[],ids=new Map();
    const primitives=src.primitives.map(p=>{
     if(p.material===undefined)return p;
     requireValue(Number.isInteger(p.material)&&g.materials?.[p.material],'invalid material');
     if(!ids.has(p.material))ids.set(p.material,materials.push(g.materials[p.material])-1);
     return {...p,material:ids.get(p.material)};
    });
    const mesh=importStaticPrimitiveSet({...g,scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
     meshes:[{...src,primitives}],materials},bin);
    totalFaces+=mesh.faces.length;requireValue(totalFaces<200000,'triangle budget');
    resources.set(n.mesh,'mesh-'+n.mesh);meshes.push({id:resources.get(n.mesh),mesh});
   }
   meshId=resources.get(n.mesh);
  }
  nodes.push({id,parentId,name:label(n.name,id),visible:true,meshId,transform:{
   position:n.translation??[0,0,0],rotation:n.rotation??[0,0,0,1],scale:n.scale??[1,1,1]}});
  for(const k of n.children??[])visit(k,id,depth+1);
 }
 for(const i of g.scenes[0].nodes)visit(i,null,0);
 requireValue(visited.size===g.nodes.length&&meshes.length,'missing or unreachable nodes');
 return validateNativeScene({format:'moonskai.native-scene.v1',name:label(g.scenes[0].name,'Imported GLB'),
  nodes,meshes,camera:nativeCamera()});
}
export function exportSceneGlb(input){
 const scene=validateNativeScene(input),parts=[];
 const g={asset:{version:'2.0',generator:'Moonskai Moonstone'},scene:0,scenes:[{name:scene.name,nodes:[]}],
  nodes:[],meshes:[],accessors:[],bufferViews:[],materials:[],buffers:[{byteLength:0}]};
 const indices=new Map(scene.nodes.map((n,i)=>[n.id,i])),meshIndices=new Map();
 let bytes=0;
 for(const n of scene.nodes){
  requireValue(n.visible,'hidden nodes cannot be retained in standard GLB');
  const node={name:n.name,translation:n.transform.position,rotation:n.transform.rotation,scale:n.transform.scale};
  if(n.meshId!==null){
   if(!meshIndices.has(n.meshId))meshIndices.set(n.meshId,meshIndices.size);
   node.mesh=meshIndices.get(n.meshId);
  }
  g.nodes.push(node);
 }
 requireValue(meshIndices.size,'no geometry');
 scene.nodes.forEach((n,i)=>{
  if(n.parentId===null)g.scenes[0].nodes.push(i);
  else (g.nodes[indices.get(n.parentId)].children??=[]).push(i);
 });
 const sources=new Map(scene.meshes.map(r=>[r.id,r.mesh]));
 for(const key of meshIndices.keys()){
  const mesh=sources.get(key);
  requireValue(!mesh.surface,'textured meshes need native save or individual mesh GLB export');
  const {g:part,bin}=decodeStaticContainer(exportMeshGlb(mesh));
  const view=g.bufferViews.length,acc=g.accessors.length,mat=g.materials.length;
  for(const v of part.bufferViews)g.bufferViews.push({...v,byteOffset:(v.byteOffset??0)+bytes});
  for(const a of part.accessors)g.accessors.push({...a,bufferView:a.bufferView+view});
  for(const p of part.meshes[0].primitives){
   for(const k in p.attributes)p.attributes[k]+=acc;
   p.material+=mat;
  }
  g.materials.push(...part.materials);g.meshes.push(part.meshes[0]);
  parts.push(new Uint8Array(bin.buffer,bin.byteOffset,bin.byteLength));bytes+=bin.byteLength;
  requireValue(bytes<limit,'file exceeds 10 MB');
 }
 g.buffers[0].byteLength=bytes;
 const json=new TextEncoder().encode(JSON.stringify(g)),size=Math.ceil(json.length/4)*4,total=28+size+bytes;
 requireValue(total<limit,'file exceeds 10 MB');
 const out=new Uint8Array(total),dv=new DataView(out.buffer);
 for(const [i,v] of [0x46546c67,2,total,size,0x4e4f534a].entries())dv.setUint32(4*i,v,true);
 out.fill(32,20,20+size);out.set(json,20);dv.setUint32(20+size,bytes,true);dv.setUint32(24+size,0x004e4942,true);
 let offset=28+size;for(const part of parts){out.set(part,offset);offset+=part.length}
 return out;
}
export function unpackSceneV2(doc){
 requireValue(doc?.format==='moonskai.scene.v2'&&doc.encoding==='glb-base64'&&typeof doc.glb==='string'&&doc.glb.length<limit,'invalid v2 scene');
 return importSceneGlb(Uint8Array.from(atob(doc.glb),c=>c.charCodeAt(0)));
}
