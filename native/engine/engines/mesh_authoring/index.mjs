import {createRoseVault} from './vault.mjs';
export {createRoseVault};
/** Moonskai polygon authoring kernel. Immutable candidates, explicit face topology.
 * No browser, renderer, or third-party dependency. Coordinates in metres, Y-up. */
import {validateMeshSurface,createSurfaceAtlas,discardSurfaceAtlas,fillSurfaceFace,decodeSurfacePixels,surfaceWithPixels,strokeSurfacePixels,encodeSurfacePNG} from "../surface_authoring/index.mjs";
const MAXV=20000,MAXF=30000,EPS=1e-8,MAXBYTES=10000000;
const finite=Number.isFinite, clone=x=>JSON.parse(JSON.stringify(x));
const sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,s)=>a.map(x=>x*s);
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.hypot(...a),unit=a=>{const n=len(a);if(n<EPS)throw Error('Degenerate direction');return mul(a,1/n)};
const avg=vs=>vs.reduce((a,b)=>add(a,b),[0,0,0]).map(x=>x/vs.length);
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(n=>finite(n)&&Math.abs(n)<=10000);
const index=(n,length)=>Number.isInteger(n)&&n>=0&&n<length;
const key=(a,b)=>a<b?a+':'+b:b+':'+a;
const material=()=>({name:'Surface',color:'#65c9d5',metallic:.22,roughness:.42,emissive:'#000000',smooth:false});
const base=()=>({format:'moonskai.mesh.v1',name:'Untitled mesh',vertices:[],faces:[],materials:[material()]});
function normal(points){let n=[0,0,0];for(let i=0;i<points.length;i++)n=add(n,cross(points[i],points[(i+1)%points.length]));return unit(n)}
const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function projected(points){const n=normal(points),axis=n.reduce((k,x,i)=>Math.abs(x)>Math.abs(n[k])?i:k,0);return points.map(p=>p.filter((_,i)=>i!==axis))}
function segmentHit(a,b,c,d){const p=orient(a,b,c),q=orient(a,b,d),r=orient(c,d,a),s=orient(c,d,b);const on=(x,y,z)=>Math.min(x[0],y[0])-EPS<=z[0]&&z[0]<=Math.max(x[0],y[0])+EPS&&Math.min(x[1],y[1])-EPS<=z[1]&&z[1]<=Math.max(x[1],y[1])+EPS;return (p*q<-EPS*EPS&&r*s<-EPS*EPS)||(Math.abs(p)<EPS&&on(a,b,c))||(Math.abs(q)<EPS&&on(a,b,d))||(Math.abs(r)<EPS&&on(c,d,a))||(Math.abs(s)<EPS&&on(c,d,b));}
/** Ear clips concave simple faces, preserving winding and actual polygon IDs. */
export function triangulateMeshFace(vertices,ids){
 if(ids.length<3||ids.length>128)throw Error('Face must have 3–128 distinct vertices');
 const p=projected(ids.map(i=>vertices[i])),n=p.length;
 for(let i=0;i<n;i++){if(Math.hypot(p[i][0]-p[(i+1)%n][0],p[i][1]-p[(i+1)%n][1])<EPS)throw Error('Collapsed edge');
 for(let j=i+1;j<n;j++){if(j===i+1||(i===0&&j===n-1))continue;if(segmentHit(p[i],p[(i+1)%n],p[j],p[(j+1)%n]))throw Error('Self-intersecting face');}}
 const area=p.reduce((s,a,i)=>s+a[0]*p[(i+1)%n][1]-a[1]*p[(i+1)%n][0],0),sign=Math.sign(area);
 if(Math.abs(area)<EPS)throw Error('Degenerate face');
 const remaining=p.map((_,i)=>i),tri=[];
 const inside=(a,b,c,x)=>[orient(a,b,x),orient(b,c,x),orient(c,a,x)].every(s=>s*sign>=-EPS);
 while(remaining.length>3){let ear=false;for(let j=0;j<remaining.length;j++){
 const a=remaining[(j+remaining.length-1)%remaining.length],b=remaining[j],c=remaining[(j+1)%remaining.length];
 if(orient(p[a],p[b],p[c])*sign<EPS||remaining.some(k=>k!==a&&k!==b&&k!==c&&inside(p[a],p[b],p[c],p[k])))continue;
 tri.push([ids[a],ids[b],ids[c]]);remaining.splice(j,1);ear=true;break;}if(!ear)throw Error('Cannot triangulate face: collapsed or crossing polygon');}
 const last=remaining.map(k=>ids[k]);if(len(cross(sub(vertices[last[1]],vertices[last[0]]),sub(vertices[last[2]],vertices[last[0]])))<EPS)throw Error('Degenerate triangle');tri.push(last);return tri;
}
function validateMaterials(ms){if(!Array.isArray(ms)||!ms.length||ms.length>32)throw Error('Material budget 1–32');for(const m of ms){if(typeof m?.name!=='string'||m.name.length>80||!/^#[0-9a-f]{6}$/i.test(m.color)||!/^#[0-9a-f]{6}$/i.test(m.emissive)||![m.metallic,m.roughness].every(x=>finite(x)&&x>=0&&x<=1)||typeof m.smooth!=='boolean')throw Error('Invalid material');}}
export function validateMeshDocument(d){
 if(d?.format!=='moonskai.mesh.v1'||typeof d.name!=='string'||d.name.length>100||!Array.isArray(d.vertices)||!Array.isArray(d.faces)||d.vertices.length>MAXV||d.faces.length>MAXF||!d.vertices.every(vec))throw Error('Invalid mesh or mesh budget exceeded');
 validateMaterials(d.materials);validateMeshSurface(d);const uses=new Map();
 for(const [fi,f] of d.faces.entries()){if(!Array.isArray(f?.v)||!f.v.every(i=>index(i,d.vertices.length))||new Set(f.v).size!==f.v.length||!index(f.m,d.materials.length))throw Error('Invalid face indices/material');const triangles=triangulateMeshFace(d.vertices,f.v);
 if(d.surface){const uv=d.surface.uvs[fi],signs=triangles.map(t=>Math.sign(orient(...t.map(i=>uv[f.v.indexOf(i)]))));if(signs.includes(0)||new Set(signs).size!==1)throw Error('Geometry edit would fold the saved UV chart');}
 for(let k=0;k<f.v.length;k++){const a=f.v[k],b=f.v[(k+1)%f.v.length],id=key(a,b),used=uses.get(id)??[];if(used.length>=2||used.includes(a))throw Error('Non-manifold or inconsistent face winding');used.push(a);uses.set(id,used);}}
 return d;
}
// Shared closed primitives qualified in Outpost Zero 577e847.
export function createBevelBox({bevel=.14,material={}}={}){
 if(!Number.isFinite(bevel)||bevel<=0||bevel>=.4)throw RangeError('Invalid bevel');
 const d=createMeshDocument('empty'),c=1-bevel;
 d.name='Bevelled industrial enclosure';Object.assign(d.materials[0],material);
 const section=[[-1,-c],[-c,-1],[c,-1],[1,-c],[1,c],[c,1],[-c,1],[-1,c]];
 for(const [y,r] of [[-1,c],[-c,1],[c,1],[1,c]])for(const [x,z] of section)d.vertices.push([x*r,y,z*r]);
 d.faces.push({v:Array.from({length:8},(_,i)=>i),m:0});
 for(let j=0;j<3;j++)for(let i=0;i<8;i++){
  const a=j*8+i,b=j*8+(i+1)%8;d.faces.push({v:[a,a+8,b+8,b],m:0});
 }
 d.faces.push({v:Array.from({length:8},(_,i)=>31-i),m:0});
 return validateMeshDocument(d);
}
export function createIndustrialCylinder({sides=20,material={}}={}){
 if(!Number.isInteger(sides)||sides<6||sides>64)throw RangeError('Invalid cylinder sides');
 const d=createMeshDocument('empty');d.name='Industrial pipe';Object.assign(d.materials[0],material,{smooth:true});
 for(const y of [-1,1])for(let i=0;i<sides;i++){const a=i*Math.PI*2/sides;d.vertices.push([Math.cos(a),y,Math.sin(a)]);}
 d.faces.push({v:Array.from({length:sides},(_,i)=>i),m:0});
 for(let i=0;i<sides;i++){const j=(i+1)%sides;d.faces.push({v:[i,i+sides,j+sides,j],m:0});}
 d.faces.push({v:Array.from({length:sides},(_,i)=>2*sides-i-1),m:0});
 return validateMeshDocument(d);
}

export function createMeshDocument(kind='box'){
 if(kind==='bevel-box')return createBevelBox();
 if(kind==='industrial-cylinder')return createIndustrialCylinder();
 if(kind==='rose-vault')return validateMeshDocument(createRoseVault());
 if(kind==='spire'||kind==='horn'){
   let d=createMeshDocument('disc');
   d=editMesh(d,{type:'rename',name:kind==='spire'?'Prism spire':'Curved horn'});
   d=editMesh(d,{type:'material',index:0,values:kind==='spire'?{name:'Prism',color:'#66d9e1',metallic:.3,roughness:.24}:{name:'Horn',color:'#e4c397',metallic:.08,roughness:.52,smooth:true}});
   d=editMesh(d,{type:'newMaterial',values:{name:kind==='spire'?'Bronze trim':'Dark base',color:kind==='spire'?'#ca9859':'#614339',metallic:.58,roughness:.32}});
   for(const [h,s,b] of kind==='spire'?[[.18,1.1,0],[.16,.82,0],[.2,1.03,0],[.95,.78,0],[.5,.65,0],[.48,.15,0]]:[[.25,.94,0],[.36,.82,.16],[.36,.76,.24],[.3,.68,.28],[.27,.63,.26],[.2,.42,.24],[.16,.17,.12]]){
     const n=d.faces.length;d=editMesh(d,{type:'extrude',face:0,amount:h});const ids=d.faces[0].v;
     d=editMesh(d,{type:'scale',ids,factors:[s,s,s]});if(b)d=editMesh(d,{type:'rotate',ids,axis:[0,0,1],radians:b});
     if(n===1||kind==='spire'&&n<30)d=editMesh(d,{type:'paint',faces:Array.from({length:12},(_,i)=>n+i),material:1});
   }
   return d;
 }
 const d=base();
 if(kind==='box'){d.name='Form study';d.vertices=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];d.faces=[[3,2,1,0],[4,5,6,7],[0,1,5,4],[3,7,6,2],[0,4,7,3],[1,2,6,5]].map(v=>({v,m:0}));}
 else if(kind==='disc'){d.name='Radial form';const n=12;d.vertices=Array.from({length:n},(_,i)=>[Math.cos(-i*2*Math.PI/n),0,Math.sin(-i*2*Math.PI/n)]);d.faces=[{v:d.vertices.map((_,i)=>i),m:0}];}
 else if(kind==='sphere'){d.name='Round form';const n=16,rings=7;d.vertices=[[0,1,0]];for(let j=1;j<=rings;j++){const t=Math.PI*j/(rings+1);for(let i=0;i<n;i++){const a=i*2*Math.PI/n;d.vertices.push([Math.sin(t)*Math.cos(a),Math.cos(t),Math.sin(t)*Math.sin(a)])}}const low=d.vertices.length;d.vertices.push([0,-1,0]);for(let i=0;i<n;i++){const j=(i+1)%n;d.faces.push({v:[0,1+j,1+i],m:0});for(let r=0;r<rings-1;r++){const a=1+r*n;d.faces.push({v:[a+i,a+j,a+n+j,a+n+i],m:0})}const a=1+(rings-1)*n;d.faces.push({v:[a+i,a+j,low],m:0})}d.materials[0].smooth=true;}
 else if(kind!=='empty')throw Error('Unknown mesh seed');
 return validateMeshDocument(d);
}
export function meshTopology(d){const es=new Map();let triangles=0;for(let i=0;i<d.faces.length;i++){const f=d.faces[i];triangles+=f.v.length-2;for(let j=0;j<f.v.length;j++){const a=f.v[j],b=f.v[(j+1)%f.v.length],k=key(a,b);if(!es.has(k))es.set(k,{v:[a,b],faces:[]});es.get(k).faces.push(i)}}return{edges:[...es.values()],vertices:d.vertices.length,faces:d.faces.length,triangles,boundaries:[...es.values()].filter(e=>e.faces.length===1).length};}
function compact(d){const use=new Set(d.faces.flatMap(f=>f.v)),map=new Map(),vertices=[];d.vertices.forEach((p,i)=>{if(use.has(i)){map.set(i,vertices.length);vertices.push(p)}});d.vertices=vertices;d.faces.forEach(f=>f.v=f.v.map(i=>map.get(i)));return d;}
function selection(d,ids){if(!Array.isArray(ids)||!ids.length||ids.some(i=>!index(i,d.vertices.length)))throw Error('Select vertices first');return [...new Set(ids)];}
function applyTransform(p,center,op){let w=sub(p,center);
 if(op.type==='move')return add(p,op.delta);
 if(op.type==='scale')return add(center,w.map((a,i)=>a*op.factors[i]));
 if(op.type==='rotate'){const u=unit(op.axis),t=op.radians;return add(center,add(add(mul(w,Math.cos(t)),mul(cross(u,w),Math.sin(t))),mul(u,dot(u,w)*(1-Math.cos(t)))));}
 throw Error('Unknown transform');}
export function editMesh(d,op){
 validateMeshDocument(d);
 if(op.type==='surface-create')return validateMeshDocument(createSurfaceAtlas(d,op.size??256));
 if(op.type==='surface-discard')return validateMeshDocument(discardSurfaceAtlas(d));
 if(op.type==='surface-fill')return validateMeshDocument(fillSurfaceFace(d,op.face,op.color));
 if(op.type==='surface-stroke'){if(!d.surface)throw Error('Create an atlas first');const pixels=decodeSurfacePixels(d.surface);strokeSurfacePixels(d.surface,pixels,op.from,op.to,op.brush);return validateMeshDocument(surfaceWithPixels(d,pixels));}
 if(d.surface&&['sketch','face','extrude','inset','delete','reverse','subdivide'].includes(op.type))throw Error('Topology is protected by the painted atlas. Save then explicitly discard the atlas to change topology.');
 if(d.surface&&op.type==='material'&&op.values?.color!==undefined)throw Error('Paint the atlas to change base color');
 const next=clone(d);
 if(op.type==='sketch'){if(!Array.isArray(op.points)||op.points.length<3||op.points.length>128||!op.points.every(vec))throw Error('Sketch needs 3–128 points');const ids=op.points.map(p=>{next.vertices.push([...p]);return next.vertices.length-1});next.faces.push({v:ids,m:op.material??0});}
 else if(op.type==='face'){const ids=selection(next,op.ids);next.faces.push({v:ids,m:op.material??0});}
 else if(['move','scale','rotate'].includes(op.type)){const ids=selection(next,op.ids),center=avg(ids.map(i=>next.vertices[i])),chosen=new Set(ids);
 if(op.type==='move'&&!vec(op.delta))throw Error('Invalid displacement');if(op.type==='scale'&&(!vec(op.factors)||op.factors.some(x=>x<=0||x>100)))throw Error('Scale must be positive');if(op.type==='rotate'&&(!vec(op.axis)||!finite(op.radians)))throw Error('Invalid rotation');
 const radius=op.radius??0;if(!finite(radius)||radius<0||radius>1000)throw Error('Invalid falloff radius');
 next.vertices=next.vertices.map((p,i)=>{let weight=chosen.has(i)?1:0;if(!weight&&op.type==='move'&&radius>0){let dist=Infinity;for(const k of ids)dist=Math.min(dist,len(sub(p,d.vertices[k])));weight=Math.max(0,1-dist/radius)**2;}return weight?add(p,mul(sub(applyTransform(p,center,op),p),weight)):p;});}
 else if(op.type==='extrude'||op.type==='inset'){
 if(!index(op.face,next.faces.length))throw Error('Select one face');const f=next.faces[op.face],p=f.v.map(i=>next.vertices[i]),n=normal(p),c=avg(p);
 if(op.type==='extrude'&&(!finite(op.amount)||Math.abs(op.amount)<EPS||Math.abs(op.amount)>100))throw Error('Invalid extrusion');
 if(op.type==='inset'&&(!finite(op.amount)||op.amount<=0||op.amount>=.95))throw Error('Inset must be between 0 and .95');
 // Single-face region. A detached polygon can be solidified with a reverse base cap.
 const topology=meshTopology(next),detached=f.v.every((a,i)=>topology.edges.find(e=>key(...e.v)===key(a,f.v[(i+1)%f.v.length])).faces.length===1);
 if(op.type==='extrude'&&detached&&op.amount<0)throw Error('Reverse detached face before extruding outward');
 const cap=f.v.map((_,i)=>{next.vertices.push(op.type==='extrude'?add(p[i],mul(n,op.amount)):add(c,mul(sub(p[i],c),1-op.amount)));return next.vertices.length-1});
 next.faces[op.face]={v:cap,m:f.m};
 for(let i=0;i<f.v.length;i++){const j=(i+1)%f.v.length;next.faces.push({v:[f.v[i],f.v[j],cap[j],cap[i]],m:f.m});}
 if(op.type==='extrude'&&detached)next.faces.push({v:[...f.v].reverse(),m:f.m});
 }
 else if(op.type==='delete'){const ids=new Set(op.faces??[]);if(!ids.size||[...ids].some(i=>!index(i,next.faces.length)))throw Error('Select faces to delete');next.faces=next.faces.filter((_,i)=>!ids.has(i));compact(next);}
 else if(op.type==='reverse'){if(!index(op.face,next.faces.length))throw Error('Select face');next.faces[op.face].v.reverse();}
 else if(op.type==='subdivide'){const newFaces=[],mids=new Map();const midpoint=(a,b)=>{const k=key(a,b);if(!mids.has(k)){mids.set(k,next.vertices.length);next.vertices.push(mul(add(next.vertices[a],next.vertices[b]),.5))}return mids.get(k)};
 for(const f of d.faces)for(const [a,b,c] of triangulateMeshFace(d.vertices,f.v)){const ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);for(const v of [[a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]])newFaces.push({v,m:f.m});if(newFaces.length>MAXF||next.vertices.length>MAXV)throw Error('Subdivision exceeds mesh budget');}next.faces=newFaces;}
 else if(op.type==='smooth'){const ids=selection(next,op.ids),strength=op.amount;if(!finite(strength)||strength<=0||strength>1)throw Error('Invalid smooth strength');const adj=Array.from({length:d.vertices.length},()=>new Set());for(const e of meshTopology(d).edges){const [a,b]=e.v;adj[a].add(b);adj[b].add(a);}for(const i of ids)if(adj[i].size)next.vertices[i]=add(d.vertices[i],mul(sub(avg([...adj[i]].map(j=>d.vertices[j])),d.vertices[i]),strength));}
 else if(op.type==='material'){if(!index(op.index,next.materials.length))throw Error('Unknown material');next.materials[op.index]={...next.materials[op.index],...op.values};}
 else if(op.type==='newMaterial'){next.materials.push({...material(),...op.values});}
 else if(op.type==='paint'){if(!Array.isArray(op.faces)||!op.faces.length||op.faces.some(i=>!index(i,next.faces.length))||!index(op.material,next.materials.length))throw Error('Select faces and material');for(const i of op.faces)next.faces[i].m=op.material;}
 else if(op.type==='rename')next.name=String(op.name).trim().slice(0,100)||'Untitled mesh';
 else throw Error('Unknown edit '+op.type);
 return validateMeshDocument(next);
}
export function createMeshHistory(initial=createMeshDocument(),limit=48){
 if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('Invalid history budget');let current=clone(validateMeshDocument(initial)),past=[],future=[];
 return{get document(){return clone(current)},get canUndo(){return past.length>0},get canRedo(){return future.length>0},commit(candidate){const valid=clone(validateMeshDocument(candidate));past.push(current);if(past.length>limit)past.shift();current=valid;future=[];return clone(current)},apply(op){return this.commit(editMesh(current,op))},undo(){if(past.length){future.push(current);current=past.pop()}return clone(current)},redo(){if(future.length){past.push(current);current=future.pop()}return clone(current)}};
}
const linear=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
const color=c=>[1,3,5].map(i=>linear(parseInt(c.slice(i,i+2),16)/255));
/** Triangle buffers retain source face and vertex ids for viewport picking. */
export function buildMeshBuffers(d){
 validateMeshDocument(d);const normals=d.vertices.map(()=>[0,0,0]),records=[];
 d.faces.forEach((f,face)=>{for(const ids of triangulateMeshFace(d.vertices,f.v)){const n=cross(sub(d.vertices[ids[1]],d.vertices[ids[0]]),sub(d.vertices[ids[2]],d.vertices[ids[0]]));records.push({ids,n:unit(n),face,material:f.m});if(d.materials[f.m].smooth)for(const i of ids)normals[i]=add(normals[i],n);}});
 const batches=d.materials.map((m,i)=>({material:i,positions:[],normals:[],uv:[],faceIds:[],vertexIds:[]}));
 for(const r of records){const b=batches[r.material],smooth=d.materials[r.material].smooth,axis=r.n.reduce((k,x,i)=>Math.abs(x)>Math.abs(r.n[k])?i:k,0);
 for(const i of r.ids){b.positions.push(...d.vertices[i]);b.normals.push(...(smooth&&len(normals[i])>EPS?unit(normals[i]):r.n));b.uv.push(...(d.surface?d.surface.uvs[r.face][d.faces[r.face].v.indexOf(i)]:d.vertices[i].filter((_,k)=>k!==axis)));b.vertexIds.push(i);}b.faceIds.push(r.face);}
 return batches.filter(b=>b.positions.length).map(b=>({...b,positions:new Float32Array(b.positions),normals:new Float32Array(b.normals),uv:new Float32Array(b.uv)}));
}
/** Real embedded glTF 2.0 export, material groups, normals and planar UVs. */
export function exportMeshGlb(d){
 const batches=buildMeshBuffers(d);if(!batches.length)throw Error('Draw or create a surface before exporting');
 const g={asset:{version:'2.0',generator:'Moonskai Native Mesh Authoring'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:d.name}],meshes:[{name:d.name,primitives:[]}],materials:d.materials.map(m=>({name:m.name,pbrMetallicRoughness:{baseColorFactor:d.surface?[1,1,1,1]:[...color(m.color),1],metallicFactor:m.metallic,roughnessFactor:m.roughness},emissiveFactor:color(m.emissive),doubleSided:true})),buffers:[{byteLength:0}],bufferViews:[],accessors:[]};
 const chunks=[];let bytes=0;
 function accessor(a,type,bounds=false){const raw=new Uint8Array(a.length*4),v=new DataView(raw.buffer);for(let i=0;i<a.length;i++)v.setFloat32(i*4,a[i],true);const view=g.bufferViews.length;g.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:raw.length,target:34962});chunks.push(raw);bytes+=raw.length;const size=type==='VEC3'?3:2,acc={bufferView:view,componentType:5126,count:a.length/size,type};if(bounds){acc.min=Array(size).fill(Infinity);acc.max=Array(size).fill(-Infinity);for(let i=0;i<a.length;i++){const k=i%size;acc.min[k]=Math.min(acc.min[k],a[i]);acc.max[k]=Math.max(acc.max[k],a[i]);}}g.accessors.push(acc);return g.accessors.length-1;}
 for(const b of batches)g.meshes[0].primitives.push({attributes:{POSITION:accessor(b.positions,'VEC3',true),NORMAL:accessor(b.normals,'VEC3'),TEXCOORD_0:accessor(b.uv,'VEC2')},material:b.material,mode:4});
 if(d.surface){const png=encodeSurfacePNG(d.surface),padded=new Uint8Array(Math.ceil(png.length/4)*4);padded.set(png);const view=g.bufferViews.length;g.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:png.length});chunks.push(padded);bytes+=padded.length;g.images=[{bufferView:view,mimeType:'image/png'}];g.samplers=[{magFilter:9729,minFilter:9729,wrapS:33071,wrapT:33071}];g.textures=[{sampler:0,source:0}];for(const m of g.materials)m.pbrMetallicRoughness.baseColorTexture={index:0};}
 g.buffers[0].byteLength=bytes;const json=new TextEncoder().encode(JSON.stringify(g)),jlen=Math.ceil(json.length/4)*4,total=28+jlen+bytes;if(total>=MAXBYTES)throw Error('GLB exceeds 10 MB repository limit');
 const out=new Uint8Array(total),v=new DataView(out.buffer);v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,total,true);v.setUint32(12,jlen,true);v.setUint32(16,0x4e4f534a,true);out.fill(32,20,20+jlen);out.set(json,20);v.setUint32(20+jlen,bytes,true);v.setUint32(24+jlen,0x004e4942,true);let off=28+jlen;for(const c of chunks){out.set(c,off);off+=c.length;}return out;
}

