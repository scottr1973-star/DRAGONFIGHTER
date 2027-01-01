import {roseArcade} from './rose_arcade.mjs';
import {deduplicateNativeGeometry} from '../native_geometry/index.mjs';

import {
  createNativeMeshRaycaster,
  nativeLocalRay,
  transformNativeSpatialNormal,
  interpolateNativeTriangleAttribute
} from '../native_spatial/index.mjs';

/** Renderer-neutral static scene graph, canonical native mesh data and camera math. */
import {buildMeshBuffers,createMeshDocument,editMesh,validateMeshDocument} from '../mesh_authoring/index.mjs';
import {createSurfaceAtlas,decodeSurfacePixels,surfaceWithPixels} from '../surface_authoring/index.mjs';
const ID=/^[\w.-]{1,80}$/;
const fail=s=>{throw Error(s)};
const finite=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), sub=(a,b)=>a.map((v,i)=>v-b[i]), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], normal=a=>{const d=Math.hypot(...a);if(d<1e-9)fail('Degenerate direction');return a.map(x=>x/d)};
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))freeze(v);Object.freeze(o)}return o};
const id=v=>typeof v==='string'&&ID.test(v);
const name=v=>typeof v==='string'&&v.length>0&&v.length<=100;
const defaultTransform=()=>({position:[0,0,0],rotation:[0,0,0,1],scale:[1,1,1]});
export function nativeMatrixMultiply(a,b){const r=Array(16).fill(0);for(let c=0;c<4;c++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)r[c*4+i]+=a[k*4+i]*b[c*4+k];return r}
export function nativeTransformPoint(m,p){return [0,1,2].map(i=>m[i]*p[0]+m[i+4]*p[1]+m[i+8]*p[2]+m[i+12])}
export function nativeQuaternionFromEuler(x,y,z){if(![x,y,z].every(Number.isFinite))fail('Invalid Euler angles');const a=Math.cos(x/2),b=Math.sin(x/2),c=Math.cos(y/2),d=Math.sin(y/2),e=Math.cos(z/2),f=Math.sin(z/2);return [b*c*e+a*d*f,a*d*e-b*c*f,a*c*f+b*d*e,a*c*e-b*d*f]}
export function nativeEulerFromQuaternion(q){const [x,y,z,w]=normal(q);const m=nativeComposeTransform({position:[0,0,0],rotation:[x,y,z,w],scale:[1,1,1]});const b=Math.asin(Math.max(-1,Math.min(1,m[8])));return Math.abs(m[8])<.9999999?[Math.atan2(-m[9],m[10]),b,Math.atan2(-m[4],m[0])]:[Math.atan2(m[6],m[5]),b,0]}
function transform(t=defaultTransform()){if(!finite(t.position,3)||!finite(t.rotation,4)||!finite(t.scale,3)||t.position.some(v=>Math.abs(v)>1e6)||t.scale.some(v=>v<1e-4||v>1e4))fail('Invalid transform (positive scale required)');return freeze({position:[...t.position],rotation:normal(t.rotation),scale:[...t.scale]})}
export function nativeComposeTransform(t){const {position:p,rotation:[x,y,z,w],scale:s}=transform(t),xx=x*x,yy=y*y,zz=z*z,xy=x*y,xz=x*z,yz=y*z,wx=w*x,wy=w*y,wz=w*z;return [(1-2*(yy+zz))*s[0],2*(xy+wz)*s[0],2*(xz-wy)*s[0],0,2*(xy-wz)*s[1],(1-2*(xx+zz))*s[1],2*(yz+wx)*s[1],0,2*(xz+wy)*s[2],2*(yz-wx)*s[2],(1-2*(xx+yy))*s[2],0,...p,1]}
export function nativeCamera(camera={}){const c={type:'perspective',eye:[13,10,15],target:[0,1,0],up:[0,1,0],fov:55,orthoHeight:16,near:.1,far:1000,...camera};if(!['perspective','orthographic'].includes(c.type)||!finite(c.eye,3)||!finite(c.target,3)||!finite(c.up,3)||![c.fov,c.orthoHeight,c.near,c.far].every(Number.isFinite)||c.fov<5||c.fov>160||c.orthoHeight<.01||c.orthoHeight>1e6||c.near<=0||c.far<=c.near||c.far>1e7)fail('Invalid native camera');const back=normal(sub(c.eye,c.target));normal(cross(c.up,back));return freeze({...c,eye:[...c.eye],target:[...c.target],up:[...c.up]})}
export function nativeCameraMatrices(input,aspect=1){const c=nativeCamera(input);if(!Number.isFinite(aspect)||aspect<=0)fail('Invalid camera aspect');const z=normal(sub(c.eye,c.target)),x=normal(cross(c.up,z)),y=cross(z,x);const v=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,c.eye),-dot(y,c.eye),-dot(z,c.eye),1];let p;const n=c.near,f=c.far;if(c.type==='perspective'){const s=1/Math.tan(c.fov*Math.PI/360);p=[s/aspect,0,0,0,0,s,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]}else{const h=c.orthoHeight/2,w=h*aspect;p=[1/w,0,0,0,0,1/h,0,0,0,0,-2/(f-n),0,0,0,-(f+n)/(f-n),1]};const vp=nativeMatrixMultiply(p,v);const planes=[];for(let axis=0;axis<3;axis++)for(const sign of [1,-1]){const q=[0,1,2,3].map(i=>vp[i*4+3]+sign*vp[i*4+axis]),d=Math.hypot(...q.slice(0,3));planes.push(q.map(x=>x/d))}return {camera:c,view:v,projection:p,viewProjection:vp,planes,right:x,up:y,back:z}}
function meshRecord(r){if(!id(r?.id))fail('Invalid mesh resource ID');const mesh=validateMeshDocument(structuredClone(r.mesh));if(!mesh.faces.length)fail('Scene resource needs faces');const sourceAsset=r.sourceAsset;if(sourceAsset!=null&&(typeof sourceAsset.id!=='string'||sourceAsset.id.length>1100||!sourceAsset.id.includes(':')||!/^[a-f0-9]{64}$/.test(sourceAsset.sha256)))fail('Invalid asset provenance');return freeze({id:r.id,mesh,...(sourceAsset?{sourceAsset:{id:sourceAsset.id,sha256:sourceAsset.sha256}}:{})})}
function nodeRecord(n){if(!id(n?.id)||!name(n.name)||!(n.parentId===null||id(n.parentId))||!(n.meshId===null||id(n.meshId))||typeof n.visible!=='boolean')fail('Invalid scene node');return freeze({id:n.id,name:n.name,parentId:n.parentId,meshId:n.meshId,visible:n.visible,transform:transform(n.transform)})}
function indexed(list,label){const m=new Map();for(const x of list){if(m.has(x.id))fail('Duplicate '+label+' ID: '+x.id);m.set(x.id,x)}return m}
// Expand an assembly against the transaction snapshot. Mesh and material records stay shared.
function pullCopy(ns,op){
 const root=ns.get(op.id),{prefix,step,count=1}=op;
 if(!root||!id(prefix)||prefix.length>60||!Number.isInteger(count)||count<1||count>256||
    !Array.isArray(step)||step.length!==3||!step.every(Number.isFinite)||!step.some(Boolean))fail('Invalid Pull Copy source, prefix, count or spacing');
 const children=new Map();
 for(const n of ns.values()){
  if(!children.has(n.parentId))children.set(n.parentId,[]);
  children.get(n.parentId).push(n);
 }
 const assembly=[root],indices=new Map([[root.id,0]]);
 for(let i=0;i<assembly.length;i++){
  for(const child of children.get(assembly[i].id)??[]){
   if(indices.has(child.id))fail('Cyclic Pull Copy assembly');
   indices.set(child.id,assembly.length);assembly.push(child);
  }
 }
 if(ns.size+assembly.length*count>20000)fail('Scene budget exceeded');
 for(let k=1;k<=count;k++){
  const key=i=>prefix+'-'+k+(i?'-'+i:'');
  for(const [i,n] of assembly.entries()){
   const target=key(i);
   if(ns.has(target))fail('Pull Copy ID conflict '+target);
   const parentId=i?key(indices.get(n.parentId)):root.parentId;
   const transform=i?n.transform:{...n.transform,position:n.transform.position.map((x,j)=>x+k*step[j])};
   ns.set(target,nodeRecord({...n,id:target,parentId,transform,name:i?n.name:(n.name.slice(0,90)+' copy '+k)}));
  }
 }
}
function checkGraph(nodes,meshes){if(nodes.size>20000||meshes.size>1024)fail('Scene budget exceeded');for(const n of nodes.values()){if(n.parentId!==null&&!nodes.has(n.parentId))fail('Missing parent: '+n.parentId);if(n.meshId!==null&&!meshes.has(n.meshId))fail('Missing mesh: '+n.meshId)}const depths=new Map();for(const n of nodes.values()){const path=[],seen=new Set();let p=n;while(p&&!depths.has(p.id)){if(seen.has(p.id))fail('Circular parenting');if(path.length>=128)fail('Hierarchy exceeds 128 levels');seen.add(p.id);path.push(p.id);p=nodes.get(p.parentId)}let depth=p?depths.get(p.id):0;while(path.length){if(++depth>128)fail('Hierarchy exceeds 128 levels');depths.set(path.pop(),depth)}}}
export function validateNativeScene(doc){if(doc?.format!=='moonskai.native-scene.v1'||!name(doc.name)||!Array.isArray(doc.meshes)||!Array.isArray(doc.nodes)||doc.meshes.length>1024||doc.nodes.length>20000)fail('Invalid native scene document');const meshes=indexed(doc.meshes.map(meshRecord),'mesh'),nodes=indexed(doc.nodes.map(nodeRecord),'node');checkGraph(nodes,meshes);return freeze({format:doc.format,name:doc.name,meshes:[...meshes.values()],nodes:[...nodes.values()],camera:nativeCamera(doc.camera)})}
const prepared=new WeakMap();
/** Immutable resource identity is the cache key. Compatible vertices are indexed exactly by position/normal/UV. */
export function prepareNativeSceneMesh(resource){
  if(prepared.has(resource))
    return prepared.get(resource);

  const doc=resource.mesh;
  const batches=buildMeshBuffers(doc);

  // Static rendering attributes treat both zero signs
  // as geometrically equivalent.
  for(const batch of batches){
    for(const data of [
      batch.positions,
      batch.normals,
      batch.uv
    ]){
      for(let i=0;i<data.length;i++){
        if(Object.is(data[i],-0))
          data[i]=0;
      }
    }
  }

  const primitives=batches.map(b=>{
    const count=b.positions.length/3;
    const IndexType=count<=65535
      ? Uint16Array
      : Uint32Array;

    const indices=new IndexType(count);

    for(let i=0;i<count;i++)
      indices[i]=i;

    const optimized=deduplicateNativeGeometry({
      positions:b.positions,
      indices,
      attributes:{
        normals:{data:b.normals,size:3},
        uv:{data:b.uv,size:2}
      }
    });

    return {
      positions:optimized.positions,
      normals:optimized.attributes.normals.data,
      uv:optimized.attributes.uv.data,
      indices:optimized.indices,
      material:doc.materials[b.material],
      geometryStatistics:optimized.statistics
    };
  });

  const min=[Infinity,Infinity,Infinity];
  const max=[-Infinity,-Infinity,-Infinity];

  for(const p of primitives){
    for(let i=0;i<p.positions.length;i++){
      const k=i%3;
      min[k]=Math.min(min[k],p.positions[i]);
      max[k]=Math.max(max[k],p.positions[i]);
    }
  }

  const geometryStatistics=primitives.reduce(
    (total,p)=>{
      const s=p.geometryStatistics;

      total.originalVertices+=s.originalVertices;
      total.retainedVertices+=s.retainedVertices;
      total.mergedVertices+=s.mergedVertices;
      total.triangles+=s.triangles;
      total.originalBytes+=s.originalBytes;
      total.optimizedBytes+=s.optimizedBytes;
      total.savedBytes+=s.savedBytes;

      return total;
    },{
      originalVertices:0,
      retainedVertices:0,
      mergedVertices:0,
      triangles:0,
      originalBytes:0,
      optimizedBytes:0,
      savedBytes:0
    }
  );

  const data={
    primitives,
    bounds:{min,max},
    texture:doc.surface?{
      size:doc.surface.size,
      pixels:decodeSurfacePixels(doc.surface)
    }:null,
    geometryStatistics
  };

  prepared.set(resource,data);
  return data;
}
export function createNativeSceneGraph(input){let doc=validateNativeScene(input),nodes=indexed(doc.nodes,'node'),meshes=indexed(doc.meshes,'mesh');const cache=new Map();let recomputed=0;function world(key){const n=nodes.get(key);if(!n)fail('Unknown node: '+key);const parent=n.parentId===null?null:world(n.parentId);const old=cache.get(key);if(old?.node===n&&old.parent===parent)return old;const local=nativeComposeTransform(n.transform);const matrix=parent?nativeMatrixMultiply(parent.matrix,local):local;if(matrix.some(v=>!Number.isFinite(v)||Math.abs(v)>1e30))fail('World transform exceeds numerical range');const w=freeze({node:n,parent,matrix,visible:n.visible&&(!parent||parent.visible)});cache.set(key,w);recomputed++;return w}
 function apply(ops){if(!Array.isArray(ops)||ops.length<1||ops.length>20000)fail('Expected bounded operations array');const ns=new Map(nodes),ms=new Map(meshes);let newName=doc.name,camera=doc.camera;const get=k=>ns.get(k)??fail('Unknown node: '+k);for(const op of ops){switch(op.type){case 'addMesh':{const r=meshRecord(op.resource);if(ms.has(r.id))fail('Duplicate mesh ID');ms.set(r.id,r);break}case 'replaceMesh':{const r=meshRecord(op.resource);if(!ms.has(r.id))fail('Unknown mesh ID');ms.set(r.id,r);break}case 'removeMesh':if(!ms.delete(op.id))fail('Unknown mesh ID');break;case 'pullCopy':pullCopy(ns,op);break;
 case 'duplicateNode':{
  const source=get(op.sourceId);
  if(ns.has(op.id))fail('Duplicate node ID');
  if(op.transform!==undefined&&(!op.transform||typeof op.transform!=='object'||Array.isArray(op.transform)))fail('Invalid transform');
  const copy=nodeRecord({...source,id:op.id,name:op.name??source.name,transform:{...source.transform,...op.transform}});
  ns.set(copy.id,copy);break;
 }
 case 'addNode':{const n=nodeRecord(op.node);if(ns.has(n.id))fail('Duplicate node ID');ns.set(n.id,n);break}case 'updateNode':{const old=get(op.id),p=op.patch??{};if(Object.keys(p).some(k=>!['name','parentId','meshId','visible','transform'].includes(k)))fail('Unknown node field');ns.set(old.id,nodeRecord({...old,...p,transform:p.transform?{...old.transform,...p.transform}:old.transform}));break}case 'removeNode':{get(op.id);const remove=new Set([op.id]);let modified=true;while(modified){modified=false;for(const n of ns.values())if(remove.has(n.parentId)&&!remove.has(n.id)){remove.add(n.id);modified=true}}for(const k of remove)ns.delete(k);break}case 'camera':camera=nativeCamera(op.camera);break;case 'rename':if(!name(op.name))fail('Invalid document name');newName=op.name;break;default:fail('Unknown native scene operation: '+op.type)}}checkGraph(ns,ms);nodes=ns;meshes=ms;for(const k of cache.keys())if(!nodes.has(k))cache.delete(k);doc=freeze({format:doc.format,name:newName,meshes:[...ms.values()],nodes:[...ns.values()],camera});return doc}
 return {document:()=>doc,apply,world,node:k=>nodes.get(k)??null,mesh:k=>meshes.get(k)??null,stats:()=>({nodes:nodes.size,meshes:meshes.size,worldRecomputations:recomputed})}}
