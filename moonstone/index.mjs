import {Vector2,Vector3,Box3,Object3D} from './transforms.mjs';
export * from './transforms.mjs';
export const DoubleSide=2,AdditiveBlending='add',DynamicDrawUsage='dynamic';
export const MathUtils={lerp:(a,b,t)=>a+(b-a)*t,clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),degToRad:t=>t*Math.PI/180};
export class Color {
 isColor=true;
 copy(c){return this.setRGB(c.r,c.g,c.b)}
 multiply(c){return this.setRGB(this.r*c.r,this.g*c.g,this.b*c.b)}
 multiplyScalar(s){return this.setRGB(this.r*s,this.g*s,this.b*s)}
 lerp(c,t){this.r+=(c.r-this.r)*t;this.g+=(c.g-this.g)*t;this.b+=(c.b-this.b)*t;return this}
 getHex(){return parseInt(this.getHexString(),16)}
 set(v){return this.setHex(typeof v==='string'?parseInt(v.replace('#',''),16):v)}
 clone(){return new Color().setRGB(...this.toArray())}
 getHexString(){return this.toArray().map(v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0')).join('')}
 constructor(value=0xffffff,g,b){if(g!==undefined)this.setRGB(value,g,b);else if(value?.isColor)this.copy(value);else this.set(value)}
 setHex(value){return this.setRGB(...[16,8,0].map(shift=>((Number(value)>>shift)&255)/255))}
 setRGB(r,g,b){Object.assign(this,{r,g,b});return this}
 toArray(){return [this.r,this.g,this.b]}
}
export class MeshStandardMaterial {
 clone(){const n=this.normalScale;return new this.constructor({...this,color:this.color.clone(),emissive:this.emissive.clone(),normalScale:n?.x===undefined?n:new Vector2(n.x,n.y),userData:{...this.userData}})}
 constructor({color=0xffffff,emissive=0,...opts}={}){
  Object.assign(this,{userData:{},visible:true,normalScale:new Vector2(1,1),depthWrite:true,depthTest:true,alphaTest:0,clearcoat:0,metalness:0,roughness:1,opacity:1,emissiveIntensity:1},opts);
  this.color=color instanceof Color?color:new Color(color);this.emissive=emissive instanceof Color?emissive:new Color(emissive);
 }
 dispose(){this.disposed=true}
}
export class MeshPhysicalMaterial extends MeshStandardMaterial {}
export class MeshBasicMaterial extends MeshStandardMaterial {unlit=true}
export class PointLight extends Object3D {
 constructor(color,intensity=1,distance=0){super();Object.assign(this,{color:new Color(color),intensity,distance})}
}
export class Mesh extends Object3D {
 isMesh=true;
 constructor(geometry,material=new MeshStandardMaterial()){super();Object.assign(this,{geometry,material})}
}
export class BufferAttribute {
 constructor(array,itemSize){Object.assign(this,{array,itemSize,count:array.length/itemSize})}
 getX(i){return this.array[i*this.itemSize]}
 getY(i){return this.array[i*this.itemSize+1]}
 getZ(i){return this.array[i*this.itemSize+2]}
 setX(i,x){this.array[i*this.itemSize]=x;return this}
 setY(i,y){this.array[i*this.itemSize+1]=y;return this}
 setZ(i,z){this.array[i*this.itemSize+2]=z;return this}
 setXY(i,x,y){return this.setX(i,x).setY(i,y)}
 setXYZ(i,x,y,z){return this.setXY(i,x,y).setZ(i,z)}
 clone(){return new BufferAttribute(this.array.slice(),this.itemSize)}
 set needsUpdate(value){if(value)this.version=(this.version||0)+1}
 setUsage(usage){this.usage=usage;return this}
}
export class Float32BufferAttribute extends BufferAttribute {constructor(a,n){super(new Float32Array(a),n)}}
export class InstancedMesh extends Mesh {
 isInstancedMesh=true;
 constructor(g,m,count){
  super(g,m);this.count=count;this.instanceMatrix=new BufferAttribute(new Float32Array(16*count),16);
 }
 setMatrixAt(i,m){this.instanceMatrix.array.set(m.elements,16*i)}
 setColorAt(i,c){this.instanceColor??=new BufferAttribute(new Float32Array(3*this.count).fill(1),3);this.instanceColor.array.set(c.toArray(),3*i)}
 dispose(){this.instanceMatrix=null;this.instanceColor=null}
}
export class BufferGeometry {
 get type(){return this._type||this.constructor.name}
 clone(){
  const g=new BufferGeometry();g._type=this.type;g.parameters={...this.parameters};
  for(const [key,a] of Object.entries(this.attributes))g.setAttribute(key,a.clone());
  if(this.index)g.setIndex(this.index.clone());
  if(this.targets)g.targets=structuredClone(this.targets);
  return g;
 }
 getAttribute(k){return this.attributes[k]}
 _transform(fn){
  for(const name of ["position","normal"]){
   const a=this.attributes[name];if(!a)continue;
   for(let i=0;i<a.count;i++){
    let [x,y,z]=fn(a.getX(i),a.getY(i),a.getZ(i),name==="normal");
    if(name==="normal"){const d=Math.hypot(x,y,z)||1;x/=d;y/=d;z/=d}
    else this.vertices[i]=[x,y,z];
    a.setXYZ(i,x,y,z);
   }
   a.needsUpdate=true;
  }
  this.boundingBox=this.boundingSphere=null;return this
 }
 translate(x,y,z){return this._transform((a,b,c,n)=>n?[a,b,c]:[a+x,b+y,c+z])}
 scale(x,y,z){return this._transform((a,b,c,n)=>n?[a/(x||1),b/(y||1),c/(z||1)]:[a*x,b*y,c*z])}
 rotateX(t){const u=Math.cos(t),v=Math.sin(t);return this._transform((x,y,z)=>[x,u*y-v*z,v*y+u*z])}
 rotateY(t){const u=Math.cos(t),v=Math.sin(t);return this._transform((x,y,z)=>[u*x+v*z,y,u*z-v*x])}
 rotateZ(t){const u=Math.cos(t),v=Math.sin(t);return this._transform((x,y,z)=>[u*x-v*y,v*x+u*y,z])}
 computeVertexNormals(){
  const p=this.attributes.position.array,n=new Float32Array(p.length),ix=this.index?.array;
  for(let i=0;i+2<(ix?.length??p.length/3);i+=3){
   const a=3*(ix?ix[i]:i),b=3*(ix?ix[i+1]:i+1),c=3*(ix?ix[i+2]:i+2);
   const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2],u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
   for(const j of [a,b,c]){n[j]+=y*w-z*v;n[j+1]+=z*u-x*w;n[j+2]+=x*v-y*u}
  }
  for(let i=0;i<p.length;i+=3){
   const d=Math.hypot(n[i],n[i+1],n[i+2])||1;
   n[i]/=d;n[i+1]/=d;n[i+2]/=d;
   const row=this.vertices[i/3];row[0]=p[i];row[1]=p[i+1];row[2]=p[i+2];
  }
  this.boundingBox=this.boundingSphere=null;this.setAttribute("normal",new BufferAttribute(n,3));return this
 }
 attributes={};vertices=[];triangles=[];
 setFromPoints(points){
  this.vertices=points.map(p=>p.toArray());this.finish();return this;
 }
 setAttribute(k,a){
  this.attributes[k]=a;
  if(k==='position')this.vertices=Array.from({length:a.count},(_,i)=>Array.from(a.array.slice(i*3,i*3+3)));
  return this;
 }
 setIndex(a){
  this.index=new BufferAttribute(Uint32Array.from(a.array??a),1);
  const ix=this.index.array;
  this.triangles=Array.from({length:ix.length/3},(_,i)=>Array.from(ix.slice(i*3,i*3+3)));
  return this;
 }
 computeBoundingBox(){this.boundingBox=new Box3();for(const p of this.vertices)this.boundingBox.expandByPoint(new Vector3(...p))}
 computeBoundingSphere(){
  this.computeBoundingBox();const center=this.boundingBox.min.clone().add(this.boundingBox.max).multiplyScalar(.5);
  this.boundingSphere={center,radius:this.vertices.reduce((r,p)=>Math.max(r,new Vector3(...p).sub(center).length()),0)};
 }
 finish(){this.setAttribute('position',new Float32BufferAttribute(this.vertices.flat(),3));this.setIndex(this.triangles.flat());if(this.triangles.length)this.computeVertexNormals()}
 dispose(){this.disposed=true}
}
const tau=Math.PI*2;
export class BoxGeometry extends BufferGeometry {
 constructor(x=1,y=1,z=1){
  super();
  this.parameters={width:x,height:y,depth:z};
  const corners=Array.from({length:8},(_,i)=>[x,y,z].map((v,j)=>v*(i&(1<<j)?.5:-.5)));
  const uv=[];
  for(const face of [[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]]){
   const b=this.vertices.length;for(const k of face)this.vertices.push(corners[k]);
   uv.push(0,0,1,0,1,1,0,1);this.triangles.push([b,b+1,b+2],[b,b+2,b+3])
  }
  this.finish();this.setAttribute("uv",new Float32BufferAttribute(uv,2))
 }
}
// A repeated meridian preserves UVs at the seam. Axial profiles run bottom to top.
function revolve(g,profile,n=32,start=0,span=tau){
 const uv=[];
 for(let j=0;j<profile.length;j++){
  const [r,y]=profile[j];
  for(let i=0;i<=n;i++){
   const a=start+span*i/n,k=g.vertices.length;
   g.vertices.push([r*Math.sin(a),y,r*Math.cos(a)]);uv.push(i/n,j/(profile.length-1));
   if(i&&j){
    if(profile[j-1][0])g.triangles.push([k-n-2,k-n-1,k]);
    if(r)g.triangles.push([k-n-2,k,k-1]);
   }
  }
 }
 g.finish();g.setAttribute("uv",new Float32BufferAttribute(uv,2))
}
export class CylinderGeometry extends BufferGeometry {
 constructor(top=1,bottom=1,height=1,n=32,rows=1,open=false,start=0,span=tau){
  super();this.parameters={radiusTop:top,radiusBottom:bottom,height};
  const path=[];
  for(let i=0;i<=rows;i++)path.push([bottom+(top-bottom)*i/rows,height*(i/rows-.5)]);
  revolve(this,path,n,start,span);
  if(open)return;
  const uv=Array.from(this.attributes.uv.array);
  for(const sign of [-1,1]){
   const r=sign>0?top:bottom;if(!r)continue;
   const y=sign*height/2,b=this.vertices.length;
   this.vertices.push([0,y,0]);uv.push(.5,.5);
   for(let i=0;i<=n;i++){
    const a=start+span*i/n,x=Math.sin(a),z=Math.cos(a);
    this.vertices.push([r*x,y,r*z]);uv.push(.5+.5*x,.5+.5*z);
    if(i)this.triangles.push(sign>0?[b,b+i,b+i+1]:[b,b+i+1,b+i])
   }
  }
  this.finish();this.setAttribute("uv",new Float32BufferAttribute(uv,2))
 }
}
export class SphereGeometry extends BufferGeometry {
 constructor(r=1,n=24,rows=12,start=0,span=tau,theta=0,sweep=Math.PI){
  super();this.parameters={radius:r};const path=[];
  for(let i=0;i<=rows;i++){const t=theta+sweep*(1-i/rows);path.push([Math.abs(Math.sin(t))<1e-8?0:r*Math.sin(t),r*Math.cos(t)])}
  revolve(this,path,n,start-Math.PI/2,span);
  const normal=this.attributes.normal;
  for(let i=0;i<this.vertices.length;i++)normal.setXYZ(i,...this.vertices[i].map(x=>x/(r||1)));
 }
}
export class OctahedronGeometry extends SphereGeometry {constructor(r=1){super(r,4,2)}}
export class TorusGeometry extends BufferGeometry {
 constructor(r=1,t=.25,n=8,m=32,arc=tau){
  super();
  const uv=[],normals=[];
  for(let i=0;i<=m;i++)for(let j=0;j<=n;j++){
   const a=arc*i/m,b=tau*j/n,s=r+t*Math.cos(b),k=this.vertices.length;
   this.vertices.push([s*Math.cos(a),s*Math.sin(a),t*Math.sin(b)]);
   uv.push(i/m,j/n);normals.push(Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b));
   if(i&&j)this.triangles.push([k-n-2,k-1,k],[k-n-2,k,k-n-1]);
  }
  this.finish();this.setAttribute("uv",new Float32BufferAttribute(uv,2));this.setAttribute("normal",new Float32BufferAttribute(normals,3));
 }
}
export class CircleGeometry extends BufferGeometry {
 constructor(r=1,n=32){
  super();this.vertices.push([0,0,0]);const uv=[.5,.5];
  for(let i=0;i<n;i++){
   this.vertices.push([r*Math.cos(tau*i/n),r*Math.sin(tau*i/n),0]);uv.push(.5+.5*Math.cos(tau*i/n),.5+.5*Math.sin(tau*i/n));
   this.triangles.push([0,i+1,1+(i+1)%n]);
  }
  this.finish();this.setAttribute("uv",new Float32BufferAttribute(uv,2));
 }
}
export class Shape {
 curves=[];holes=[];points=[];
 lineTo(x,y){this.points.push([x,y]);this.cursor=[x,y];return this}
 closePath(){this.cursor=this.points[0];return this}
 absarc(x,y,r,a,b,cw=false){let d=b-a;if(cw&&d>0)d-=tau;if(!cw&&d<0)d+=tau;for(let i=0;i<=32;i++)this.lineTo(x+r*Math.cos(a+d*i/32),y+r*Math.sin(a+d*i/32));return this}
 moveTo(x,y){return this.lineTo(x,y)}
 bezierCurveTo(x1,y1,x2,y2,x3,y3){
  const end=[x3,y3];this.curves.push([this.cursor,[x1,y1],[x2,y2],end]);this.cursor=end;
 }
}
export class ShapeGeometry extends BufferGeometry {
 constructor(shape,n=8){
  super();
  for(const curve of shape.curves)for(let j=0;j<n;j++){
   const t=j/n,u=1-t,w=[u*u*u,3*t*u*u,3*t*t*u,t*t*t];
   this.vertices.push([0,1].map(k=>curve.reduce((v,p,i)=>v+p[k]*w[i],0)).concat(0));
  }
  for(let i=1;i<this.vertices.length-1;i++)this.triangles.push([0,i+1,i]);
  this.finish();
 }
}

