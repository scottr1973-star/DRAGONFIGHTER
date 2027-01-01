// Volumetric Cloud Layer. Intersect the visible ray with a slab, including from within.
export const cloudShader=`
uniform vec3 cloud; // bottom, thickness, coverage
uniform int quality;
uniform float clockTime;
float hash16(vec3 p){
 p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);
}
float field16(vec3 q){
 vec3 i=floor(q),a=fract(q);a=a*a*(3.-2.*a);
 vec3 x=vec3(1,0,0),y=x.yxz,z=x.yzx;
 return mix(mix(mix(hash16(i),hash16(i+x),a.x),mix(hash16(i+y),hash16(i+x+y),a.x),a.y),
 mix(mix(hash16(i+z),hash16(i+x+z),a.x),mix(hash16(i+y+z),hash16(i+x+y+z),a.x),a.y),a.z);
}
float density16(vec3 p){
 float h=(p.y-cloud.x)/cloud.y;
 float edge=smoothstep(0.,.24,h)*(1.-smoothstep(.57,1.,h));
 vec3 q=(p+vec3(clockTime*.64,0.,clockTime*.2))/cloud.y;
 float f=field16(q*1.19)*.74+field16(q*3.44)*.26;
 if(quality==2)f+=.105*(field16(q*9.)-.5);
 return edge*smoothstep(1.-cloud.z,1.26-cloud.z,f);
}
vec3 banks16(vec3 c,vec3 eye,vec3 ray,vec3 sun,float limit){
 if(cloud.z<=0.)return c;
 float dy=abs(ray.y)<.0001?.0001:ray.y;
 vec2 interval=(cloud.x+vec2(0.,cloud.y)-eye.y)/dy;
 float start=max(0.,min(interval.x,interval.y)),end=min(min(limit,max(interval.x,interval.y)),start+cloud.y*8.);
 if(end<=start)return c;
 int steps=quality==2?24:quality==1?6:3;
 float stride=(end-start)/float(steps),trans=1.;
 vec3 light=vec3(0.);
 for(int i=0;i<24;i++){
  if(i>=steps||trans<.018)break;
  // Low quality evaluates a few view-facing slices with no secondary light march.
  vec3 p=eye+ray*(start+(float(i)+.5)*stride);
  float rho=density16(p);
  if(rho<.002)continue;
  float h=clamp((p.y-cloud.x)/cloud.y,0.,1.);
  float shade=quality==2?exp(-2.*density16(p+sun*cloud.y*.22)-density16(p+sun*cloud.y*.5)):h;
  vec3 value=vec3(.22,.29,.39)*(.45+h)+solar16(sun)*shade*(1.4+pow(max(dot(ray,sun),0.),12.));
  float a=1.-exp(-rho*stride*5./cloud.y);
  light+=trans*a*value;trans*=1.-a;
 }
 return c*trans+light;
}
`;