export function nativeWorldBounds(bounds,m){const c=bounds.min.map((v,i)=>(v+bounds.max[i])/2),e=bounds.min.map((v,i)=>(bounds.max[i]-v)/2);return {center:nativeTransformPoint(m,c),extent:[0,1,2].map(i=>Math.abs(m[i])*e[0]+Math.abs(m[i+4])*e[1]+Math.abs(m[i+8])*e[2])}}
export function nativeBoundsVisible(b,planes){return planes.every(p=>dot(p.slice(0,3),b.center)+p[3]+dot(p.slice(0,3).map(Math.abs),b.extent)>=-1e-7)}
export function collectNativeScene(graph,camera,aspect=1,{cull=true,relevance}={}){if(relevance)return relevance.collect(graph,camera,aspect,{cull});const matrices=nativeCameraMatrices(camera,aspect),items=[],counts={hidden:0,culled:0,visible:0};for(const n of graph.document().nodes){if(n.meshId===null)continue;const w=graph.world(n.id);if(!w.visible){counts.hidden++;continue}const resource=graph.mesh(n.meshId),data=prepareNativeSceneMesh(resource),bounds=nativeWorldBounds(data.bounds,w.matrix);if(cull&&!nativeBoundsVisible(bounds,matrices.planes)){counts.culled++;continue}items.push({node:n,resource,data,matrix:w.matrix,bounds});counts.visible++}return {matrices,items,counts}}
function rayTriangle(o,d,a,b,c){const ab=sub(b,a),ac=sub(c,a),h=cross(d,ac),f=dot(ab,h);if(Math.abs(f)<1e-9)return Infinity;const s=sub(o,a),u=dot(s,h)/f;if(u<0||u>1)return Infinity;const q=cross(s,ab),v=dot(d,q)/f;if(v<0||u+v>1)return Infinity;const t=dot(ac,q)/f;return t>=0?t:Infinity}
function rayBounds(o,d,b){let near=0,far=Infinity;for(let k=0;k<3;k++){const a=b.center[k]-b.extent[k],z=b.center[k]+b.extent[k];if(Math.abs(d[k])<1e-12){if(o[k]<a||o[k]>z)return false;continue}const t=(a-o[k])/d[k],u=(z-o[k])/d[k];near=Math.max(near,Math.min(t,u));far=Math.min(far,Math.max(t,u));if(near>far)return false}return true}

