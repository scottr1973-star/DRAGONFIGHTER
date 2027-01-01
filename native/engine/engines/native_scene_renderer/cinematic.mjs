import {createResidencyBudget} from '../native_scene/relevance.mjs';
import {packAttribute,instanceBlock,lampStorage} from './storage.mjs';
import {windVertex} from './vegetation.mjs';
export {createConifer} from './vegetation.mjs';
import {refineHeightfield} from './tessellation.mjs';
import {environmentGLSL} from './probe.mjs';
export {captureTerrainProbe} from './probe.mjs';
export {cameraRail,easeShot} from './motion.mjs';
export {createErosionField} from './erosion.mjs';
export {createCameraRig,installQA} from './rig.mjs';
export {sunPosition} from './atmosphere.mjs';
export {footprintMinimum,surfaces} from './surfaces.mjs';
import {surfaceShader,budgetLights,surfaceIndex} from './surfaces.mjs';
import {jitterProjection} from './temporal.mjs';
import {createFilmPass} from './film.mjs';
import {createVehiclePass} from '../native_scene/vehicle.mjs';
import {createRacingEffectsPass} from './racing-effects.mjs';
import {createEnvironmentPass} from '../environment/webgl.mjs';
/** Native cinematic scene and vehicle renderer. */
import {collectNativeScene,nativeCamera} from '../native_scene/index.mjs';
const VERT=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 texCoord;
layout(location=3) in mat4 instanceWorld;
uniform mat4 uViewProjection,uWorld;uniform bool uInstanced;
out vec3 p,n;out vec2 uv;
${windVertex}
void main(){mat4 world=uInstanced?instanceWorld:uWorld;vec4 w=bendBranches(world,position);p=w.xyz;vec3 a=world[0].xyz,b=world[1].xyz,c=world[2].xyz;n=(cross(b,c)*normal.x+cross(c,a)*normal.y+cross(a,b)*normal.z)*sign(dot(a,cross(b,c)));uv=texCoord;gl_Position=uViewProjection*w;}`;
const FRAG=`#version 300 es
precision highp float;
in vec3 p,n;in vec2 uv;out vec4 outColor;
uniform vec3 uColor,uEmissive,uEye,uView;
uniform float uMist,uPlane;
uniform vec3 uPlaneNormal;
uniform sampler2D uEnvMap;
uniform bool uHasEnv;
vec3 skyRadiance(vec3 d,float roughness){
 vec2 st=vec2(atan(d.x,-d.z)*.159154943+.5,.5-asin(clamp(d.y,-1.,1.))*.318309886);
 float level=log2(max(1.,float(textureSize(uEnvMap,0).x)*roughness*roughness*.18));
 return textureLod(uEnvMap,st,level).rgb;
}
uniform vec4 uWetRoad; // wetness, roughness, normal distortion, height tolerance
uniform sampler2D uDeposits;
uniform vec3 uDepositOrigin;
uniform int uMirror;
uniform sampler2D uReflection;
uniform vec2 uResolution;
uniform float uMetal,uRough,uTile,uRelief,uExposure,uInteriorAmbient;
uniform bool uTextured,uOrtho,uUnlit,uSelected,uInterior,uSurfaceData,uShadows;
uniform sampler2D uAtlas,uSurface,uGeology;
uniform float uAlphaCutoff;
uniform highp sampler2DArray uShadow;
uniform mat4 uFarVP;
uniform vec3 uShadowCenter;
uniform float uShadowRange;
uniform bool uCascades;
uniform int uLocalCount;
uniform vec4 uLocalPos[18],uLocalRGB[18],uLocalCone[18];
uniform bool uGeologyEnabled;
uniform vec4 uGeologyBounds;
uniform int uProjection,uPointCount,uBlockerCount,uQuality;
uniform vec3 uBlockMin[10],uBlockMax[10];
uniform highp sampler2DArray uLampDepth;
uniform mat4 uLampVP[6];
uniform int uLampEnabled[6];
uniform float uLampTexel;
uniform highp sampler3D uBounceField;
uniform vec3 uBounceMin,uBounceMax,uBounceSize;
uniform float uBounceRange;
uniform bool uBounceEnabled;
uniform vec3 uInteriorMin,uInteriorMax,uSun,uSunColor;
uniform vec4 uLights[6],uLightColors[6];
uniform mat4 uShadowVP;
uniform vec2 uShadowTexel;
${environmentGLSL}
uniform sampler2D uPackedPBR;
uniform bool uPBR,uHDR;
const float PI=3.14159265;
vec3 srgb(vec3 x){return mix(12.92*x,1.055*pow(max(x,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),x));}
vec3 filmic(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
vec4 projected(sampler2D tex,vec3 N,float tile){
 if(uProjection==1||uProjection==4){vec3 absN=abs(N);if(uQuality==0){if(absN.y>=max(absN.x,absN.z))return texture(tex,p.xz/tile);if(absN.x>=absN.z)return texture(tex,p.zy/tile);return texture(tex,p.xy/tile);}vec3 w=pow(absN,vec3(5.));w/=max(dot(w,vec3(1.)),.00001);
 if(w.y>.995)return texture(tex,p.xz/tile);
 if(w.x>.995)return texture(tex,p.zy/tile);
 if(w.z>.995)return texture(tex,p.xy/tile);
 return texture(tex,p.zy/tile)*w.x+texture(tex,p.xz/tile)*w.y+texture(tex,p.xy/tile)*w.z;}
 return texture(tex,uProjection>=2?vec2(uv.x,1.-uv.y):uv);
}
vec3 surfaceGradient(vec3 N,float h){
 vec3 dx=dFdx(p),dy=dFdy(p),r1=cross(dy,N),r2=cross(N,dx);
 float det=dot(dx,r1);
 vec3 grad=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
 return normalize(max(abs(det),1e-10)*N-grad);
}
float shadowSample(vec2 st,float layer){
 return texture(uShadow,vec3(st,layer)).r;
}
float sunCascade(vec3 N,mat4 vp,float layer,float span){
 float slope=1.-clamp(dot(N,uSun),0.,1.);
 float texel=span*2.*uShadowTexel.x;
 vec4 q=vp*vec4(p+N*min(.32,texel*(.3+1.25*slope)),1.);
 vec3 s=q.xyz/q.w*.5+.5;
 if(s.x<=0.||s.x>=1.||s.y<=0.||s.y>=1.||s.z<=0.||s.z>=1.)return 1.;
 float bias=(.006+min(.24,texel*(.13+.65*slope)))/399.9,sum=0.;
 if(uQuality==0)return step(s.z-bias,shadowSample(s.xy,layer));
 if(uQuality==2){
  // Estimate penumbra from the depth separation of the closest blockers.
  float gap=0.;
  for(int i=0;i<4;i++){
   vec2 offset=vec2(i<2?-.8:.8,(i%2)==0?-.8:.8);
   gap=max(gap,s.z-bias-shadowSample(s.xy+offset*uShadowTexel,layer));
  }
  float radius=.83+min(2.35,gap*62.);
  for(int i=0;i<16;i++){
   float a=float(i)*2.399963;
   vec2 delta=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/16.)*radius;
   sum+=step(s.z-bias,shadowSample(s.xy+delta*uShadowTexel,layer));
  }
  return sum/16.;
 }
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)
 sum+=step(s.z-bias,shadowSample(s.xy+vec2(float(i),float(j))*uShadowTexel,layer));
 return sum/9.;
}
float shadow(vec3 N){
 if(!uShadows)return 1.;
 if(!uCascades)return sunCascade(N,uShadowVP,0.,uShadowRange);
 float d=length(p-uShadowCenter);
 if(d>=160.)return 1.;
 if(d<25.)return sunCascade(N,uShadowVP,0.,28.);
 float farShade=sunCascade(N,uFarVP,1.,160.);
 if(d>=28.)return mix(farShade,1.,smoothstep(152.,160.,d));
 return mix(sunCascade(N,uShadowVP,0.,28.),farShade,smoothstep(25.,28.,d));
}
float localVisibility(vec3 start,vec3 endpoint){
 vec3 direction=endpoint-start;
 vec3 inv=1./(mix(vec3(-1.),vec3(1.),step(vec3(0.),direction))*max(abs(direction),vec3(1e-7)));
 for(int i=0;i<10;i++){if(i>=uBlockerCount)break;
  vec3 a=(uBlockMin[i]-start)*inv,b=(uBlockMax[i]-start)*inv;
  vec3 lo=min(a,b),hi=max(a,b);
  float near=max(max(lo.x,lo.y),lo.z),far=min(min(hi.x,hi.y),hi.z);
  if(far>=max(near,.025)&&near<.98&&far>.025)return 0.;
 }return 1.;
}
// Depth is rendered from each authored fixture against the current real scene.
float lampVisibility(int i,vec3 N,vec3 L){
 vec4 q=uLampVP[i]*vec4(p+N*.028,1.);
 if(q.w<=0.)return 0.;
 vec3 s=q.xyz/q.w*.5+.5;
 if(s.z<=0.||s.z>=1.||any(lessThanEqual(s.xy,vec2(0.)))||any(greaterThanEqual(s.xy,vec2(1.))))return 0.;
 float cone=1.-smoothstep(.37,.49,length(s.xy-.5));
 if(cone<=0.)return 0.;
 float bias=.00035+.0007*(1.-max(dot(N,L),0.));
 if(uQuality==0)return cone*step(s.z-bias,texture(uLampDepth,vec3(s.xy,float(uLampEnabled[i]-1))).r);
 float sum=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  sum+=step(s.z-bias,texture(uLampDepth,vec3(s.xy+vec2(float(x),float(y))*uLampTexel*1.35,float(uLampEnabled[i]-1))).r);
 }
 return cone*sum/9.;
}
// Six directional hemispherical averages, padded to prevent cross-lobe filtering.
vec3 bounceLobe(vec3 grid,int lobe){
 vec3 uvw=(grid+vec3(.5,.5,1.5+float(lobe)*(uBounceSize.z+2.)))/vec3(uBounceSize.xy,(uBounceSize.z+2.)*6.);
 return texture(uBounceField,uvw).rgb*uBounceRange;
}
vec3 bounceIrradiance(vec3 direction,vec3 position){
 vec3 grid=clamp((position-uBounceMin)/(uBounceMax-uBounceMin),0.,1.)*(uBounceSize-1.);
 vec3 w=direction*direction;
 return bounceLobe(grid,direction.x>=0.?0:1)*w.x+bounceLobe(grid,direction.y>=0.?2:3)*w.y+bounceLobe(grid,direction.z>=0.?4:5)*w.z;
}
vec3 brdf(vec3 N,vec3 V,vec3 L,vec3 base,float metal,float rough,vec3 energy){
 float nl=max(dot(N,L),0.);
 if(nl<=0.)return vec3(0.);
 if(uQuality==0){
  vec3 H=normalize(L+V);float spec=pow(max(dot(N,H),0.),mix(48.,3.,rough));
  return (base*(1.-metal)/PI+mix(vec3(.04),base,metal)*spec*.22)*energy*nl;
 }
 vec3 H=normalize(L+V);float nv=max(dot(N,V),.001),nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);
 float a=rough*rough,a2=a*a,den=nh*nh*(a2-1.)+1.;
 float D=a2/max(PI*den*den,1.e-11),k=(rough+1.)*(rough+1.)/8.;
 float G=nv/(nv*(1.-k)+k)*nl/max(nl*(1.-k)+k,.001);
 vec3 f0=mix(vec3(.04),base,metal),F=f0+(1.-f0)*pow(1.-vh,5.);
 vec3 diff=(1.-F)*(1.-metal)*base/PI;
 return (diff+D*G*F/max(4.*nv*max(nl,.001),.001))*energy*nl;
}
${surfaceShader}
void main(){
 if(uMirror==1&&dot(p,uPlaneNormal)<=uPlane+.001)discard;
 vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.),base=uColor,geometryNormal=N;
 if(uTextured){
  vec4 texel=projected(uAtlas,N,uTile);
  if(uAlphaCutoff>=0.&&texel.a<uAlphaCutoff)discard;
  base=texel.rgb;
  if(uProjection==1||uProjection==4)base*=mix(vec3(1.),uColor,.13);
  if(uProjection==4&&uGeologyEnabled){
   vec2 g=(p.xz-uGeologyBounds.xy)/(uGeologyBounds.zw-uGeologyBounds.xy);
   base*=mix(.72,1.50,texture(uGeology,clamp(g,0.,1.)).r);
  }
  if(uProjection==4&&uQuality>0){vec2 rotated=mat2(.80,.60,-.60,.80)*p.xz;vec3 broad=texture(uAtlas,rotated/(uTile*7.5)).rgb;base=mix(base,broad,.19);}
 }
 if(uUnlit){
   if(uProjection==3){
     // Feather the director's original distant planet crop into space; no rectangular border.
     float edge=smoothstep(0.,.075,min(uv.x,1.-uv.x))*smoothstep(0.,.15,uv.y)*smoothstep(0.,.065,1.-uv.y);
     if(edge<.003)discard;
     base=mix(vec3(0.),base,edge);
   }
   outColor=vec4(srgb(clamp(base,0.,1.)),1.);return;
 }
 float rough=clamp(uRough,.12,1.),metal=clamp(uMetal,0.,1.),ao=1.;
 if(uSurfaceData){
  vec4 data=projected(uSurface,N,uTile);
  // A detail octave suppresses repetition without offsetting the true surface silhouette.
  vec4 detail=uQuality==2?projected(uSurface,N,uTile*.19):data;
  float h=(data.r*.92+detail.r*.08)*uRelief;
  if(uQuality>0)N=surfaceGradient(N,h);
  rough=clamp(mix(rough,data.g,.42),.12,1.);
  ao=data.b;
  base*=mix(.82,1.12,detail.r);
 }
 if(uDepositOrigin.z>0.&&geometryNormal.y>.42){
  vec2 tile=(p.xz-uDepositOrigin.xy)/64.;
  if(all(greaterThan(tile,vec2(.01)))&&all(lessThan(tile,vec2(.99)))){
   vec4 layer=texture(uDeposits,tile);
   float local=1.-smoothstep(.06,.24,abs(p.y-uEye.y-(layer.a-.5)*64.));
   float wet=smoothstep(.005,.32,layer.r)*local;
   base=mix(base,base*.45,wet);
   rough=mix(rough,.13,wet);
   base=mix(base,vec3(.74,.84,.92),smoothstep(.0,.27,layer.g)*local);
   rough=mix(rough,.93,smoothstep(.0,.34,layer.g+layer.b)*local);
  }
 }
 vec3 V=uOrtho?uView:normalize(uEye-p);
 bool inside=uInterior&&all(greaterThan(p,uInteriorMin))&&all(lessThan(p,uInteriorMax));
 if(uQuality>0||uFinish==4)detail16(base,N,metal,rough,ao);
 if(uPBR){
  vec4 map=projected(uPackedPBR,geometryNormal,uTile);
  vec2 xy=map.rg*2.-1.;
  vec3 T=normalize(cross(abs(N.y)>.95?vec3(0,0,1):vec3(0,1,0),N));
  if(uProjection==2){
   vec3 tu=dFdx(p)*dFdy(uv.y)-dFdy(p)*dFdx(uv.y);
   float det=dFdx(uv.x)*dFdy(uv.y)-dFdy(uv.x)*dFdx(uv.y);
   if(abs(det)>1e-10&&length(tu)>.000001)T=normalize(tu)*sign(det);
  }
  N=normalize(N*sqrt(max(.001,1.-dot(xy,xy)))+T*xy.x+cross(N,T)*xy.y);
  metal=map.b;ao=map.a;if(uSurfaceData)rough=clamp(projected(uSurface,geometryNormal,uTile).g,.08,1.);
 }
 // A negative wetness selects legacy ground reflections. Explicit road
 // receivers can use UV, world or untextured materials without affecting rivers.
 float roadFilm=0.;
 if(uMirror==2&&uFinish!=2&&uWetRoad.x>0.){
  float altitude=abs(dot(p,uPlaneNormal)-uPlane);
  roadFilm=uWetRoad.x*smoothstep(.91,.99,dot(geometryNormal,uPlaneNormal))
    *(1.-smoothstep(.5*uWetRoad.w,uWetRoad.w,altitude));
  rough=mix(rough,max(.04,uWetRoad.y),roadFilm);
  base*=1.-.23*roadFilm;
 }
 float sh=dot(N,uSun)>0.?shadow(geometryNormal):0.;
 // Environment approximation: black lunar sky, regolith hemisphere and room bounce.
 vec3 reflected=reflect(-V,N),f0=mix(vec3(.04),base,metal);
 vec3 groundBounce=vec3(.105,.101,.091);
 vec3 bounce=mix(vec3(.035,.032,.029),groundBounce,max(N.y,0.));
 float roomEdge=min(min(p.x-uInteriorMin.x,uInteriorMax.x-p.x),min(p.z-uInteriorMin.z,uInteriorMax.z-p.z));
 float contact=inside?mix(.64,1.,smoothstep(.025,.48,min(max(roomEdge,0.),max(p.y-uInteriorMin.y,0.)))):1.;
 vec3 irradiance=inside?mix(vec3(.60,.69,.79),vec3(1.,.91,.79),max(-N.y,0.))*uInteriorAmbient*contact:bounce;
 vec3 specEnv=inside?vec3(.64,.76,.88)*uInteriorAmbient*mix(.65,1.4,max(reflected.y,0.)):mix(groundBounce,vec3(.002,.003,.006),smoothstep(-.20,.26,reflected.y));
 if(!inside&&uAir>0.){
  irradiance+=sky16(N,uSun)*.52;
  specEnv=mix(specEnv,sky16(reflected,uSun),smoothstep(-.18,.12,reflected.y));
 }
 if(inside&&uBounceEnabled){
  vec3 samplePosition=p+geometryNormal*.10;
  irradiance+=bounceIrradiance(N,samplePosition);
  // Broaden the reflected lobe toward the normal on matte surfaces.
  if(uQuality>0){
   vec3 lobe=normalize(mix(reflected,N,rough*rough));
   specEnv+=bounceIrradiance(lobe,samplePosition)*.8;
  }
 }
 // Rough surfaces lose grazing contrast. Reserve reflected energy before diffuse.
 if(!inside&&uHasProbe&&uQuality>0&&rough<.89)specEnv=mix(specEnv,roughReflection(reflected,N,rough),.87);
 if(!inside&&uHasEnv){
  specEnv=skyRadiance(reflected,rough);
  vec3 T=normalize(cross(N,abs(N.y)<.95?vec3(0,1,0):vec3(1,0,0))),B=cross(N,T);
  irradiance=.25*(skyRadiance(normalize(N+T),1.)+skyRadiance(normalize(N-T),1.)+
                   skyRadiance(normalize(N+B),1.)+skyRadiance(normalize(N-B),1.));
 }
 float grazing=pow(1.-clamp(dot(N,V),0.,1.),5.);
 vec3 fresnel=f0+(max(vec3(1.-rough),f0)-f0)*grazing;
 vec3 lit=base*irradiance*ao*(1.-metal)*(1.-fresnel)+specEnv*fresnel*ao*mix(.9,.5,rough);
 lit+=brdf(N,V,uSun,base,metal,rough,uSunColor)*sh;
 for(int i=0;i<6;i++){if(i>=uPointCount)break;
  vec3 d=uLights[i].xyz-p;float r=uLights[i].w,d2=dot(d,d);
  if(d2>=r*r||dot(N,d)<=0.)continue;
  float dist=sqrt(d2),fall=max(0.,1.-dist/r);vec4 lamp=uLightColors[i];
  vec3 L=d/max(dist,.001);
  float visibility=uLampEnabled[i]!=0?lampVisibility(i,geometryNormal,L):localVisibility(p+geometryNormal*.045,uLights[i].xyz);
  if(visibility>0.)lit+=brdf(N,V,L,base,metal,rough,lamp.rgb*fall*fall*lamp.a)*visibility;
 }
 // Unshadowed street pools and cone projectors have a separate fixture budget.
 for(int i=0;i<18;i++){
  if(i>=uLocalCount)break;
  vec3 ray=uLocalPos[i].xyz-p;
  float d2=dot(ray,ray),r=uLocalPos[i].w;
  if(d2>=r*r||dot(ray,N)<=0.)continue;
  vec3 L=ray*inversesqrt(max(d2,1.e-10));
  vec4 cone=uLocalCone[i],rgb=uLocalRGB[i];
  float a=cone.w<0.?1.:smoothstep(cone.w,mix(cone.w,1.,.45),dot(-L,cone.xyz));
  float fall=1.-d2/(r*r);
  if(a>0.)lit+=brdf(N,V,L,base,metal,rough,rgb.rgb*(rgb.a*a*fall*fall/(1.+d2*.25)));
 }
 lit+=uEmissive*1.7;
 // Single-scattering approximation for local fixtures in a uniform medium.
 // The integral of 1/(r^2 + core^2) along the eye segment is analytic.
 if(uMist>0.&&!uOrtho){
  float path=length(p-uEye),transmission=exp(-uMist*path);
  vec3 scatter=vec3(.026,.058,.091)*(1.-transmission);
  for(int i=0;i<6;i++){
   if(i>=uPointCount)break;
   vec3 delta=uLights[i].xyz-uEye;
   float depth=dot(delta,-V);
   if(depth<=0.||depth>path+.1)continue;
   float radial=length(delta+depth*V);
   float radius=uLights[i].w*.45;
   if(radial>=radius)continue;
   float core=sqrt(.065+radial*radial);
   float integral=(atan((path-depth)/core)+atan(depth/core))/core;
   vec4 lamp=uLightColors[i];
   scatter+=lamp.rgb*lamp.a*integral*uMist*.075*exp(-depth*uMist)*(1.-smoothstep(0.,radius,radial));
  }
  lit=lit*transmission+scatter;
 }
 if(uMirror==1){
  // Store square-root encoded linear radiance with four stops of headroom.
  outColor=vec4(sqrt(clamp(lit/16.,0.,1.)),1.);return;
 }
 bool groundMirror=uWetRoad.x<0.&&uProjection==4&&abs(p.y-uPlane)<.01&&geometryNormal.y>.99;
 if(uMirror==2&&uFinish!=2&&(groundMirror||roadFilm>0.)){
  vec2 coord=gl_FragCoord.xy/uResolution;
  coord.x=1.-coord.x;
  coord+=(groundMirror?N.xz:(N-uPlaneNormal).xz)*(groundMirror?vec2(.12,.22):vec2(uWetRoad.z));
  float lod=clamp(rough*6.-.75,0.,4.);
  vec3 m=textureLod(uReflection,coord,lod).rgb;
  lit+=16.*m*m*fresnel*ao*(1.-rough*.65)*(groundMirror?1.:roadFilm);
 }
 lit=finish16(lit,base,V,N,sh);
 vec3 c=filmic(max(lit,vec3(0.))*uExposure);
 if(uSelected)c=mix(c,vec3(.12,.82,.73),.30);
 float peak=max(max(lit.r,lit.g),lit.b)*uExposure;
 outColor=vec4(srgb(c),uHDR?min(.98,log2(max(1.,peak))/5.):1.);
}`;
const SHADOW_VERT=`#version 300 es
layout(location=0) in vec3 position;
layout(location=2) in vec2 texCoord;
out vec2 shadowUV;
layout(location=3) in mat4 instanceWorld;
uniform mat4 uViewProjection,uWorld;uniform bool uInstanced;
${windVertex}
void main(){shadowUV=texCoord;gl_Position=uViewProjection*bendBranches(uInstanced?instanceWorld:uWorld,position);}`;
const SHADOW_FRAG=`#version 300 es
precision highp float;
in vec2 shadowUV;uniform sampler2D uShadowAtlas;uniform float uAlphaCutoff;
void main(){if(uAlphaCutoff>=0.&&texture(uShadowAtlas,vec2(shadowUV.x,1.-shadowUV.y)).a<uAlphaCutoff)discard;}`;
const rgb=s=>[1,3,5].map(i=>{const x=parseInt(s.slice(i,i+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});
const equal=(a,b)=>a&&a.length===b.length&&b.every((v,i)=>a[i]===v);
export function nativeLampShadowCamera(light,spot){
 if(!Array.isArray(light)||light.length!==4||!light.every(Number.isFinite)||light[3]<=.20||
 !spot||!Array.isArray(spot.direction)||spot.direction.length!==3||!spot.direction.every(Number.isFinite)||
 Math.hypot(...spot.direction)<.001||!Number.isFinite(spot.fov)||spot.fov<30||spot.fov>150)throw Error('Invalid projected lamp');
 const eye=light.slice(0,3),direction=spot.direction.map(v=>v/Math.hypot(...spot.direction));
 return nativeCamera({eye,target:eye.map((v,i)=>v+direction[i]),up:Math.abs(direction[1])>.95?[0,0,1]:[0,1,0],fov:spot.fov,near:.10,far:light[3]});
}
export function createCinematicRenderer(canvas,{pixelRatio=1,antialias=true,preserveDrawingBuffer=false,projectedTextures={},foliage=[],tessellation={},probe=null,envMap=null,terrainField=null,clearColor=[.035,.055,.079],shadowSize=2048,sun=[-.64,.46,-.61],sunColor=[3.8,3.55,3.25],exposure=1.15}={}){
 if(!Number.isFinite(pixelRatio)||pixelRatio<=0||pixelRatio>3)throw Error('Invalid render pixel ratio');
 if(!Array.isArray(clearColor)||clearColor.length!==3||!clearColor.every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('Invalid clear color');
 if(!Number.isInteger(shadowSize)||shadowSize<512||shadowSize>4096||!Array.isArray(sun)||sun.length!==3||!sun.every(Number.isFinite)||Math.hypot(...sun)<.001||!Array.isArray(sunColor)||sunColor.length!==3||!sunColor.every(v=>Number.isFinite(v)&&v>=0)||!Number.isFinite(exposure)||exposure<=0)throw Error('Invalid lighting settings');
 const sunDir=sun.map(v=>v/Math.hypot(...sun));
 const sources=new Map(Object.entries(projectedTextures));
 for(const [id,t] of sources){
  const invalid=field=>{throw Error('Invalid projected texture: '+id+' ('+field+')')};
  if(!['world','triplanar','uv','sky','ground'].includes(t?.mode))invalid('mode');
  for(const key of ['width','height'])if(!Number.isInteger(t[key])||t[key]<1||t[key]>2048)invalid(key);
  for(const key of ['pixels','pbr','surface']){
   if(key!=='pixels'&&t[key]==null)continue;
   if(!(t[key] instanceof Uint8Array)||t[key].length!==t.width*t.height*4)invalid(key);
  }
  if(!Number.isFinite(t.tile??1)||(t.tile??1)<=0)invalid('tile');
  if(t.alphaCutoff!==undefined&&(t.mode!=='uv'||!Number.isFinite(t.alphaCutoff)||t.alphaCutoff<=0||t.alphaCutoff>1))invalid('alphaCutoff');
  if(t.surface&&(!Number.isFinite(t.relief)||t.relief<0))invalid('relief');
  if(t.mode==='triplanar')sources.set(id,{...t,mode:'world'});
 }
 if(terrainField){
  const {width,height,bounds,pixels}=terrainField;
  if(![width,height].every(n=>Number.isInteger(n)&&n>=8&&n<=1024)||!Array.isArray(bounds)||bounds.length!==4||!bounds.every(Number.isFinite)||bounds[0]>=bounds[2]||bounds[1]>=bounds[3]||!(pixels instanceof Uint8Array)||pixels.length!==width*height*4)throw Error('Invalid geology field');
 }
 const gl=canvas.getContext('webgl2',{alpha:false,antialias,preserveDrawingBuffer});if(!gl)throw Error('WebGL2 is required for the native scene renderer');
 const rendererName=gl.getExtension('WEBGL_debug_renderer_info');const software=!!rendererName&&/swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(rendererName.UNMASKED_RENDERER_WEBGL));
 if(envMap!=null){
  const {width,height,pixels}=envMap;
  if(!Number.isInteger(width)||!Number.isInteger(height)||height<1||width!==height*2||width>4096||
     !(pixels instanceof Float32Array)||pixels.length!==width*height*4||!pixels.every(x=>Number.isFinite(x)&&x>=0&&x<=65504))
   throw RangeError('Expected linear RGBA float 2:1 environment');
 }
 let effectPass,racingPass,vehiclePass,envTexture,film;
 let mirrorTexture,mirrorWidth=0,mirrorHeight=0;
 let terrainDetail=false,probeTex;
 let lampPlan;
 let sunLayers=1,farMatrix=null;
 const localPos=new Float32Array(72),localRGB=new Float32Array(72),localCone=new Float32Array(72);
 function packLights(locals,heads){
  if(!Array.isArray(locals)||locals.length>16||!Array.isArray(heads)||heads.length>2)throw RangeError('Expected up to 16 local lights and 2 headlights');
  const valid=v=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e6);
  for(let i=0;i<locals.length+heads.length;i++){
   const head=i>=locals.length;
   const {position,radius,color=[1,1,1],intensity=18,direction,fov=45}=(head?heads[i-locals.length]:locals[i])??{};
   if(!valid(position)||!valid(color)||color.some(x=>x<0||x>1)||!Number.isFinite(radius)||radius<.001||radius>1e5||
      !Number.isFinite(intensity)||intensity<0||intensity>1000)throw RangeError('Invalid local light '+i);
   localPos.set(position,4*i);localPos[4*i+3]=radius;
   localRGB.set(color,4*i);localRGB[4*i+3]=intensity;
   if(head||direction!==undefined){
    if(!valid(direction)||Math.hypot(...direction)<.001||!Number.isFinite(fov)||fov<1||fov>175)throw RangeError('Invalid light cone '+i);
    const length=Math.hypot(...direction);
    for(let j=0;j<3;j++)localCone[i*4+j]=direction[j]/length;
    localCone[4*i+3]=Math.cos(fov*Math.PI/360);
   }else localCone[4*i+3]=-1;
  }
 }
 let program,loc,white,geologyTex,depthProgram,depthLoc,depthTexture,depthFbo,lampDepth,lampFbo,bounceTex,bounceCached=null,lampDoc=null,lampGraph=null,lampKey=null,lampMatrices=new Float32Array(96),lampEnabled=new Int32Array(6),lampMaps=0,lampBakes=0,shadowDoc=null,shadowGraph=null,shadowMatrix=null,shadowKey=null,shadowDraws=0,disposed=false,lost=false,resources=new Map(),projectedCache=new Map(),frame={};let totals={geometryUploads:0,textureUploads:0,instanceUploads:0,resourceDisposals:0,contextRestores:0};
 function compile(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(e)}return s}
 function texture(width,pixels,height=width,repeat=false,linear=false){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,repeat?gl.MIRRORED_REPEAT:gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,repeat?gl.MIRRORED_REPEAT:gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,linear?gl.RGBA8:gl.SRGB8_ALPHA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);gl.generateMipmap(gl.TEXTURE_2D);const af=gl.getExtension('EXT_texture_filter_anisotropic');if(af)gl.texParameterf(gl.TEXTURE_2D,af.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(software?1:8,gl.getParameter(af.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));return t}
 function link(vs,fs){const v=compile(gl.VERTEX_SHADER,vs),f=compile(gl.FRAGMENT_SHADER,fs),p=gl.createProgram();gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
 function uniforms(p,names){return Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(p,n)]))}
 let depositMap,depositData;
 function uploadDeposits(env,eye){
  gl.uniform1i(loc.uDeposits,7);
  gl.activeTexture(gl.TEXTURE7);
  if(!env?.surfaces.size){
   gl.bindTexture(gl.TEXTURE_2D,white);gl.uniform3f(loc.uDepositOrigin,0,0,0);return;
  }
  if(!depositMap){
   depositMap=gl.createTexture();depositData=new Uint8Array(64*64*4);
   gl.bindTexture(gl.TEXTURE_2D,depositMap);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,64,64);
  }
  gl.bindTexture(gl.TEXTURE_2D,depositMap);depositData.fill(0);
  const x=Math.floor(eye[0])-32,z=Math.floor(eye[2])-32;
  for(const s of env.surfaces.values()){
   const i=Math.floor(s.x[0])-x,j=Math.floor(s.x[2])-z;
   if(i<0||j<0||i>=64||j>=64||Math.abs(s.x[1]-eye[1])>=32)continue;
   depositData.set([255*s.wet,255*s.snow,255*s.dust,Math.round(255*(.5+(s.x[1]-eye[1])/64))],(i+j*64)*4);
  }
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,64,64,gl.RGBA,gl.UNSIGNED_BYTE,depositData);
  gl.uniform3f(loc.uDepositOrigin,x,z,1);
 }
 function setup(){
  effectPass=null;racingPass=null;vehiclePass=null;film=null;depositMap=null;
  mirrorWidth=mirrorHeight=0;
  mirrorTexture=gl.createTexture();
  program=link(VERT,FRAG);depthProgram=link(SHADOW_VERT,SHADOW_FRAG);
  loc=uniforms(program,['uAlphaCutoff','uBreeze','uProbe','uHasProbe','uPBR','uHDR','uPackedPBR','uFinish','uSeconds','uDepth','uAir','uViewProjection','uWorld','uInstanced','uColor','uEmissive','uEye','uView','uMetal','uRough','uTextured','uOrtho','uUnlit','uSelected','uAtlas','uProjection','uTile','uInterior','uInteriorAmbient','uInteriorMin','uInteriorMax','uPointCount','uLights[0]','uLightColors[0]','uSurface','uSurfaceData','uRelief','uSun','uSunColor','uMirror','uReflection','uResolution','uPlane','uPlaneNormal','uEnvMap','uHasEnv','uWetRoad','uMist','uDeposits','uDepositOrigin','uExposure','uShadows','uShadow','uShadowVP','uFarVP','uShadowCenter','uShadowRange','uCascades','uLocalCount','uLocalPos[0]','uLocalRGB[0]','uLocalCone[0]','uShadowTexel','uQuality','uBlockerCount','uBlockMin[0]','uBlockMax[0]','uLampDepth','uLampVP[0]','uLampEnabled[0]','uLampTexel','uBounceField','uBounceMin','uBounceMax','uBounceSize','uBounceRange','uBounceEnabled','uGeology','uGeologyEnabled','uGeologyBounds']);
  depthLoc=uniforms(depthProgram,['uBreeze','uViewProjection','uWorld','uInstanced','uShadowAtlas','uAlphaCutoff']);
  gl.useProgram(depthProgram);gl.uniform1i(depthLoc.uShadowAtlas,0);
  gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);white=texture(1,new Uint8Array([255,255,255,255]));
  gl.uniform1i(loc.uAtlas,0);gl.uniform1i(loc.uSurface,1);gl.uniform1i(loc.uShadow,2);
  gl.uniform1i(loc.uLampDepth,3);gl.uniform1f(loc.uLampTexel,1/512);
  gl.uniform1i(loc.uBounceField,4);
  gl.uniform1i(loc.uGeology,5);gl.uniform1i(loc.uGeologyEnabled,!!terrainField);
  gl.uniform4fv(loc.uGeologyBounds,terrainField?.bounds??[0,0,1,1]);
  gl.activeTexture(gl.TEXTURE9);
  probeTex=probe?texture(probe.width,probe.pixels,probe.height,false,true):white;
  if(probe){gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);totals.textureUploads++}
  gl.activeTexture(gl.TEXTURE10);
  envTexture=envMap?gl.createTexture():white;
  gl.bindTexture(gl.TEXTURE_2D,envTexture);
  if(envMap){
   let {width:w,height:h,pixels:data}=envMap;
   for(let level=0;;level++){
    gl.texImage2D(gl.TEXTURE_2D,level,gl.RGBA16F,w,h,0,gl.RGBA,gl.FLOAT,data);
    if(w===1&&h===1)break;
    const nw=Math.max(1,w>>1),nh=Math.max(1,h>>1),next=new Float32Array(nw*nh*4);
    for(let y=0;y<nh;y++)for(let x=0;x<nw;x++)for(let k=0;k<4;k++){
     const a=(2*y*w+2*x)*4+k,b=a+(h>1?w*4:0);
     next[(y*nw+x)*4+k]=(data[a]+data[a+4]+data[b]+data[b+4])*.25;
    }
    data=next;w=nw;h=nh;
   }
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   totals.textureUploads++;
  }
  gl.uniform1i(loc.uEnvMap,10);gl.uniform1i(loc.uHasEnv,!!envMap);
  gl.uniform1i(loc.uProbe,9);gl.uniform1i(loc.uHasProbe,!!probe);
  gl.activeTexture(gl.TEXTURE5);
  geologyTex=terrainField?texture(terrainField.width,terrainField.pixels,terrainField.height,false,true):white;
  gl.bindTexture(gl.TEXTURE_2D,geologyTex);
  if(terrainField)totals.textureUploads++;
  bounceTex=gl.createTexture();bounceCached=null;
  gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_3D,bounceTex);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,1,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
  for(const [key,value] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_R,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_3D,key,value);
  lampDepth=gl.createTexture();gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D_ARRAY,lampDepth);
  lampPlan=lampStorage(0,0);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.DEPTH_COMPONENT24,1,1,1,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  for(const [key,value] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D_ARRAY,key,value);
  lampFbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,lampFbo);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,lampDepth,0,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Native lamp shadow framebuffer incomplete');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  lampDoc=null;lampGraph=null;lampKey=null;lampEnabled.fill(0);lampMaps=0;
  gl.uniform3fv(loc.uSun,sunDir);gl.uniform3fv(loc.uSunColor,sunColor);gl.uniform1f(loc.uExposure,exposure);
  gl.uniform2f(loc.uShadowTexel,1/shadowSize,1/shadowSize);
  depthTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D_ARRAY,depthTexture);
  sunLayers=1;gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.DEPTH_COMPONENT24,shadowSize,shadowSize,sunLayers,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  for(const [key,value] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D_ARRAY,key,value);
  depthFbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,depthFbo);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,depthTexture,0,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Native depth shadow framebuffer incomplete');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
  shadowDoc=null;shadowGraph=null;shadowMatrix=null;
 }
 function projectTexture(t){
   if(projectedCache.has(t))return projectedCache.get(t);
   gl.activeTexture(gl.TEXTURE0);const tex=texture(t.width,t.pixels,t.height,t.mode==='world'||t.mode==='ground');
   const surface=t.surface?texture(t.width,t.surface,t.height,t.mode==='world'||t.mode==='ground',true):null;
   const pbr=t.pbr?texture(t.width,t.pbr,t.height,t.mode==='world'||t.mode==='ground',true):null;
   if(pbr)totals.textureUploads++;
   const entry={tex,surface,pbr,bytes:(pbr?t.pbr.byteLength:0)+t.pixels.byteLength+(t.surface?.byteLength??0)};projectedCache.set(t,entry);
   totals.textureUploads+=surface?2:1;return entry;
 }
 function upload(data,resource){
  if(terrainDetail&&Object.hasOwn(tessellation,resource.id)){
   data={...data,primitives:data.primitives.map(p=>refineHeightfield(p,tessellation[resource.id]))};
  }
  const asset={resource,primitives:[],tex:null,bytes:0,vertexSavings:0};for(const p of data.primitives){const vao=gl.createVertexArray();gl.bindVertexArray(vao);const buffers=[];for(const [i,raw] of [p.positions,p.normals,p.uv].entries()){
   const a=packAttribute(i,raw),type=a instanceof Int16Array?gl.SHORT:a instanceof Uint16Array?gl.UNSIGNED_SHORT:gl.FLOAT;
   asset.vertexSavings+=raw.byteLength-a.byteLength;
   const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===2?2:3,type,type!==gl.FLOAT,0,0);asset.bytes+=a.byteLength;totals.geometryUploads++}const ib=gl.createBuffer();buffers.push(ib);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,p.indices,gl.STATIC_DRAW);asset.bytes+=p.indices.byteLength;totals.geometryUploads++;const instance=gl.createBuffer();buffers.push(instance);gl.bindBuffer(gl.ARRAY_BUFFER,instance);gl.bufferData(gl.ARRAY_BUFFER,64,gl.DYNAMIC_DRAW);for(let j=0;j<4;j++){gl.enableVertexAttribArray(3+j);gl.vertexAttribPointer(3+j,4,gl.FLOAT,false,64,j*16);gl.vertexAttribDivisor(3+j,1)}asset.primitives.push({vao,buffers,instance,capacity:64,previous:null,count:p.indices.length,indexType:p.indices instanceof Uint32Array?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,material:p.material});}gl.bindVertexArray(null);const t=sources.get(resource.id);if(t){asset.project=t;const cached=projectTexture(t);asset.tex=cached.tex;asset.surface=cached.surface;asset.pbr=cached.pbr;}else if(data.texture){asset.tex=texture(data.texture.size,data.texture.pixels);totals.textureUploads++;asset.bytes+=data.texture.pixels.byteLength;}resources.set(resource.id,asset);return asset}
 function release(asset){for(const p of asset.primitives){gl.deleteVertexArray(p.vao);for(const b of p.buffers)gl.deleteBuffer(b)}if(asset.tex&&!asset.project)gl.deleteTexture(asset.tex);totals.resourceDisposals++}
 function synchronize(graph){for(const [id,r] of resources)if(graph.mesh(id)!==r.resource){release(r);resources.delete(id)}}
 function material(asset,p,selected,unlit){const m=p.material,hasImage=!!asset.tex&&m.imageLayer!==false;gl.uniform3fv(loc.uColor,rgb(m.color));gl.uniform3fv(loc.uEmissive,rgb(m.emissive??'#000000'));gl.uniform1f(loc.uMetal,m.metallic??0);gl.uniform1f(loc.uRough,m.roughness??.5);gl.uniform1i(loc.uTextured,hasImage);gl.uniform1f(loc.uAlphaCutoff,hasImage?(asset.project?.alphaCutoff??-1):-1);gl.uniform1i(loc.uUnlit,unlit||(hasImage&&!!asset.project?.unlit));gl.uniform1i(loc.uProjection,asset.project?.mode==='world'?1:asset.project?.mode==='uv'?2:asset.project?.mode==='sky'?3:asset.project?.mode==='ground'?4:0);gl.uniform1f(loc.uTile,asset.project?.tile??1);gl.uniform1i(loc.uSelected,selected);gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D,asset.pbr??white);gl.uniform1i(loc.uPackedPBR,8);gl.uniform1i(loc.uPBR,!!asset.pbr);gl.uniform1i(loc.uSurfaceData,hasImage&&!!asset.surface);gl.uniform1f(loc.uRelief,asset.project?.relief??0);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,asset.tex??white);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,asset.surface??white);gl.activeTexture(gl.TEXTURE0);gl.bindVertexArray(p.vao)}
 function depthMaterial(asset,p){
  const cutoff=p.material.imageLayer!==false?asset.project?.alphaCutoff??-1:-1;
  gl.uniform1f(depthLoc.uAlphaCutoff,cutoff);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,cutoff>=0?asset.tex:white);
 }
 const plants=new Set(foliage);
 let windTime=0,windPower=0;
 function breeze(locations,item){
  const moving=plants.has(item.resource.id);
  gl.uniform2f(locations.uBreeze,moving?windTime:0,moving?windPower:0);
 }
 function instantiate(p,items,locations=loc){breeze(locations,items[0]);if(instanceBlock(p,items)){const data=p.previous;gl.bindBuffer(gl.ARRAY_BUFFER,p.instance);if(data.byteLength>p.capacity){p.capacity=2**Math.ceil(Math.log2(data.byteLength));gl.bufferData(gl.ARRAY_BUFFER,p.capacity,gl.DYNAMIC_DRAW)}gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,p.used);totals.instanceUploads++}gl.uniform1i(locations.uInstanced,1);gl.drawElementsInstanced(gl.TRIANGLES,p.count,p.indexType,0,items.length)}
 function drawSingle(p,item,locations=loc){breeze(locations,item);gl.uniform1i(locations.uInstanced,0);gl.uniformMatrix4fv(locations.uWorld,false,item.matrix);gl.drawElements(gl.TRIANGLES,p.count,p.indexType,0)}
 function renderShadow(graph,center,radius,relevance,cast,cascades){
  const doc=graph.document(),key=[...center,radius,Number(cascades),Math.floor(windTime*5),windPower,cast?.shadowRevision??0];if(shadowGraph===graph&&shadowDoc===doc&&shadowMatrix&&equal(shadowKey,key))return;
  shadowGraph=null;
  if(sunLayers!==(cascades?2:1)){
   sunLayers=cascades?2:1;
   gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D_ARRAY,depthTexture);
   gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.DEPTH_COMPONENT24,shadowSize,shadowSize,sunLayers,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  }
  shadowDraws=0;
  for(let layer=0;layer<sunLayers;layer++){
  const span=cascades?(layer?160:28):radius;
  const lightCamera=nativeCamera({type:'orthographic',eye:center.map((v,i)=>v+sunDir[i]*180),target:center,up:Math.abs(sunDir[1])>.96?[0,0,1]:[0,1,0],near:.1,far:400,orthoHeight:span*2});
  const scene=collectNativeScene(graph,lightCamera,1,{relevance}),groups=new Map();
  for(const item of scene.items){if(cast?.has(item.resource.id))continue;if(sources.get(item.resource.id)?.unlit||item.resource.id==='stars')continue;let asset=resources.get(item.resource.id);if(!asset)asset=upload(item.data,item.resource);residency.touch(asset);
   if(!groups.has(asset))groups.set(asset,[]);groups.get(asset).push(item);
  }
  gl.useProgram(depthProgram);gl.bindFramebuffer(gl.FRAMEBUFFER,depthFbo);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,depthTexture,0,layer);gl.viewport(0,0,shadowSize,shadowSize);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1.5);gl.uniformMatrix4fv(depthLoc.uViewProjection,false,scene.matrices.viewProjection);
  for(const [asset,items] of groups)for(const p of asset.primitives){depthMaterial(asset,p);gl.bindVertexArray(p.vao);if(items.length>1)instantiate(p,items,depthLoc);else drawSingle(p,items[0],depthLoc);shadowDraws++;}
  if(cast)shadowDraws+=cast.render(scene.items,scene.matrices.viewProjection,lightCamera.eye,true).draws;
  gl.bindVertexArray(null);gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);if(layer===0)shadowMatrix=scene.matrices.viewProjection;else farMatrix=scene.matrices.viewProjection;
  }
  shadowKey=key;shadowDoc=doc;shadowGraph=graph;return true;
 }
 function renderLampShadows(graph,lights,spots,tier,relevance,cast){
  const key=(cast?.shadowRevision??0)+':'+windPower+':'+Math.floor(windTime*5)+':'+JSON.stringify(spots.map((s,i)=>s===null?null:[lights[i],s.direction,s.fov])),doc=graph.document();
  const plan=lampStorage(spots.filter(Boolean).length,tier);
  if(lampGraph===graph&&lampDoc===doc&&lampKey===key&&lampPlan.bytes===plan.bytes)return;
  const cameras=spots.map((spot,i)=>spot===null?null:nativeLampShadowCamera(lights[i],spot));
  lampEnabled.fill(0);lampMatrices.fill(0);lampMaps=0;lampKey=key;
  if(plan.layers!==lampPlan.layers||plan.edge!==lampPlan.edge){
   gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D_ARRAY,lampDepth);
   gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.DEPTH_COMPONENT24,plan.edge,plan.edge,plan.layers,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
   lampPlan=plan;
  }
  gl.useProgram(depthProgram);gl.bindFramebuffer(gl.FRAMEBUFFER,lampFbo);gl.viewport(0,0,plan.edge,plan.edge);
  gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1.5);
  for(let i=0;i<cameras.length;i++){
   if(!cameras[i])continue;
   const scene=collectNativeScene(graph,cameras[i],1,{relevance}),groups=new Map();
   for(const item of scene.items){if(cast?.has(item.resource.id))continue;
    if(sources.get(item.resource.id)?.unlit||item.resource.id==='stars')continue;
    let asset=resources.get(item.resource.id);if(!asset)asset=upload(item.data,item.resource);residency.touch(asset);
    if(!groups.has(asset))groups.set(asset,[]);groups.get(asset).push(item);
   }
   gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,lampDepth,0,lampMaps);
   gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(depthLoc.uViewProjection,false,scene.matrices.viewProjection);
   for(const [asset,items] of groups)for(const p of asset.primitives){
    depthMaterial(asset,p);gl.bindVertexArray(p.vao);if(items.length>1)instantiate(p,items,depthLoc);else drawSingle(p,items[0],depthLoc);
   }
   if(cast){
    cast.render(scene.items,scene.matrices.viewProjection,cameras[i].eye,true);
    gl.useProgram(depthProgram);
   }
   lampMatrices.set(scene.matrices.viewProjection,i*16);lampEnabled[i]=++lampMaps;
  }
  gl.bindVertexArray(null);gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  lampGraph=graph;lampDoc=doc;if(lampMaps)lampBakes++;
 }
 function dimensions(width,height,scale){const w=Math.max(1,Math.round((width??canvas.clientWidth??canvas.width)*pixelRatio*scale)),h=Math.max(1,Math.round((height??canvas.clientHeight??canvas.height)*pixelRatio*scale));if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;gl.viewport(0,0,w,h);return w/h}
 function uploadBounce(field){
  gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_3D,bounceTex);
  gl.uniform1i(loc.uBounceEnabled,!!field);
  if(!field)return;
  if(field!==bounceCached){
   const {dimensions:d,min,max,encodingRange,packed}=field;
   if(!Array.isArray(d)||d.length!==3||d.some(n=>!Number.isInteger(n)||n<2||n>32)||d.reduce((a,b)=>a*b,1)>4096||![min,max].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))||min.some((v,i)=>v>=max[i])||!Number.isFinite(encodingRange)||encodingRange<=0||encodingRange>8||!(packed instanceof Uint8Array)||packed.byteLength!==d[0]*d[1]*(d[2]+2)*6*4)throw Error('Invalid native irradiance field');
   gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,d[0],d[1],(d[2]+2)*6,0,gl.RGBA,gl.UNSIGNED_BYTE,packed);
   bounceCached=field;totals.textureUploads++;
  }
  gl.uniform3fv(loc.uBounceMin,field.min);gl.uniform3fv(loc.uBounceMax,field.max);gl.uniform3fv(loc.uBounceSize,field.dimensions);gl.uniform1f(loc.uBounceRange,field.encodingRange);
 }
 // Use the back buffer for the reflected view before drawing the visible frame.
 // Reflecting eye, target and up reverses the horizontal camera basis.
 const residency=createResidencyBudget(resources,asset=>{
   frame.gpuBuffers-=asset.primitives.length*5;
   frame.estimatedStaticAndInstanceBytes-=asset.bytes+asset.primitives.reduce((sum,p)=>sum+p.capacity,0);
   if(asset.vertexSavings)frame.vertexBytesSaved-=asset.vertexSavings;
   release(asset);
 });
 function render(graph,camera,options={}){
   const limit=options.residencyBytes;
   if(limit!=null&&(!Number.isSafeInteger(limit)||limit<0))throw RangeError('Invalid residency budget');
   residency.begin();
   const result=renderViews(graph,camera,options);
   if(limit==null||result.contextLost)return result;
   const t=performance.now(),allocation=residency.finish(limit);
   Object.assign(frame,allocation,{resources:resources.size,cpuResidencyMs:performance.now()-t});
   return {...frame,...totals};
 }
 function renderViews(graph,camera=graph.document().camera,options={}){
  if(options.sun){
   const v=options.sun,n=Math.hypot(...v);
   if(v.length!==3||!Number.isFinite(n)||n<.0001)throw RangeError('Invalid live sun');
   if(v.some((x,i)=>Math.abs(x/n-sunDir[i])>1e-6)){
    v.forEach((x,i)=>sunDir[i]=x/n);shadowDoc=null;shadowGraph=null;
   }
  }
  let plane=options.reflectionPlane;
  if(plane!==undefined&&typeof plane==='object'){
   const {point,normal}=plane??{};
   if(![point,normal].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))||Math.hypot(...normal)<1e-6)
    throw RangeError('Invalid local reflection plane');
   const axis=normal.map(v=>v/Math.hypot(...normal));
   plane=point.reduce((a,v,i)=>a+v*axis[i],0);
   options={...options,reflectionPlane:plane,planeNormal:axis};
  }
  if(options.wetRoad!==undefined){
   if(!Number.isFinite(plane))throw RangeError('wetRoad requires reflectionPlane');
   const {meshIds,wetness=1,roughness=.18,distortion=.04,tolerance=.05}=options.wetRoad??{};
   if(!Array.isArray(meshIds)||!meshIds.length||meshIds.length>20000)throw RangeError('Invalid wetRoad.meshIds');
   const receivers=new Set(meshIds);
   for(const id of receivers)if(typeof id!=='string'||!graph.mesh(id))throw RangeError('Invalid wetRoad mesh ID: '+String(id));
   for(const [key,value] of Object.entries({wetness,roughness,distortion,tolerance})){
    if(!Number.isFinite(value)||value<0||value>1||(key==='tolerance'&&value<.00001))throw RangeError('Invalid wetRoad.'+key);
   }
   if(wetness===0)return pass(graph,camera,options);
   options={...options,wetRoad:{receivers,wetness,roughness,distortion,tolerance}};
  }
  if(plane===undefined||lost||gl.isContextLost())return pass(graph,camera,options);
  if(!Number.isFinite(plane))throw RangeError('Invalid reflection plane');
  const view=nativeCamera(camera);
  const axis=options.planeNormal??[0,1,0];
  const dot=v=>v.reduce((a,x,i)=>a+x*axis[i],0);
  if(dot(view.eye)<=plane||options.unlit)return pass(graph,camera,options);
  const flip=(v,offset=plane)=>v.map((x,i)=>x-2*(dot(v)-offset)*axis[i]);
  const begin=performance.now();
  const mirror=pass(graph,{...view,eye:flip(view.eye),target:flip(view.target),up:flip(view.up,0)},options,1);
  const w=Math.max(1,canvas.width>>1),h=Math.max(1,canvas.height>>1);
  gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,mirrorTexture);
  if(w!==mirrorWidth||h!==mirrorHeight){
   mirrorWidth=w;mirrorHeight=h;
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,w,h,0,gl.RGB,gl.UNSIGNED_BYTE,null);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }
  gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h);
  gl.generateMipmap(gl.TEXTURE_2D);
  const mirrorMs=performance.now()-begin;
  pass(graph,view,options,2);
  Object.assign(frame,{reflectionDraws:mirror.drawCalls,reflectionTriangles:mirror.triangles,
   cpuReflectionMs:mirrorMs,cpuTotalMs:performance.now()-begin,
   submittedSunDraws:mirror.submittedSunDraws+frame.submittedSunDraws,
   sunUpdated:mirror.sunUpdated||frame.sunUpdated,lampUpdated:mirror.lampUpdated||frame.lampUpdated});
  return {...frame,...totals};
 }
 let sample=0;
 function pass(graph,camera,{wind=0,realm=null,clouds=[25,12,0],speed=0,surfacePresets={},seconds=0,waterDepth=1,airDensity=0,temporal=true,width,height,instancing=true,cull=true,relevance,cast,selectedId=null,unlit=false,interior=null,lights=[],lightColors=null,localLights=[],headlights=[],cascadedShadows=false,shadowCenter=[0,0,0],shadowRadius=80,shadows=true,lightBlockers=[],spotLights=null,irradianceField=null,quality=2,resolutionScale=1,mist=0,environment=null,racingEffects=null,vehicles=null,planeNormal=[0,1,0],reflectionPlane=0,wetRoad,finish=false,focus=0,contactBounce,anamorphicFlare}={},mode=0){if(disposed)throw Error('Native scene renderer disposed');if(lost||gl.isContextLost())return {...frame,contextLost:true};if(!Number.isInteger(quality)||quality<0||quality>2||!Number.isFinite(resolutionScale)||resolutionScale<.25||resolutionScale>1)throw Error('Invalid graphics quality');if(!Number.isFinite(mist)||mist<0||mist>.15)throw RangeError('Invalid mist density');
 if(typeof cascadedShadows!=='boolean')throw TypeError('Invalid cascadedShadows');
 packLights(localLights,headlights);
 if(environment?.lights.length&&lights.length<12){
  const extra=environment.lights.slice(0,12-lights.length);
  lightColors=[...(lightColors??lights.map((_,i)=>i?[.76,.88,1,18]:[1,.72,.41,18])),...extra.map(e=>[...e.color,Math.min(100,e.energy)])];
  spotLights=[...(spotLights??lights.map(()=>null)),...extra.map(e=>e.shadow>0?{direction:[0,-1,0],fov:150}:null)];
  lights=[...lights,...extra.map(e=>[...e.position,e.radius])];
 }
 [lights,lightColors,spotLights]=budgetLights(camera.eye,quality,lights,lightColors,spotLights);
 windPower=plants.size&&quality>0?Math.min(2,Math.max(0,wind)):0;
 windTime=windPower?seconds:0;
 const started=performance.now();synchronize(graph);
 if(terrainDetail!==(quality===2)&&Object.keys(tessellation).length){
  terrainDetail=quality===2;
  for(const id of Object.keys(tessellation)){
   const old=resources.get(id);
   if(old){release(old);resources.delete(id)}
  }
  shadowGraph=null;lampGraph=null;
 }
 if(!Array.isArray(shadowCenter)||shadowCenter.length!==3||!shadowCenter.every(Number.isFinite)||!Number.isFinite(shadowRadius)||shadowRadius<=0||shadowRadius>300)throw Error('Invalid shadow volume');const sunUpdated=!!(shadows&&renderShadow(graph,shadowCenter,shadowRadius,relevance,cast,cascadedShadows));
 const sunEnd=performance.now(),previousBakes=lampBakes;
 if(!Array.isArray(lights)||lights.length>12||lights.some(v=>!Array.isArray(v)||v.length!==4||!v.every(Number.isFinite)||v[3]<=0))throw Error('Invalid point lights');
 if(spotLights!==null&&(!Array.isArray(spotLights)||spotLights.length!==lights.length))throw Error('Invalid projected lamp list');
 renderLampShadows(graph,lights,shadows&&spotLights!==null?spotLights:lights.map(()=>null),quality,relevance,cast);
 const lampEnd=performance.now();
 const aspect=dimensions(width,height,resolutionScale),scene=collectNativeScene(graph,camera,aspect,{cull,relevance});
 const collectEnd=performance.now();
 const graded=!!finish&&mode!==1&&!unlit;
 const filmOptions=typeof finish==='object'&&finish?finish:{};
 const effect=(key,value)=>{
  const level=value??filmOptions[key]??(focus>0);
  if(typeof level==='boolean')return Number(level);
  if(!Number.isFinite(level)||level<0||level>10)throw RangeError('Invalid '+key);
  return level;
 };
 const effects={...filmOptions,hdrHighlights:true,contactBounce:effect('contactBounce',contactBounce),anamorphicFlare:effect('anamorphicFlare',anamorphicFlare)};
 if(!finish&&mode!==1&&quality===0&&film){film.dispose();film=null}
 const taa=graded&&quality===2&&temporal&&scene.matrices.camera.type!=='orthographic';
 const matrix=taa?jitterProjection(scene.matrices.viewProjection,canvas.width,canvas.height,sample++):scene.matrices.viewProjection;
 if(graded){
  film??=createFilmPass(gl);
  film.begin(canvas.width,canvas.height);
 }
 if(mode===1)gl.viewport(0,0,Math.max(1,canvas.width>>1),Math.max(1,canvas.height>>1));
 gl.useProgram(program);
 gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,mode===2?mirrorTexture:white);
 gl.uniform3fv(loc.uSun,sunDir);
 gl.uniform3fv(loc.uSunColor,airDensity>0?sunColor.map((x,i)=>x*Math.exp(-[.043,.104,.225][i]/Math.max(.06,sunDir[1]+.09))*Math.min(1,Math.max(0,(sunDir[1]+.12)/.14))):sunColor);
 gl.activeTexture(gl.TEXTURE9);gl.bindTexture(gl.TEXTURE_2D,probeTex);gl.uniform1i(loc.uHDR,graded);gl.uniform1f(loc.uSeconds,seconds);gl.uniform1f(loc.uDepth,waterDepth);gl.uniform1f(loc.uAir,airDensity);gl.uniform1i(loc.uReflection,6);gl.uniform1i(loc.uMirror,mode);gl.uniform1f(loc.uPlane,reflectionPlane);
 gl.uniform3fv(loc.uPlaneNormal,planeNormal);
 gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D,envTexture);
 gl.uniform2f(loc.uResolution,canvas.width,canvas.height);gl.uniform1f(loc.uMist,mist);uploadDeposits(environment,scene.matrices.camera.eye);gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,geologyTex);uploadBounce(irradianceField);gl.uniformMatrix4fv(loc['uLampVP[0]'],false,lampMatrices);gl.uniform1iv(loc['uLampEnabled[0]'],lampEnabled);
 gl.uniform1i(loc.uCascades,cascadedShadows);
 gl.uniform3fv(loc.uShadowCenter,shadowCenter);gl.uniform1f(loc.uShadowRange,shadowRadius);
 if(shadows&&cascadedShadows)gl.uniformMatrix4fv(loc.uFarVP,false,farMatrix);
 gl.uniform1i(loc.uLocalCount,localLights.length+headlights.length);
 if(localLights.length+headlights.length){
  gl.uniform4fv(loc['uLocalPos[0]'],localPos);gl.uniform4fv(loc['uLocalRGB[0]'],localRGB);gl.uniform4fv(loc['uLocalCone[0]'],localCone);
 }
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D_ARRAY,lampDepth);gl.uniform1f(loc.uLampTexel,1/lampPlan.edge);gl.uniform1i(loc.uQuality,quality);gl.uniform1i(loc.uShadows,shadows);gl.uniformMatrix4fv(loc.uShadowVP,false,shadowMatrix??[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D_ARRAY,depthTexture);gl.clearColor(...clearColor,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.activeTexture(gl.TEXTURE0);gl.uniformMatrix4fv(loc.uViewProjection,false,matrix);gl.uniform3fv(loc.uEye,scene.matrices.camera.eye);gl.uniform3fv(loc.uView,scene.matrices.back);gl.uniform1i(loc.uOrtho,scene.matrices.camera.type==='orthographic');
 if(interior&&(![interior.min,interior.max].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))||interior.min.some((v,i)=>v>=interior.max[i])||(interior.ambient!==undefined&&(!Number.isFinite(interior.ambient)||interior.ambient<0||interior.ambient>.5))))throw Error('Invalid interior lighting bounds');
 if(!Array.isArray(lights)||lights.length>12||lights.some(v=>!Array.isArray(v)||v.length!==4||!v.every(Number.isFinite)||v[3]<=0))throw Error('Invalid point lights');
 if(lightColors!==null&&(!Array.isArray(lightColors)||lightColors.length!==lights.length||lightColors.some(v=>!Array.isArray(v)||v.length!==4||!v.every(Number.isFinite)||v.slice(0,3).some(x=>x<0||x>1)||v[3]<0||v[3]>100)))throw Error('Invalid point light colors');
 if(!Array.isArray(lightBlockers)||lightBlockers.length>10||lightBlockers.some(b=>!b||!Array.isArray(b.min)||!Array.isArray(b.max)||b.min.length!==3||b.max.length!==3||b.min.some((x,i)=>!Number.isFinite(x)||!Number.isFinite(b.max[i])||x>=b.max[i])))throw Error('Invalid light blockers');
 const mins=new Float32Array(30),maxs=new Float32Array(30);lightBlockers.forEach((b,i)=>{mins.set(b.min,i*3);maxs.set(b.max,i*3)});gl.uniform1i(loc.uBlockerCount,lightBlockers.length);gl.uniform3fv(loc['uBlockMin[0]'],mins);gl.uniform3fv(loc['uBlockMax[0]'],maxs);
 gl.uniform1i(loc.uInterior,!!interior);gl.uniform1f(loc.uInteriorAmbient,interior?.ambient??.028);gl.uniform3fv(loc.uInteriorMin,interior?.min??[0,0,0]);gl.uniform3fv(loc.uInteriorMax,interior?.max??[0,0,0]);gl.uniform1i(loc.uPointCount,lights.length);const lightData=new Float32Array(24);lights.forEach((v,i)=>lightData.set(v,i*4));gl.uniform4fv(loc['uLights[0]'],lightData);const colors=new Float32Array(24);lights.forEach((_,i)=>colors.set(lightColors?.[i]??(i===0?[1,.72,.41,18]:[.76,.88,1,18]),i*4));gl.uniform4fv(loc['uLightColors[0]'],colors);let draws=0,triangles=0,instancedDraws=0;const groups=new Map();for(const item of scene.items){if(cast?.has(item.resource.id))continue;let asset=resources.get(item.resource.id);if(!asset)asset=upload(item.data,item.resource);residency.touch(asset);const key=item.resource.id+(item.node.id===selectedId?':selected':'');if(!groups.has(key))groups.set(key,{asset,items:[],selected:item.node.id===selectedId});groups.get(key).items.push(item)}for(const {asset,items,selected} of groups.values()){
  if(mode===2&&wetRoad){
   const wet=wetRoad.receivers.has(items[0].resource.id)?wetRoad.wetness:0;
   gl.uniform4f(loc.uWetRoad,wet,wetRoad.roughness,wetRoad.distortion,wetRoad.tolerance);
  }else gl.uniform4f(loc.uWetRoad,-1,0,0,0);
  for(const p of asset.primitives){gl.uniform1i(loc.uFinish,unlit?0:surfaceIndex(Object.hasOwn(surfacePresets,items[0].resource.id)?surfacePresets[items[0].resource.id]:undefined));material(asset,p,selected,unlit);if(instancing&&items.length>1){instantiate(p,items);draws++;instancedDraws++}else for(const item of items){drawSingle(p,item);draws++}triangles+=p.count/3*items.length}}gl.bindVertexArray(null);
 if(cast){
  const actors=cast.render(scene.items,matrix,scene.matrices.camera.eye);
  draws+=actors.draws;triangles+=actors.triangles;
 }
 if(vehicles?.length){
  const rendered=(vehiclePass??=createVehiclePass(gl)).render(matrix,scene.matrices.camera,vehicles,{
   lighting:{count:localLights.length+headlights.length,pos:localPos,rgb:localRGB,cone:localCone},sun:sunDir,sunColor,hdrHighlights:graded,envMap:envMap?envTexture:null,reflectionPlane:mode===1?[...planeNormal,reflectionPlane]:null});
  draws+=rendered.draws;triangles+=rendered.triangles;
 }
 const racing=racingEffects!=null&&mode!==1
  ?(racingPass??=createRacingEffectsPass(gl)).render(matrix,scene.matrices.camera,racingEffects)
  :{effectInstances:0,effectDraws:0};
 draws+=racing.effectDraws;
 instancedDraws+=racing.effectDraws;
 triangles+=2*racing.effectInstances;
 const fx=environment&&mode!==1?(effectPass??=createEnvironmentPass(gl)).draw(environment,scene.matrices):{};
 const submitted=performance.now();
 if(graded)film.resolve(scene.matrices.camera,focus,effects,taa?matrix:null,realm?{realm,matrix,eye:scene.matrices.camera.eye,sun:sunDir,quality,seconds,clouds,airDensity,speed}:null);
 const end=performance.now();
 frame={shadowCascades:shadows?sunLayers:0,localLightCount:localLights.length,headlightCount:headlights.length,lampDepthBytes:lampPlan.bytes,vertexBytesSaved:[...resources.values()].reduce((n,r)=>n+r.vertexSavings,0),activeLights:lights.length,temporal:taa,...fx,...racing,filmApplied:graded,cpuFinishMs:end-submitted,width:canvas.width,height:canvas.height,sunUpdated,lampUpdated:lampBakes!==previousBakes,
  cpuSunMs:sunEnd-started,cpuLampMs:lampEnd-sunEnd,cpuCollectMs:collectEnd-lampEnd,cpuColorMs:submitted-collectEnd,
  submittedSunDraws:sunUpdated?shadowDraws:0,drawCalls:draws,shadowDraws:shadows?shadowDraws:0,instancedDraws,triangles,...scene.counts,resources:resources.size,gpuBuffers:[...resources.values()].reduce((n,r)=>n+r.primitives.length*5,0),estimatedStaticAndInstanceBytes:[...resources.values()].reduce((n,r)=>n+r.bytes+r.primitives.reduce((a,p)=>a+p.capacity,0),0)+[...projectedCache.values()].reduce((n,r)=>n+r.bytes,0)+shadowSize*shadowSize*4*sunLayers+lampPlan.bytes+(bounceCached?.packed.byteLength??4)+(terrainField?.pixels.byteLength??0),cpuSubmissionMs:end-started,contextLost:false,lampMaps,lampBakes,bounceProbes:irradianceField?.statistics?.probes??0,bounceBytes:irradianceField?.packed.byteLength??0,geologyBytes:terrainField?.pixels.byteLength??0};return {...frame,...totals}}
 function onLost(e){e.preventDefault();lost=true;resources.clear();projectedCache.clear();shadowDoc=null;shadowGraph=null}function onRestore(){if(disposed)return;setup();lost=false;totals.contextRestores++}canvas.addEventListener('webglcontextlost',onLost);canvas.addEventListener('webglcontextrestored',onRestore);setup();
 return {render,software,metrics:()=>({...frame,...totals,contextLost:lost}),readPixels(){if(disposed||lost)throw Error('Renderer unavailable');const pixels=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);return pixels},dispose(){if(disposed)return;disposed=true;canvas.removeEventListener('webglcontextlost',onLost);canvas.removeEventListener('webglcontextrestored',onRestore);if(!lost){for(const r of resources.values())release(r);for(const r of projectedCache.values()){gl.deleteTexture(r.tex);if(r.pbr)gl.deleteTexture(r.pbr);if(r.surface)gl.deleteTexture(r.surface)}projectedCache.clear();if(probeTex!==white)gl.deleteTexture(probeTex);if(geologyTex!==white)gl.deleteTexture(geologyTex);film?.dispose();effectPass?.dispose();racingPass?.dispose();vehiclePass?.dispose();if(envTexture!==white)gl.deleteTexture(envTexture);if(depositMap)gl.deleteTexture(depositMap);gl.deleteTexture(mirrorTexture);gl.deleteTexture(white);gl.deleteTexture(depthTexture);gl.deleteFramebuffer(depthFbo);gl.deleteTexture(lampDepth);gl.deleteTexture(bounceTex);gl.deleteFramebuffer(lampFbo);gl.deleteProgram(depthProgram);gl.deleteProgram(program)}resources.clear()}};
}