export const RepeatWrapping='repeat';
export const SRGBColorSpace='srgb',NoColorSpace='linear';
export class TextureLoader {
 loadAsync(path){return new Promise((resolve,reject)=>this.load(path,resolve,null,reject))}
 load(path,done,progress,error){
  const image=new Image(),tex=new CanvasTexture(image);
  tex.pending=true;image.onload=()=>{tex.pending=false;tex.needsUpdate=true;done?.(tex)};
  image.onerror=()=>error?.(Error('Texture load failed'));
  image.src=path;return tex;
 }
}
export class CanvasTexture {
 repeat=new Vector2(1,1);offset=new Vector2();flipY=true;
 clone(){return Object.assign(new CanvasTexture(this.image),this,{repeat:new Vector2(this.repeat.x,this.repeat.y)})}
 constructor(image){this.image=image;this.isTexture=true}
 dispose(){this.disposed=true}
}
export class LatheGeometry extends BufferGeometry {
 constructor(points,segments){super();revolve(this,points.map(v=>[v.x,v.y]),segments)}
 rotateZ(angle){
  const c=Math.cos(angle),s=Math.sin(angle);
  this.vertices=this.vertices.map(([x,y,z])=>[x*c-y*s,x*s+y*c,z]);
  this.finish();return this;
 }
}
export class ConeGeometry extends CylinderGeometry {constructor(r,h,n){super(0,r,h,n)}}
export class PlaneGeometry extends BufferGeometry {
 constructor(w=1,h=1,n=1,m=1){
  super();this.parameters={width:w,height:h};const uv=[];
  for(let y=0;y<=m;y++)for(let x=0;x<=n;x++){
   const k=this.vertices.length;this.vertices.push([(x/n-.5)*w,(.5-y/m)*h,0]);uv.push(x/n,1-y/m);
   if(x&&y)this.triangles.push([k-n-2,k-1,k-n-1],[k-1,k,k-n-1])
  }
  this.finish();this.setAttribute("uv",new Float32BufferAttribute(uv,2))
 }
}
export class DirectionalLight extends PointLight {
 target=new Object3D();shadow={camera:{},mapSize:new Vector2(1024,1024),bias:0,radius:1};
}
export class HemisphereLight extends PointLight {
 constructor(s,g,i){super(s,i);this.groundColor=new Color(g)}
}
export class FogExp2 {constructor(color,density){this.color=new Color(color);this.density=density}}
export class LineBasicMaterial extends MeshBasicMaterial {}
export class PointsMaterial extends MeshBasicMaterial {}
export class Line extends Mesh {lines=true}
export class Points extends Mesh {points=true}
export class GridHelper extends Mesh {
 constructor(size,n,axis,color){
  super(new BufferGeometry(),new MeshBasicMaterial({color}));
  this.lines=true;
  for(let i=0;i<=n;i++){
   const a=size/2,t=size*i/n-a;
   this.geometry.vertices.push([-a,0,t],[a,0,t],[t,0,-a],[t,0,a]);
  }
  this.geometry.finish();
 }
}
export class SkeletonHelper extends Mesh {
 constructor(root){super(new BufferGeometry(),new MeshBasicMaterial({color:0xffbb44,depthTest:false}));this.lines=true;this.subject=root}
 refresh(){
  this.geometry.vertices=[];
  this.subject.traverse(o=>{if(o.isBone&&o.parent?.isBone)for(const p of [o,o.parent])this.geometry.vertices.push(p.matrixWorld.elements.slice(12,15))});
  this.geometry.finish();
 }
}

