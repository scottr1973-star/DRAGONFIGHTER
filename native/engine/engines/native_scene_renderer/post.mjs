// Post-Processing. Render targets store display RGB and logarithmic pre-ACES highlights in alpha.
import {atmosphereShader} from './atmosphere.mjs';
import {cloudShader} from './clouds.mjs';
export const realms={lunar:[.966,1,1.043,1.055],alpine:[1,.995,.953,1.06],dusk:[1.085,.961,.905,1.04],neutral:[1,1,1,1]};
export function gradeLUT(realm){
 if(!Object.hasOwn(realms,realm))throw Error('Unknown realm grade');
 const tone=realms[realm],pixels=new Uint8Array(16**3*4);
 for(let i=0;i<4096;i++){
  const rgb=[i%16,(i>>4)%16,i>>8].map(x=>x/15);
  const y=rgb[0]*.213+rgb[1]*.715+rgb[2]*.072;
  for(let j=0;j<3;j++){
   const x=(rgb[j]-y)*tone[3]+y;
   pixels[i*4+j]=Math.round(255*Math.max(0,Math.min(1,x*(1+(tone[j]-1)*(1-x)))));
  }
  pixels[i*4+3]=255;
 }
 return pixels;
}
const vertex=`#version 300 es
uniform mat4 vp;
out vec2 uv;
flat out mat4 invVP;
void main(){
 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 invVP=inverse(vp);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 uv;
flat in mat4 invVP;
uniform sampler2D image;
uniform highp sampler2D zmap;
uniform highp sampler3D lut;
uniform float speed,air;
uniform vec3 eye,sun;
out vec4 outputColor;
${atmosphereShader}
${cloudShader}
vec3 aces16(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
 vec4 source=texture(image,uv);
 float depth=texture(zmap,uv).r;
 vec3 c=source.rgb;
 if(air>0.||cloud.z>0.){
  vec4 world=invVP*vec4(uv*2.-1.,depth*2.-1.,1.);
  vec3 delta=world.xyz/world.w-eye;
  vec3 ray=normalize(delta);
  vec3 sky=sky16(ray,sun);
  float distanceToEye=length(delta);
  float valley=exp(-.043*max(0.,eye.y+delta.y*.5));
  float haze=1.-exp(-air*distanceToEye*(.24+valley));
  vec3 layer=depth>=1.?sky:mix(c*c,min(sky,vec3(.72,.79,.94)),haze);
  vec3 clouded=banks16(layer,eye,ray,sun,distanceToEye);
  c=sqrt(max(vec3(0.),depth>=1.?aces16(clouded):clouded));
 }
 if(speed>.001&&depth<1.){
  vec2 delta=(.5-uv)*min(speed/120.,1.)*.049;
  vec3 sum=vec3(0.);
  for(int i=1;i<=6;i++)sum+=texture(image,uv+delta*float(i)/6.).rgb;
  c=mix(c,sum/6.,smoothstep(.06,.54,length(uv-.5))*.59);
 }
 outputColor=vec4(texture(lut,clamp(c,0.,1.)*(15./16.)+.03125).rgb,1.);
}`;
export function createRealmPass(gl){
 const program=gl.createProgram(),target=gl.createTexture(),lut=gl.createTexture(),frame=gl.createFramebuffer();
 let w=0,h=0,grade;
 for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const loc=n=>gl.getUniformLocation(program,n);
 return {
  draw(color,depth,width,height,{matrix,eye,sun,quality,seconds,airDensity,clouds,realm,speed}){
   gl.bindFramebuffer(gl.FRAMEBUFFER,frame);gl.viewport(0,0,width,height);gl.disable(gl.DEPTH_TEST);gl.useProgram(program);
   gl.activeTexture(gl.TEXTURE0);
   if(width!==w||height!==h){
    w=width;h=height;gl.bindTexture(gl.TEXTURE_2D,target);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    for(const wrap of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,wrap,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target,0);
   }
   gl.bindTexture(gl.TEXTURE_2D,color);gl.uniform1i(loc('image'),0);
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,depth);gl.uniform1i(loc('zmap'),1);
   gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_3D,lut);gl.uniform1i(loc('lut'),2);
   if(realm!==grade){
    gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,16,16,16,0,gl.RGBA,gl.UNSIGNED_BYTE,gradeLUT(realm));grade=realm;
   }
   gl.uniformMatrix4fv(loc('vp'),false,matrix);
   gl.uniform3fv(loc('eye'),eye);gl.uniform3fv(loc('sun'),sun);gl.uniform3fv(loc('cloud'),clouds);
   gl.uniform1i(loc('quality'),quality);gl.uniform1f(loc('clockTime'),seconds);
   gl.uniform1f(loc('speed'),speed);gl.uniform1f(loc('air'),airDensity);
   gl.drawArrays(gl.TRIANGLES,0,3);return target;
  },
  dispose(){gl.deleteTexture(target);gl.deleteTexture(lut);gl.deleteFramebuffer(frame);gl.deleteProgram(program)}
 };
}

