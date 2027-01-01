import {createMeshDocument,validateMeshDocument} from './engine/engines/mesh_authoring/index.mjs';
import {createNativeSceneGraph} from './engine/engines/native_scene/index.mjs';
import {photoCard,canopyPlacements} from './engine/engines/native_scene_renderer/photo-grove.mjs';
export const REALMS={
 european:{title:'The Highland Kingdom',structure:'castle',ground:'tex_highland_valley',masonry:'tex_castle_ashlar',roof:'arch_slate_roof',tree:'tree_oak_real',second:'tree_birch_real',shrub:'foliage_real_forest_shrub',sky:'sky_dragon_realm',sun:[-.62,.57,-.54],mist:.011,dragon:'dragon_european'},
 aztec:{title:'The Quetzal Sanctuary',structure:'pyramid',ground:'tex_mossy_cliff',masonry:'tex_aztec_temple',roof:'tex_aztec_temple_albedo',tree:'tree_jungle_canopy',second:'tree_jungle_canopy',shrub:'foliage_real_forest_shrub',sky:'sky_aztec_canyon',sun:[-.67,.66,-.32],mist:.016,dragon:'dragon_aztec'},
 chinese:{title:'The Celestial Peaks',structure:'pagoda',ground:'tex_highland_valley',masonry:'tex_chinese_pagoda',roof:'tex_chinese_pagoda_albedo',tree:'tree_cherry_blossom',second:'tree_real_woodland_pine',shrub:'foliage_real_forest_shrub',sky:'sky_chinese_peaks',sun:[-.54,.48,-.64],mist:.019,dragon:'dragon_chinese'},
 nordic:{title:'The Frozen Fjord',structure:'stave',ground:'tex_frost_glacier',masonry:'tex_norse_stave',roof:'tex_norse_stave_albedo',tree:'tree_nordic_snow_pine',second:'tree_real_snow_spruce',shrub:'foliage_real_snow_shrub',sky:'sky_norse_fjord',sun:[-.58,.32,-.75],mist:.014,dragon:'dragon_nordic'}
};
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const mix=(a,b,t)=>a+(b-a)*t;
export function groundHeight(x,z){
 const d=Math.hypot(x,(z+30)*.8),edge=smooth((d-40)/70);
 const hills=3.7*Math.sin(x*.045)*Math.cos(z*.048)+2.2*Math.sin(z*.081+x*.03)+1.5*Math.cos(x*.111-z*.073);
 const ridge=34*Math.pow(smooth((Math.abs(x)-78)/92),1.4)+25*Math.pow(smooth((-z-85)/85),1.6);
 const excavation=smooth((8-Math.abs(x-32))/3)*smooth((-z-11)/11)*smooth((z+65)/4);
 const basic=(hills+ridge)*edge-6*excavation;
 const riverX=-67+7*Math.sin(z*.035);
 const channel=smooth((12-Math.abs(x-riverX))/6);
 return mix(basic,-2.2,channel);
}
function terrain(){
 const m=createMeshDocument('empty');m.name='Continuous mountain valley';
 m.materials[0]={...m.materials[0],color:'#b8b5a0',smooth:true,roughness:.96};
 const n=96,step=4; for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const x=(i-n/2)*step,z=(j-n/2)*step;m.vertices.push([x,groundHeight(x,z),z])}
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){let a=j*(n+1)+i,b=a+1,c=a+n+1,d=c+1;m.faces.push({v:[a,c,b],m:0},{v:[b,c,d],m:0})}
 return validateMeshDocument(m);
}
// Interpolate the actual rendered terrain triangles rather than sample the analytic height.
export function terrainSupport(x,z){
 const step=4,half=192; const i=Math.max(0,Math.min(95,Math.floor((x+half)/step))),j=Math.max(0,Math.min(95,Math.floor((z+half)/step)));
 const X=i*step-half,Z=j*step-half,u=Math.max(0,Math.min(1,(x-X)/step)),v=Math.max(0,Math.min(1,(z-Z)/step));
 const a=groundHeight(X,Z),b=groundHeight(X+step,Z),c=groundHeight(X,Z+step),d=groundHeight(X+step,Z+step);
 return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
}
const idTransform=(position,scale=[1,1,1],rotation=[0,0,0,1])=>({position,rotation,scale});
export function createWorld(realm='european'){
 const cfg=REALMS[realm];if(!cfg)throw Error('Unknown realm');
 const meshes=[],nodes=[],solids=[],lights=[],landmarks=[],encounters=[];
 const addMesh=(id,mesh)=>meshes.push({id,mesh});
 const add=(id,meshId,t)=>nodes.push({id,name:id,meshId,parentId:null,visible:true,transform:t});
 for(const [id,color] of [['stone','#a5a09a'],['roof','#594c42'],['wood','#71523a'],['trim','#9f936f'],['dungeon','#66615a'],['path','#8d7864']]){
  const m=createMeshDocument('box');m.materials[0]={...m.materials[0],color,roughness:.87};addMesh(id,m);
 }
 addMesh('terrain',terrain());add('terrain','terrain',idTransform([0,0,0]));
 const river=createMeshDocument('empty');river.name='Meandering valley river';river.materials[0]={...river.materials[0],color:'#46676b',smooth:true,roughness:.16};
 for(let i=0;i<=96;i++){const z=-192+i*4,c=-67+7*Math.sin(z*.035);river.vertices.push([c-6,-1.4,z],[c+6,-1.4,z]);if(i){const a=(i-1)*2;river.faces.push({v:[a,a+2,a+1],m:0},{v:[a+1,a+2,a+3],m:0})}}
 addMesh('river',validateMeshDocument(river));add('river','river',idTransform([0,0,0]));
 addMesh('foliage',photoCard());addMesh('foliage2',photoCard());addMesh('understory',photoCard());
 let serial=0;
 const eave=createMeshDocument('empty');eave.name='Sloping roof fascia';eave.vertices=[[-1,0,-1],[1,0,-1],[1,0,1],[-1,0,1],[-.68,1,-.68],[.68,1,-.68],[.68,1,.68],[-.68,1,.68]];
 eave.faces=[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].map(v=>({v,m:0}));eave.materials[0]={...eave.materials[0],color:'#685346',roughness:.82};addMesh('eave',validateMeshDocument(eave));
 function fascia(x,y,z,w,d,h){add('eave-'+serial++,'eave',idTransform([x,y-h,z],[w/2,h,d/2]))}

 function box(mesh,x,y,z,w,h,d,{support=true,collide=true}={}){
  const id=mesh+'-'+serial++;add(id,mesh,idTransform([x,y,z],[w/2,h/2,d/2]));
  if(collide||support)solids.push({id,min:[x-w/2,y-h/2,z-d/2],max:[x+w/2,y+h/2,z+d/2],support,collide});
 }
 const z0=-42;
 function floor(x,y,z,w,d,mesh='stone'){box(mesh,x,y-.18,z,w,.36,d)}
 function wall(x,y,z,w,h,d,mesh='stone'){box(mesh,x,y+h/2,z,w,h,d)}
 function room(x,y,z,w,d,h,mesh='stone',front=true){
  const sx=w/2,sz=d/2;
  wall(x-sx,y,z,.65,h,d,mesh);wall(x+sx,y,z,.65,h,d,mesh);
  wall(x,y,z-sz,w,h,.65,mesh);
  if(front){const door=3.2,wing=(w-door)/2;wall(x-(door+wing)/2,y,z+sz,wing,h,.65,mesh);wall(x+(door+wing)/2,y,z+sz,wing,h,.65,mesh);wall(x,y+2.8,z+sz,door,h-2.8,.65,mesh)}
 }
 function stairs(x,z,y,rise,count,dir=1,mesh='stone'){
  // Each ascending tread is a discrete collision surface, including the final landing.
  for(let i=0;i<count;i++){const top=y+(i+1)*rise/count;box(mesh,x,top-.13,z+dir*i*.72,2.7,.26,.75)}
 }
 function storey(x,y,z,w,d,h,mesh='stone'){
  floor(x,y,z,w,d,mesh);room(x,y,z,w,d,h,mesh);
 }
 if(realm==='european'){
  storey(0,.1,z0,23,19,6);
  // Upper deck leaves a full open stairwell along the east side.
  floor(-2,6.1,z0,19,19);
  floor(9.5,6.1,z0-8.25,4,2.5);
  stairs(9.4,z0+7,.1,6,20,-1);
  room(0,6.1,z0,23,19,4);
  floor(0,10.1,z0,23,19);
  // A roof deck accessible from above; secondary interior access via outer stair.
  stairs(-14,z0+15,.1,10,34,-1);floor(-13,10.1,z0-9.7,5,2);
  for(const x of [-10.5,10.5])for(let z=z0-8;z<=z0+8;z+=2.8)if(x>0||z>z0-6)wall(x,10.1,z,1.2,1.2,1.2);
  for(let x=-10;x<=10;x+=2.8)if(x>-8)wall(x,10.1,z0-9,1.2,1.2,1.2);
  for(const x of [-19,19]){storey(x,.1,z0-4,6,6,11);floor(x,11.1,z0-4,6.5,6.5);for(let k=0;k<3;k++){wall(x-2.5+k*2.5,11.1,z0-7,1,1.1,1);wall(x-2.5+k*2.5,11.1,z0-1,1,1.1,1)}}
 }else if(realm==='aztec'){
  // Open stone sanctuary chambers, stepped platforms and axial ceremonial stairs.
  storey(0,.1,z0,26,22,4.8);
  floor(0,4.9,z0,26,22);storey(0,4.9,z0-1,19,16,4.8);
  floor(0,9.7,z0-1,19,16);storey(0,9.7,z0-2,12,10,4.8);
  floor(0,14.5,z0-2,13,11);
  stairs(0,z0+22.5,.1,4.8,16,-1);stairs(7,z0+12,4.9,4.8,16,-1);stairs(-4,z0+7,9.7,4.8,16,-1);
 }else if(realm==='chinese'){
  storey(0,.1,z0,20,18,4.6,'wood');floor(0,4.7,z0,24,22,'roof');
  storey(0,4.7,z0,15,13,4.5,'wood');floor(0,9.2,z0,19,17,'roof');
  storey(0,9.2,z0,10,9,4,'wood');floor(0,13.2,z0,14,13,'roof');
  for(let i=0;i<3;i++){const w=24-i*5,d=22-i*4,y=[4.7,9.2,13.2][i];fascia(0,y,z0,w+1,d+1,1.3);for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])wall(x,y,z0+z,.8,.8,.8,'trim')}
  stairs(11,z0+12,.1,4.6,16,-1,'wood');stairs(7.5,z0+9,4.7,4.5,15,-1,'wood');stairs(4.8,z0+6,9.2,4,14,-1,'wood');
 }else{
  storey(0,.1,z0,20,14,5.8,'wood');floor(0,5.9,z0,21,15,'roof');
  storey(0,5.9,z0-2,11,10,4.8,'wood');floor(0,10.7,z0-2,12,11,'roof');fascia(0,5.9,z0,22,16,1.8);fascia(0,10.7,z0-2,13,12,1.9);
  stairs(10.8,z0+9,.1,5.8,20,-1,'wood');stairs(6,z0+5,5.9,4.8,16,-1,'wood');
 }
 if(realm==='european'){
  for(const x of [-10,-7,-4,4,7,10])wall(x,.1,z0+9.7,.48,5.8,.7,'trim');
  for(const x of [-11.6,11.6])for(const z of [z0-6,z0,z0+6])wall(x,.1,z,1.0,6,.9,'stone');
  for(const x of [-7.5,7.5]){wall(x,3.55,z0+10,.3,1.8,.25,'wood');wall(x,3.55,z0+10,1.5,.25,.25,'wood')}
 }else if(realm==='aztec'){
  for(const [y,w,d] of [[.1,26,22],[4.9,19,16],[9.7,12,10]])for(const x of [-w/2+1,w/2-1])wall(x,y,z0+d/2+.3,1.3,3.7,1.4,'stone');
 }else if(realm==='chinese'){
  for(const [y,w,d] of [[.1,20,18],[4.7,15,13],[9.2,10,9]])for(const x of [-w/2+1,w/2-1])wall(x,y,z0+d/2+.2,.8,4,.8,'trim');
 }else{
  for(const x of [-9,-6,-3,3,6,9])wall(x,.1,z0+7.1,.55,5.8,.6,'trim');
 }
 landmarks.push({name:cfg.structure,position:[0,.1,z0]});
 // Secondary buildings have real doors and interior volume; no cross-realm architectural assets.
 for(const [k,x,z] of [[0,-31,-16],[1,-43,-33],[2,47,-25]]){
  const w=realm==='aztec'?11:9,d=8,y=terrainSupport(x,z)+.12;
  storey(x,y,z,w,d,3.4,realm==='aztec'?'stone':'wood');floor(x,y+3.4,z,w+1,d+1,realm==='aztec'?'stone':'roof');
  landmarks.push({name:'Outbuilding '+(k+1),position:[x,y,z]});
 }
 // Terrain-cut crypt: sloping entry, covered passage and two connected chambers.
 // The excavated path is the same surface used by collision and rendering.
 const dx=32;
 for(let z=-27;z>=-57;z-=5){floor(dx,-6,z,11,5,'dungeon');wall(dx-5.5,-6,z,.65,5.9,5,'dungeon');wall(dx+5.5,-6,z,.65,5.9,5,'dungeon');floor(dx,-.1,z,12,5,'dungeon')}
 wall(dx-3.6,-6,-39,3.8,5.9,.6,'dungeon');wall(dx+3.6,-6,-39,3.8,5.9,.6,'dungeon');
 wall(dx,-6,-59,11,5.9,.7,'dungeon');
 for(const z of [-30,-42,-54]){lights.push([dx-3.8,-3.1,z,13]);box('trim',dx-4.5,-3.3,z,.35,.7,.35,{support:false,collide:false})}
 landmarks.push({name:'The undercroft',position:[dx,-6,-52]});encounters.push({id:'crypt-guardian',position:[dx,-6,-52],kind:'guardian'});
 // Clustering with deliberate clearings and a navigable approach; shared mesh instances.
 let seed=53811+Object.keys(REALMS).indexOf(realm)*871;
 const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<145;i++){
  const x=(rng()-.5)*235,z=(rng()-.56)*220;
  if(Math.abs(x-(-67+7*Math.sin(z*.035)))<11||Math.hypot(x,z+42)<32||Math.abs(x)<7&&z>-35||Math.abs(x-32)<12&&z>-68&&z<0||Math.abs(x)>112)continue;
  if(landmarks.some(l=>Math.hypot(x-l.position[0],z-l.position[2])<10))continue;
  const y=terrainSupport(x,z),h=7+rng()*9,w=h*(realm==='nordic'?.58:.78);
  const cards=Math.hypot(x,z)<70?12:6,mesh=rng()<.7?'foliage':'foliage2';
  for(const t of canopyPlacements({x,z,y,height:h,width:w,cards,phase:rng()*Math.PI}))add('tree-'+serial++,mesh,t);
  // Real trunks define the walkable tree obstacle; the alpha canopy does not.
  box('wood',x,y+h*.19,z,.55,h*.38,.55,{support:false});
  if(rng()<.6)for(const t of canopyPlacements({x:x+1.4,z:z+1,y,height:1.2+rng(),width:2.6,cards:4,phase:rng()}))add('shrub-'+serial++,'understory',t);
 }
 const graph=createNativeSceneGraph({format:'moonskai.native-scene.v1',name:cfg.title,camera:{eye:[0,4,15],target:[0,4,-30]},meshes,nodes});
 return {graph,solids,landmarks,lights,encounters,cfg};
}
const within=(s,x,z,pad=0)=>x>=s.min[0]-pad&&x<=s.max[0]+pad&&z>=s.min[2]-pad&&z<=s.max[2]+pad;
export function supportAt(world,x,z,ceiling=Infinity){
 let y=terrainSupport(x,z)<=ceiling?terrainSupport(x,z):-Infinity;
 for(const s of world.solids)if(s.support&&within(s,x,z)&&s.max[1]<=ceiling+1e-6)y=Math.max(y,s.max[1]);
 return y;
}
export function blocked(world,x,y,z,r=.32,height=1.75){
 return world.solids.some(s=>s.collide&&within(s,x,z,r)&&s.min[1]<y+height-.02&&s.max[1]>y+(s.support?.48:.08));
}
export function walkStep(world,p,dx,dz,dt){
 let [x,y,z]=p;for(const [a,b] of [[dx,0],[0,dz]]){
  const nx=Math.max(-187,Math.min(187,x+a)),nz=Math.max(-187,Math.min(187,z+b));
  const floor=supportAt(world,nx,nz,y+.48);
  if(!Number.isFinite(floor))continue;
  const ny=floor>y?floor:Math.max(floor,y-12*dt);
  if(!blocked(world,nx,ny,nz)){x=nx;y=ny;z=nz}
 }
 return [x,y,z];
}
export function landingAt(world,x,z,previousY,nextY){
 const floor=supportAt(world,x,z,previousY);
 return Number.isFinite(floor)&&nextY<=floor&&previousY>=floor&&!blocked(world,x,floor,z,.4,1.75)?floor:null;
}