/*
 * Spatial hierarchies are constructed lazily.
 * All instances of a prepared primitive share one hierarchy.
 */

const nativeRaycasters=new WeakMap();

function primitiveRaycaster(primitive){
  let raycaster=nativeRaycasters.get(primitive);

  if(!raycaster){
    raycaster=createNativeMeshRaycaster({
      positions:primitive.positions,
      indices:primitive.indices
    });

    nativeRaycasters.set(primitive,raycaster);
  }

  return raycaster;
}

export function raycastNativeScene(
  graph,camera,aspect,x,y
){
  if(!Number.isFinite(x)||!Number.isFinite(y))
    fail('Invalid normalized pick coordinates');

  const {matrices:m,items}=collectNativeScene(
    graph,camera,aspect
  );

  const c=m.camera;

  const half=c.type==='perspective'
    ?Math.tan(c.fov*Math.PI/360)
    :c.orthoHeight/2;

  const offset=c.eye.map((_,i)=>
    m.right[i]*x*half*aspect+
    m.up[i]*y*half
  );

  const direction=c.type==='perspective'
    ?normal(offset.map((v,i)=>v-m.back[i]))
    :m.back.map(v=>-v);

  const origin=c.type==='perspective'
    ?c.eye
    :c.eye.map((v,i)=>v+offset[i]);

  const depthScale=-dot(direction,m.back);

  if(!(depthScale>0))
    fail('Invalid camera ray depth');

  const minimum=c.near/depthScale;
  const maximum=c.far/depthScale;

  let nearest=null;
  let best=maximum;

  const statistics={
    sceneCandidates:items.length,
    boundsRejected:0,
    objectsTested:0,
    primitivesTested:0,
    visitedNodes:0,
    testedTriangleBounds:0,
    testedTriangles:0,
    totalTriangles:0
  };

  for(const item of items){
    if(!rayBounds(origin,direction,item.bounds)){
      statistics.boundsRejected++;
      continue;
    }

    statistics.objectsTested++;

    const local=nativeLocalRay(
      item.matrix,origin,direction
    );

    for(let i=0;i<item.data.primitives.length;i++){
      const primitive=item.data.primitives[i];

      const result=primitiveRaycaster(
        primitive
      ).raycast(
        local.origin,
        local.direction,
        {
          minDistance:minimum*local.distanceScale,
          maxDistance:best*local.distanceScale
        }
      );

      statistics.primitivesTested++;

      for(const key of [
        'visitedNodes',
        'testedTriangleBounds',
        'testedTriangles',
        'totalTriangles'
      ]){
        statistics[key]+=result.statistics[key];
      }

      const hit=result.hit;

      if(!hit)continue;

      const distance=hit.distance/local.distanceScale;

      if(distance<minimum||distance>maximum)
        continue;

      if(nearest&&distance>=best)
        continue;

      const uv=hit.vertexIndices.map(index=>
        Array.from(
          primitive.uv.subarray(index*2,index*2+2)
        )
      );

      const textureCoordinate=
        interpolateNativeTriangleAttribute(
          uv[0],uv[1],uv[2],hit.barycentric
        );

      const surfaceNormal=
        transformNativeSpatialNormal(
          item.matrix,hit.normal
        );

      best=distance;

      nearest={
        nodeId:item.node.id,
        meshId:item.resource.id,
        primitive:i,
        triangle:hit.triangle,
        vertexIndices:hit.vertexIndices,
        distance,
        point:origin.map(
          (v,k)=>v+direction[k]*distance
        ),
        localPoint:hit.point,
        normal:surfaceNormal,
        localNormal:hit.normal,
        barycentric:hit.barycentric,
        uv:textureCoordinate,
        frontFacing:hit.frontFacing,
        material:primitive.material
      };
    }
  }

  return {
    hit:nearest,
    statistics
  };
}

