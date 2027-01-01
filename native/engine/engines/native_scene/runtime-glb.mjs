// Static GLB 2.0 playback. Keep transport and graph insertion separate so an
// application can preload, cancel, or reuse the decoded scene in multiple races.
import {importSceneGlb} from './glb.mjs';
import {nativeCamera,validateNativeScene} from './index.mjs';
import {decodeStaticContainer,importStaticPrimitiveSet} from '../mesh_authoring/index.mjs';

const ceiling=9999999; // decodeStaticContainer's exclusive 10 MB ceiling.
function checkSize(n,max){
 if(n>max)throw RangeError('Runtime GLB exceeds byte budget');
}
async function readSource(source,max,signal){
 if(source instanceof ArrayBuffer||ArrayBuffer.isView(source)){
  checkSize(source.byteLength,max);
  return source instanceof ArrayBuffer?new Uint8Array(source):new Uint8Array(source.buffer,source.byteOffset,source.byteLength);
 }
 let stream;
 if(source instanceof Blob){
  checkSize(source.size,max);
  stream=source.stream();
 }else{
  if(!(source instanceof URL)&&!(typeof source==='string'&&source.trim()))throw TypeError('Expected GLB URL, Blob, or binary data');
  const response=await fetch(source,{signal});
  if(!response.ok||!response.body){
   await response.body?.cancel().catch(()=>{});
   throw Error('Runtime GLB fetch failed (HTTP '+response.status+')');
  }
  stream=response.body;
 }
 const reader=stream.getReader(),chunks=[];
 const cancel=()=>reader.cancel().catch(()=>{});
 signal?.addEventListener('abort',cancel,{once:true});
 let length=0;
 try{
  for(;;){
   signal?.throwIfAborted();
   const {done,value}=await reader.read();
   signal?.throwIfAborted();
   if(done)break;
   checkSize(length+=value.byteLength,max);
   chunks.push(value);
  }
 }catch(error){await cancel();throw error}
 finally{signal?.removeEventListener('abort',cancel);reader.releaseLock()}
 const bytes=new Uint8Array(length);
 let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
 return bytes;
}
const identity=()=>({position:[0,0,0],rotation:[0,0,0,1],scale:[1,1,1]});

/** Return a validated native scene. Unsupported skins and textures fail closed. */
export async function loadRuntimeGlb(source,{maxBytes=ceiling,signal}={}){
 if(!Number.isSafeInteger(maxBytes)||maxBytes<28||maxBytes>ceiling)throw RangeError('Invalid runtime GLB byte budget');
 signal?.throwIfAborted();
 const bytes=await readSource(source,maxBytes,signal);
 signal?.throwIfAborted();
 const {g,bin}=decodeStaticContainer(bytes);
 // The native mesh decoder can bake an orthogonal matrix on a lone root.
 if(g.nodes?.length===1&&g.nodes[0]?.matrix!==undefined&&g.scenes?.length===1&&
    !g.nodes[0].extensions&&!g.extensions&&!g.cameras?.length&&g.nodes[0].camera===undefined&&!g.meshes?.[0]?.extensions){
  const mesh=importStaticPrimitiveSet(g,bin);
  return validateNativeScene({format:'moonskai.native-scene.v1',name:mesh.name,camera:nativeCamera(),
   meshes:[{id:'mesh-0',mesh}],nodes:[{id:'node-0',name:mesh.name,visible:true,parentId:null,meshId:'mesh-0',transform:identity()}]});
 }
 return importSceneGlb(bytes);
}

/** One atomic insertion. Move the returned root to place the entire model. */
export function mountRuntimeGlb(graph,document,{id,parentId=null,transform={}}={}){
 if(typeof id!=='string'||!/^[\w.-]{1,64}$/.test(id))throw Error('Invalid runtime GLB instance id');
 if(parentId!==null&&!graph.node(parentId))throw Error('Missing runtime GLB parent');
 const scene=validateNativeScene(document);
 const meshes=new Map(scene.meshes.map((r,i)=>[r.id,id+'.mesh.'+i]));
 const nodes=new Map(scene.nodes.map((n,i)=>[n.id,id+'.node.'+i]));
 const ops=scene.meshes.map(r=>({type:'addMesh',resource:{...r,id:meshes.get(r.id)}}));
 ops.push({type:'addNode',node:{id,name:scene.name,parentId,visible:true,meshId:null,transform:{...identity(),...transform}}});
 for(const n of scene.nodes)ops.push({type:'addNode',node:{...n,id:nodes.get(n.id),
  parentId:n.parentId===null?id:nodes.get(n.parentId),meshId:n.meshId===null?null:meshes.get(n.meshId)}});
 graph.apply(ops);
 return {rootId:id,nodeIds:[...nodes.values()],meshIds:[...meshes.values()]};
}
