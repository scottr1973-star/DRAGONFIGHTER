// Camera reprojection for static surfaces. The history alpha stores logarithmic view depth.
export function jitterProjection(matrix,w,h,frame){
 const out=new Float32Array(matrix);
 const [x,y]=[[0,-.167],[-.25,.167],[.25,-.389],[-.375,-.056],[.125,.278],[-.125,-.278],[.375,.056],[0,.389]][frame%8];
 for(let i=0;i<16;i+=4){out[i]+=out[i+3]*2*x/w;out[i+1]+=out[i+3]*2*y/h}
 return out;
}
export function createTemporalPass(gl){
 const program=gl.createProgram();
 const vs=`#version 300 es
 uniform mat4 current,previous;
 flat out mat4 reproject;
 out vec2 uv;
 void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
  reproject=previous*inverse(current);
 }`;
 const fs=`#version 300 es
 precision highp float;
 flat in mat4 reproject;
 in vec2 uv;
 out vec4 result;
 uniform sampler2D scene,history;
 uniform highp sampler2D depthMap;
 uniform bool valid;
 uniform vec2 limits;
 void main(){
  float d=texture(depthMap,uv).r;
  vec3 c=texture(scene,uv).rgb;
  float z=limits.x*limits.y/mix(limits.y,limits.x,d);
  result=vec4(c,log2(1.+z)/16.);
  if(!valid||d>=1.)return;
  vec4 clip=reproject*vec4(uv*2.-1.,d*2.-1.,1.);
  vec2 st=clip.xy/clip.w*.5+.5;
  if(clip.w<=0.||any(greaterThan(abs(st-.5),vec2(.5))))return;
  vec4 h=texture(history,st);
  if(abs(h.a-log2(1.+clip.w)/16.)>.004)return;
  vec2 px=1./vec2(textureSize(scene,0));
  vec3 low=c,high=c;
  for(int i=0;i<4;i++){
   vec2 o=i<2?vec2(i==0?1.:-1.,0.):vec2(0.,i==2?1.:-1.);
   vec3 v=texture(scene,uv+o*px).rgb;
   low=min(low,v);high=max(high,v);
  }
  vec3 prev=clamp(h.rgb,low-.006,high+.006);
  float trust=.83*(1.-smoothstep(.04,.37,length(prev-c))*.8);
  result.rgb=mix(c,prev,trust*(1.-smoothstep(.04,.20,length(uv-st))));
 }`;
 for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const loc=n=>gl.getUniformLocation(program,n);
 const fbo=gl.createFramebuffer(),pair=[gl.createTexture(),gl.createTexture()];
 let previous=null,w=0,h=0;
 return {
  reset(){previous=null},
  draw(color,depth,width,height,camera,matrix){
   gl.useProgram(program);gl.disable(gl.DEPTH_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
   gl.activeTexture(gl.TEXTURE0);
   if(w!==width||h!==height){
    previous=null;w=width;h=height;
    for(const tex of pair){
     gl.bindTexture(gl.TEXTURE_2D,tex);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
     for(const wrap of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,wrap,gl.CLAMP_TO_EDGE);
    }
   }
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,pair[1],0);
   gl.uniform1i(loc('valid'),!!previous);
   gl.uniformMatrix4fv(loc('previous'),false,previous??matrix);
   gl.uniformMatrix4fv(loc('current'),false,matrix);
   gl.uniform2f(loc('limits'),camera.near,camera.far);
   for(const [i,tex] of [color,depth,pair[0]].entries()){
    gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.uniform1i(loc(['scene','depthMap','history'][i]),i);
   }
   gl.viewport(0,0,w,h);gl.drawArrays(gl.TRIANGLES,0,3);
   previous=matrix;pair.reverse();return pair[0];
  },
  dispose(){pair.forEach(t=>gl.deleteTexture(t));gl.deleteFramebuffer(fbo);gl.deleteProgram(program)}
 };
}