export const BackSide=1,NormalBlending='normal',ClampToEdgeWrapping='clamp',EquirectangularReflectionMapping='equirectangular',ACESFilmicToneMapping='aces',PCFSoftShadowMap='pcf';
export class Fog {constructor(color,near,far){Object.assign(this,{color:new Color(color),near,far})}}
export class ShaderMaterial extends MeshBasicMaterial {isShaderMaterial=true;constructor(o={}){super({uniforms:{},...o})}}
export class SpriteMaterial extends MeshBasicMaterial {constructor(o={}){super({rotation:0,transparent:true,...o})}}
export class Sprite extends Mesh {
 isSprite=true;center=new Vector2(.5,.5);
 constructor(m=new SpriteMaterial()){super(new PlaneGeometry(),m)}
}
export class LineSegments extends Line {}
export class Path extends Shape {}
export class RingGeometry extends BufferGeometry {
 constructor(inner=.5,outer=1,n=32){
  super();const uv=[];
  for(let i=0;i<=n;i++){
   const t=tau*i/n,k=2*i;
   for(const r of [inner,outer]){
    const x=Math.cos(t)*r,y=Math.sin(t)*r;
    this.vertices.push([x,y,0]);uv.push(.5+.5*x/outer,.5+.5*y/outer);
   }
   if(i)this.triangles.push([k-2,k-1,k],[k-1,k+1,k])
  }
  this.finish();this.setAttribute('uv',new Float32BufferAttribute(uv,2))
 }
}
export class CapsuleGeometry extends BufferGeometry {
 constructor(r=1,h=1,steps=6,n=12){
  super();const path=[];
  for(const side of [-1,1])for(let i=0;i<=steps;i++){
   const t=Math.PI/2*(i/steps+(side<0?-1:0));
   path.push([r*Math.cos(t),r*Math.sin(t)+side*h/2]);
  }
  revolve(this,path,n)
 }
}
export class CatmullRomCurve3 {
 constructor(points,closed=false){this.points=points;this.closed=closed}
 getPoint(t,out=new Vector3()){
  const p=this.points,n=p.length,x=Math.max(0,Math.min(1,t))*(this.closed?n:n-1),k=Math.floor(x),u=x-k;
  const at=j=>p[this.closed?(n+j)%n:Math.max(0,Math.min(n-1,j))];
  const a=at(k-1),b=at(k),c=at(k+1),d=at(k+2);
  for(const h of ['x','y','z']){
   const l=.5*(c[h]-a[h]),r=.5*(d[h]-b[h]),s=c[h]-b[h];
   out[h]=b[h]+u*(l+u*(3*s-2*l-r+u*(l+r-2*s)));
  }
  return out
 }
}
export class TubeGeometry extends BufferGeometry {
 constructor(path,steps=64,r=1,n=8){
  super();let prev;const uv=[];
  for(let i=0;i<=steps;i++){
   const t=i/steps,p=path.getPoint(t),dir=path.getPoint(t+.0001).sub(path.getPoint(t-.0001)).normalize();
   const axis=prev||new Vector3(Math.abs(dir.x)<.9?1:0,Math.abs(dir.x)<.9?0:1,0);
   const bin=dir.clone().cross(axis).normalize(),norm=bin.clone().cross(dir).normalize();prev=norm;
   for(let j=0;j<=n;j++){
    const a=tau*j/n,k=this.vertices.length;
    this.vertices.push(p.clone().addScaledVector(norm,r*Math.cos(a)).addScaledVector(bin,r*Math.sin(a)).toArray());
    uv.push(t,j/n);
    if(i&&j)this.triangles.push([k-n-2,k-n-1,k],[k-n-2,k,k-1]);
   }
  }
  this.finish();this.setAttribute('uv',new Float32BufferAttribute(uv,2))
 }
}
// Construct the dual of an icosahedron from the centers of its triangular facets.
const phi=(Math.sqrt(5)+1)/2,ico=[],faces=[];
for(const h of [-1,1])for(const k of [-phi,phi])ico.push(new Vector3(0,h,k),new Vector3(h,k,0),new Vector3(k,0,h));
for(let i=0;i<12;i++)for(let j=i+1;j<12;j++)for(let k=j+1;k<12;k++){
 const [a,b,c]=[ico[i],ico[j],ico[k]];
 if(Math.max(a.distanceTo(b),a.distanceTo(c),b.distanceTo(c))<2.01)
  faces.push(b.clone().sub(a).cross(c.clone().sub(a)).dot(a)>0?[i,j,k]:[i,k,j]);
}
const dual=faces.map(([a,b,c])=>ico[a].clone().add(ico[b]).add(ico[c]).normalize());
const pentagons=ico.map((v,i)=>{
 const z=v.clone().normalize(),x=z.clone().cross(new Vector3(1,0,0)).normalize(),y=z.clone().cross(x);
 const angle=j=>Math.atan2(dual[j].dot(y),dual[j].dot(x));
 return faces.map((_,j)=>j).filter(j=>faces[j].includes(i)).sort((a,b)=>angle(a)-angle(b));
});
class Mineral extends BufferGeometry {
 constructor(r,detail,points,polys){
  super();const uv=[];
  const cut=(a,b,c,l)=>{
   if(l){
    const ab=a.clone().add(b).normalize(),bc=b.clone().add(c).normalize(),ca=c.clone().add(a).normalize();
    cut(a,ab,ca,l-1);cut(ab,b,bc,l-1);cut(ca,bc,c,l-1);cut(ab,bc,ca,l-1);
   }else{
    const j=this.vertices.length;
    for(const v of [a,b,c]){
     this.vertices.push(v.clone().multiplyScalar(r).toArray());uv.push(.5+Math.atan2(v.x,v.z)/tau,.5+Math.asin(v.y)/Math.PI)
    }
    this.triangles.push([j,j+1,j+2])
   }
  };
  for(const face of polys)for(let i=1;i+1<face.length;i++)cut(...[face[0],face[i],face[i+1]].map(k=>points[k].clone().normalize()),detail);
  this.finish();this.setAttribute('uv',new Float32BufferAttribute(uv,2));
  if(detail)this.setAttribute('normal',new Float32BufferAttribute(this.vertices.flat().map(x=>x/r),3))
 }
}
export class DodecahedronGeometry extends Mineral {constructor(r=1,d=0){super(r,d,dual,pentagons)}}
export class IcosahedronGeometry extends Mineral {constructor(r=1,d=0){super(r,d,ico,faces)}}
// Scan adjacent x intervals into trapezoids, subtracting each opening before capping.
export class ExtrudeGeometry extends BufferGeometry {
 constructor(shape,{depth=1}={}){
  super();const rings=[shape,...shape.holes].map(s=>s.points),uv=[];
  const quad=(a,b,c,d,reverse=false)=>{
   const k=this.vertices.length;for(const v of [a,b,c,d]){this.vertices.push(v);uv.push(v[0]+v[2],v[1]+v[2])}
   for(const face of [[k,k+1,k+2],[k,k+2,k+3]])this.triangles.push(reverse?face.reverse():face);
  };
  const edges=rings.map(ring=>ring.map(([x,y],i)=>{
   const [u,v]=ring[(i+1)%ring.length];
   return {x,y,u,v,at:t=>y+(t-x)*(v-y)/(u-x)};
  }));
  const xs=[...new Set(rings.flat().map(p=>p[0]))].sort((a,b)=>a-b);
  for(let i=1;i<xs.length;i++){
   const l=xs[i-1],r=xs[i],m=(l+r)/2;if(r-l<1e-7)continue;
   const cuts=edges.map(row=>row.filter(e=>m>Math.min(e.x,e.u)&&m<Math.max(e.x,e.u)).sort((a,b)=>a.at(m)-b.at(m)));
   const lines=cuts.flat().sort((a,b)=>a.at(m)-b.at(m));
   for(let j=1;j<lines.length;j++){
    const a=lines[j-1],b=lines[j],h=(a.at(m)+b.at(m))/2;
    const inside=row=>row.filter(e=>e.at(m)<h).length%2;
    if(!inside(cuts[0])||cuts.slice(1).some(inside))continue;
    for(const z of [0,depth])quad([l,a.at(l),z],[r,a.at(r),z],[r,b.at(r),z],[l,b.at(l),z],!z);
    for(const e of [a,b])quad([l,e.at(l),0],[r,e.at(r),0],[r,e.at(r),depth],[l,e.at(l),depth],e===b)
   }
  }
  for(const [i,row] of edges.entries())for(const {x,y,u,v} of row)if(x===u&&y!==v)quad([x,y,0],[x,v,0],[x,v,depth],[x,y,depth],i>0);
  this.finish();this.setAttribute('uv',new Float32BufferAttribute(uv,2))
 }
}
