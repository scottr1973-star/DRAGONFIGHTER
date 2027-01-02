// Mutable transforms for gameplay rigs. Matrices follow the native scene convention.
// Mutable affine math shared by the rig, renderer, and surface queries.
function nativeMatrixMultiply(a,b,m=Array(16)){
 for(let i=0;i<16;i+=4)for(let j=0;j<4;j++)
  m[i+j]=a[j]*b[i]+a[4+j]*b[i+1]+a[8+j]*b[i+2]+a[12+j]*b[i+3];
 return m;
}
function nativeTransformPoint(a,[x,y,z]){
 const w=a[3]*x+a[7]*y+a[11]*z+a[15];
 return [0,1,2].map(k=>(a[k]*x+a[k+4]*y+a[k+8]*z+a[k+12])/w);
}
function invertNativeAffine(m){
 const [a,b,c,,d,e,f,,g,h,i,,x,y,z]=m;
 const det=a*(e*i-h*f)-d*(b*i-h*c)+g*(b*f-e*c);
 if(!det)throw Error('Singular transform');
 const r=[e*i-h*f,c*h-b*i,b*f-e*c,0,f*g-d*i,a*i-c*g,c*d-a*f,0,d*h-e*g,g*b-a*h,a*e-d*b,0].map(v=>v/det);
 for(let k=0;k<3;k++)r.push(-r[k]*x-r[k+4]*y-r[k+8]*z);
 r.push(1);return r;
}
function transformNativeSpatialNormal(m,[x,y,z]){
 const r=invertNativeAffine(m);
 return [0,4,8].map(k=>r[k]*x+r[k+1]*y+r[k+2]*z);
}
export function rigTransform({position:[a,b,c],rotation:[x,y,z,w],scale:[u,v,t]}){
 return [(1-2*(y*y+z*z))*u,2*(x*y+w*z)*u,2*(x*z-w*y)*u,0,
  2*(x*y-w*z)*v,(1-2*(x*x+z*z))*v,2*(y*z+w*x)*v,0,
  2*(x*z+w*y)*t,2*(y*z-w*x)*t,(1-2*(x*x+y*y))*t,0,a,b,c,1];
}
export class Euler {
 constructor(x=0,y=0,z=0,order='XYZ'){this.set(x,y,z,order)}
 set(x,y,z,order=this.order){Object.assign(this,{x,y,z,order});return this}
 copy(e){return this.set(e.x,e.y,e.z,e.order)}
 clone(){return new Euler().copy(this)}
 fromQuaternion(q){
  const {x,y,z,w}=q;
  const clamp=t=>Math.max(-1,Math.min(1,t));
  if(this.order==='YXZ'){
   const v=clamp(2*(w*x-y*z));
   return Math.abs(v)<.9999999?this.set(Math.asin(v),Math.atan2(2*(x*z+w*y),1-2*(x*x+y*y)),Math.atan2(2*(x*y+w*z),1-2*(x*x+z*z))):
    this.set(Math.asin(v),Math.atan2(2*(w*y-x*z),1-2*(y*y+z*z)),0);
  }
  const v=clamp(2*(x*z+w*y));
  return Math.abs(v)<.9999999?this.set(Math.atan2(2*(w*x-y*z),1-2*(x*x+y*y)),Math.asin(v),Math.atan2(2*(w*z-x*y),1-2*(y*y+z*z))):
   this.set(Math.atan2(2*(y*z+w*x),1-2*(x*x+z*z)),Math.asin(v),0);
 }
}
export class Vector2 {
 copy(v){return this.set(v.x,v.y)}
 clone(){return new Vector2(this.x,this.y)}
 toArray(){return [this.x,this.y]}
 constructor(x=0,y=0){this.set(x,y)}
 set(x,y){Object.assign(this,{x,y});return this}
}
export class Vector3 {
 addScalar(s){return this.set(this.x+s,this.y+s,this.z+s)}
 multiply(v){return this.set(this.x*v.x,this.y*v.y,this.z*v.z)}
 fromBufferAttribute(a,i){return this.set(a.getX(i),a.getY(i),a.getZ(i))}
 applyEuler(e){return this.applyQuaternion(new Quaternion().setFromEuler(e))}
 distanceToSquared(p){return (p.x-this.x)**2+(p.y-this.y)**2+(p.z-this.z)**2}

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
 applyNormalMatrix(m){return this.fromArray(transformNativeSpatialNormal(m.source,this.toArray())).normalize()}
 applyQuaternion(q){
  const axis=new Vector3(q.x,q.y,q.z),t=new Vector3().crossVectors(axis,this).multiplyScalar(2);
  return this.addScaledVector(t,q.w).add(new Vector3().crossVectors(axis,t));
 }
}
export class Quaternion {
 invert(){return this.set(-this.x,-this.y,-this.z,this.w)}
 setFromEuler({x,y,z,order='XYZ'}){
  const a=Math.cos(x/2),b=Math.sin(x/2),c=Math.cos(y/2),d=Math.sin(y/2),e=Math.cos(z/2),f=Math.sin(z/2);
  if(order!=='XYZ'&&order!=='YXZ')throw Error('Unsupported rotation order '+order);
  const sign=order==='XYZ'?1:-1;
  return this.set(b*c*e+a*d*f,a*d*e-b*c*f,a*c*f+sign*b*d*e,a*c*e-sign*b*d*f);
 }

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
 copy(m){this.elements=m.elements.slice();return this}
 multiply(m){return this.multiplyMatrices(this,m)}
 fromArray(a,start=0){this.elements=Array.from(a.slice(start,start+16));return this}

