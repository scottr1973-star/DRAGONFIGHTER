import {createRealmPass} from './post.mjs';
import {createTemporalPass} from './temporal.mjs';
/** Optional native finishing pass. Color input is tone-mapped sRGB, depth is hardware depth. */
import {contactBounce} from './bounce.mjs';
const vertex=`#version 300 es
out vec2 uv;
void main(){
 vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 uv=v;gl_Position=vec4(v*2.-1.,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
uniform sampler2D colorTex;
uniform highp sampler2D glowNear,glowMid,glowFar;
uniform bool encodedBloom;
vec3 bloomTap(highp sampler2D t,vec2 st){
 vec3 v=texture(t,st).rgb;
 return encodedBloom?v*v*32.:v;
}
vec3 acesFit(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
uniform highp sampler2D depthTex;
uniform vec2 planes;
uniform bool ortho;
uniform float focus,contactBounce,anamorphicFlare;
uniform vec3 finishParams;
in vec2 uv;out vec4 outputColor;
float distanceAt(vec2 st){
 float d=texture(depthTex,st).r;
 return ortho?mix(planes.x,planes.y,d):planes.x*planes.y/mix(planes.y,planes.x,d);
}
${contactBounce}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){
 vec2 size=vec2(textureSize(colorTex,0)),px=1./size;
 float z=distanceAt(uv);
 vec3 c=texture(colorTex,uv).rgb;
 // Only a shallow, local concavity casts contact shade. Reject depth
 // jumps on either side and fade the whole contribution beyond 8–20 m.
 float occlusion=0.;
 if(z<20.){
  float reach=clamp(size.y*.09/max(z,.25),1.,12.);
  for(int i=0;i<6;i++){
   float a=float(i)*2.399963;
   vec2 d=vec2(cos(a),sin(a))*px*reach*(.3+.14*float(i));
   vec2 dz=z-vec2(distanceAt(uv+d),distanceAt(uv-d));
   float valid=1.-smoothstep(.075,.22,max(abs(dz.x),abs(dz.y)));
   occlusion+=valid*smoothstep(.012,.085,dz.x+dz.y);
  }
  occlusion*=.095*(1.-smoothstep(8.,20.,z))/6.;
 }
 vec3 l=texture(colorTex,uv-vec2(px.x,0)).rgb,r=texture(colorTex,uv+vec2(px.x,0)).rgb;
 vec3 b=texture(colorTex,uv-vec2(0,px.y)).rgb,t=texture(colorTex,uv+vec2(0,px.y)).rgb;
 float edge=length(vec2(lum(l-r),lum(t-b)));
 c=mix(c,(l+r+b+t)*.25,smoothstep(.18,.7,edge)*.29);
 c*=1.-occlusion;
 if(contactBounce>0.)c=sqrt(c*c+contactBounce*reflectedFill(px,z,size.y,c));
 // Depth-aware thin lens approximation. Zero focus leaves gameplay sharp.
 if(focus>0.){
  float radius=clamp(abs(1./max(z,.2)-1./focus)*size.y*.038,0.,8.);
  vec3 sum=c;float weight=1.;
  for(int i=0;i<16;i++){
   float a=float(i)*2.399963;
   vec2 sampleUV=uv+vec2(sin(a),cos(a))*px*radius*sqrt((float(i)+.5)/16.);
   float distanceSample=distanceAt(sampleUV);
   float k=smoothstep(.6,.98,distanceSample/z);
   sum+=texture(colorTex,sampleUV).rgb*k;weight+=k;
  }
  c=mix(c,sum/weight,smoothstep(.4,1.8,radius));
 }
 // Scene color already has the camera response. Compress only the
 // additional light and combine in approximate linear display space.
 if(finishParams.x>0.){
  vec3 glow=.46*bloomTap(glowNear,uv)+.34*bloomTap(glowMid,uv)+.20*bloomTap(glowFar,uv);
  vec3 light=acesFit(glow*finishParams.x);
  c=sqrt(c*c+(1.-min(c*c,vec3(1.)))*light);
 }
 if(anamorphicFlare>0.){
  // Anamorphic horizontal streak from bright practical lights only.
  vec3 flare=vec3(0.);
  for(int i=1;i<=6;i++){
   float u=float(i)/6.;
   vec2 dx=vec2(px.x*size.y*.145*u*u,0.);
   vec3 a=texture(colorTex,uv+dx).rgb,b=texture(colorTex,uv-dx).rgb;
   flare+=(a*smoothstep(.81,.99,lum(a))+b*smoothstep(.81,.99,lum(b)))*(1.-u);
  }
  c+=anamorphicFlare*flare*vec3(.012,.021,.031);
 }
 if(finishParams.z>0.){
  if(finishParams.z==2.)c=mix(vec3(lum(c)),c,1.09);
  if(finishParams.z==3.)c=(mix(vec3(lum(c)),c,1.24)-.45)*1.12+.45;
  outputColor=vec4(c,1.);return;
 }
 // Cool shadows and a soft amber shoulder.
 float y=lum(c);
 c*=mix(vec3(.87,.99,1.12),vec3(1.06,1.,.93),smoothstep(.09,.76,y));
 c+=vec3(.012,.019,.027)*smoothstep(.01,.08,y)*(1.-smoothstep(.09,.36,y));
 vec2 v=uv-.5;
 c*=1.-.48*dot(v,v);
 c+=.07*c*(c-.42)*(1.-c);
 // Stable fine grain keeps flat panels from banding without temporal sparkle.
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 c+=grain*.012*smoothstep(.018,.16,lum(c));
 outputColor=vec4(c,1.);
}`;
function link(gl,fragment){
 const program=gl.createProgram();
 for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 return program;
}
export function createFilmPass(gl){
 const program=link(gl,fragment);
 const loc=name=>gl.getUniformLocation(program,name);
 const planes=loc('planes'),ortho=loc('ortho'),focal=loc('focus'),bounceLevel=loc('contactBounce'),flareLevel=loc('anamorphicFlare');
 gl.useProgram(program);gl.uniform1i(loc('colorTex'),0);gl.uniform1i(loc('depthTex'),1);
 const fbo=gl.createFramebuffer(),color=gl.createTexture(),depth=gl.createTexture();
 let bloom=null,realmPass=null,temporal=null;let width=0,height=0;
 function allocate(tex,format,layout,type,attachment,filter){
  gl.bindTexture(gl.TEXTURE_2D,tex);
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
  for(const k of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,filter);
  gl.texImage2D(gl.TEXTURE_2D,0,format,width,height,0,layout,type,null);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,attachment,gl.TEXTURE_2D,tex,0);
 }
 return {
  begin(w,h){
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
   if(w===width&&h===height)return;
   width=w;height=h;gl.activeTexture(gl.TEXTURE0);
   allocate(color,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,gl.COLOR_ATTACHMENT0,gl.LINEAR);
   allocate(depth,gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,gl.DEPTH_ATTACHMENT,gl.NEAREST);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete film framebuffer');
  },
  resolve(camera,focus,options,matrix,world){
   if(!matrix)temporal?.reset();
   const strength=Number.isFinite(options?.strength)?Math.max(0,Math.min(10,options.strength))*.06:.065;
   const threshold=Number.isFinite(options?.threshold)?Math.max(0,Math.min(16,options.threshold)):.78;
   const highlights=strength>0?(bloom??=createBloom(gl)).draw(color,width,height,threshold,!!world||!!options?.hdrHighlights):null;
   const base=world?(realmPass??=createRealmPass(gl)).draw(color,depth,width,height,world):color;
   const source=matrix?(temporal??=createTemporalPass(gl)).draw(base,depth,width,height,camera,matrix):base;
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);gl.useProgram(program);
   gl.viewport(0,0,width,height);
   gl.uniform1i(loc('encodedBloom'),!!bloom?.encoded);
   for(const [index,name] of ['glowNear','glowMid','glowFar'].entries()){
    gl.activeTexture(gl.TEXTURE2+index);
    gl.bindTexture(gl.TEXTURE_2D,highlights?.[index]??source);
    gl.uniform1i(loc(name),index+2);
   }
   gl.uniform3f(loc('finishParams'),strength,threshold,
    options?.profile?['cinema','reference','mobile','vivid'].indexOf(options.profile):0);
   gl.uniform1f(bounceLevel,options?.contactBounce??Number(focus>0));
   gl.uniform1f(flareLevel,options?.anamorphicFlare??Number(focus>0));
   gl.uniform1f(focal,focus);gl.uniform2f(planes,camera.near,camera.far);gl.uniform1i(ortho,camera.type==='orthographic');
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,depth);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,source);
   gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);
  },
  dispose(){bloom?.dispose();realmPass?.dispose();temporal?.dispose();gl.deleteTexture(color);gl.deleteTexture(depth);gl.deleteFramebuffer(fbo);gl.deleteProgram(program)}
 };
}


