// Bake an equirectangular radiance map from the same metre-scale height function
// used by terrain. Sweep near to far, filling only directions not already occluded.
export function captureTerrainProbe({heightAt,eye=[0,3,0],sun=[0,1,0],energy=[4,4,4],albedo=[.16,.15,.14],sky=[0,0,0],radius=135,width=256}){
 if(typeof heightAt!=='function'||![eye,sun,energy,albedo,sky].every(v=>v?.length===3&&v.every(Number.isFinite))||!Math.hypot(...sun)||!Number.isFinite(radius)||radius<=0||![64,128,256,512].includes(width))throw Error('Invalid terrain probe');
 const height=width/2,pixels=new Uint8Array(width*height*4),light=sun.map(v=>v/Math.hypot(...sun));
 for(let i=0;i<width;i++){
  const angle=((i+.5)/width-.5)*Math.PI*2;
  const dx=Math.sin(angle),dz=-Math.cos(angle);
  let row=0;
  function fill(end,rgb){
   while(row<Math.min(height,end)){
    const k=(row++*width+i)*4;
    for(let c=0;c<3;c++)pixels[k+c]=Math.round(Math.max(0,Math.min(1,rgb[c]/2))*255);
    pixels[k+3]=255;
   }
  }
  for(let r=.075;r<radius;r=r*1.035+.26){
   const x=eye[0]+dx*r,z=eye[2]+dz*r,y=heightAt(x,z);
   if(!Number.isFinite(y))continue;
   const top=Math.round((Math.atan2(y-eye[1],r)/Math.PI+.5)*height);
   if(top<=row)continue;
   const h=.24+r*.006;
   const nx=y-(heightAt(x+h,z)??y),nz=y-(heightAt(x,z+h)??y);
   const diffuse=Math.max(0,(nx*light[0]+h*light[1]+nz*light[2])/Math.hypot(nx,h,nz));
   fill(top,albedo.map((v,c)=>v*(.07+energy[c]*diffuse/Math.PI)));
  }
  fill(height,sky);
 }
 return {width,height,pixels};
}
export const environmentGLSL=`
uniform sampler2D uProbe;
uniform bool uHasProbe;
vec3 probeRay(vec3 d,float lod){
 vec2 st=vec2(atan(d.x,-d.z)*.159154943+.5,asin(clamp(d.y,-1.,1.))*.318309886+.5);
 return textureLod(uProbe,st,lod).rgb*2.;
}
vec3 roughReflection(vec3 R,vec3 N,float rough){
 vec3 T=normalize(cross(abs(R.y)>.96?vec3(1,0,0):vec3(0,1,0),R)),B=cross(R,T);
 float a=rough*rough,lod=log2(max(1.,float(textureSize(uProbe,0).x)*a*.092));
 vec3 color=probeRay(R,lod);
 if(uQuality<2)return color;
 float total=1.;
 for(int i=0;i<8;i++){
  float x=(float(i)+.5)/8.,phi=float(i)*2.399963;
  float cosT=sqrt((1.-x)/(1.+(a*a-1.)*x));
  vec3 H=R*cosT+(T*cos(phi)+B*sin(phi))*sqrt(max(0.,1.-cosT*cosT));
  vec3 L=reflect(-R,H);
  float weight=max(dot(N,L),0.);
  color+=probeRay(L,lod)*weight;total+=weight;
 }
 return color/total;
}
`;