/** Static geometry import only. Exact coincident positions are welded.
 * No rig, textures, animation, morphs, transforms, external buffers or custom extensions.
 * UVs and normals are regenerated; use native mesh format to retain polygon topology. */
export function importStaticMeshGlb(input){
 const {g,bin}=decodeStaticContainer(input);
 return importStaticPrimitiveSet(g,bin);
}
export function decodeStaticContainer(input){
 const raw=input instanceof Uint8Array?input:new Uint8Array(input),v=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
 if(raw.length<28||raw.length>=MAXBYTES||v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==raw.length)throw Error('Invalid or oversized GLB');
 const jn=v.getUint32(12,true),off=20+jn;if(jn%4||off+8>raw.length||v.getUint32(16,true)!==0x4e4f534a||v.getUint32(off+4,true)!==0x004e4942||off+8+v.getUint32(off,true)!==raw.length)throw Error('Unsupported GLB chunks');
 const g=JSON.parse(new TextDecoder().decode(raw.subarray(20,off))),bin=new DataView(raw.buffer,raw.byteOffset+off+8,raw.length-off-8);
 return {g,bin};
}
export function importStaticPrimitiveSet(g,bin){
 if(g.asset?.version!=='2.0'||g.buffers?.length!==1||g.buffers[0].uri||g.buffers[0].byteLength>bin.byteLength||g.meshes?.length!==1||g.nodes?.length!==1||g.nodes[0].mesh!==0||g.scenes?.[g.scene??0]?.nodes?.length!==1||g.scenes[g.scene??0].nodes[0]!==0)throw Error('Import requires a single embedded static mesh at its root');
 const n=g.nodes[0],mesh=g.meshes[0];
 if(['skin','children','weights'].some(k=>n[k]!==undefined)||g.skins?.length||g.animations?.length||g.textures?.length||g.images?.length||g.extensionsUsed?.length||g.extensionsRequired?.length||mesh.weights)throw Error('Rigged, textured, or extended GLB cannot be safely edited here; use source mesh instead');
 // Bake a single glTF root into editable coordinates using T * R * S.
 const vector=(key,fallback)=>{
  const a=n[key]===undefined?fallback:n[key];
  if(!Array.isArray(a)||a.length!==fallback.length||!a.every(finite))throw Error('Invalid GLB '+key);
  return a;
 };
 const t=vector('translation',[0,0,0]),s=vector('scale',[1,1,1]),q=vector('rotation',[0,0,0,1]);
 const norm=Math.hypot(...q);
 if(Math.abs(norm-1)>1e-4||s.includes(0))throw Error('Invalid GLB rotation or singular scale');
 const axis=mul(q.slice(0,3),1/norm),w=q[3]/norm;
 let mirrored=s.filter(x=>x<0).length%2;
 // glTF stores columns contiguously. Test orthogonality after removing scale.
 const matrix=n.matrix;
 if(matrix!==undefined){
  if(['translation','rotation','scale'].some(k=>n[k]!==undefined))throw Error('Mixed matrix and TRS');
  vector('matrix',Array(16));
  if(matrix[3]!==0||matrix[7]!==0||matrix[11]!==0||matrix[15]!==1)throw Error('Perspective transform unsupported');
  const axes=[0,4,8].map(i=>{
   const column=matrix.slice(i,i+3),length=Math.hypot(...column);
   if(!length||!finite(length))throw Error('Singular or invalid matrix');
   return column.map(x=>x/length);
  });
  const [a,b,c]=axes;
  if(Math.max(Math.abs(dot(a,b)),Math.abs(dot(a,c)),Math.abs(dot(b,c)))>1e-5)throw Error('Sheared matrix unsupported');
  mirrored=dot(cross(a,b),c)<0;
 }
 function bake(point){
  if(matrix!==undefined)return [0,1,2].map(i=>matrix[i]*point[0]+matrix[i+4]*point[1]+matrix[i+8]*point[2]+matrix[i+12]);
  const scaled=point.map((x,i)=>x*s[i]),v=mul(cross(axis,scaled),2);
  return add(t,add(scaled,add(mul(v,w),cross(axis,v))));
 }
 const get=(id,kind)=>{
  const a=g.accessors?.[id],w=kind==='position'?3:1,ct=a?.componentType,sz={5121:1,5123:2,5125:4,5126:4}[ct],method={5121:'getUint8',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[ct],b=g.bufferViews?.[a?.bufferView];
  if(!a||!b||b.buffer!==0||a.sparse||a.normalized||a.type!==(w===3?'VEC3':'SCALAR')||!Number.isInteger(a.count)||a.count<1||a.count>MAXF*3||!sz||(w===3?ct!==5126:ct===5126))throw Error('Unsupported geometry accessor');
  const start=(b.byteOffset??0)+(a.byteOffset??0),stride=b.byteStride??w*sz,end=(b.byteOffset??0)+b.byteLength;
  if(![start,stride,end].every(Number.isSafeInteger)||start<0||stride<w*sz||end>bin.byteLength||start+(a.count-1)*stride+w*sz>end)throw Error('Invalid geometry accessor bounds');
  return {count:a.count,read:(i,k=0)=>bin[method](start+i*stride+k*sz,true)};
 };
 const srgb=x=>x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055,hex=a=>'#'+a.slice(0,3).map(x=>Math.round(Math.max(0,Math.min(1,srgb(x)))*255).toString(16).padStart(2,'0')).join('');
 const d=base();d.name=String(n.name??mesh.name??'Imported mesh').slice(0,100);d.materials=(g.materials??[]).map((m,i)=>{
  const p=m.pbrMetallicRoughness??{},c=p.baseColorFactor??[1,1,1,1],e=m.emissiveFactor??[0,0,0];
  if(m.extensions||m.normalTexture||m.occlusionTexture||m.emissiveTexture||p.baseColorTexture||p.metallicRoughnessTexture||m.alphaMode&&m.alphaMode!=='OPAQUE'||c[3]!==1)throw Error('Unsupported material or texture; cannot silently discard appearance');
  if(c.length!==4||e.length!==3||![...c,...e].every(x=>finite(x)&&x>=0&&x<=1))throw Error('Invalid material color');
  return {name:String(m.name??'Surface '+(i+1)).slice(0,80),color:hex(c),emissive:hex(e),metallic:p.metallicFactor??1,roughness:p.roughnessFactor??1,smooth:false};
 });
 let defaultId=-1;const welded=new Map();
 for(const p of mesh.primitives??[]){
  if((p.mode??4)!==4||p.targets||p.extensions||p.attributes?.JOINTS_0!==undefined||p.attributes?.WEIGHTS_0!==undefined||p.attributes?.COLOR_0!==undefined)throw Error('Unsupported imported primitive');
  const pos=get(p.attributes?.POSITION,'position'),ix=p.indices===undefined?null:get(p.indices,'index'),count=ix?.count??pos.count;if(count%3||count/3+d.faces.length>MAXF)throw Error('Invalid or oversized triangle list');
  let mat=p.material;if(mat===undefined){if(defaultId<0){defaultId=d.materials.length;d.materials.push({...material(),name:'GLB default',color:'#ffffff',metallic:1,roughness:1})}mat=defaultId}
  else if(!index(mat,g.materials?.length??0))throw Error('Invalid primitive material index');
  for(let i=0;i<count;i+=3){const ids=[];for(let j=0;j<3;j++){const k=ix?ix.read(i+j):i+j;if(!index(k,pos.count))throw Error('Index out of range');const point=bake([0,1,2].map(c=>pos.read(k,c)));if(!vec(point))throw Error('Invalid vertex');const id=point.join(',');if(!welded.has(id)){welded.set(id,d.vertices.length);d.vertices.push(point);if(d.vertices.length>MAXV)throw Error('Vertex budget exceeded');}ids.push(welded.get(id))}if(mirrored)ids.reverse();d.faces.push({v:ids,m:mat});}
 }
 if(!d.faces.length)throw Error('GLB has no triangle faces');return validateMeshDocument(d);
}

// Stations use [height, radius, optional center X, center Z] in metres.
// A fifth value sets the depth radius. Changing aspect ratios require triangles.
export function createProfileMesh(recipe) {
  const {profile, segments=32, wall=0, pair=false}=recipe ?? {};
  if (!Array.isArray(profile) || profile.length<2 || profile.length>128 ||
      !Number.isInteger(segments) || segments<3 || segments>128 ||
      typeof pair!=='boolean' || !finite(wall) || wall<0 || Object.keys(recipe).some(k=>!['profile','segments','wall','pair'].includes(k)))
    throw Error('Expected 2–128 stations, 3–128 segments and nonnegative radial wall');
  const d=base(), n=segments, count=n*profile.length;
  const elliptical=profile.some(row=>row?.length===5);
  if(elliptical && wall) throw Error('Elliptical stations require zero wall');
  if (count*(wall?2:1)*(pair?2:1)>MAXV) throw Error('Profile exceeds mesh vertex budget');
  d.name=wall?'Hollow loft':'Profile loft';
  if(elliptical) {
    d.name=pair?'Paired forms':'Elliptical form';
    Object.assign(d.materials[0],{smooth:true,metallic:0,roughness:.65});
  }
  const face=(...v)=>d.faces.push({v,m:0});
  for (const inset of wall?[0,wall]:[0]) {
    let previous=-Infinity;
    for (const row of profile) {
      if (!Array.isArray(row) || ![2,4,5].includes(row.length) || !Array.from(row).every(finite) ||
          row[0]<=previous || row[1]<=wall)
        throw Error('Use increasing heights and radii greater than the radial wall');
      const [y,r,x=0,z=0,depth=r]=row;
      if(depth<=0) throw Error('Depth radius must be positive');
      if(pair && x<=r) throw Error('Keep each ring entirely on the positive X side before mirroring');
      previous=y;
      for(let j=0;j<n;j++) {
        const theta=2*Math.PI*j/n;
        d.vertices.push([x+(r-inset)*Math.cos(theta),y,z+(depth-inset)*Math.sin(theta)]);
      }
    }
  }
  const last=count-n;
  for(let j=0;j<n;j++) {
    const k=(j+1)%n;
    for(let a=0;a<last;a+=n) {
      const b=a+n;
      if(elliptical) {
        face(a+j,b+j,a+k);
        face(a+k,b+j,b+k);
      } else face(a+j,b+j,b+k,a+k);
      if(wall) face(count+a+k,count+b+k,count+b+j,count+a+j);
    }
    if(wall) {
      face(j,k,count+k,count+j);
      face(last+k,last+j,count+last+j,count+last+k);
    }
  }
  if(!wall) {
    const rim=Array.from({length:n},(_,i)=>i);
    face(...rim);
    face(...rim.map(i=>last+i).reverse());
  }
  if(pair) {
    const offset=d.vertices.length;
    for(const [x,y,z] of d.vertices.slice()) d.vertices.push([-x,y,z]);
    for(const f of d.faces.slice()) face(...f.v.map(i=>i+offset).reverse());
  }
  return validateMeshDocument(d);
}

export function createRevolvedMesh(profile,segments=32) {
  if(!Array.isArray(profile)||profile.some(row=>row?.length!==2))
    throw Error('Revolve requires [height, radius] pairs');
  return createProfileMesh({profile,segments});
}

export function measureMesh(document) {
  const d=validateMeshDocument(document);
  const {edges,...stats}=meshTopology(d);
  const min=[Infinity,Infinity,Infinity], max=min.map(()=>-Infinity);
  for(const point of d.vertices) point.forEach((x,i)=>{
    min[i]=Math.min(x,min[i]);
    max[i]=Math.max(x,max[i]);
  });
  let area=0, volume=0;
  for(const f of d.faces) {
    for(const ids of triangulateMeshFace(d.vertices,f.v)) {
      const [a,b,c]=ids.map(i=>d.vertices[i]);
      const normal=cross(sub(b,a),sub(c,a));
      area+=len(normal)/2;
      volume+=dot(sub(a,d.vertices[0]),normal)/6;
    }
  }
  return {...stats,bounds:d.vertices.length?{min,max,size:sub(max,min)}:null,
    areaM2:area,signedVolumeM3:stats.boundaries||!stats.faces?null:volume};
}