// Recover scene highlight energy before the realm LUT and temporal depth
// packing replace alpha. Decode each sample before filtering, since the
// logarithmic peak reserves alpha 1 for clear pixels and unlit geometry.
const bloomFragment=`#version 300 es
precision highp float;
uniform highp sampler2D image;
uniform bool encoded,peaks;
uniform int stage;
uniform float threshold;
in vec2 uv;
out vec4 result;
vec3 bright(ivec2 xy){
 vec4 tap=texelFetch(image,min(xy,textureSize(image,0)-1),0);
 vec3 c=tap.rgb*tap.rgb;
 float peak=max(max(c.r,c.g),c.b);
 if(peaks&&tap.a>.001&&tap.a<.995){
  float radiance=exp2(tap.a*5.);
  c*=radiance/max(.001,peak);
  peak=radiance;
 }
 return c*smoothstep(max(0.,threshold-.18),threshold+.18,peak);
}
vec3 sampleLight(vec2 st){
 vec3 value=texture(image,st).rgb;
 return encoded?32.*value*value:value;
}
void main(){
 vec3 c;
 if(stage==0){
  ivec2 at=ivec2(gl_FragCoord.xy)*2;
  c=.25*(bright(at)+bright(at+ivec2(1,0))+bright(at+ivec2(0,1))+bright(at+1));
 }else{
  // Bilinear pairs implement nine Gaussian taps per axis in five reads.
  vec2 delta=(stage==1?vec2(1,0):vec2(0,1))/vec2(textureSize(image,0));
  c=.227027*sampleLight(uv)
   +.316216*(sampleLight(uv+1.384615*delta)+sampleLight(uv-1.384615*delta))
   +.070270*(sampleLight(uv+3.230769*delta)+sampleLight(uv-3.230769*delta));
 }
 result=vec4(encoded?sqrt(max(c,vec3(0.))/32.):c,1.);
}`;
function createBloom(gl){
 const program=link(gl,bloomFragment);
 const encoded=!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
 const fbo=gl.createFramebuffer(),targets=Array.from({length:6},()=>gl.createTexture());
 const loc=name=>gl.getUniformLocation(program,name);
 let w=0,h=0;
 function pass(source,dest,width,height,stage,resize){
  if(resize){
   gl.bindTexture(gl.TEXTURE_2D,dest);
   gl.texImage2D(gl.TEXTURE_2D,0,encoded?gl.RGBA8:gl.RGBA16F,width,height,0,gl.RGBA,encoded?gl.UNSIGNED_BYTE:gl.HALF_FLOAT,null);
   for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  }
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,dest,0);
  if(resize&&gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete bloom framebuffer');
  gl.viewport(0,0,width,height);gl.bindTexture(gl.TEXTURE_2D,source);
  gl.uniform1i(loc('stage'),stage);gl.drawArrays(gl.TRIANGLES,0,3);
 }
 return {
  encoded,
  draw(color,width,height,threshold,peaks){
   const resize=w!==width||h!==height;
   gl.disable(gl.DEPTH_TEST);gl.useProgram(program);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
   gl.activeTexture(gl.TEXTURE0);gl.uniform1i(loc('image'),0);
   gl.uniform1i(loc('encoded'),encoded);gl.uniform1i(loc('peaks'),peaks);
   gl.uniform1f(loc('threshold'),threshold);
   let x=Math.ceil(width/2),y=Math.ceil(height/2);
   pass(color,targets[0],x,y,0,resize);
   for(let i=0;i<6;i+=2){
    pass(targets[i===0?0:i-2],targets[i+1],x,y,1,resize);
    pass(targets[i+1],targets[i],x,y,2,resize&&i!==0);
    x=Math.ceil(x/2);y=Math.ceil(y/2);
   }
   w=width;h=height;
   return [targets[0],targets[2],targets[4]];
  },
  dispose(){
   for(const target of targets)gl.deleteTexture(target);
   gl.deleteFramebuffer(fbo);gl.deleteProgram(program);
  }
 };
}