/*
 * Preserve the original public selection interface.
 */

export function pickNativeScene(
  graph,camera,aspect,x,y
){
  return raycastNativeScene(
    graph,camera,aspect,x,y
  ).hit?.nodeId??null;
}
function makeNode(id,name,meshId=null,position=[0,0,0],scale=[1,1,1],parentId=null,rotation=[0,0,0,1]){return {id,name,parentId,meshId,visible:true,transform:{position,rotation,scale}}}
function colored(kind,color,metallic=.15,roughness=.38,title=kind){return editMesh(editMesh(createMeshDocument(kind),{type:'material',index:0,values:{color,metallic,roughness}}),{type:'rename',name:title})}
function stoneAtlas(){const mesh=createSurfaceAtlas(colored('box','#344a56',.05,.72,'Textured basalt tile'),128),pixels=decodeSurfacePixels(mesh.surface),size=mesh.surface.size;for(let y=0;y<size;y++)for(let x=0;x<size;x++){const k=(y*size+x)*4;if(pixels[k]===255)continue;const hash=((Math.imul(x+17,374761393)^Math.imul(y+31,668265263))>>>0)%127;const grain=(hash/126-.5)*12+Math.sin(x*.31+Math.cos(y*.22)*2)*4+Math.sin(x*.095+y*.16)*4;for(let c=0;c<3;c++)pixels[k+c]=Math.max(0,Math.min(255,Math.round(pixels[k+c]+grain)));}return surfaceWithPixels(mesh,pixels)}
export function createNativeScenePreset(preset='atrium'){if(preset==='rose-arcade')return validateNativeScene(roseArcade());const doc={format:'moonskai.native-scene.v1',name:preset==='atrium'?'Prism atrium':preset==='empty'?'Untitled scene':'Instancing study',meshes:[],nodes:[],camera:nativeCamera()};if(preset==='empty')return validateNativeScene(doc);const add=(...a)=>doc.nodes.push(makeNode(...a));if(/^benchmark-(1|10|100|1000)$/.test(preset)){const n=Number(preset.split('-')[1]),w=Math.ceil(Math.sqrt(n));doc.meshes.push({id:'block',mesh:colored('box','#439cb4',.3,.42,'Benchmark module')});for(let i=0;i<n;i++)add('block-'+i,'Module '+(i+1),'block',[(i%w-(w-1)/2)*2.7,0,(Math.floor(i/w)-(w-1)/2)*2.7],[1,.8,1]);doc.camera=nativeCamera({type:'orthographic',eye:[w*2,Math.max(8,w*2),w*2],orthoHeight:Math.max(9,w*4.6),target:[0,0,0],far:2000});return validateNativeScene(doc)}if(preset!=='atrium')fail('Unknown native scene preset');doc.meshes.push({id:'stone',mesh:colored('box','#3e526c',.15,.65,'Foundation stone')},{id:'bronze',mesh:colored('box','#a87b4d',.64,.33,'Bronze trim')},{id:'teal',mesh:colored('box','#236a83',.34,.31,'Teal structural module')},{id:'spire',mesh:createMeshDocument('spire')},{id:'orb',mesh:colored('sphere','#93e6d9',.45,.22,'Ocular crystal')},{id:'tile',mesh:stoneAtlas()});add('foundation','Foundation','stone',[0,-.42,0],[8,.4,6]);add('tiles','Floor modules');for(let i=0;i<8;i++)for(let j=0;j<6;j++)add(`tile-${i}-${j}`,`Floor tile ${i+1}.${j+1}`,'tile',[(i-3.5)*1.9,.022,(j-2.5)*1.9],[.92,.075,.92],'tiles');add('platform','Central plinth','bronze',[0,.25,0],[2.1,.18,2.1]);add('podium','Prism display','teal',[0,.6,0],[1.55,.22,1.55]);add('hero','Central crystal','spire',[0,.82,0],[1.3,1.5,1.3]);add('columns','Colonnade');for(let i=0;i<6;i++)for(const side of [-1,1]){const k=`column-${i}-${side===1?'r':'l'}`,x=(i-2.5)*2.6;add(k,'Pillar assembly',null,[x,0,side*5.1],[1,1,1],'columns');add(k+'-foot','Pillar base','bronze',[0,.25,0],[.57,.23,.57],k);add(k+'-shaft','Pillar shaft','teal',[0,2,0],[.35,1.58,.35],k);add(k+'-cap','Pillar crown','bronze',[0,3.72,0],[.53,.16,.53],k);add(k+'-light','Crown crystal','orb',[0,4.25,0],[.4,.4,.4],k)}for(const side of [-1,1]){add('beam'+side,'Lintel','stone',[0,3.87,side*5.1],[7.2,.16,.55]);add('trim'+side,'Lintel trim','bronze',[0,4.07,side*5.1],[7.2,.06,.6])}doc.camera=nativeCamera({eye:[16,12,19],target:[0,1.2,0],orthoHeight:21});return validateNativeScene(doc)}

