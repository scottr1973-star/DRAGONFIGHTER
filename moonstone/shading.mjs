const declarations=`precision highp float;
uniform mat4 modelMatrix,viewMatrix,modelViewMatrix,projectionMatrix;
uniform vec3 cameraPosition;
`;
const inputs=`layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=3) in vec4 color;
layout(location=4) in vec4 joints;
layout(location=5) in vec4 weights;
layout(location=6) in mat4 instanceMatrix;
layout(location=10) in vec3 instanceColor;
uniform mat3 normalMatrix;
`;
const vertex=`#include <common>
layout(location=12) in vec2 photoPatch;out vec2 branchCoord;out vec2 texCoord;out vec3 P,N;out vec4 tint;
uniform float pointSize;
#ifdef RIG
uniform mat4 bones[96];
#endif
void main(){
 vec3 transformed=position,objectNormal=normal;
 #include <begin_vertex>
 mat4 world=modelMatrix;
 tint=color;
 #ifdef INST
 world*=instanceMatrix;tint.rgb*=instanceColor;
 #endif
 #ifdef RIG
 world=bones[int(joints.x)]*weights.x+bones[int(joints.y)]*weights.y+bones[int(joints.z)]*weights.z+bones[int(joints.w)]*weights.w;
 #endif
 #include <worldpos_vertex>
 P=(world*vec4(transformed,1.)).xyz;
 N=transpose(inverse(mat3(world)))*objectNormal;
 branchCoord=photoPatch;texCoord=uv;
 vec4 eye=viewMatrix*vec4(P,1.);
 gl_Position=projectionMatrix*eye;
 gl_PointSize=clamp(pointSize/max(.01,-eye.z),1.,256.);
}`;
const fragment=`#include <common>
in vec2 branchCoord;in vec3 P,N;in vec4 tint;in vec2 texCoord;
uniform vec4 base,fog;
uniform mat4 shadowVP;
uniform highp sampler2D shadowTex;
uniform bool hasShadow;
float sunlight(vec3 n){
 if(!hasShadow)return 1.;
 vec3 q=(shadowVP*vec4(P+n*.045,1.)).xyz*.5+.5;
 float edge=max(abs(q.x-.5),abs(q.y-.5));
 if(edge>=.5||q.z<=0.||q.z>=1.)return 1.;
 vec2 texel=1./vec2(textureSize(shadowTex,0));
 float blocked=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)
  blocked+=step(texture(shadowTex,q.xy+vec2(x,y)*texel).r+.00012,q.z);
 return 1.-.86*blocked/9.*(1.-smoothstep(.4,.49,edge));
}
uniform sampler2D albedoTex,normalTex,metalTex,emissionTex,envTex,aoTex;
uniform vec2 tiling,offset,normalStrength;
uniform vec3 emission,sky,ground,sun,key;
uniform float rough,metal,exposure,cut,envGain,coat;
uniform float photoWeather,architectureGround,photoRelief;
float archHash(vec3 p){return fract(sin(dot(p,vec3(131.7,73.1,269.3)))*43758.5453);}
float archNoise(vec3 p){
 vec3 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(archHash(q),archHash(q+vec3(1,0,0)),f.x),mix(archHash(q+vec3(0,1,0)),archHash(q+vec3(1,1,0)),f.x),f.y),
 mix(mix(archHash(q+vec3(0,0,1)),archHash(q+vec3(1,0,1)),f.x),mix(archHash(q+vec3(0,1,1)),archHash(q+vec3(1,1,1)),f.x),f.y),f.z);
}
uniform bool unlit,hasNormal,hasEnv,particles;
uniform vec4 bulbs[8];uniform vec3 power[8];uniform int nLights;
void main(){
 vec2 tc=particles?gl_PointCoord:texCoord*tiling+offset;
 vec4 diffuseColor=texture(albedoTex,tc)*base*tint;
 if(photoWeather>0.){
  // Broad damp/no-damp variation and a gentle grounded patina. Fine
  // structure, color and material identity still come from the photograph.
  float variation=archNoise(P*.37)*.63+archNoise(P*1.11)*.37;
  float damp=1.-smoothstep(.1,3.3,P.y-architectureGround);
  diffuseColor.rgb*=mix(vec3(1.035),vec3(.68,.74,.65),photoWeather*(variation+.6*damp));
 }
 diffuseColor.a*=1.-smoothstep(.65,1.,length(branchCoord));
 if(diffuseColor.a<cut)discard;
 #include <color_fragment>
 vec3 totalEmissiveRadiance=emission*texture(emissionTex,tc).rgb;
 #include <emissivemap_fragment>
 float roughnessFactor=rough*texture(metalTex,tc).g;
 #include <roughnessmap_fragment>
 vec3 v=normalize(cameraPosition-P);
 vec3 n=length(N)>.00001?normalize(N):v;
 if(dot(n,v)<0.)n=-n;
 vec3 geometricNormal=n;
 if(hasNormal||photoRelief>0.){
  vec3 px=dFdx(P),py=dFdy(P);
  vec2 tx=dFdx(tc),ty=dFdy(tc);
  float determinant=tx.x*ty.y-tx.y*ty.x;
  if(abs(determinant)>1e-10){
   vec3 t=(px*ty.y-py*tx.y)*sign(determinant);
   vec3 b=(py*tx.x-px*ty.x)*sign(determinant);
   t-=n*dot(n,t);
   if(length(t)>1e-7&&length(b)>1e-7){
    t=normalize(t);b=normalize(cross(n,t))*sign(dot(cross(n,t),b));
    vec3 bump=vec3(0.,0.,1.);
    if(hasNormal)bump=texture(normalTex,tc).xyz*2.-1.;
    else{
     vec2 ds=2./vec2(textureSize(albedoTex,0));
     vec3 l=vec3(.299,.587,.114);
     float dx=dot(texture(albedoTex,tc+vec2(ds.x,0.)).rgb-texture(albedoTex,tc-vec2(ds.x,0.)).rgb,l);
     float dy=dot(texture(albedoTex,tc+vec2(0.,ds.y)).rgb-texture(albedoTex,tc-vec2(0.,ds.y)).rgb,l);
     bump=normalize(vec3(-dx*photoRelief,-dy*photoRelief,1.));
    }
    n=normalize(mat3(t,b,n)*vec3(bump.xy*normalStrength,bump.z));
   }
  }
 }
 float r=clamp(roughnessFactor,.06,1.),m=metal*texture(metalTex,tc).b;
 vec3 directSun=sun*sunlight(geometricNormal);
 vec3 diffuse=mix(ground,sky,n.y*.5+.5)*.32+directSun*max(dot(n,key),0.);
 for(int i=0;i<nLights;i++){
  vec3 d=bulbs[i].xyz-P;
  float f=max(0.,1.-length(d)/max(.001,bulbs[i].w));
  diffuse+=power[i]*max(0.,dot(n,normalize(d)))*f*f/(.08+dot(d,d));
 }
 vec3 h=normalize(v+key);
 float nv=clamp(dot(n,v),.001,1.),nl=max(dot(n,key),0.),nh=max(dot(n,h),0.);
 vec3 albedo=pow(max(vec3(0.),diffuseColor.rgb),vec3(2.2));
 vec3 f0=mix(vec3(.04),albedo,m);
 vec3 F=f0+(1.-f0)*pow(1.-clamp(dot(v,h),0.,1.),5.);
 float a2=r*r*r*r,den=nh*nh*(a2-1.)+1.;
 float D=a2/(3.14159*den*den+.000001),k=(r+1.)*(r+1.)*.125;
 float G=nv/(nv*(1.-k)+k)*nl/(nl*(1.-k)+k);
 vec3 lit=albedo*(1.-F)*diffuse*(1.-m)*.54+F*directSun*D*G/(4.*nv);
 vec3 dir=reflect(-v,n);
 vec3 env=mix(ground,sky,.5+.5*dir.y);
 if(hasEnv)env=pow(textureLod(envTex,vec2(atan(dir.z,dir.x)*.159155+.5,asin(clamp(dir.y,-1.,1.))*.31831+.5),r*7.).rgb,vec3(2.2));
 lit+=env*envGain*(f0+(1.-f0)*pow(1.-nv,5.))*(.4-.2*r);
 lit+=coat*.04*(env+directSun*pow(nh,210.));
 lit=(lit*texture(aoTex,tc).r+totalEmissiveRadiance)*exposure;
 lit=clamp((lit*(2.51*lit+.03))/(lit*(2.43*lit+.59)+.14),0.,1.);
 vec3 result=unlit?diffuseColor.rgb:pow(lit,vec3(1./2.2));
 pixel=vec4(mix(fog.rgb,result,exp(-pow(fog.a*length(cameraPosition-P),2.))),diffuseColor.a);
}`;
export function sources(m,flags=""){
 const s={vertexShader:m.vertexShader||vertex,fragmentShader:m.fragmentShader||fragment,uniforms:m.uniforms||{}};
 m.onBeforeCompile?.(s);
 const prepare=(src,stage)=>("#version 300 es\n"+flags+declarations+(stage?inputs:"out vec4 pixel;\n")+src)
 .replace(/#include <\w+>/g,"").replace(/\bvarying\b/g,stage?"out":"in").replace(/\btexture2D\b/g,"texture").replace(/\bgl_FragColor\b/g,"pixel");
 return [prepare(s.vertexShader,true),prepare(s.fragmentShader,false),s.uniforms];
}
