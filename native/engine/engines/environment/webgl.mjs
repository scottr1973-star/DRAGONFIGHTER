/** Native WebGL2 instancing. Camera-facing splats, oriented ribbons, rings and tessellated liquid surfaces. */
const vs=`#version 300 es
precision highp float;
layout(location=0)in vec4 origin;
layout(location=1)in vec4 axis;
layout(location=2)in vec4 color;
layout(location=3)in vec4 detail;
uniform mat4 vp;uniform vec3 right,up;
out vec2 uv;out vec4 shade;flat out int kind;out vec3 fx;
const vec2 corners[6]=vec2[](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1));
void main(){
 int i=gl_VertexID;uv=corners[i%6];kind=int(axis.w+.5);shade=color;fx=detail.xyz;
 vec3 p=origin.xyz;
 if(kind==8){
  int k=i/6;
  uv=(vec2(k%32,k/32)*2.+uv+1.)/32.-1.;
  p.xz+=uv*axis.xz;
  p.y+=detail.x*(.07*sin(p.x*3.+detail.y*2.)+.04*cos(p.z*5.+detail.y*3.));
 }else if(kind==4){
  p+=vec3(uv.x,uv.y*sin(detail.x),uv.y*cos(detail.x))*origin.w;
 }else if(kind==2||kind==6){
  vec3 w=cross(axis.xyz,cross(right,up));
  vec3 side=length(w)<.0001?right:normalize(w);
  p+=axis.xyz*uv.y+side*origin.w*uv.x*(kind==6?(.55-.45*uv.y):1.);
 }else{
  p+=origin.w*(right*uv.x+up*uv.y*(kind==1?1.55:1.));
 }
 gl_Position=vp*vec4(p,1.);
}`;
const fs=`#version 300 es
precision highp float;
in vec2 uv;in vec4 shade;flat in int kind;in vec3 fx;
out vec4 outColor;
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec4 h=fract(sin(dot(i,vec2(41.,289.))+vec4(0.,41.,289.,330.))*4375.37);
 return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
void main(){
 vec2 v=uv;vec4 c=shade;
 float r=length(v);
 if(kind==1){
  v.x+=.19*sin(v.y*5.-fx.y*6.+fx.z)*(.6+v.y);
  float p=length(vec2(v.x*(1.15+.49*v.y),v.y));
  c.a*=1.-smoothstep(.12,.93,p+.21*noise(uv*5.+fx.y));
  c.rgb+=max(0.,.47-p)*vec3(.8,.48,.12);
 }else if(kind==3){
  if(r>1.)discard;
  // Integrate density through the visible chord of a turbulent spherical parcel.
  float path=sqrt(max(0.,1.-r*r)),d=0.;
  for(int i=0;i<4;i++){
   float z=(float(i)-1.5)*path*.5;
   vec2 st=v*2.1+vec2(z+fx.z,z*.61-fx.y*.24);
   d+=noise(st)*.7+noise(st*2.6)*.3;
  }
  c.a*=1.-exp(-.62*d*path*path);
 }else if(kind==4){
  float w=max(.027,fwidth(r)*1.2);
  c.a*=1.-smoothstep(.0,w*2.,abs(r-.88));
 }else if(kind==5){
  c.a*=1.-smoothstep(.62,1.,r+abs(v.x)*.24);
 }else if(kind==6){
  c.rgb*=.65+.35*uv.y;
 }else if(kind==8){
  vec2 w=uv*12.;
  float ripple=sin(w.x*1.9+sin(w.y+fx.y)+fx.y)*cos(w.y*2.-fx.y);
  c.rgb+=vec3(.22,.32,.41)*(.12+.85*pow(abs(ripple),5.))*fx.z;
  c.a*=1.-smoothstep(.93,1.,max(abs(v.x),abs(v.y)));
 }else if(kind==2){
  c.a*=1.-smoothstep(.06,1.,abs(v.x));
 }else c.a*=1.-smoothstep(.35,1.,r);
 if(c.a<.004)discard;
 outColor=c;
}`;
export function createEnvironmentPass(gl,capacity=8192){
 const program=gl.createProgram(),vao=gl.createVertexArray(),buffer=gl.createBuffer();
 for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);gl.deleteShader(s);
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 const batch=new Float32Array(capacity*16);
 gl.bufferData(gl.ARRAY_BUFFER,batch.byteLength,gl.DYNAMIC_DRAW);
 for(let i=0;i<4;i++){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,64,i*16);gl.vertexAttribDivisor(i,1);
 }
 gl.bindVertexArray(null);
 const loc=n=>gl.getUniformLocation(program,n),vp=loc('vp'),right=loc('right'),up=loc('up');
 const tint=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
 let disposed=false;
 function draw(env,m){
  if(disposed)throw Error('Disposed environment pass');
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.useProgram(program);
  gl.uniformMatrix4fv(vp,false,m.viewProjection);gl.uniform3fv(right,m.right);gl.uniform3fv(up,m.up);
  const cull=gl.isEnabled(gl.CULL_FACE);
  gl.disable(gl.CULL_FACE);
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);gl.depthMask(false);
  let count=0,calls=0,total=0,culled=0;
  const clock=env.metrics().seconds;
  function flush(vertices){
   if(!count)return;
   gl.bufferSubData(gl.ARRAY_BUFFER,0,batch,0,count*16);
   gl.drawArraysInstanced(gl.TRIANGLES,0,vertices,count);calls++;total+=count;count=0;
  }
  function push(x,s,v,k,c,a,f=0,seed=1){
   if(count>=capacity)flush(k===8?6144:6);
   if(s<=0)return;
   batch.set([x[0],x[1],x[2],s,v[0],v[1],v[2],k,c[0],c[1],c[2],a,f,clock,seed,0],count++*16);
  }
  const effects=env.emitters();
  for(const e of effects)if(e.kind==='surface'){
   const x=[...e.position];x[1]+=.03+Math.min(e.dimensions[1]*6,e.t*e.velocity[1]);
   const color=tint(e.color),hi=tint(e.endColor);
   push(x,1,e.dimensions.map(n=>n*e.scale*.5),8,color.map((n,i)=>n*.7+hi[i]*.3),Math.min(1,e.opacity*e.intensity),e.turbulence,e.reflectivity);
  }
  flush(6144);
  const sorted=[];
  for(const q of env.particles){
   const {x,p}=q,s=Math.max(.001,q.size+p.expansion*q.age*p.scale)*.5;
   if(m.planes.some(v=>v[0]*x[0]+v[1]*x[1]+v[2]*x[2]+v[3]<-s*2)){culled++;continue}
   const d=m.back.reduce((sum,n,i)=>sum+(m.camera.eye[i]-x[i])*n,0);
   if(d>100&&s<.02){culled++;continue}
   q.depth=d;sorted.push(q);
  }
  sorted.sort((a,b)=>b.depth-a.depth);
  for(const q of sorted){
   const {p,x,kind,age,life,seed}=q,t=age/life;
   let size=Math.max(.001,q.size+p.expansion*age*p.scale)*.5;
   const c=q.color.map((v,i)=>v+(q.end[i]-v)*t);
   let a=p.opacity*Math.pow(1-t,p.dissipation),k=0,v=q.v,f=0;
   if(kind==='flame'||kind==='burst'){k=1;size*=1.3+Math.sin(clock*12+seed*7)*p.distortion}
   if(['cloud','volume','vortex'].includes(kind)){k=3;a*=Math.min(1,t*8)}
   if(['rain','spark','drop'].includes(kind)&&p.name!=='hail'){
    k=2;v=q.v.map((n,i)=>(n+env.world.wind[i]*p.wind*Math.min(1,env.world.pressure))*(kind==='rain'?.018:.009));
   }
   if(kind==='ring'){k=4;f=p.orientation[0]*Math.PI/180}
   if(kind==='shard'||p.name==='falling-leaves'||p.name==='hail')k=5;
   if(kind==='grass'){
    const h=size*(.8+.28*Math.sin(seed*34));
    v=[h*(.12*Math.sin(clock*3+x[2])+p.env.wind[0]*.16),h,h*p.env.wind[2]*.16];
    push(x.map((n,i)=>n+v[i]),size*.085,v,6,q.color,1);continue;
   }
   if(kind==='vortex'&&p.name!=='wind'){
    const r=age*.24,phi=clock*4+seed*6.28;
    push([x[0]+Math.sin(phi)*r,x[1],x[2]+Math.cos(phi)*r],size,v,k,c,a,f,seed*43);
   }else push(x,size,v,k,c,a,f,seed*43);
  }
  for(const e of effects)if(e.kind==='arc'&&e.intensity>0){
   const seed=e.seed+Math.floor(e.t*e.rate),tilt=e.orientation[0]*Math.PI/180;
   let prev=e.position;
   for(let i=1;i<=18;i++){
    const dy=e.dimensions[1]*i/18,dx=Math.sin(i*53+seed*91)*e.dimensions[0]*.24*Math.sin(Math.PI*i/18);
    const end=[e.position[0]+dx*e.scale,e.position[1]+dy*Math.cos(tilt)*e.scale,e.position[2]+dy*Math.sin(tilt)*e.scale];
    const mid=prev.map((a,j)=>(a+end[j])/2),v=end.map((a,j)=>a-mid[j]);
    push(mid,e.size*e.scale*2,v,2,tint(e.endColor),.4*e.opacity);
    push(mid,e.size*e.scale*.4,v,2,tint(e.color),e.opacity);prev=end;
   }
  }
  flush(6);
  if(cull)gl.enable(gl.CULL_FACE);
  gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null);
  return {effectDraws:calls,effectInstances:total,effectCulled:culled,effectBufferBytes:batch.byteLength};
 }
 return {draw,dispose(){if(disposed)return;disposed=true;gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);gl.deleteProgram(program)}};
}

