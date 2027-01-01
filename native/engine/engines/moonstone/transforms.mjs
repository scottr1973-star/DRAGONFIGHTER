// Mutable transforms for gameplay rigs. Matrices follow the native scene convention.
import {nativeEulerFromQuaternion,nativeComposeTransform,nativeMatrixMultiply,nativeQuaternionFromEuler,nativeTransformPoint} from '../native_scene/index.mjs';
import {invertNativeAffine,transformNativeSpatialNormal,intersectNativeTriangle} from '../native_spatial/index.mjs';

// GLB nodes can be reflected or animated through zero. Keep the static
// scene's positive-scale validation separate from the mutable rig path.
export function rigTransform(t){
 if(t.scale.every(v=>v>=.0001))return nativeComposeTransform(t);
 const m=nativeComposeTransform({...t,scale:[1,1,1]});
 for(let i=0;i<3;i++){
  if(!Number.isFinite(t.scale[i])||Math.abs(t.scale[i])>10000)throw Error('Invalid rig scale');
  for(let k=0;k<3;k++)m[4*i+k]*=t.scale[i];
 }
 return m;
}
export class Vector2 {
 constructor(x=0,y=0){this.set(x,y)}
 set(x,y){Object.assign(this,{x,y});return this}
}
export class Vector3 {
 constructor(x=0,y=0,z=0){this.set(x,y,z)}
 set(x,y,z){Object.assign(this,{x,y,z});return this}
 setScalar(s){return this.set(s,s,s)}
 copy(p){return this.set(p.x,p.y,p.z)}
 clone(){return new Vector3().copy(this)}
 toArray(){return [this.x,this.y,this.z]}
 fromArray(a){return this.set(a[0],a[1],a[2])}
 dot(p){return this.x*p.x+this.y*p.y+this.z*p.z}
 lengthSq(){return this.dot(this)}
 length(){return Math.sqrt(this.lengthSq())}
 normalize(){return this.multiplyScalar(1/(this.length()||1))}
 negate(){return this.multiplyScalar(-1)}
 multiplyScalar(s){return this.set(this.x*s,this.y*s,this.z*s)}
 min(v){return this.set(Math.min(this.x,v.x),Math.min(this.y,v.y),Math.min(this.z,v.z))}
 max(v){return this.set(Math.max(this.x,v.x),Math.max(this.y,v.y),Math.max(this.z,v.z))}
 addScaledVector(p,s){return this.set(this.x+s*p.x,this.y+s*p.y,this.z+s*p.z)}
 add(p){return this.addScaledVector(p,1)}
 sub(p){return this.addScaledVector(p,-1)}
 subVectors(a,b){return this.set(a.x-b.x,a.y-b.y,a.z-b.z)}
 crossVectors(a,b){return this.set(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x)}
 lerp(p,t){return this.addScaledVector(p.clone().sub(this),t)}
 distanceTo(p){return this.clone().sub(p).length()}
 cross(p){return this.crossVectors(this,p)}
 applyMatrix4(m){return this.fromArray(nativeTransformPoint(m.elements,this.toArray()))}
 applyNormalMatrix(m){return this.fromArray(transformNativeSpatialNormal(m.source,this.toArray()))}
 applyQuaternion(q){
  const axis=new Vector3(q.x,q.y,q.z),t=new Vector3().crossVectors(axis,this).multiplyScalar(2);
  return this.addScaledVector(t,q.w).add(new Vector3().crossVectors(axis,t));
 }
}
export class Quaternion {
 constructor(x=0,y=0,z=0,w=1){this.set(x,y,z,w)}
 set(x,y,z,w){Object.assign(this,{x,y,z,w});this.changed?.();return this}
 identity(){return this.set(0,0,0,1)}
 toArray(){return [this.x,this.y,this.z,this.w]}
 copy(q){return this.set(...q.toArray())}
 clone(){return new Quaternion().copy(this)}
 normalize(){const n=Math.hypot(...this.toArray());return n?this.set(...this.toArray().map(v=>v/n)):this.identity()}
 setFromAxisAngle(a,t){const s=Math.sin(t/2);return this.set(a.x*s,a.y*s,a.z*s,Math.cos(t/2))}
 setFromRotationMatrix(m){m.decompose(new Vector3(),this,new Vector3());return this}
 slerp(q,t){
  const a=this.toArray(),b=q.toArray(),dot=a.reduce((r,v,i)=>r+v*b[i],0);
  const angle=Math.acos(Math.min(1,Math.abs(dot))),weight=x=>angle<.0001?x:Math.sin(angle*x)/Math.sin(angle);
  return this.set(...a.map((v,i)=>v*weight(1-t)+(dot<0?-1:1)*b[i]*weight(t))).normalize();
 }
 setFromUnitVectors(a,b){
  const w=1+a.dot(b),v=new Vector3().crossVectors(a,b);
  if(w<1e-9)v.crossVectors(a,Math.abs(a.x)<.8?new Vector3(1):new Vector3(0,1));
  return this.set(v.x,v.y,v.z,Math.max(0,w)).normalize();
 }
 product(a,b){
  const v=new Vector3().crossVectors(a,b).addScaledVector(a,b.w).addScaledVector(b,a.w);
  return this.set(v.x,v.y,v.z,a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z);
 }
 multiply(q){return this.product(this,q)}
 premultiply(q){return this.product(q,this)}
}
export class Matrix3 {getNormalMatrix(m){this.source=m.elements;return this}}
export class Matrix4 {
 constructor(){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}
 clone(){const o=new Matrix4();o.elements=this.elements.slice();return o}
 invert(){this.elements=invertNativeAffine(this.elements);return this}
 determinant(){const m=this.elements;return m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5])}
 compose(p,q,s){this.elements=rigTransform({position:p.toArray(),rotation:q.toArray(),scale:s.toArray()});return this}
 decompose(p,q,s){
  const m=this.elements;
  p.fromArray(m.slice(12));s.set(...[0,4,8].map(i=>Math.hypot(...m.slice(i,i+3))));
  if(this.determinant()<0)s.x*=-1;
  const [a,b,c,,d,e,f,,g,h,i]=m.map((v,k)=>v/s.toArray()[k>>2]);
  const t=a+e+i;
  if(t>0){const r=2*Math.sqrt(t+1);q.set((f-h)/r,(g-c)/r,(b-d)/r,r/4)}
  else if(a>e&&a>i){const r=2*Math.sqrt(1+a-e-i);q.set(r/4,(d+b)/r,(c+g)/r,(f-h)/r)}
  else if(e>i){const r=2*Math.sqrt(1+e-a-i);q.set((b+d)/r,r/4,(f+h)/r,(g-c)/r)}
  else {const r=2*Math.sqrt(1+i-a-e);q.set((c+g)/r,(h+f)/r,r/4,(b-d)/r)}
  q.normalize();return this;
 }
 makeBasis(x,y,z){this.elements=[...x.toArray(),0,...y.toArray(),0,...z.toArray(),0,0,0,0,1];return this}
 multiplyMatrices(a,b){this.elements=nativeMatrixMultiply(a.elements,b.elements);return this}
}
let nextId=0;
export class Object3D {
 isObject3D=true;uuid='moon-'+(++nextId);name='';
 clone(deep=true){
  const o=new this.constructor();
  o.name=this.name;o.userData=structuredClone(this.userData);
  for(const k of ['geometry','material','visible','intensity','distance','castShadow','receiveShadow'])if(k in this)o[k]=this[k];
  if(this.color)o.color=this.color.clone();
  o.position.copy(this.position);o.scale.copy(this.scale);o.quaternion.copy(this.quaternion);
  if(deep)for(const child of this.children)o.add(child.clone());
  return o;
 }
 getWorldQuaternion(out){this.updateWorldMatrix(true,false);this.matrixWorld.decompose(new Vector3(),out,new Vector3());return out}
 updateMatrixWorld(){this.updateWorldMatrix(true,true)}
 constructor(){
  this.position=new Vector3();this.scale=new Vector3(1,1,1);this.quaternion=new Quaternion();
  const angles=new Vector3();let editing=false;
  this.quaternion.changed=()=>{if(!editing)angles.fromArray(nativeEulerFromQuaternion(this.quaternion.toArray()))};
  this.rotation=new Proxy(angles,{set:(r,k,v)=>{
   r[k]=v;editing=true;this.quaternion.set(...nativeQuaternionFromEuler(r.x,r.y,r.z));editing=false;return true;
  }});
  this.parent=null;this.children=[];this.visible=true;this.userData={};
  this.matrix=new Matrix4();this.matrixWorld=new Matrix4();
 }
 add(...items){
  for(const o of items){
   for(let p=this;p;p=p.parent)if(p===o)throw Error('Cycle in rig');
   o.removeFromParent();o.parent=this;this.children.push(o);
  }
  return this;
 }
 clear(){return this.remove(...this.children)}
 remove(...items){for(const o of items)if(o.parent===this){this.children.splice(this.children.indexOf(o),1);o.parent=null}return this}
 removeFromParent(){this.parent?.remove(this);return this}
 traverse(fn){fn(this);for(const child of this.children)child.traverse(fn)}
 rotateX(t){return this.rotate(new Vector3(1),t)}
 rotateY(t){return this.rotate(new Vector3(0,1),t)}
 rotateZ(t){return this.rotate(new Vector3(0,0,1),t)}
 rotate(axis,t){this.quaternion.multiply(new Quaternion().setFromAxisAngle(axis,t));return this}
 transform(){return {position:this.position.toArray(),rotation:this.quaternion.toArray(),scale:this.scale.toArray()}}
 updateMatrix(){this.matrix.elements=rigTransform(this.transform())}
 updateWorldMatrix(parents,children){
  if(parents)this.parent?.updateWorldMatrix(true,false);
  this.updateMatrix();
  if(this.parent)this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix);
  else this.matrixWorld.elements=this.matrix.elements.slice();
  if(children)for(const o of this.children)o.updateWorldMatrix(false,true);
 }
 getWorldPosition(v){this.updateWorldMatrix(true,false);return v.fromArray(this.matrixWorld.elements.slice(12))}
 getWorldScale(v){this.updateWorldMatrix(true,false);const m=this.matrixWorld.elements;return v.set(...[0,4,8].map(i=>Math.hypot(...m.slice(i,i+3))))}
 worldToLocal(v){this.updateWorldMatrix(true,false);return v.fromArray(nativeTransformPoint(invertNativeAffine(this.matrixWorld.elements),v.toArray()))}
}
export class Group extends Object3D {}
export class Scene extends Group {}
export class PerspectiveCamera extends Object3D {
 up=new Vector3(0,1);target=new Vector3();zoom=1;
 lookAt(v){this.target.copy(v)}
 getWorldDirection(out){return out.subVectors(this.target,this.position).normalize()}
 parameters(){return {eye:this.position.toArray(),target:this.target.toArray(),up:this.up.toArray(),fov:this.fov,near:this.near,far:this.far}}
 constructor(fov=50,aspect=1,near=.1,far=2000){super();Object.assign(this,{fov,aspect,near,far})}
}
export class Box3 {
 constructor(){this.min=new Vector3().setScalar(Infinity);this.max=new Vector3().setScalar(-Infinity)}
 isEmpty(){return this.min.x>this.max.x}
 getSize(out){return this.isEmpty()?out.setScalar(0):out.subVectors(this.max,this.min)}
 getCenter(out){return this.isEmpty()?out.setScalar(0):out.copy(this.max).add(this.min).multiplyScalar(.5)}
 setFromObject(o){
  this.min.setScalar(Infinity);this.max.setScalar(-Infinity);o.updateMatrixWorld();
  o.traverse(n=>{if(n.geometry)for(const v of n.geometry.vertices)this.expandByPoint(new Vector3(...v).applyMatrix4(n.matrixWorld))});
  return this;
 }
 expandByPoint(p){this.min.min(p);this.max.max(p);return this}
 clone(){return new Box3().expandByPoint(this.min).expandByPoint(this.max)}
 applyMatrix4(m){
  const b=new Box3();
  for(let i=0;i<8;i++){
   const point=['x','y','z'].map((k,j)=>(i&(1<<j)?this.max:this.min)[k]);
   b.expandByPoint(new Vector3(...nativeTransformPoint(m.elements,point)));
  }
  this.min=b.min;this.max=b.max;return this;
 }
 intersectsBox(b){return ['x','y','z'].every(k=>this.min[k]<=b.max[k]&&this.max[k]>=b.min[k])}
}
export class Raycaster {
 near=0;far=Infinity;
 set(origin,direction){this.origin=origin.toArray();this.direction=direction.toArray()}
 setFromCamera(p,c){
  const d=c.getWorldDirection(new Vector3()),x=new Vector3().crossVectors(d,c.up).normalize(),y=new Vector3().crossVectors(x,d);
  const f=Math.tan(c.fov*Math.PI/360);
  d.addScaledVector(x,p.x*c.aspect*f).addScaledVector(y,p.y*f).normalize();
  this.ray={origin:c.position.clone(),direction:d};this.set(c.position,d);
 }
 intersectObjects(objects,recursive=true){
  const hits=[];
  const visit=o=>{if(o.visible===false)return;if(o.isMesh)hits.push(...this.intersectObject(o));if(recursive)o.children.forEach(visit)};
  for(const o of objects){o.updateMatrixWorld();visit(o)}
  return hits.sort((a,b)=>a.distance-b.distance);
 }
 intersectObject(mesh){
  const g=mesh.geometry,hits=[],m=mesh.matrixWorld.elements;
  const pts=g.vertices.map(v=>nativeTransformPoint(m,v));
  for(const [a,b,c] of g.triangles){
   const hit=intersectNativeTriangle(this.origin,this.direction,pts[a],pts[b],pts[c],{minDistance:this.near,maxDistance:this.far});
   if(!hit)continue;
   const base=new Vector3(...g.vertices[a]);
   const normal=new Vector3().crossVectors(new Vector3(...g.vertices[b]).sub(base),new Vector3(...g.vertices[c]).sub(base)).normalize();
   hits.push({distance:hit.distance,point:new Vector3(...hit.point),face:{normal},object:mesh});
  }
  return hits.sort((a,b)=>a.distance-b.distance);
 }
}
