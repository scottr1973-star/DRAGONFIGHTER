import {nativeCameraMatrices} from '../native_scene/index.mjs';

export const rigVertex=`#version 300 es
layout(location=0)in vec3 position;
layout(location=1)in vec3 normal;
layout(location=2)in vec4 tint;
layout(location=3)in vec2 texcoord;
layout(location=4)in vec4 joints;
layout(location=5)in vec4 weights;
layout(location=6)in vec2 texcoord1;
layout(location=7)in vec4 tangent;
out vec2 uv1;out vec4 tangentFrame;
uniform mat4 vp,model,bones[128];
uniform bool skinned;
out vec3 N,P;out vec4 color;out vec2 uv;
void main(){
 mat4 M=model;
 if(skinned){
  ivec4 j=ivec4(joints);
  M=(bones[j.x]*weights.x+bones[j.y]*weights.y+bones[j.z]*weights.z+bones[j.w]*weights.w)/max(dot(weights,vec4(1)),.0001);
 }
 vec4 p=M*vec4(position,1);
 gl_Position=vp*p;gl_PointSize=clamp(90./max(.01,gl_Position.w),1.,9.);P=p.xyz;
 N=transpose(inverse(mat3(M)))*normal;uv=texcoord;uv1=texcoord1;color=tint;
 tangentFrame=vec4(mat3(M)*tangent.xyz,tangent.w);
}`;
const fs=`#version 300 es
precision highp float;
in vec3 N,P;in vec4 color;in vec2 uv;
uniform sampler2D atlas;
uniform vec4 base;
uniform vec3 eye;
uniform float rough,metal;
out vec4 pixel;
void main(){
 vec4 paint=texture(atlas,uv)*color*base;
 if(paint.a<.45)discard;
 vec3 n=normalize(N),v=normalize(eye-P);
 if(dot(n,v)<0.)n=-n;
 vec3 key=normalize(vec3(.6,.9,.68)),rim=normalize(vec3(-.8,.55,-.7));
 float shine=pow(max(dot(normalize(v+key),n),0.),mix(125.,6.,rough));
 vec3 lit=paint.rgb*(vec3(.31,.37,.48)+vec3(1.1,.99,.88)*max(dot(key,n),0.));
 lit+=mix(vec3(.045),paint.rgb,metal)*shine+vec3(.35,.69,.94)*pow(max(dot(n,rim),0.),3.)*.63;
 lit=lit/(.88+lit*.53);
 pixel=vec4(pow(max(lit,vec3(0.)),vec3(1./2.2)),1.);
}`;

