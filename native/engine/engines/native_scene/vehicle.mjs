// Embedded static vehicles. Native binary accessors and material channels are shared with authoring.
import {decodeCharacterGlb,readCharacterAccessor} from '../character_audit/index.mjs';
import {materialChannels,primitiveIndices} from '../moonstone/materials.mjs';
import {nativeMatrixMultiply,nativeTransformPoint} from './index.mjs';

const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function check(ok,label){if(!ok)throw Error('Runtime vehicle: '+label)}
function vector(v,n){
 check(v?.length===n&&v.every(Number.isFinite),'invalid vector');
 return v;
}
function local(n){
 if(n.matrix){
  check(!n.translation&&!n.rotation&&!n.scale,'matrix mixed with TRS');
  return vector(n.matrix,16);
 }
 const [a,b,c]=vector(n.translation??[0,0,0],3),[x,y,z,w]=vector(n.rotation??[0,0,0,1],4),[u,v,q]=vector(n.scale??[1,1,1],3);
 check(Math.abs(Math.hypot(x,y,z,w)-1)<.001,'rotation');
 return [(1-2*y*y-2*z*z)*u,2*(x*y+z*w)*u,2*(x*z-y*w)*u,0,
  2*(x*y-z*w)*v,(1-2*x*x-2*z*z)*v,2*(y*z+x*w)*v,0,
  2*(x*z+y*w)*q,2*(y*z-x*w)*q,(1-2*x*x-2*y*y)*q,0,a,b,c,1];
}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=(a,fallback)=>{const m=Math.hypot(...a);return m>1e-12?a.map(x=>x/m):fallback};
function frame(pos,uv,indices,normal,tangent){
 if(normal&&tangent)return {normal,tangent};
 const ns=normal??new Float32Array(pos.length),ts=new Float32Array(pos.length),bs=new Float32Array(pos.length);
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2];
  const edge=j=>[0,1,2].map(k=>pos[3*j+k]-pos[3*a+k]);
  const e=edge(b),f=edge(c),n=cross(e,f);
  const du=uv[b*2]-uv[a*2],dv=uv[b*2+1]-uv[a*2+1],su=uv[c*2]-uv[a*2],sv=uv[c*2+1]-uv[a*2+1];
  const det=du*sv-su*dv;
  for(const j of [a,b,c])for(let k=0;k<3;k++){
   if(!normal)ns[j*3+k]+=n[k];
   if(Math.abs(det)>1e-12){
    ts[j*3+k]+=(e[k]*sv-f[k]*dv)/det;
    bs[j*3+k]+=(f[k]*du-e[k]*su)/det;
   }
  }
 }
 const tangents=tangent??new Float32Array(pos.length/3*4);
 for(let i=0;i<pos.length;i+=3){
  const n=unit(Array.from(ns.subarray(i,i+3)),[0,1,0]);
  ns.set(n,i);
  if(!tangent){
   const t=Array.from(ts.subarray(i,i+3)),scale=dot(n,t);
   const axis=unit(t.map((x,k)=>x-scale*n[k]),unit(cross(n,Math.abs(n[0])<.8?[1,0,0]:[0,1,0])));
   tangents.set([...axis,dot(cross(n,axis),bs.subarray(i,i+3))<0?-1:1],i/3*4);
  }
 }
 return {normal:ns,tangent:tangents};
}
export async function importRuntimeGlb(input,{decodeImage=blob=>createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'})}={}){
 check((input instanceof ArrayBuffer||ArrayBuffer.isView(input))&&input.byteLength<=25000000,'25 MB input budget');
 const bytes=ArrayBuffer.isView(input)?new Uint8Array(input.buffer,input.byteOffset,input.byteLength):new Uint8Array(input);
 const {json:g,bin}=decodeCharacterGlb(bytes);
 check(g.asset?.version==='2.0'&&g.buffers?.length===1&&!g.buffers[0].uri&&g.buffers[0].byteLength<=bin.byteLength,'embedded GLB 2.0 required');
 check(!g.skins?.length&&!g.animations?.length,'static model required');
 for(const key of g.extensionsRequired??[])check(['KHR_materials_clearcoat','KHR_materials_emissive_strength','EXT_texture_webp','KHR_texture_transform','KHR_mesh_quantization'].includes(key),'unsupported '+key);
 const nodes=[],order=[],seen=new Set(),primitives=[],images=[],textureDefs=g.textures??[];
 const textures=textureDefs.map(t=>{
  const source=t.extensions?.EXT_texture_webp?.source??t.source;
  check(Number.isInteger(source)&&g.images?.[source],'texture image');
  const sampler=t.sampler===undefined?{}:g.samplers?.[t.sampler];
  check(sampler&&[9728,9729].includes(sampler.magFilter??9729)&&[9728,9729,9984,9985,9986,9987].includes(sampler.minFilter??9987)&&[sampler.wrapS??10497,sampler.wrapT??10497].every(v=>[33071,33648,10497].includes(v)),'sampler');
  return {source,sampler};
 });
 let vertices=0,indexCount=0;
 function attr(i,width,count){
  check(Number.isInteger(i),'accessor index');
  const a=readCharacterAccessor(g,bin,i);
  check(a.width===width&&a.count>0&&(!count||a.count===count),'attribute shape');
  const out=new Float32Array(a.count*width);
  for(let j=0;j<a.count;j++)for(let k=0;k<width;k++)out[j*width+k]=a.get(j,k);
  check(out.every(Number.isFinite),'nonfinite attribute');
  return out;
 }
 function primitive(p){
  const a=p.attributes;
  check(a&&Number.isInteger(a.POSITION)&&!p.targets&&!p.extensions?.KHR_draco_mesh_compression,'primitive');
  const count=g.accessors?.[a.POSITION]?.count;
  check(Number.isInteger(count)&&count>0&&(vertices+=count)<=1200000,'vertex budget');
  const pos=attr(a.POSITION,3,count);
  if(p.indices!==undefined){
   const idx=g.accessors?.[p.indices];
   check(idx&&!idx.normalized&&[5121,5123,5125].includes(idx.componentType),'index format');
  }
  const raw=p.indices===undefined?Uint32Array.from({length:count},(_,i)=>i):attr(p.indices,1);
  check(raw.every(i=>i<count)&&(indexCount+=raw.length*(p.mode===5||p.mode===6?3:1))<=6000000,'index budget');
  const indices=new Uint32Array(primitiveIndices(p.mode,raw));
  check(indices.length>0&&indices.length%3===0,'triangle list');
  const optional=(key,width)=>a[key]===undefined?null:attr(a[key],width,count);
  const uv=optional('TEXCOORD_0',2)??new Float32Array(count*2),uv1=optional('TEXCOORD_1',2);
  const desc=p.material===undefined?{}:g.materials?.[p.material];
  check(desc&&['OPAQUE','MASK','BLEND'].includes(desc.alphaMode??'OPAQUE'),'material');
  const pbr=desc.pbrMetallicRoughness??{},channels=materialChannels(desc,textures,a);
  const base=vector(pbr.baseColorFactor??[1,1,1,1],4),emission=vector(desc.emissiveFactor??[0,0,0],3);
  const strength=desc.extensions?.KHR_materials_emissive_strength?.emissiveStrength??1;
  const params=[pbr.metallicFactor??1,pbr.roughnessFactor??1,desc.extensions?.KHR_materials_clearcoat?.clearcoatFactor??0,channels.coatRough];
  check([...base,...params,channels.occlusion].every(x=>x>=0&&x<=1)&&[channels.normalScale,channels.coatScale,strength,desc.alphaCutoff??.5].every(Number.isFinite),'material factors');
  const center=[0,0,0];
  for(let i=0;i<pos.length;i++)center[i%3]+=pos[i]/count;
  const result={pos,uv,uv1,indices,center,...frame(pos,channels.maps[2]?.uv===1?uv1:uv,indices,optional('NORMAL',3),optional('TANGENT',4)),
   ...channels,base,emission:emission.map(x=>x*strength),params,alphaMode:desc.alphaMode??'OPAQUE',cut:desc.alphaCutoff??.5};
  primitives.push(result);return result;
 }
 const meshes=new Map();
 function visit(index,parent,depth){
  check(Number.isInteger(index)&&g.nodes?.[index]&&!seen.has(index)&&depth<128&&seen.size<20000,'invalid node hierarchy');
  seen.add(index);order.push(index);
  const n=g.nodes[index];
  if(n.mesh!==undefined&&!meshes.has(n.mesh)){
   const mesh=g.meshes?.[n.mesh];
   check(mesh?.primitives?.length,'mesh');
   meshes.set(n.mesh,mesh.primitives.map(primitive));
  }
  nodes[index]={name:n.name??'node-'+index,parent,matrix:local(n),primitives:meshes.get(n.mesh)??[]};
  for(const child of n.children??[])visit(child,index,depth+1);
 }
 for(const index of g.scenes?.[g.scene??0]?.nodes??[])visit(index,null,0);
 check(primitives.length&&primitives.length<=8192,'drawable scene');
 let pixels=0;
 const model={nodes,order,primitives,images,textures,disposed:false,dispose(){
  if(this.disposed)return;
  this.disposed=true;for(const image of images)image.close?.();
 }};
 try{
  check((g.images?.length??0)<=256,'image count');
  for(const image of g.images??[]){
   const view=g.bufferViews?.[image.bufferView],offset=view?.byteOffset??0;
   check(!image.uri&&['image/png','image/jpeg','image/webp'].includes(image.mimeType)&&view?.buffer===0&&Number.isInteger(offset)&&offset>=0&&Number.isInteger(view.byteLength)&&view.byteLength>0&&offset+view.byteLength<=bin.byteLength,'embedded image');
   const bitmap=await decodeImage(new Blob([new Uint8Array(bin.buffer,bin.byteOffset+offset,view.byteLength)],{type:image.mimeType}));
   images.push(bitmap);
   check(bitmap.width>0&&bitmap.height>0&&bitmap.width<=8192&&bitmap.height<=8192&&(pixels+=bitmap.width*bitmap.height)<=67108864,'decoded texture budget');
  }
  return model;
 }catch(error){model.dispose();throw error}
}

const vertex=`#version 300 es
layout(location=0)in vec3 pos;
layout(location=1)in vec3 normal;
layout(location=2)in vec4 tangent;
layout(location=3)in vec2 uv0;
layout(location=4)in vec2 uv1;
uniform mat4 vp,world;
out vec3 P,N;
out vec4 T;
out vec2 A,B;
void main(){
 mat3 m=mat3(world);
 P=(world*vec4(pos,1.)).xyz;
 N=transpose(inverse(m))*normal;
 T=vec4(m*tangent.xyz,tangent.w*sign(determinant(m)));
 A=uv0;B=uv1;
 gl_Position=vp*vec4(P,1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 P,N;
in vec4 T;
in vec2 A,B;
uniform sampler2D maps[8],sky;
uniform mat3 tr[8];
uniform int channel[8];
uniform vec3 eye,sun,key,emission;
uniform int count;
uniform vec4 lights[18],colors[18],cones[18];
uniform vec4 base,params,scales,plane;
uniform bool glass,mirror,hasSky,hdrHighlights;
uniform float maxLod;
out vec4 pixel;
vec2 coord(int i){return (tr[i]*vec3(channel[i]==1?B:A,1.)).xy;}
vec3 safe(vec3 v,vec3 f){return dot(v,v)>1e-12?normalize(v):f;}
vec3 linearRGB(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
vec3 env(vec3 r,float rough){
 if(!hasSky)return mix(vec3(.035,.03,.025),vec3(.36,.57,.91),smoothstep(-.15,.8,r.y));
 vec2 uv=vec2(atan(r.x,-r.z)/6.2831853+.5,acos(clamp(r.y,-1.,1.))/3.14159265);
 return textureLod(sky,uv,rough*maxLod).rgb;
}
vec3 spec(vec3 n,vec3 v,float rough,vec3 f0,vec3 L,vec3 energy,bool skyLight){
 vec3 h=safe(v+L,n);
 float nv=max(dot(n,v),.001),nl=max(dot(n,L),.0);
 float a=max(rough*rough,.0016),b=a*a,nh=max(dot(n,h),.0);
 float d=b/(3.14159265*pow(max(1.-nh*nh*(1.-b),1e-6),2.));
 float k=(rough+1.)*(rough+1.)*.125;
 vec3 f=f0+(1.-f0)*pow(clamp(1.-dot(h,v),0.,1.),5.);
 vec3 fr=f0+(max(vec3(1.-rough),f0)-f0)*pow(max(1.-nv,0.),5.);
 return energy*f*d*nl/(4.*mix(nv,1.,k)*mix(nl,1.,k))+(skyLight?fr*env(reflect(-v,n),rough):vec3(0));
}
void main(){
 if(mirror&&dot(plane.xyz,P)<=plane.w+.001)discard;
 vec4 albedo=texture(maps[0],coord(0));
 albedo=vec4(linearRGB(albedo.rgb),albedo.a)*base;
 if(albedo.a<scales.w)discard;
 vec3 v=safe(eye-P,vec3(0,0,1)),n0=safe(N,vec3(0,1,0))*(gl_FrontFacing?1.:-1.);
 vec3 t=safe(T.xyz-n0*dot(n0,T.xyz),vec3(1,0,0));
 mat3 frame=mat3(t,cross(n0,t)*T.w,n0);
 vec3 n=safe(frame*((texture(maps[2],coord(2)).xyz*2.-1.)*vec3(scales.x,scales.x,1.)),n0);
 vec3 nc=safe(frame*((texture(maps[7],coord(7)).xyz*2.-1.)*vec3(scales.y,scales.y,1.)),n0);
 vec2 mr=texture(maps[1],coord(1)).bg*params.xy;
 float ao=mix(1.,texture(maps[3],coord(3)).r,scales.z);
 float coat=params.z*texture(maps[5],coord(5)).r,cr=params.w*texture(maps[6],coord(6)).g;
 vec3 f0=mix(vec3(.04),albedo.rgb,mr.x);
 vec3 c=albedo.rgb*(1.-mr.x)*(env(n,1.)*ao+key*max(0.,dot(n,sun)))/3.14159265;
 c+=spec(n,v,mr.y,f0,sun,key,true);
 c+=emission*linearRGB(texture(maps[4],coord(4)).rgb);
 float f=.04+.96*pow(clamp(1.-dot(nc,v),0.,1.),5.);
 if(coat>0.)c=c*(1.-coat*f)+coat*spec(nc,v,cr,vec3(.04),sun,key,true);
 for(int i=0;i<18;i++){
  if(i>=count)break;
  vec3 delta=lights[i].xyz-P;
  float d2=dot(delta,delta),fall=1.-d2/(lights[i].w*lights[i].w);
  if(fall<=0.||d2<1.e-10)continue;
  vec3 L=delta*inversesqrt(d2);
  float a=cones[i].w<0.?1.:smoothstep(cones[i].w,mix(cones[i].w,1.,.45),dot(-L,cones[i].xyz));
  vec3 energy=colors[i].rgb*(colors[i].a*a*fall*fall/(1.+d2*.25));
  vec3 diffuse=albedo.rgb*(1.-mr.x)*energy*max(0.,dot(n,L))*.318309886;
  c+=(diffuse+spec(n,v,mr.y,f0,L,energy,false))*(1.-coat*f);
  if(coat>0.)c+=coat*spec(nc,v,cr,vec3(.04),L,energy,false);
 }
 if(mirror){pixel=vec4(sqrt(clamp(c/16.,0.,1.)),glass?albedo.a:1.);return;}
 vec3 mapped=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
 float peak=max(c.r,max(c.g,c.b));
 float alpha=hdrHighlights?min(.98,log2(max(1.,peak))/5.):1.;
 pixel=vec4(pow(mapped,vec3(1./2.2)),glass?mix(albedo.a,1.,f):alpha);
}`;

// GPU resources belong to the pass. One decoded model can be drawn at many placements.
export function createVehiclePass(gl){
 const program=gl.createProgram(),resources=new Map(),locations=new Map();
 function compile(type,code){
  const shader=gl.createShader(type);
  try{
   gl.shaderSource(shader,code);gl.compileShader(shader);
   check(gl.getShaderParameter(shader,gl.COMPILE_STATUS),gl.getShaderInfoLog(shader));
   gl.attachShader(program,shader);
  }finally{gl.deleteShader(shader)}
 }
 try{
  compile(gl.VERTEX_SHADER,vertex);compile(gl.FRAGMENT_SHADER,fragment);
  gl.linkProgram(program);check(gl.getProgramParameter(program,gl.LINK_STATUS),gl.getProgramInfoLog(program));
 }catch(error){gl.deleteProgram(program);throw error}
 function loc(name){
  if(!locations.has(name))locations.set(name,gl.getUniformLocation(program,name));
  return locations.get(name);
 }
 let disposed=false;
 function release(model){
  const r=resources.get(model);if(!r)return;
  for(const b of r.buffers)gl.deleteBuffer(b);
  for(const v of r.vaos.values())gl.deleteVertexArray(v);
  for(const t of r.textures.values())gl.deleteTexture(t);
  resources.delete(model);
 }
 function upload(model){
  if(resources.has(model))return resources.get(model);
  const r={buffers:[],vaos:new Map(),textures:new Map()};resources.set(model,r);
  function buffer(type,data){
   const b=gl.createBuffer();r.buffers.push(b);
   gl.bindBuffer(type,b);gl.bufferData(type,data,gl.STATIC_DRAW);
  }
  try{
   for(const p of model.primitives){
    const vao=gl.createVertexArray();r.vaos.set(p,vao);gl.bindVertexArray(vao);
    for(const [i,a] of [p.pos,p.normal,p.tangent,p.uv,p.uv1].entries()){
     if(!a)continue;
     buffer(gl.ARRAY_BUFFER,a);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,[3,3,4,2,2][i],gl.FLOAT,false,0,0);
    }
    buffer(gl.ELEMENT_ARRAY_BUFFER,p.indices);
   }
  }catch(error){release(model);throw error}
  return r;
 }
 function bind(r,model,slot,key){
  gl.activeTexture(gl.TEXTURE0+slot);
  if(r.textures.has(key)){gl.bindTexture(gl.TEXTURE_2D,r.textures.get(key));return}
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  const s=key.sampler??{};
  try{
   if(typeof key==='string'){
    const raw=key==='normal'?[128,128,255,255]:[255,255,255,255];
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(raw));
   }else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,model.images[key.source]);
   for(const [param,value] of [[gl.TEXTURE_WRAP_S,s.wrapS??gl.REPEAT],[gl.TEXTURE_WRAP_T,s.wrapT??gl.REPEAT],[gl.TEXTURE_MAG_FILTER,s.magFilter??gl.LINEAR],[gl.TEXTURE_MIN_FILTER,s.minFilter??gl.LINEAR_MIPMAP_LINEAR]])
    gl.texParameteri(gl.TEXTURE_2D,param,value);
   gl.generateMipmap(gl.TEXTURE_2D);r.textures.set(key,tex);
  }catch(error){gl.deleteTexture(tex);throw error}
 }
 function render(matrix,camera,vehicles,{sun=[0,1,0],sunColor=[1,1,1],reflectionPlane=null,envMap=null,envMaxLod=8,hdrHighlights=false,lighting=null}={}){
  check(!disposed&&Array.isArray(vehicles),'vehicle list');
  const opaque=[],glass=[],eye=camera.eye;
  for(const {model,matrix:placement=identity,nodeMatrices} of vehicles){
   check(model&&!model.disposed,'missing or released model');
   const worlds=[];
   for(const i of model.order){
    const node=model.nodes[i],parent=node.parent===null?vector(placement,16):worlds[node.parent];
    const world=worlds[i]=nativeMatrixMultiply(parent,vector(nodeMatrices?.get(i)??node.matrix,16));
    const a=world.slice(0,3),b=world.slice(4,7),c=world.slice(8,11),det=dot(a,cross(b,c));
    if(Math.abs(det)<1e-12)continue;
    for(const p of node.primitives){
     const center=nativeTransformPoint(world,p.center),offset=center.map((x,i)=>x-eye[i]);
     const depth=dot(offset,camera.target.map((x,i)=>x-eye[i]));
     (p.alphaMode==='BLEND'?glass:opaque).push({model,p,world,det,depth});
    }
   }
  }
  glass.sort((a,b)=>b.depth-a.depth);
  const state=k=>gl.getParameter(gl[k]),active=state('ACTIVE_TEXTURE'),bindings=[];
  const previous=state('CURRENT_PROGRAM'),vao=state('VERTEX_ARRAY_BINDING'),buffer=state('ARRAY_BUFFER_BINDING');
  const flags=[gl.BLEND,gl.CULL_FACE,gl.DEPTH_TEST].map(k=>[k,gl.isEnabled(k)]);
  const mask=state('DEPTH_WRITEMASK'),front=state('FRONT_FACE'),cull=state('CULL_FACE_MODE');
  const blend=['BLEND_SRC_RGB','BLEND_DST_RGB','BLEND_SRC_ALPHA','BLEND_DST_ALPHA'].map(state);
  const equations=['BLEND_EQUATION_RGB','BLEND_EQUATION_ALPHA'].map(state);
  let triangles=0;
  try{
   for(let i=0;i<9;i++){gl.activeTexture(gl.TEXTURE0+i);bindings.push(state('TEXTURE_BINDING_2D'))}
   gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.cullFace(gl.BACK);
   gl.uniformMatrix4fv(loc('vp'),false,matrix);gl.uniform3fv(loc('eye'),eye);
   gl.uniform3fv(loc('sun'),sun);gl.uniform3fv(loc('key'),sunColor);
   gl.uniform1i(loc('count'),lighting?.count??0);
   if(lighting?.count){
    gl.uniform4fv(loc('lights[0]'),lighting.pos);
    gl.uniform4fv(loc('colors[0]'),lighting.rgb);
    gl.uniform4fv(loc('cones[0]'),lighting.cone);
   }
   gl.uniform1i(loc('mirror'),!!reflectionPlane);gl.uniform4fv(loc('plane'),reflectionPlane??[0,0,0,0]);
   gl.uniform1iv(loc('maps[0]'),[0,1,2,3,4,5,6,7]);
   gl.uniform1i(loc('hdrHighlights'),hdrHighlights);gl.uniform1i(loc('hasSky'),!!envMap);gl.uniform1f(loc('maxLod'),envMaxLod);
   gl.uniform1i(loc('sky'),envMap?8:0);if(envMap)gl.bindTexture(gl.TEXTURE_2D,envMap);
   for(const queue of [opaque,glass]){
    const transparent=queue===glass;
    gl.depthMask(!transparent);gl.uniform1i(loc('glass'),transparent);
    if(transparent){
     gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);
     gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);
    }else gl.disable(gl.BLEND);
    for(const {model,p,world,det} of queue){
     const r=upload(model);gl.bindVertexArray(r.vaos.get(p));
     gl.frontFace(det<0?gl.CW:gl.CCW);
     if(p.doubleSided)gl.disable(gl.CULL_FACE);else gl.enable(gl.CULL_FACE);
     gl.uniformMatrix4fv(loc('world'),false,world);
     gl.uniform4fv(loc('base'),p.base);gl.uniform4fv(loc('params'),p.params);gl.uniform3fv(loc('emission'),p.emission);
     gl.uniform4f(loc('scales'),p.maps[2]?p.normalScale:0,p.maps[7]?p.coatScale:0,p.occlusion,p.alphaMode==='MASK'?p.cut:-1);
     for(let i=0;i<8;i++){
      const map=p.maps[i];
      bind(r,model,i,map?.tex??'white');
      gl.uniformMatrix3fv(loc('tr['+i+']'),false,map?.matrix??[1,0,0,0,1,0,0,0,1]);
      gl.uniform1i(loc('channel['+i+']'),map?.uv??0);
     }
     gl.drawElements(gl.TRIANGLES,p.indices.length,gl.UNSIGNED_INT,0);triangles+=p.indices.length/3;
    }
   }
  }finally{
   gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.useProgram(previous);
   gl.depthMask(mask);gl.frontFace(front);gl.cullFace(cull);
   gl.blendEquationSeparate(...equations);gl.blendFuncSeparate(...blend);
   for(const [flag,on] of flags)if(on)gl.enable(flag);else gl.disable(flag);
   bindings.forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t)});
   gl.activeTexture(active);
  }
  return {draws:opaque.length+glass.length,triangles,glassDraws:glass.length};
 }
 return {render,release,dispose(){
  if(disposed)return;
  for(const model of resources.keys())release(model);
  gl.deleteProgram(program);disposed=true;
 }};
}
