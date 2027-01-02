// Dragon Fighter runtime subset of Moonstone character_audit, native_character and exchange.
import * as M from './index.mjs';
import {materialChannels,primitiveIndices} from './materials.mjs';
/** Moonskai GLB character qualification.
 * Scope: glTF 2.0 binary, plain triangle primitives, dense and sparse embedded accessors.
 * Reports defects; does not silently rewrite source assets.
 */
const COMPONENTS={5120:[1,'getInt8'],5121:[1,'getUint8'],5122:[2,'getInt16'],5123:[2,'getUint16'],5125:[4,'getUint32'],5126:[4,'getFloat32']};
const WIDTH={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
function unpack(input){
  const data=input instanceof Uint8Array?input:new Uint8Array(input);
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  if(data.length<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==data.length)throw new Error('Invalid GLB 2.0');
  let json=null,bin=null,offset=12;
  while(offset+8<=data.length){
    const len=view.getUint32(offset,true),type=view.getUint32(offset+4,true);offset+=8;
    if(offset+len>data.length)throw new Error('Invalid chunk bounds');
    if(type===0x4e4f534a)json=JSON.parse(new TextDecoder().decode(data.subarray(offset,offset+len)).trim());
    if(type===0x004e4942)bin=new DataView(data.buffer,data.byteOffset+offset,len);
    offset+=len;
  }
  if(offset!==data.length||!json||!bin)throw new Error('Missing GLB JSON/BIN');
  return {json,bin};
}
function accessor(g,bin,id){
  const a=g.accessors?.[id];
  if(!a||!COMPONENTS[a.componentType]||!WIDTH[a.type])throw new Error('Unsupported accessor '+id);
  const [size,method]=COMPONENTS[a.componentType],w=WIDTH[a.type];
  const integer=x=>Number.isSafeInteger(x)&&x>=0;
  if(!integer(a.count)||a.count>5e6)throw new Error('Invalid accessor count '+id);
  function span(vid,offset,count,width,bytes,allowStride){
    const v=g.bufferViews?.[vid];
    if(!v||v.buffer!==0||!integer(v.byteOffset??0)||!integer(v.byteLength)||!integer(offset))throw new Error('Invalid bufferView '+vid);
    const start=(v.byteOffset??0)+offset,end=(v.byteOffset??0)+v.byteLength,stride=allowStride?(v.byteStride??width*bytes):width*bytes;
    if(!integer(stride)||stride<width*bytes||stride%bytes||start%bytes||end>bin.byteLength||start>end||
        (count&&start+(count-1)*stride+width*bytes>end))throw new Error('Accessor out of bounds '+id);
    if(!allowStride&&v.byteStride!==undefined)throw new Error('Sparse bufferView must be tightly packed');
    return {start,stride};
  }
  const base=a.bufferView===undefined?null:span(a.bufferView,a.byteOffset??0,a.count,w,size,true);
  if(!base&&!a.sparse)throw new Error('Missing accessor data '+id);
  if(!base&&(a.byteOffset??0)!==0)throw new Error('Offset without base accessor');
  let sparse=null,values=null;
  if(a.sparse){
    const s=a.sparse,ct=s.indices?.componentType;
    if(!integer(s.count)||s.count<1||s.count>a.count||![5121,5123,5125].includes(ct))throw new Error('Invalid sparse accessor '+id);
    const [is,im]=COMPONENTS[ct],ix=span(s.indices.bufferView,s.indices.byteOffset??0,s.count,1,is,false);
    values=span(s.values?.bufferView,s.values?.byteOffset??0,s.count,w,size,false);sparse=new Map();
    let prev=-1;
    for(let n=0;n<s.count;n++){
      const i=bin[im](ix.start+n*ix.stride,true);
      if(i<=prev||i>=a.count)throw new Error('Sparse indices must be strictly increasing and in range');
      prev=i;sparse.set(i,n);
    }
  }
  function get(i,k=0){
    if(!integer(i)||!integer(k)||i>=a.count||k>=w)throw new Error('Invalid accessor index');
    const n=sparse?.get(i);
    let val=n!==undefined?bin[method](values.start+n*values.stride+k*size,true):base?bin[method](base.start+i*base.stride+k*size,true):0;
    if(a.normalized&&a.componentType!==5126){
      const signed=a.componentType===5120||a.componentType===5122;
      const max=2**(size*8-(signed?1:0))-1;
      val=Math.max(signed?-1:0,val/max);
    }
    return val;
  }
  return {count:a.count,width:w,get};
}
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
function characterRig(bytes,{allowEmpty=false}={}){
 const {json:g,bin}=unpack(bytes);
 if(!g.nodes?.length||g.nodes.length>2048||g.buffers?.length!==1||g.buffers[0].uri)throw Error('Expected an embedded GLB scene');
 const cache=new Map();
 function data(id){
  if(!cache.has(id))cache.set(id,accessor(g,bin,id));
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
 return {g,bin,data,clips,parts,skins};
}
const slots={POSITION:'position',NORMAL:'normal',COLOR_0:'color',TEXCOORD_0:'uv',TEXCOORD_1:'uv1',TANGENT:'tangent',JOINTS_0:'joints',WEIGHTS_0:'weights'};
const display=rgb=>rgb.map(v=>v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055);

function apply(o,n){
 if(n.matrix){const m=new M.Matrix4();m.elements=n.matrix;m.decompose(o.position,o.quaternion,o.scale)}
 if(n.translation)o.position.fromArray(n.translation);
 if(n.rotation)o.quaternion.set(...n.rotation);
 if(n.scale)o.scale.fromArray(n.scale);
 if(n.weights)for(const mesh of o.primitives??[])if(mesh.morphTargetInfluences)mesh.morphTargetInfluences.splice(0,n.weights.length,...n.weights);
}
export class GLTFLoader {
 constructor(decode=blob=>createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none'})){this.decode=decode}
 async loadAsync(url){
  const response=await fetch(url);if(!response.ok)throw Error('Model unavailable '+response.status);
  return this.parseAsync(await response.arrayBuffer());
 }
 load(url,ok,progress,fail){this.loadAsync(url).then(ok,fail)}
 parse(bytes,path,ok,fail){this.parseAsync(bytes).then(ok,fail)}
 async parseAsync(bytes){
  const rig=characterRig(bytes,{allowEmpty:true}),{g,bin,data,skins}=rig;
  if(g.extensionsRequired?.some(x=>['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'].includes(x)))throw Error('Compressed geometry or texture requires preprocessing');
  const images=[];
  for(const im of g.images??[]){
   const v=g.bufferViews[im.bufferView];
   if(im.uri||!v||v.buffer!==0)throw Error('Embedded images only');
   const blob=new Blob([new Uint8Array(bin.buffer,bin.byteOffset+(v.byteOffset??0),v.byteLength)],{type:im.mimeType});
   images.push(await this.decode(blob));
  }
  const textures=(g.textures??[]).map(t=>{
   const source=t.extensions?.EXT_texture_webp?.source??t.source;
   if(!images[source])throw Error('Missing embedded texture source');
   return {image:images[source],sampler:g.samplers?.[t.sampler]??{}};
  });
  const scene=new M.Group(),bones=new Set(skins.flatMap(s=>s.map(j=>j.index)));
  const nodes=g.nodes.map((n,i)=>{
   const o=new M.Group();o.isBone=bones.has(i);o.name=n.name??'';o.userData=n.extras??{};o.primitives=[];apply(o,n);return o;
  });
  // A project opens by detaching its editable roots. Retain their binary source
  // for a subsequent save without nesting a new scene around every primitive.
  nodes.forEach((o,index)=>{o.origin={scene,index}});
  Object.assign(scene,{nodes,rig,rest:nodes.map((o,i)=>({...o.transform(),translation:o.position.toArray(),weights:g.nodes[i].weights??g.meshes?.[g.nodes[i].mesh]?.weights}))});
  function attr(id){
   const a=data(id),out=new Float32Array(a.count*a.width);
   for(let j=0;j<a.count;j++)for(let k=0;k<a.width;k++)out[j*a.width+k]=a.get(j,k);
   return new M.BufferAttribute(out,a.width);
  }
  for(const [i,n] of g.nodes.entries()){
   const o=nodes[i];
   for(const c of n.children??[])o.add(nodes[c]);
   const light=g.extensions?.KHR_lights_punctual?.lights[n.extensions?.KHR_lights_punctual?.light];
   if(light){const l=new M.PointLight(0xffffff,light.intensity,light.range);l.color.setRGB(...display(light.color??[1,1,1]));o.add(l)}
   if(n.mesh===undefined)continue;
   const source=g.meshes[n.mesh];
   for(const p of source.primitives){
    if(p.extensions?.KHR_draco_mesh_compression)throw Error('Decode Draco geometry before import');
    const geo=new M.BufferGeometry();
    for(const [key,name] of Object.entries(slots))if(key in p.attributes)geo.setAttribute(name,attr(p.attributes[key]));
    geo.setIndex(primitiveIndices(p.mode,p.indices===undefined?geo.vertices.map((_,k)=>k):attr(p.indices).array));
    if(geo.index.count%3||geo.index.array.some(k=>k>=geo.vertices.length))throw Error('Invalid triangle');
    const desc=g.materials?.[p.material]??{},pbr=desc.pbrMetallicRoughness??{},rgba=pbr.baseColorFactor??[1,1,1,1];
    const channels=materialChannels(desc,textures,p.attributes),map=channels.maps[0]?.tex;
    const Mat=desc.extensions?.KHR_materials_unlit?M.MeshBasicMaterial:M.MeshPhysicalMaterial;
    const mat=new Mat({...channels,map,clearcoat:desc.extensions?.KHR_materials_clearcoat?.clearcoatFactor??0,emissiveIntensity:desc.extensions?.KHR_materials_emissive_strength?.emissiveStrength??1,roughness:pbr.roughnessFactor??1,metalness:pbr.metallicFactor??1,opacity:!desc.alphaMode||desc.alphaMode==='OPAQUE'?1:rgba[3],transparent:desc.alphaMode==='BLEND'||channels.transmission>0,depthWrite:desc.alphaMode!=='BLEND'&&!channels.transmission,alphaTest:desc.alphaMode==='MASK'?desc.alphaCutoff??.5:0});
    mat.name=desc.name??'';
    mat.normalScale=new M.Vector2(channels.normalScale,channels.normalScale);
    mat.roughnessMap=mat.metalnessMap=channels.maps[1]?.tex;
    mat.normalMap=channels.maps[2]?.tex;
    mat.aoMap=channels.maps[3]?.tex;
    mat.emissiveMap=channels.maps[4]?.tex;
    mat.color.setRGB(...display(rgba));mat.emissive.setRGB(...display(desc.emissiveFactor??[0,0,0]));
    const mesh=new M.Mesh(geo,mat);mesh.name=o.name;mesh.castShadow=mesh.receiveShadow=true;
    if(n.skin!==undefined){
     mesh.isSkinnedMesh=true;mesh.skin=skins[n.skin].map(j=>({node:nodes[j.index],inverse:j.inverse}));
     if(geo.attributes.joints.array.some(x=>x>=mesh.skin.length))throw Error('Joint outside skeleton');
    }
    if(p.targets){
     geo.targets=p.targets.map(t=>Object.fromEntries(['POSITION','NORMAL'].filter(k=>k in t).map(k=>[slots[k],attr(t[k]).array])));
     mesh.morphTargetInfluences=(n.weights??source.weights??p.targets.map(()=>0)).slice();
     mesh.morphTargetDictionary=Object.fromEntries(p.targets.map((_,k)=>[source.extras?.targetNames?.[k]??String(k),k]));
    }
    o.add(mesh);o.primitives.push(mesh);
   }
  }
  for(const i of g.scenes[g.scene??0].nodes)scene.add(nodes[i]);
  return {scene,animations:rig.clips};
 }
}

// Each NPC needs its own pose, joint references and held equipment.
export function cloneRig(source) {
 const copy=source.clone(true), lookup=new Map();
 function pair(a,b){
  lookup.set(a,b);
  a.children.forEach((child,i)=>pair(child,b.children[i]));
 }
 pair(source,copy);
 copy.nodes=source.nodes.map(node=>lookup.get(node));
 copy.rest=source.rest;
 for(const [a,b] of lookup){
  if(a.isBone)b.isBone=true;
  if(a.primitives)b.primitives=a.primitives.map(mesh=>lookup.get(mesh));
  if(a.skin){
   b.isSkinnedMesh=true;
   b.skin=a.skin.map(({node,inverse})=>{
    const joint=lookup.get(node);
    if(!joint)throw Error('Detached joint '+node.name);
    return {node:joint,inverse};
   });
  }
  if(a.morphTargetInfluences)b.morphTargetInfluences=a.morphTargetInfluences.slice();
 }
 return copy;
}

export class AnimationMixer {
 constructor(root){this.root=root;this.timeScale=1;this.active=null;this.fade=null}
 clipAction(clip){
  const mixer=this;
  return {
   clip,time:0,loops:Infinity,weight:1,paused:false,
   reset(){this.time=0;this.paused=false;return this},
   setLoop(mode,count){this.loops=count;return this},
   setEffectiveWeight(value){this.weight=value;return this},
   play(){mixer.active=this;mixer.fade=null;return this},
   crossFadeTo(next,duration){
    mixer.active=next;
    mixer.fade=duration>0?{source:this,duration,elapsed:0}:null;
    return this;
   }
  };
 }
 stopAllAction(){
  this.active=this.fade=null;
  this.root.nodes.forEach((node,i)=>{if(node)apply(node,this.root.rest[i])});
 }
 update(dt){
  const action=this.active;
  if(!action)return;
  const {nodes,rest}=this.root,delta=dt*this.timeScale;
  const advance=a=>{
   const {duration,tracks}=a.clip;
   if(!a.paused)a.time+=delta;
   if(!duration)a.time=0;
   else if(a.loops===Infinity)a.time%=duration;
   else if(a.time>=duration){a.time=duration;a.paused=true}
   const pose=rest.map(r=>({...r}));
   for(const track of tracks)track(pose,a.time);
   return pose;
  };
  const pose=advance(action),fade=this.fade;
  const previous=fade?advance(fade.source):rest;
  const alpha=action.weight*(fade?Math.min(1,(fade.elapsed+=delta)/fade.duration):1);
  if(fade&&fade.elapsed>=fade.duration)this.fade=null;
  for(let i=0;i<nodes.length;i++){
   if(!nodes[i])continue;
   if(alpha<1)for(const key of ['translation','rotation','scale','weights']){
    const a=previous[i][key],b=pose[i][key];
    if(a&&b&&a!==b)pose[i][key]=interpolate(a,b,alpha,key==='rotation');
   }
   apply(nodes[i],pose[i]);
  }
 }
}