export async function characterView(canvas,rig){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
 if(!gl)throw Error('WebGL2 required');
 const program=gl.createProgram(),buffers=[],textures=[],vaos=[],draws=[];
 const {g,bin,data}=rig;
 function dispose(){
  buffers.forEach(b=>gl.deleteBuffer(b));textures.forEach(t=>gl.deleteTexture(t));
  vaos.forEach(v=>gl.deleteVertexArray(v));gl.deleteProgram(program);
 }
 try{
  for(const [type,source] of [[gl.VERTEX_SHADER,rigVertex.replace('uniform mat4 vp','uniform mat4 world;uniform mat4 vp').replace('vec4 p=M*','M=world*M;vec4 p=M*')],[gl.FRAGMENT_SHADER,fs]]){
   const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const u=Object.fromEntries(['world','vp','model','bones[0]','skinned','eye','base','rough','metal'].map(k=>[k,gl.getUniformLocation(program,k)]));
  function texture(bitmap){
   const t=gl.createTexture();textures.push(t);gl.bindTexture(gl.TEXTURE_2D,t);
   if(bitmap)gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
   else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4).fill(255));
   gl.generateMipmap(gl.TEXTURE_2D);return t;
  }
  const white=texture();
  for(const image of g.images??[]){
   const view=g.bufferViews[image.bufferView];
   if(!view||view.buffer!==0||image.uri)throw Error('Embedded images only');
   const bytes=new Uint8Array(bin.buffer,bin.byteOffset+(view.byteOffset??0),view.byteLength);
   const bitmap=await createImageBitmap(new Blob([bytes],{type:image.mimeType}),{colorSpaceConversion:'none'});
   try{texture(bitmap)}finally{bitmap.close()}
  }
  function flatten(id,Type=Float32Array){
   const a=data(id),out=new Type(a.count*a.width);
   for(let i=0;i<a.count;i++)for(let k=0;k<a.width;k++)out[i*a.width+k]=a.get(i,k);
   return out;
  }
  const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);
  for(const [part,index] of rig.parts.entries()){
   const node=g.nodes[index];
   for(const p of g.meshes[node.mesh].primitives){
    if((p.mode??4)!==4)throw Error('Expected triangles');
    const vao=gl.createVertexArray();vaos.push(vao);gl.bindVertexArray(vao);
    const attrs=p.attributes,mat=g.materials?.[p.material]?.pbrMetallicRoughness??{};
    const morphs=[];
    for(const [slot,key] of ['POSITION','NORMAL','COLOR_0','TEXCOORD_0','JOINTS_0','WEIGHTS_0'].entries()){
     const id=attrs[key];
     if(id===undefined){
      if(slot<2||(node.skin!==undefined&&slot>=4))throw Error('Missing '+key);
      if(slot===2)gl.vertexAttrib4f(slot,1,1,1,1);
      continue;
     }
     const a=data(id),base=flatten(id),buffer=gl.createBuffer();buffers.push(buffer);
     if(slot===0)for(let i=0;i<base.length;i++){
      min[i%3]=Math.min(min[i%3],base[i]);max[i%3]=Math.max(max[i%3],base[i]);
     }
     if(slot===4&&base.some(j=>j>=g.skins[node.skin].joints.length))throw Error('Joint outside palette');
     gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,base,gl.STATIC_DRAW);
     gl.enableVertexAttribArray(slot);gl.vertexAttribPointer(slot,a.width,gl.FLOAT,false,0,0);
     if(slot<2&&p.targets?.length){
      const targets=p.targets.map(t=>t[key]===undefined?null:flatten(t[key]));
      if(targets.some(Boolean))morphs.push({base,buffer,targets,scratch:base.slice()});
     }
    }
    const count=data(attrs.POSITION).count;
    const indices=p.indices===undefined?Uint32Array.from({length:count},(_,i)=>i):flatten(p.indices,Uint32Array);
    if(indices.length%3||indices.some(i=>i>=count))throw Error('Invalid triangle index');
    const ib=gl.createBuffer();buffers.push(ib);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    const map=mat.baseColorTexture;
    draws.push({vao,part,mat,morphs,ib,indices,count:indices.length,tex:map?textures[1+g.textures[map.index].source]:white});
   }
  }
  gl.bindVertexArray(null);
  const center=min.map((x,i)=>(x+max[i])/2),radius=Math.max(...max.map((x,i)=>x-min[i]))*.5;
  function render({clip,time,yaw=0,zoom=1,controls=null,wire=false,overlay=null,world=null,viewProjection=null,sceneEye=null,pose:sample=null}){
   const bones=overlay?[]:null;
   const pose=sample??rig.pose(clip,time,controls,bones),aspect=canvas.width/canvas.height;
   const distance=radius*3.85/Math.min(1,aspect)/zoom;
   const eye=[center[0]+Math.sin(yaw)*distance,center[1]+distance*.08,center[2]+Math.cos(yaw)*distance];
   const camera={eye,target:center,fov:34,near:.01,far:Math.max(100,distance*4)};
   if(!world){
    gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   }
   gl.activeTexture(gl.TEXTURE0);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
   gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.useProgram(program);
   gl.uniformMatrix4fv(u.world,false,world??[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
   const vp=viewProjection??nativeCameraMatrices(camera,aspect).viewProjection;
   if(overlay){
    const ctx=overlay.getContext('2d');
    overlay.width=canvas.width;overlay.height=canvas.height;
    ctx.lineWidth=2;ctx.strokeStyle='#6dffd9';ctx.shadowBlur=3;ctx.shadowColor='#041119';
    const screen=([x,y,z])=>{
     const f=i=>vp[i]*x+vp[i+4]*y+vp[i+8]*z+vp[i+12],w=f(3);
     return w<=0?null:[(1+f(0)/w)*overlay.width/2,(1-f(1)/w)*overlay.height/2];
    };
    ctx.beginPath();
    for(const [a,b] of bones){
     const p=screen(a),q=screen(b);if(!p||!q)continue;
     ctx.moveTo(...p);ctx.lineTo(...q);
    }
    ctx.stroke();
   }
   gl.uniformMatrix4fv(u.vp,false,vp);gl.uniform3fv(u.eye,sceneEye??eye);
   for(const d of draws){
    const {matrix,palette,weights}=pose[d.part];
    gl.bindVertexArray(d.vao);
    const signature=weights.join(',');
    if(d.signature!==signature){
     for(const {base,buffer,targets,scratch} of d.morphs){
      scratch.set(base);
      targets.forEach((target,k)=>{
       if(target&&weights[k])for(let i=0;i<scratch.length;i++)scratch[i]+=target[i]*weights[k];
      });
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,scratch);
     }
     d.signature=signature;
    }
    gl.uniformMatrix4fv(u.model,false,matrix);gl.uniform1i(u.skinned,!!palette);
    if(palette)gl.uniformMatrix4fv(u['bones[0]'],false,palette);
    gl.uniform4fv(u.base,d.mat.baseColorFactor??[1,1,1,1]);
    gl.uniform1f(u.rough,d.mat.roughnessFactor??1);gl.uniform1f(u.metal,d.mat.metallicFactor??1);
    gl.bindTexture(gl.TEXTURE_2D,d.tex);if(wire&&!d.lines){
     const pairs=new Uint32Array(d.count*2);
     for(let i=0;i<d.count;i+=3){
      const [a,b,c]=d.indices.subarray(i,i+3);pairs.set([a,b,b,c,c,a],2*i);
     }
     d.lines=gl.createBuffer();buffers.push(d.lines);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,d.lines);
     gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,pairs,gl.STATIC_DRAW);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,wire?d.lines:d.ib);
    gl.drawElements(wire?gl.LINES:gl.TRIANGLES,wire?d.count*2:d.count,gl.UNSIGNED_INT,0);
   }
   gl.bindVertexArray(null);
  }
  return {render,dispose,drawCalls:draws.length,triangles:draws.reduce((n,d)=>n+d.count/3,0)};
 }catch(e){dispose();throw e}
}
