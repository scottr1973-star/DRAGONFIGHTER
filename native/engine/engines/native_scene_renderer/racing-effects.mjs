// One transparent batch. The game controls lifetime and positions; size and width
// are full dimensions in world units. Skids lie along the road, not the camera.
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec4 centerKind;
layout(location=1) in vec4 sideAge;
layout(location=2) in vec4 alongSeed;
layout(location=3) in vec4 tint;
uniform mat4 viewProjection;
out vec2 uv;
flat out vec4 color;
flat out vec3 params;
void main(){
 uv=vec2((gl_VertexID&1)*2-1,(gl_VertexID>>1)*2-1);
 color=tint;
 params=vec3(centerKind.w,sideAge.w,alongSeed.w);
 gl_Position=viewProjection*vec4(centerKind.xyz+sideAge.xyz*uv.x+alongSeed.xyz*uv.y,1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 uv;
flat in vec4 color;
flat in vec3 params;
out vec4 pixel;
float hash(vec2 p){
 vec3 v=fract(vec3(p.xyx)*vec3(.113,.137,.109));
 v+=dot(v,v.yzx+19.19);
 return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
 vec2 b=floor(p),d=fract(p);d=d*d*(3.-2.*d);
 return mix(mix(hash(b),hash(b+vec2(1,0)),d.x),mix(hash(b+vec2(0,1)),hash(b+1.),d.x),d.y);
}
void main(){
 float a=color.a;
 if(params.x<.5){
  float across=abs(uv.x);
  float groove=1.-smoothstep(.015,.06,abs(across-.46));
  a*=(1.-smoothstep(.78,1.,across))*(1.-.48*groove)*(.67+.33*noise(uv*vec2(25.,4.)+params.z));
 }else{
  vec2 p=uv*2.7+vec2(params.z,-params.y*.7);
  float density=noise(p)*.63+noise(p*2.31)*.37;
  a*=1.-smoothstep(.04,1.,dot(uv,uv)+(.5-density)*.32);
  if(params.x<1.5)a*=.28+.72*density;
  else a*=.22+.78*smoothstep(.52,.86,noise(p*vec2(7.,2.)));
 }
 if(a<.003)discard;
 pixel=vec4(color.rgb,a);
}`;
const defaults={skid:[.045,.039,.036],smoke:[.57,.57,.55],spray:[.8,.87,.93]};
const limit=16384;
function vector(v,field,max=1e6,min=-max){
 if(!Array.isArray(v)||v.length!==3)throw Error('Invalid '+field);
 for(const x of v)if(!Number.isFinite(x)||x<min||x>max)throw Error('Invalid '+field);
 return v;
}
function scale(a,s){return a.map(x=>x*s)}
function normalized(a){
 const length=Math.hypot(...a);
 if(length<1e-8)throw Error('Degenerate racing effect axis');
 return scale(a,1/length);
}
function cross([x,y,z],[a,b,c]){return [y*c-z*b,z*a-x*c,x*b-y*a]}
function difference(a,b){return a.map((v,i)=>v-b[i])}
function scalar(v,field,max=1,min=0){
 if(!Number.isFinite(v)||v<min||v>max)throw Error('Invalid '+field);
 return v;
}
export function packRacingEffects(camera,effects,buffer){
 if(!Array.isArray(effects)||effects.length>limit)throw RangeError('Invalid racing effect count');
 const out=buffer??new Float32Array(effects.length*16);
 if(!(out instanceof Float32Array)||out.length<effects.length*16)throw Error('Insufficient effect buffer');
 const eye=vector(camera.eye,'eye'),back=normalized(difference(eye,vector(camera.target,'target')));
 const right=normalized(cross(vector(camera.up??[0,1,0],'up'),back)),up=cross(back,right);
 const order=[];
 for(const e of effects){
  const kind=['skid','smoke','spray'].indexOf(e?.kind);
  if(kind<0)throw Error('Invalid racing effect kind');
  const opacity=scalar(e.opacity??.65,'opacity'),age=scalar(e.age??0,'age',1e5);
  const seed=scalar(e.seed??0,'seed',1e4),color=vector(e.color??defaults[e.kind],'color',1,0);
  let center,side,along;
  if(kind===0){
   const start=vector(e.start,'start'),end=vector(e.end,'end');
   const normal=normalized(vector(e.normal??[0,1,0],'normal'));
   along=scale(difference(end,start),.5);
   side=scale(normalized(cross(along,normal)),scalar(e.width??.22,'width',1000,.0001)*.5);
   center=start.map((x,i)=>x+along[i]+normal[i]*.008);
  }else{
   center=vector(e.position,'position');
   const radius=scalar(e.size??1,'size',1000,.0001)*.5;
   side=scale(right,radius);
   along=scale(up,radius*(kind===2?1.35:1));
  }
  if(opacity===0)continue;
  const depth=back.reduce((n,x,i)=>n+x*(eye[i]-center[i]),0);
  order.push({depth,center,kind,side,age,along,seed,color,opacity});
 }
 order.sort((a,b)=>b.depth-a.depth);
 order.forEach((e,i)=>out.set([...e.center,e.kind,...e.side,e.age,...e.along,e.seed,...e.color,e.opacity],i*16));
 return out.subarray(0,order.length*16);
}
export function createRacingEffectsPass(gl){
 const program=gl.createProgram(),vao=gl.createVertexArray(),buffer=gl.createBuffer();
 let disposed=false,capacity=0,batch=new Float32Array(0);
 function dispose(){
  if(disposed)return;
  disposed=true;gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);gl.deleteProgram(program);
 }
 const oldVAO=gl.getParameter(gl.VERTEX_ARRAY_BINDING),oldBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
 try{
  if(!program||!vao||!buffer)throw Error('Racing effect allocation failed');
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const shader=gl.createShader(type);
   if(!shader)throw Error('Racing shader allocation failed');
   try{
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
   }finally{gl.deleteShader(shader)}
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for(let i=0;i<4;i++){
   gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,64,i*16);gl.vertexAttribDivisor(i,1);
  }
 }catch(error){dispose();throw error}
 finally{gl.bindVertexArray(oldVAO);gl.bindBuffer(gl.ARRAY_BUFFER,oldBuffer)}
 const vp=gl.getUniformLocation(program,'viewProjection');
 function render(matrix,camera,effects){
  if(disposed)throw Error('Disposed racing effects pass');
  if(!Array.isArray(effects)||effects.length>limit)throw RangeError('Invalid racing effect count');
  if(matrix?.length!==16||!Array.from(matrix).every(Number.isFinite))throw Error('Invalid racing matrix');
  if(batch.length<effects.length*16)batch=new Float32Array(16*2**Math.ceil(Math.log2(effects.length)));
  const data=packRacingEffects(camera,effects,batch),count=data.length/16;
  if(!count)return {effectInstances:0,effectDraws:0};
  const get=p=>gl.getParameter(p);
  const prev=get(gl.CURRENT_PROGRAM),array=get(gl.VERTEX_ARRAY_BINDING),buf=get(gl.ARRAY_BUFFER_BINDING);
  const mask=get(gl.DEPTH_WRITEMASK),flags=[gl.BLEND,gl.CULL_FACE,gl.DEPTH_TEST].map(p=>[p,gl.isEnabled(p)]);
  const blend=[gl.BLEND_SRC_RGB,gl.BLEND_DST_RGB,gl.BLEND_SRC_ALPHA,gl.BLEND_DST_ALPHA].map(get);
  const equations=[gl.BLEND_EQUATION_RGB,gl.BLEND_EQUATION_ALPHA].map(get);
  try{
   gl.useProgram(program);gl.uniformMatrix4fv(vp,false,matrix);
   gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   if(capacity<batch.byteLength){gl.bufferData(gl.ARRAY_BUFFER,batch.byteLength,gl.DYNAMIC_DRAW);capacity=batch.byteLength}
   gl.bufferSubData(gl.ARRAY_BUFFER,0,data);
   gl.enable(gl.DEPTH_TEST);gl.depthMask(false);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);
   gl.blendEquation(gl.FUNC_ADD);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);
   gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
  }finally{
   gl.blendFuncSeparate(...blend);gl.blendEquationSeparate(...equations);gl.depthMask(mask);
   for(const [p,on] of flags)if(on)gl.enable(p);else gl.disable(p);
   gl.bindVertexArray(array);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.useProgram(prev);
  }
  return {effectInstances:count,effectDraws:1};
 }
 return {render,dispose};
}
