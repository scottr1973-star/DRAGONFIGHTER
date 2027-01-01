// Native, view-independent botanical meshes. No full-tree cards or camera-facing impostors.
import {createMeshDocument,validateMeshDocument} from '../mesh_authoring/index.mjs';
const TAU=2*Math.PI,add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,s)=>a.map(v=>v*s),sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>mul(a,1/Math.max(1e-9,Math.hypot(...a)));
const rngFor=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const mat=(name,color,roughness=.85,smooth=true)=>({name,color,roughness,metallic:0,emissive:'#000000',smooth});
const make=(name,materials)=>({...createMeshDocument('empty'),name,materials});
const tri=(m,a,b,c,k=0)=>m.faces.push({v:[a,b,c],m:k});
function tube(m,points,radii,sides=6){
 const base=m.vertices.length;
 for(let j=0;j<points.length;j++){
  const tangent=norm(sub(points[Math.min(j+1,points.length-1)],points[Math.max(j-1,0)]));
  const u=norm(cross(tangent,Math.abs(tangent[1])>.9?[1,0,0]:[0,1,0])),v=cross(tangent,u);
  for(let i=0;i<sides;i++){const a=TAU*i/sides;m.vertices.push(add(points[j],mul(add(mul(u,Math.cos(a)),mul(v,Math.sin(a))),radii[j])))}
 }
 for(let j=0;j<points.length-1;j++)for(let i=0;i<sides;i++){
  const a=base+j*sides+i,b=base+j*sides+(i+1)%sides;
  tri(m,a,b,a+sides);tri(m,b,b+sides,a+sides);
 }
 const end=base+(points.length-1)*sides;
 for(let i=1;i<sides-1;i++){tri(m,base,base+i+1,base+i);tri(m,end,end+i,end+i+1)}
}
// Small curved physical leaves. A raised midrib creates four independent surface normals.
function leaf(m,p,d,size,width,k){
 const u=norm(d),v=norm(cross(u,Math.abs(u[1])>.9?[1,0,0]:[0,1,0])),w=cross(u,v),i=m.vertices.length;
 m.vertices.push(p,add(add(p,mul(u,size*.48)),mul(v,size*width)),add(p,mul(u,size)),add(add(p,mul(u,size*.48)),mul(v,-size*width)),add(add(p,mul(u,size*.52)),mul(w,size*.12)));
 tri(m,i,i+1,i+4,k);tri(m,i+1,i+2,i+4,k);tri(m,i+2,i+3,i+4,k);tri(m,i+3,i,i+4,k);
}
const palette={
 oak:['#385324','#506b31','#69813a'],birch:['#576a30','#7b8c42','#a2a052'],
 tropical:['#244d2d','#386a35','#5b8540'],cherry:['#9d6e77','#cb929d','#e1b5bb'],
 pine:['#263d31','#385e43','#517452'],snow:['#364e42','#829085','#c6d1d1']
};
export function createForestTree({species='oak',seed=1,lod=0}={}){
 if(!palette[species]||![0,1,2].includes(lod))throw Error('Invalid botanical species or LOD');
 const r=rngFor(seed),conifer=species==='pine'||species==='snow',tropical=species==='tropical';
 const bark=make(species+' branch skeleton',[mat('Weathered bark','#68584b',.96)]);
 const crown=make(species+' live foliage',palette[species].map((c,i)=>mat('Leaf '+i,c,.9,false)));
 const sides=[8,6,5][lod],trunk=conifer?.034:.043,lean=(r()-.5)*.12;
 tube(bark,[[0,0,0],[lean*.25,.33,0],[lean*.7,.68,.025],[lean,1,0]],[trunk,trunk*.71,trunk*.36,.006],sides);
 const levels=conifer?6:4,branches=[5,4,3][lod],per=[32,14,5][lod];
 for(let level=0;level<levels;level++){
  const y=(conifer?.24:.40)+level*(conifer?.118:.135),spread=conifer?.42*(1-y)+.035:(.30+.12*Math.sin(level*1.2))*(level===levels-1?.65:1)*(tropical?1.17:1);
  for(let j=0;j<branches;j++){
   const a=j*TAU/branches+level*2.399+Math.sin(seed+j*9+level)*.21,dx=Math.cos(a),dz=Math.sin(a),l=spread*(1+.17*Math.sin(seed+j*13+level*4));
   const root=[lean*y,y,.025*Math.max(0,1-Math.abs(y-.68)/.33)],mid=[root[0]+dx*l*.57,y+.06,dz*l*.57],tip=[root[0]+dx*l,y+(conifer?.04:.14),dz*l];
   tube(bark,[root,mid,tip],[trunk*(.32-.025*level),trunk*.14,.004],sides);
   for(let k=0;k<2;k++){
    const b=a+(k?-.9:.9),q=[mid[0]+Math.cos(b)*l*.62,mid[1]+(conifer?.025:.12),mid[2]+Math.sin(b)*l*.62];
    tube(bark,[mid,q],[trunk*.11,.0025],Math.max(5,sides-2));
    for(let n=0;n<per;n++){
     const t=r(),theta=r()*TAU,rad=.036*r(),p=[mid[0]+(q[0]-mid[0])*t+Math.cos(theta)*rad,mid[1]+(q[1]-mid[1])*t+(r()-.5)*rad,mid[2]+(q[2]-mid[2])*t+Math.sin(theta)*rad];
     const d=[Math.cos(theta),.18+(r()-.5)*.9,Math.sin(theta)],size=(conifer?.095:.063)*[1,1.55,2.3][lod]*(.7+r()*.6);
     leaf(crown,p,d,size,conifer?.19:.36,species==='snow'&&r()<.55?2:Math.floor(r()*3));
    }
   }
  }
 }
 return {bark:validateMeshDocument(bark),crown:validateMeshDocument(crown)};
}
export function createUnderstory({seed=7,snow=false}={}){
 const r=rngFor(seed),m=make('Fern and blade understory',[mat('Deep green',snow?'#74897e':'#35552d',.94,false),mat('Sunlit blade',snow?'#b8c8bf':'#71874a',.94,false)]);
 for(let i=0;i<13;i++){const a=i*2.399,dx=Math.cos(a),dz=Math.sin(a);for(let j=0;j<8;j++){
 const t=(j+1)/9,p=[dx*t*.72,Math.sin(t*2.4)*.52,dz*t*.72];
 for(const sign of [-1,1])leaf(m,p,[dx*.4+dz*sign,.15,dz*.4-dx*sign],(.20-.11*t)*(.85+r()*.3),.22,j%2);
 }}
 return validateMeshDocument(m);
}