 constructor(){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}
 clone(){const o=new Matrix4();o.elements=this.elements.slice();return o}
 invert(){this.elements=invertNativeAffine(this.elements);return this}
 determinant(){const m=this.elements;return m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5])}
 compose(p,q,s){this.elements=rigTransform({position:p.toArray(),rotation:q.toArray(),scale:s.toArray()});return this}
 decompose(p,q,s){
  const m=this.elements;
  p.fromArray(m.slice(12));s.set(...[0,4,8].map(i=>Math.hypot(...m.slice(i,i+3))));
  if(this.determinant()<0)s.x*=-1;
  if(!s.x||!s.y||!s.z){q.identity();return this}
  const [a,b,c,,d,e,f,,g,h,i]=m.slice(0,11).map((v,k)=>v/(k<4?s.x:k<8?s.y:s.z));
  const t=a+e+i;
  if(t>0){const r=2*Math.sqrt(t+1);q.set((f-h)/r,(g-c)/r,(b-d)/r,r/4)}
  else if(a>e&&a>i){const r=2*Math.sqrt(1+a-e-i);q.set(r/4,(d+b)/r,(c+g)/r,(f-h)/r)}
  else if(e>i){const r=2*Math.sqrt(1+e-a-i);q.set((b+d)/r,r/4,(f+h)/r,(g-c)/r)}
  else {const r=2*Math.sqrt(1+i-a-e);q.set((c+g)/r,(h+f)/r,r/4,(b-d)/r)}
  q.normalize();return this;
 }
 makeBasis(x,y,z){this.elements=[...x.toArray(),0,...y.toArray(),0,...z.toArray(),0,0,0,0,1];return this}
 multiplyMatrices(a,b){this.elements=nativeMatrixMultiply(a.elements,b.elements,this===a||this===b?undefined:this.elements);return this}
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
 getObjectByName(name){
  if(name===this.name)return this;
  for(const o of this.children){const found=o.getObjectByName(name);if(found)return found}
 }
 localToWorld(v){this.updateWorldMatrix(true,false);return v.applyMatrix4(this.matrixWorld)}
 getWorldDirection(out){
  this.updateWorldMatrix(true,false);
  const e=this.matrixWorld.elements;
  return out.set(e[8],e[9],e[10]).normalize().multiplyScalar(this.isCamera?-1:1);
 }
 lookAt(x,y,z){
  const aim=typeof x==='number'?new Vector3(x,y,z):x;
  const forward=this.getWorldPosition(new Vector3()).sub(aim);
  if(!this.isCamera&&!this.isLight)forward.negate();
  if(forward.lengthSq()===0)forward.z=1;
  forward.normalize();
  const right=new Vector3().crossVectors(this.up,forward);
  if(right.lengthSq()<1e-15)right.crossVectors(Math.abs(forward.x)<.9?new Vector3(1):new Vector3(0,1),forward);
  right.normalize();
  const up=new Vector3().crossVectors(forward,right);
  this.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right,up,forward));
  if(this.parent)this.quaternion.premultiply(this.parent.getWorldQuaternion(new Quaternion()).invert());
  return this;
 }
 getWorldQuaternion(out){this.updateWorldMatrix(true,false);this.matrixWorld.decompose(new Vector3(),out,new Vector3());return out}
 updateMatrixWorld(){this.updateWorldMatrix(true,true)}
 constructor(){
  this.position=new Vector3();this.scale=new Vector3(1,1,1);this.quaternion=new Quaternion();
  this.up=new Vector3(0,1,0);const angles=new Euler();let editing=false;
  this.quaternion.changed=()=>{if(!editing)angles.fromQuaternion(this.quaternion)};
  this.rotation=new Proxy(angles,{set:(r,k,v)=>{
   r[k]=v;editing=true;this.quaternion.setFromEuler(r);editing=false;return true;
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
 updateMatrix(){
  // Keep stable matrix storage across frames for large static forest hierarchies.
  const m=this.matrix.elements,{x,y,z,w}=this.quaternion,p=this.position,s=this.scale;
  m[0]=(1-2*(y*y+z*z))*s.x;m[1]=2*(x*y+w*z)*s.x;m[2]=2*(x*z-w*y)*s.x;
  m[4]=2*(x*y-w*z)*s.y;m[5]=(1-2*(x*x+z*z))*s.y;m[6]=2*(y*z+w*x)*s.y;
  m[8]=2*(x*z+w*y)*s.z;m[9]=2*(y*z-w*x)*s.z;m[10]=(1-2*(x*x+y*y))*s.z;
  m[12]=p.x;m[13]=p.y;m[14]=p.z;
 }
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
 isCamera=true;isPerspectiveCamera=true;zoom=1;
 get target(){return this.getWorldPosition(new Vector3()).addScaledVector(this.getWorldDirection(new Vector3()),12)}
 constructor(fov=50,aspect=1,near=.1,far=2000){
  super();Object.assign(this,{fov,aspect,near,far});
  this.matrixWorldInverse=new Matrix4();this.projectionMatrix=new Matrix4();this.updateProjectionMatrix();
 }
 updateProjectionMatrix(){
  const f=this.zoom/Math.tan(this.fov*Math.PI/360),n=this.near,r=this.far;
  this.projectionMatrix.elements=[f/this.aspect,0,0,0,0,f,0,0,0,0,(n+r)/(n-r),-1,0,0,2*r*n/(n-r),0];
 }
 updateWorldMatrix(p,c){super.updateWorldMatrix(p,c);this.matrixWorldInverse.copy(this.matrixWorld).invert()}
 parameters(){
  const eye=this.getWorldPosition(new Vector3());
  const target=this.getWorldDirection(new Vector3()).add(eye);
  const up=new Vector3(0,1).applyQuaternion(this.getWorldQuaternion(new Quaternion()));
  return {eye:eye.toArray(),target:target.toArray(),up:up.toArray(),fov:this.fov,near:this.near,far:this.far};
 }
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
// Cast against local triangles so a walkable-height query never transforms
// a whole building. Keep the local direction unnormalized for world units.
export class Raycaster {
 constructor(origin=new Vector3(),direction=new Vector3(0,0,-1),near=0,far=Infinity){
  this.near=near;this.far=far;this.set(origin,direction);
 }
 set(origin,direction){this.ray={origin:origin.clone(),direction:direction.clone().normalize()};return this}
 setFromCamera(p,c){
  const f=Math.tan(c.fov*Math.PI/360)/c.zoom;
  return this.set(c.getWorldPosition(new Vector3()),new Vector3(p.x*c.aspect*f,p.y*f,-1).applyQuaternion(c.getWorldQuaternion(new Quaternion())));
 }
 intersectObjects(objects,recursive=true){
  const hits=[];
  const visit=o=>{if(o.visible===false)return;if(o.isMesh&&o.geometry)this.testMesh(o,hits);if(recursive)o.children.forEach(visit)};
  for(const o of objects){o.updateMatrixWorld();visit(o)}
  return hits.sort((a,b)=>a.distance-b.distance);
 }
 intersectObject(mesh,recursive=true){return this.intersectObjects([mesh],recursive)}
 testMesh(mesh,hits){
  const g=mesh.geometry,p=g.attributes?.position?.array,idx=g.index?.array;
  if(!p&&!g.vertices?.length)return;
  if(!mesh.matrixWorld.determinant())return;
  const inv=mesh.matrixWorld.clone().invert(),r=this.ray;
  const o=r.origin.clone().applyMatrix4(inv),d=r.origin.clone().add(r.direction).applyMatrix4(inv).sub(o);
  if(!g.boundingBox)g.computeBoundingBox?.();
  const box=g.boundingBox;
  if(box){
   let lo=this.near,hi=this.far;
   for(const k of ['x','y','z']){
    if(Math.abs(d[k])<1e-14){if(o[k]<box.min[k]||o[k]>box.max[k])return;continue}
    const a=(box.min[k]-o[k])/d[k],b=(box.max[k]-o[k])/d[k];
    lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(lo>hi+1e-9)return;
   }
  }
  const a=new Vector3(),ab=new Vector3(),ac=new Vector3(),side=new Vector3(),delta=new Vector3(),w=new Vector3();
  const read=(v,i)=>p?v.set(p[3*i],p[3*i+1],p[3*i+2]):v.fromArray(g.vertices[i]);
  const tri=g.triangles;
  const count=idx?idx.length/3:tri?.length||Math.floor((p?.length||0)/9);
  for(let i=0;i<count;i++){
   const first=3*i,face=tri?.[i];
   read(a,idx?.[first]??face?.[0]??first);
   read(ab,idx?.[first+1]??face?.[1]??first+1).sub(a);
   read(ac,idx?.[first+2]??face?.[2]??first+2).sub(a);
   side.crossVectors(d,ac);
   const det=ab.dot(side);
   if(Math.abs(det)<1e-14)continue;
   delta.subVectors(o,a);
   const u=delta.dot(side)/det;if(u< -1e-9||u>1+1e-9)continue;
   w.crossVectors(delta,ab);
   const v=d.dot(w)/det;if(v< -1e-9||u+v>1+1e-9)continue;
   const distance=ac.dot(w)/det;
   if(distance<this.near||distance>this.far)continue;
   const normal=new Vector3().crossVectors(ab,ac).normalize();
   hits.push({distance,point:r.origin.clone().addScaledVector(r.direction,distance),face:{normal},faceIndex:i,object:mesh});
  }
 }
}
