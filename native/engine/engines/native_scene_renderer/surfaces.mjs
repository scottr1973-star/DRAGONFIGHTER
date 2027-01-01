import {waves} from './waves.mjs';
import {atmosphereShader} from './atmosphere.mjs';
export const surfaces=Object.freeze({standard:0,terrain:1,river:2,scales:3,paint:4,alloy:5,basalt:6,wing:7,foliage:8});
export function surfaceIndex(name='standard'){
 if(!Object.hasOwn(surfaces,name))throw RangeError('Unknown surface '+name);
 return surfaces[name];
}
// Retain fixture ordering after selection so shadow cache keys remain stable.
export function budgetLights(eye,quality,lights,colors,spots){
 const cap=[3,4,6][quality];
 if(!Array.isArray(lights)||lights.some(v=>!Array.isArray(v)||v.length!==4||!v.every(Number.isFinite)||v[3]<=0))throw Error('Invalid point lights');
 if([colors,spots].some(v=>v!=null&&(!Array.isArray(v)||v.length!==lights.length)))throw Error('Invalid light channels');
 if(lights.length<=cap)return [lights,colors,spots];
 const ids=lights.map(([x,y,z,r],i)=>({i,rank:(colors?.[i]?.[3]??18)*r*r/(1+(x-eye[0])**2+(y-eye[1])**2+(z-eye[2])**2)}))
  .sort((a,b)=>b.rank-a.rank).slice(0,cap).sort((a,b)=>a.i-b.i);
 return [lights,colors,spots].map(list=>list==null?null:ids.map(({i})=>list[i]));
}
export function footprintMinimum(at,x,z,r,sink=.02){
 if(![x,z,r,sink].every(Number.isFinite)||r<0||sink<0)throw RangeError('Invalid footprint');
 let y=at(x,z);
 for(let i=0;i<16;i++){
  const a=i*Math.PI/8;
  y=Math.min(y,at(x+r*Math.cos(a),z+r*Math.sin(a)));
 }
 if(!Number.isFinite(y))throw Error('Unmapped footprint');
 return y-sink;
}
export const surfaceShader=`
uniform int uFinish;
uniform float uSeconds,uDepth,uAir;
${atmosphereShader}
float lattice16(vec2 p){
 vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
 h+=dot(h,h.yzx+33.33);
 return fract((h.x+h.y)*h.z);
}
float dust16(vec2 p){
 vec2 i=floor(p),t=fract(p);t=t*t*(3.-2.*t);
 return mix(mix(lattice16(i),lattice16(i+vec2(1,0)),t.x),
            mix(lattice16(i+vec2(0,1)),lattice16(i+1.),t.x),t.y);
}
float tri16(vec3 pos,vec3 norm){
 vec3 w=pow(abs(norm),vec3(5.));w/=max(dot(w,vec3(1.)),.001);
 return dot(w,vec3(dust16(pos.zy),dust16(pos.xz),dust16(pos.xy)));
}
${waves}
void detail16(inout vec3 base,inout vec3 N,inout float metal,inout float rough,inout float ao){
 if(uFinish==0)return;
 if(uFinish==4){
  float fade=1.-smoothstep(.0005,.009,length(fwidth(p)));
  float flake=(tri16(p*370.,N)-.5)*fade;
  metal=.62;rough=.24+.07*flake;base*=1.+.17*flake;return;
 }
 if(uFinish==2){wave16(base,N,rough,metal);return;}
 if(uFinish==8){rough=.83;metal=0.;return;}
 if(uFinish==1){
  float up=clamp(N.y,0.,1.),zone=tri16(p*.25,N);
  float grass=smoothstep(.53,.86,up)*(.7+.3*zone);
  float snow=smoothstep(24.,37.,p.y+zone*7.)*smoothstep(.32,.79,up);
  // Preserve photographic albedo. Terrain grade only modulates it; do not replace it.
  base*=mix(vec3(.84,.78,.73),vec3(.98,1.02,.92),grass)*( .84+.30*zone );
  base=mix(base,vec3(.78,.83,.86),snow*.50);
  metal=0.;
 }
 if(uFinish==3||uFinish==7){
  vec2 q=uv*vec2(52.,75.);q.x+=.5*mod(floor(q.y),2.);
  float cell=length(fract(q)-.5);
  float mask=(1.-smoothstep(.33,.51,cell))*(1.-smoothstep(.35,1.,length(fwidth(q))));
  base*=(.65+.4*mask)*(.79+.21*sin(uv.x*66.+sin(uv.y*21.)*2.));
  rough=.55-.26*mask;N=surfaceGradient(N,.0019*mask);return;
 }
 float grit=tri16(p*3.4,N),rock=tri16(p*.48+grit*.14,N);
 float micro=tri16(p*37.,N)-.5;
 float sharp=1.-smoothstep(.008,.07,length(fwidth(p)));
 if(uFinish==5){
  vec2 q=abs(N.y)>.7?p.xz:(abs(N.x)>.7?p.zy:p.xy);
  float mill=(dust16(q*vec2(210.,4.))-.5)*sharp;
  rough=clamp(.22+.065*mill,.13,.32);metal=.94;
  base*=1.+.05*mill;
 }else{
  float split=abs(fract(p.y*.55+rock*1.1+grit*.21+p.x*.16)-.5);
  float crack=(1.-smoothstep(.01,.045+min(.15,fwidth(split)),split))*(uFinish==1?smoothstep(.19,.55,1.-N.y):1.);
  base*=vec3(.96,.98,1.)*(.74+.24*rock+.14*grit+.14*sharp*micro);
  ao*=1.-.38*crack;rough=.93;
  N=surfaceGradient(N,.021*rock+.015*grit-.005*crack+.001*micro*sharp);
 }
}
vec3 finish16(vec3 lit,vec3 base,vec3 V,vec3 N,float visibility){
 float rim=pow(1.-clamp(dot(N,V),0.,1.),4.);
 if(uFinish==4){
  float coat=.04+.96*pow(1.-clamp(dot(N,V),0.,1.),5.);
  vec3 R=reflect(-V,N);
  vec3 env=uHasEnv?skyRadiance(R,.04):(uHasProbe?roughReflection(R,N,.04):sky16(R,uSun));
  lit=lit*(1.-coat)*(1.-coat)+brdf(N,V,uSun,vec3(0.),0.,.04,uSunColor)*visibility+coat*env;
 }
 if(uFinish==3||uFinish==7)lit+=uSunColor*rim*visibility*(.10+.16*max(dot(N,uSun),0.));
 if(uFinish==7)lit+=base*(.2+rim)*max(0.,dot(-N,uSun));
 if(uFinish==8)lit+=base*uSunColor*(.11+.13*max(0.,dot(-N,uSun)))*(.45+.55*visibility);
 if(uFinish==2)return water16(lit,N,V,visibility);
 return lit;
}
`;
