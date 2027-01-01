import {createMeshDocument,validateMeshDocument,createBevelBox,createIndustrialCylinder} from './engine/engines/mesh_authoring/index.mjs';
import {createNativeSceneGraph} from './engine/engines/native_scene/index.mjs';
import {createForestTree,createUnderstory} from './engine/engines/native_scene_renderer/forest.mjs';
import {createPhotoForestTree,createPhotoUnderstory} from './engine/engines/native_scene_renderer/photo_forest.mjs';
export const REALMS={
 european:{title:'The Highland Kingdom',structure:'castle',ground:'tex_highland_valley',masonry:'tex_castle_ashlar',roof:'arch_slate_roof',tree:'tree_oak_real',second:'tree_birch_real',shrub:'foliage_real_forest_shrub',sky:'sky_dragon_realm',sun:[-.62,.57,-.54],mist:.0021,dragon:'dragon_european'},
 aztec:{title:'The Quetzal Sanctuary',structure:'pyramid',ground:'tex_mossy_cliff',masonry:'tex_aztec_temple',roof:'tex_aztec_temple_albedo',tree:'tree_jungle_canopy',second:'tree_jungle_canopy',shrub:'foliage_real_forest_shrub',sky:'sky_aztec_canyon',sun:[-.67,.66,-.32],mist:.0028,dragon:'dragon_aztec'},
 chinese:{title:'The Celestial Peaks',structure:'pagoda',ground:'tex_highland_valley',masonry:'tex_chinese_pagoda',roof:'tex_chinese_pagoda_albedo',tree:'tree_cherry_blossom',second:'tree_real_woodland_pine',shrub:'foliage_real_forest_shrub',sky:'sky_chinese_peaks',sun:[-.54,.48,-.64],mist:.0034,dragon:'dragon_chinese'},
 nordic:{title:'The Frozen Fjord',structure:'stave',ground:'tex_frost_glacier',masonry:'tex_norse_stave',roof:'tex_norse_stave_albedo',tree:'tree_nordic_snow_pine',second:'tree_real_snow_spruce',shrub:'foliage_real_snow_shrub',sky:'sky_norse_fjord',sun:[-.58,.32,-.75],mist:.0026,dragon:'dragon_nordic'}
};
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const mix=(a,b,t)=>a+(b-a)*t;
export function groundHeight(x,z){
 const d=Math.hypot(x,(z+30)*.8),edge=smooth((d-40)/70);
 const hills=3.7*Math.sin(x*.045)*Math.cos(z*.048)+2.2*Math.sin(z*.081+x*.03)+1.5*Math.cos(x*.111-z*.073);
 // Eroded shoulders with a continuous catchment beyond the river head.
 const crest=(x0,z0,w,h)=>h*Math.pow(Math.max(0,1-Math.hypot((x-x0)/w,(z-z0)/(w*.84))),1.32);
 const spurs=Math.max(crest(-117,-155,88,54),crest(-52,-182,64,40),crest(58,-161,75,64),crest(130,-109,63,48),crest(-156,-43,75,53),crest(162,10,74,57));
 const broken=Math.abs(Math.sin(.118*x+.079*z+1.3*Math.sin(.06*z)))*4+Math.sin(.23*x-.12*z)*1.9+Math.sin(.45*z+.36*x)*.9;
 const rim=smooth((Math.max(Math.abs(x),-z)-92)/93);
 const ridge=spurs+(15+broken+5*Math.cos(x*.064+z*.047))*rim+broken*Math.min(1,spurs/16);
 const excavation=smooth((12-Math.abs(x-32))/4)*smooth((-z-11)/11)*smooth((z+69)/5);
 const basic=(hills+ridge)*edge-6*excavation;
 const riverX=-67+7*Math.sin(z*.035);
 const channel=smooth((16-Math.abs(x-riverX))/10)*smooth((z+146)/45);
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
export function createWorld(realm='european',{photographic=false,photoSpecs=[]}={}){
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
 const treeSpecies={european:['oak','birch'],aztec:['tropical','tropical'],chinese:['cherry','pine'],nordic:['snow','pine']}[realm];
 const forest=[];
 for(let variant=0;variant<2;variant++)for(let lod=0;lod<3;lod++){
  const species=treeSpecies[variant],aspect=realm==='nordic'&&variant===0?480/640:null;
  const tree=photographic?createPhotoForestTree({species,seed:735+variant*439,lod,aspect:photoSpecs[variant]?.sourceAspect??aspect,bounds:photoSpecs[variant]?.bounds??null}):createForestTree({species,seed:735+variant*439,lod});
  addMesh('bark-'+variant+'-'+lod,tree.bark);addMesh('crown-'+variant+'-'+lod,tree.crown);
 }
 addMesh('understory',photographic?createPhotoUnderstory():createUnderstory({snow:realm==='nordic'}));
 const bevel=(id,color)=>addMesh(id,createBevelBox({bevel:.12,material:{name:id,color,metallic:0,roughness:.89}}));
 bevel('carved-stone','#a7a29a');bevel('timber','#61452f');bevel('iron','#3c3b34');bevel('gold','#b49a54');
 addMesh('column',createIndustrialCylinder({sides:12,material:{name:'Carved column',color:'#afa293',metallic:0,roughness:.86}}));
 addMesh('vessel',createIndustrialCylinder({sides:12,material:{name:'Clay vessel',color:'#80614a',metallic:0,roughness:.91}}));
 const dark=createBevelBox({bevel:.06,material:{name:'Deep recess',color:'#181e1b',metallic:0,roughness:1}});addMesh('recess',dark);
 const rock=createMeshDocument('sphere');rock.name='Weathered irregular boulder';Object.assign(rock.materials[0],{color:'#8e8c82',metallic:0,roughness:.97});rock.faces=rock.faces.flatMap(f=>f.v.length===4?[{v:f.v.slice(0,3),m:0},{v:[f.v[0],f.v[2],f.v[3]],m:0}]:[f]);rock.vertices=rock.vertices.map(([x,y,z],i)=>[x*(.82+.18*Math.sin(i*1.71)),y*(.88+.12*Math.cos(i*2.11)),z*(.83+.17*Math.sin(i*2.3))]);addMesh('boulder',validateMeshDocument(rock));
 let serial=0;
 const eave=createMeshDocument('empty');eave.name='Layered curved tiled roof fascia';
 const ring=32,levels=5;
 for(let j=0;j<=levels;j++){
  const t=j/levels,r=1-.29*t;
  for(let i=0;i<ring;i++){const a=i*2*Math.PI/ring,c=Math.cos(a),v=Math.sin(a),x=Math.sign(c)*Math.pow(Math.abs(c),.18),z=Math.sign(v)*Math.pow(Math.abs(v),.18);eave.vertices.push([x*r,t*t+(realm==='chinese'?.19*Math.pow(Math.abs(x*z),7)*(1-t):0),z*r])}
 }
 for(let j=0;j<levels;j++)for(let i=0;i<ring;i++){const a=j*ring+i,b=j*ring+(i+1)%ring;eave.faces.push({v:[a,b,a+ring],m:0},{v:[b,b+ring,a+ring],m:0})}
 eave.materials[0]={...eave.materials[0],color:'#685346',metallic:0,smooth:true,roughness:.82};addMesh('eave',validateMeshDocument(eave));
 const gable=createMeshDocument('empty');gable.name='Steep timber roof';gable.vertices=[[-1,0,-1],[1,0,-1],[0,1,-1],[-1,0,1],[1,0,1],[0,1,1]];
 gable.faces=[[0,2,1],[3,4,5],[0,3,5,2],[1,2,5,4],[0,1,4,3]].map(v=>({v,m:0}));Object.assign(gable.materials[0],{color:'#55473b',metallic:0,roughness:.88});addMesh('gable',validateMeshDocument(gable));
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
 // Keep the treads outside the overhang, then join each terrace with a level landing.
 function terraceFlight(x,edge,base,top,dir,material){
  const start=z0-dir*4.75,end=z0+dir*6;
  for(let i=0;i<20;i++){
   const h=base+(top-base)*(i+1)/20;
   box(material,x,h-.12,start+dir*i*.5,2.32,.24,.51);
   if(i%4===0)for(const side of [-1,1]){
    const dy=h-base;
    box(material,x+side*1.01,base+dy/2,start+dir*i*.5,.22,dy,.22,{support:false});
   }
  }
  const left=edge-.65,right=x+1.16;
  floor((left+right)/2,top,end,right-left,2.03,material);
  if(base>.2)floor(x,base,start-dir*1.25,2.34,2.03,material);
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
  stairs(0,z0+22.5,.1,4.8,16,-1);floor(0,4.9,z0+11.25,2.7,1.05);terraceFlight(11.55,9.5,4.9,9.7,-1,'stone');terraceFlight(8.1,6.5,9.7,14.5,1,'stone');floor(6,14.5,z0+4.5,2.5,5,'stone');
 }else if(realm==='chinese'){
  storey(0,.1,z0,20,18,4.6,'wood');floor(0,4.7,z0,24,22,'roof');
  storey(0,4.7,z0,15,13,4.5,'wood');floor(0,9.2,z0,19,17,'roof');
  storey(0,9.2,z0,10,9,4,'wood');floor(0,13.2,z0,14,13,'roof');
  for(let i=0;i<3;i++){const w=24-i*5,d=22-i*4,y=[4.7,9.2,13.2][i];fascia(0,y,z0,w+1,d+1,1.3);for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])wall(x,y,z0+z,.8,.8,.8,'trim')}
  terraceFlight(14,12,.1,4.7,-1,'wood');terraceFlight(11.35,9.5,4.7,9.2,1,'wood');terraceFlight(8.85,7,9.2,13.2,-1,'wood');
 }else{
  storey(0,.1,z0,20,14,5.8,'wood');floor(0,5.9,z0,21,15,'roof');
  storey(0,5.9,z0-2,11,10,4.8,'wood');floor(0,10.7,z0-2,12,11,'roof');fascia(0,5.9,z0,22,16,1.8);fascia(0,10.7,z0-2,13,12,1.9);
  terraceFlight(12.6,10.5,.1,5.9,-1,'wood');terraceFlight(8,6,5.9,10.7,1,'wood');floor(5.5,10.7,z0+4.5,2.4,5,'wood');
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
 // Authored architectural detail: continuous stone cornices, recessed windows, curved portals,
 // columns, roof ornament, furnishings, and hearths. Keep the tested doorway and deck clear.
 const detail=(mesh,x,y,z,w,h,d,rotation=[0,0,0,1])=>add('detail-'+serial++,mesh,idTransform([x,y,z],[w/2,h/2,d/2],rotation));
 const rotZ=a=>[0,0,Math.sin(a/2),Math.cos(a/2)];
 function portal(z,base=0,material='carved-stone'){
  for(const x of [-1.9,1.9])detail(material,x,base+1.17,z,.63,2.4,.85);
  for(let k=0;k<9;k++){const a=(k+.5)*Math.PI/9;detail(material,Math.cos(a)*1.9,base+2.22+Math.sin(a)*1.9,z,.72,.57,.87,rotZ(a-Math.PI/2))}
 }
 const front=z0+(realm==='european'?9.83:realm==='aztec'?11.35:realm==='chinese'?9.35:7.35);
 portal(front,.1,realm==='european'||realm==='aztec'?'carved-stone':'timber');
 if(realm==='european'){
  for(const y of [5.8,9.65]){detail('carved-stone',0,y,z0+9.82,23.8,.46,.65);for(const x of [-11.8,11.8])detail('carved-stone',x,y,z0,.55,.43,19.7)}
  for(const x of [-19,19]){detail('gable',x,11.2,z0-4,7,4,7);for(const y of [3.3,7.5]){detail('recess',x,y,z0-.91,.64,1.9,.14);detail('carved-stone',x,y-.98,z0-.81,1.1,.24,.38)}}
  for(const x of [-8,-4,4,8])for(const y of [3.2,7.9]){detail('recess',x,y,z0+9.85,.7,1.65,.12);detail('carved-stone',x,y-.9,z0+10.0,1.15,.23,.65);}
  for(let i=0;i<11;i++)detail('stone',-10+i*2,10.65,z0+9,.95,1.1,1.1);
 }else if(realm==='aztec'){
  for(const [y,w,d] of [[4.8,26,22],[9.6,19,16],[14.4,12,10]]){
   detail('carved-stone',0,y,z0+d/2,w+.9,.55,1.15);for(const x of [-w/2,w/2])detail('carved-stone',x,y,z0,.9,.55,d+1);
   for(let x=-w/2+1;x<w/2;x+=2.3)detail('carved-stone',x,y-.72,z0+d/2+.34,.45,.52,.45);
  }
 }else if(realm==='chinese'){
  for(const [y,w,d] of [[4.7,24,22],[9.2,19,17],[13.2,14,13]]){
   for(let x=-w/2+.6;x<w/2;x+=1.1){detail('timber',x,y-1.05,z0+d/2-.55,.29,.36,1.1);detail('gold',x,y-.74,z0+d/2-.35,.18,.16,.34)}
   for(const x of [-w/2,w/2])detail('gold',x,y-.4,z0, .18,.18,d);
  }
  for(const x of [-8,-5,5,8])detail('column',x,2.35,z0+9.4,.58,4.5,.58);
 }else{
  for(const x of [-10,10]){detail('column',x,2.8,z0+7.35,.7,5.6,.7);detail('timber',x,5.6,z0,1,.4,15)}
  for(let i=0;i<9;i++)detail('timber',-8+i*2,5.25,z0+7.55,.33,.8,.7);
  for(const x of [-5,5])detail('gable',x,5.9,z0-2,5.8,3.5,12.5);
 }
 const ember=createIndustrialCylinder({sides:12,material:{name:'Lit glass',color:'#ffbe60',emissive:'#ff9b38',metallic:0,roughness:.4}});
 addMesh('ember',ember);
 const height={european:6.1,chinese:4.7,nordic:5.9,aztec:4.9}[realm];
 const back=z0-({european:9.5,chinese:9,nordic:7,aztec:11}[realm])+.52;
 const frame=realm==='aztec'?'carved-stone':'timber';
 const dye={european:'#6d1722',aztec:'#176457',chinese:'#9f2c1d',nordic:'#23425a'}[realm];
 bevel('woven',dye);
 for(const side of [-1,1]){
  for(const z of [z0+3,z0-1,back+.45]){
   const x=side*3.52;
   box(frame,x,height/2,z,.48,height,.48,{support:false});
   detail('gold',x,height-.84,z,.63,.18,.63);
   detail('carved-stone',x,.32,z,.84,.48,.84);
   detail(frame,x-side*.52,height-.94,z,1.85,.29,.32,rotZ(side*.75));
   detail(frame,x/2,height-.49,z,3.62,.38,.44);
  }
  const x=side*2.36;
  detail('woven',x,height*.54,back,1.42,height*.64,.08);
  detail('gold',x,height*.54,back+.064,.63,.63,.06,rotZ(Math.PI/4));
  detail('woven',x,height*.54,back+.103,.44,.44,.05,rotZ(Math.PI/4));
  for(const y of [.26,.82])detail('gold',x,height*y,back+.061,1.44,.07,.08);
  const lx=side*3.06;
  for(const z of [z0-1,back+1]){
   detail('iron',lx,height-1.18,z,.045,1.54,.045);
   detail('ember',lx,height-2.15,z,.34,.56,.34);
   for(const v of [-.3,.3])detail('iron',lx,height-2.15+v,z,.46,.08,.46);
   lights.push([lx,height-2.15,z,5.8]);
  }
 }
 detail('woven',0,.12,z0,3.1,.035,11);
 for(const x of [-1.39,1.39])detail('gold',x,.142,z0,.055,.012,10.9);
 if(realm==='aztec'){
  for(let i=0;i<4;i++)box('carved-stone',0,.26+i*.32,back+1.45,3.6-i*.53,.32,2.4-i*.33);
  detail('vessel',0,1.65,back+1.45,.74,.54,.74);
 }else if(realm==='chinese'){
  for(let i=-5;i<=5;i++)detail('timber',i*.25,2,back,.065,3.8,.17);
  for(let i=0;i<6;i++)detail('timber',0,.6+i*.56,back+.05,2.6,.065,.13);
 }else{
  const f=realm==='nordic'?'timber':'carved-stone';
  for(const x of [-1.06,1.06])box(f,x,1.2,back+.56,.52,2.4,1.22);
  detail(f,0,2.46,back+.56,2.95,.38,1.36);
  detail('recess',0,1.18,back,1.72,2.25,.16);
  for(let i=-2;i<=2;i++)detail('ember',i*.29,.37,back+.56,.3,.48+.15*Math.cos(i*2),.45);
  lights.push([0,.88,back+1,6]);
 }
 // Ground-floor furniture is off the central passage and east stair shaft.
 for(const side of [-1,1]){
  const x=side*5.5,z=z0-3.2;
  if(realm==='aztec'){box('carved-stone',x,.63,z,2.6,1.1,1.4);detail('vessel',x,1.48,z,.72,.6,.72);continue}
  box('timber',x,.75,z,2.8,.16,1.25);
  for(const dx of [-1.07,1.07])for(const dz of [-.44,.44])box('timber',x+dx,.35,z+dz,.17,.68,.17,{support:false});
  box('timber',x,.43,z+1.45,2.8,.19,.58);for(const dx of [-1.05,1.05])box('timber',x+dx,.2,z+1.45,.2,.4,.45,{support:false});
  detail('vessel',x+.6,.99,z,.38,.35,.38);
  detail('vessel',x-.5,.92,z,.24,.21,.24);
  box('carved-stone',side*7.8,.35,z0-6,1.3,.7,1.25);
  detail('iron',side*7.8,.82,z0-6,.82,.28,.82);
  detail('ember',side*7.8,1.07,z0-6,.52,.25,.52);
 }
 landmarks.push({name:cfg.structure,position:[0,.1,z0]});
 // Secondary buildings have real doors and interior volume; no cross-realm architectural assets.
 for(const [k,x,z] of [[0,-31,-16],[1,-43,-33],[2,47,-25]]){
  const w=realm==='aztec'?11:9,d=8,y=terrainSupport(x,z)+.12;
  storey(x,y,z,w,d,3.4,realm==='aztec'?'stone':'wood');floor(x,y+3.4,z,w+1,d+1,realm==='aztec'?'stone':'roof');
  if(realm==='aztec'){detail('carved-stone',x,y+3.55,z,w+1.5,.35,d+1.5);detail('carved-stone',x,y+4.2,z,w*.72,1.05,d*.68);}
  else if(realm==='chinese')fascia(x,y+5.65,z,w+2.3,d+2.3,2.25);
  else detail('gable',x,y+3.4,z,w+1.25,realm==='nordic'?3.6:2.8,d+1.5);
  landmarks.push({name:'Outbuilding '+(k+1),position:[x,y,z]});
 }
 // Terrain-cut crypt: sloping entry, covered passage and two connected chambers.
 // The excavated path is the same surface used by collision and rendering.
 const dx=32;
 // Turf mound over the buried hall. Keep the entrance and stair approach clear.
 const mound=createMeshDocument('empty');mound.name='Undercroft grass roof';
 mound.materials[0]={...mound.materials[0],metallic:0,smooth:true,roughness:.95};
 for(let j=0;j<=22;j++)for(let i=0;i<=12;i++){
  const u=i/6-1,t=j/22,h=.16+2.35*(1-u*u)*Math.sin(Math.PI*t)*(.9+.1*Math.sin(i*1.3+j*.6));
  mound.vertices.push([dx+10*u,h,-24.5-39*t]);
  if(i&&j){const a=j*13+i;mound.faces.push({v:[a-14,a-13,a],m:0},{v:[a-14,a,a-1],m:0})}
 }
 addMesh('mound',validateMeshDocument(mound));add('mound','mound',idTransform([0,0,0]));
 for(let j=0;j<22;j++)for(let i=0;i<12;i++){
  const a=j*13+i,v=mound.vertices;
  const y=Math.max(...[a,a+1,a+13,a+14].map(k=>v[k][1]));
  solids.push({id:'turf-'+a,min:[v[a][0],-.1,v[a+13][2]],max:[v[a+1][0],y,v[a][2]],support:true,collide:true});
 }
 for(const side of [-1,1])for(let i=0;i<4;i++)detail('carved-stone',dx+side*4.25,-5.25+i*1.44,-24.4,2.6,1.42,1.3);
 for(let i=0;i<11;i++){const a=(i+.5)*Math.PI/11;detail('carved-stone',dx+Math.cos(a)*3.22,-3.68+Math.sin(a)*3.22,-24.15,.98,.77,1.28,rotZ(a-Math.PI/2))}

 for(let z=-27;z>=-57;z-=5){floor(dx,-6,z,11,5,'dungeon');wall(dx-5.5,-6,z,.65,5.9,5,'dungeon');wall(dx+5.5,-6,z,.65,5.9,5,'dungeon');floor(dx,-.1,z,12,5,'dungeon')}
 wall(dx-3.6,-6,-39,3.8,5.9,.6,'dungeon');wall(dx+3.6,-6,-39,3.8,5.9,.6,'dungeon');
 wall(dx,-6,-59,11,5.9,.7,'dungeon');
 for(const z of [-29,-36,-44,-51,-57])for(const side of [-1,1]){
  detail('column',dx+side*4.45,-3.12,z,.82,5.78,.82);
  detail('carved-stone',dx+side*4.45,-.83,z,1.14,.54,1.14);
  detail('carved-stone',dx+side*4.45,-5.68,z,1.17,.62,1.17);
  detail('carved-stone',dx+side*2.26,-.69,z,4.55,.58,.96);
 }
 for(const z of [-30,-42,-54]){lights.push([dx-3.8,-3.1,z,9]);detail('ember',dx-4.48,-2.75,z,.29,.5,.29);box('trim',dx-4.5,-3.3,z,.35,.7,.35,{support:false,collide:false})}
 landmarks.push({name:'The undercroft',position:[dx,-6,-52]});encounters.push({id:'crypt-guardian',position:[dx,-6,-52],kind:'guardian'});
 // Clustering with deliberate clearings and a navigable approach; shared mesh instances.
 let seed=53811+Object.keys(REALMS).indexOf(realm)*871;
 const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<190;i++){
  const x=(rng()-.5)*255,z=(rng()-.56)*245;
  if(Math.abs(x-(-67+7*Math.sin(z*.035)))<11||Math.hypot(x,z+42)<31||Math.abs(x)<8&&z>-35||Math.abs(x-32)<12&&z>-68&&z<0||Math.abs(x)>122)continue;
  if(landmarks.some(l=>Math.hypot(x-l.position[0],z-l.position[2])<10))continue;
  const y=terrainSupport(x,z),h=7+rng()*9,variant=rng()<.65?0:1,angle=rng()*Math.PI*2;
  const lod=2,t=idTransform([x,y-.14,z],[h,h,h],[0,Math.sin(angle/2),0,Math.cos(angle/2)]);
  const bark='tree-bark-'+serial,crown='tree-crown-'+serial++;
  add(bark,'bark-'+variant+'-'+lod,t);add(crown,'crown-'+variant+'-'+lod,t);
  forest.push({bark,crown,x,y,z,variant,lod});
  const radius=h*.043;solids.push({id:bark,min:[x-radius,y,z-radius],max:[x+radius,y+h*.58,z+radius],support:false,collide:true});
  if(rng()<.36){const sx=x+2,sz=z+1;add('fern-'+serial++,'understory',idTransform([sx,terrainSupport(sx,sz),sz],[1.15,1.15,1.15]));}
 }
 // Boulders are sculpted solid geometry, rooted in the terrain rather than repeated cones.
 for(let i=0;i<75;i++){const x=(rng()-.5)*240,z=(rng()-.56)*240;
  if(Math.hypot(x,z+42)<32||Math.abs(x)<8||Math.abs(x-32)<13&&z>-70&&z<0||Math.abs(x-(-67+7*Math.sin(z*.035)))<10||landmarks.some(l=>Math.hypot(x-l.position[0],z-l.position[2])<9))continue;
  const r=.45+rng()*1.8;add('rock-'+serial++,'boulder',idTransform([x,terrainSupport(x,z)-r*.22,z],[r,r*.65,r*.82]));
 }
 const graph=createNativeSceneGraph({format:'moonskai.native-scene.v1',name:cfg.title,camera:{eye:[0,4,15],target:[0,4,-30]},meshes,nodes});
 return {graph,solids,landmarks,lights,encounters,cfg,forest,photographic};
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

// Cap the detailed near representation; photo LODs preserve original source masks and world bounds.
export function updateForestLOD(world,eye,quality=2){
 const sorted=world.forest.map(t=>({t,d:Math.hypot(t.x-eye[0],t.y+5-eye[1],t.z-eye[2])})).sort((a,b)=>a.d-b.d);
 const edits=[];for(const [i,{t,d}] of sorted.entries()){
  const lod=quality>0&&i<5&&d<38?0:i<19&&d<76?1:2;
  if(lod===t.lod)continue;
  edits.push({type:'updateNode',id:t.bark,patch:{meshId:'bark-'+t.variant+'-'+lod}},{type:'updateNode',id:t.crown,patch:{meshId:'crown-'+t.variant+'-'+lod}});t.lod=lod;
 }
 if(edits.length)world.graph.apply(edits);
 return edits.length;
}
