const fs=require('fs'),assert=require('node:assert/strict');
const source=fs.readFileSync('src/openworld/OpenWorldBuilder.js','utf8');
const methods=['_resolveArchitecture','_resolveLandmark','resolveGroundCollision'].map(key=>{let start=source.indexOf('  '+key+'(');return source.slice(start,source.indexOf('\n  }',start)+4)}).join('\n')
const w=Function('getTerrainHeight','return new class { '+methods+' }')(()=>0);
const mesh=(x,y,z,width,height,depth)=>({position:{x,y,z},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1},geometry:width?{type:'BoxGeometry',parameters:{width,height,depth}}:{type:'CylinderGeometry',parameters:{height,radiusBottom:4.5,radiusTop:4}}});
let group={position:{x:0,y:-.35,z:0},rotation:{y:0},scale:{x:1.25},children:[mesh(-7.5,9.75,0,0,19.5),mesh(7.5,9.75,0,0,19.5),mesh(0,11.5,0,11.5,7,6.5)]};
w.colliders=[{x:0,z:0,architecture:group}];w.destructibles=[];
function pass(x,angle=0,r=.7){
 let p={x:0,z:0,y:0},c=Math.cos(angle),s=Math.sin(angle);
 for(let i=140;i>=-140;i--){
  p.x=x*c+i*.1*s;p.z=-x*s+i*.1*c;
  w.resolveGroundCollision(p,r,true,true);
  if(Math.hypot(p.x-(x*c+i*.1*s),p.z-(-x*s+i*.1*c))>1e-6)return false
 }return true
}
assert(pass(0));assert(pass(0,0,3.2));assert(!pass(9.375));assert(!pass(-9.375));
w.colliders=[];group.rotation.y=.78;group.scale.x=1;group.children=[mesh(-5.125,4.75,0,6.25,9.5,3.4),mesh(5.125,4.75,0,6.25,9.5,3.4),mesh(0,7.25,0,4,4.5,3.4)];
w.destructibles=[{architecture:true,mesh:group,pos:group.position}];assert(pass(0,.78));assert(pass(1,.78));assert(!pass(3,.78));w.destructibles[0].destroyed=true;assert(pass(3,.78));
w.colliders=[{walls:[{left:2,right:8,near:0,far:0,low:0,high:5,points:[{x:2,y:0,z:0},{x:8,y:0,z:0},{x:2,y:5,z:0}]}]}];assert(pass(0));assert(!pass(4));
console.log('PASS gate center, dragon center, both towers, rotated doorway and solid jamb, destruction, model wall and open space')
// Execute the shipped wall generator with geometry-only stand-ins, without WebGL.
class V{constructor(x=0,y=0,z=0){this.set(x,y,z)}set(x,y,z){Object.assign(this,{x,y,z})}}
class G{constructor(geometry){this.geometry=geometry;this.position=new V();this.rotation=new V();this.scale=new V(1,1,1);this.children=[]}add(...a){this.children.push(...a)}}
class M{clone(){return new M()}lerp(){return this}}
const THREE={Group:G,Mesh:G,Vector3:V,Color:M,MeshStandardMaterial:M,PlaneGeometry:M,ConeGeometry:M,
BoxGeometry:class{constructor(width,height,depth){this.type='BoxGeometry';this.parameters={width,height,depth}}},
CylinderGeometry:class{constructor(radiusTop,radiusBottom,height){this.type='CylinderGeometry';this.parameters={radiusTop,radiusBottom,height}}}};
const start=source.indexOf('  _buildDestructibleCastleWalls(realmId, def) {');
const build=source.slice(start,source.indexOf('\n  }',start)+4);
const defs=source.slice(source.indexOf('export function getTerrainHeight'),source.indexOf('\n};',source.indexOf('export const REALM_WORLD_DEFS'))+3).replaceAll('export ','');
const [World,realms,ground]=Function('THREE','const WATER_LEVEL=2.5;'+defs+';return [class {'+methods+'\n'+build+'},REALM_WORLD_DEFS,getTerrainHeight]')(THREE);
for(const realm of Object.values(realms)){
 const world=Object.assign(new World(),{colliders:[],destructibles:[],realmGroup:new G(),_archWinMat:new M(),_archDoorMat:new M(),matStone:new M(),matTimber:new M()});
 world._buildDestructibleCastleWalls(realm.id,realm);
 const gates=world.destructibles.filter(d=>d.kind==='wall');assert(gates.length>=5);
 for(const gate of gates)for(const dir of [-1,1])for(const offset of [-.9,0,.9]){
  const c=Math.cos(gate.mesh.rotation.y),s=Math.sin(gate.mesh.rotation.y);
  for(let i=-60;i<=60;i++){
   const x=gate.pos.x+offset*c+dir*i*.1*s,z=gate.pos.z-offset*s+dir*i*.1*c;
   const p={x,y:Math.max(2.65,ground(x,z)),z};
   world.resolveGroundCollision(p,.7,true,true);
   assert(Math.hypot(x-p.x,z-p.z)<.001,JSON.stringify({realm:realm.id,x,z,p,offset,dir}));
  }
 }
 console.log('PASS',realm.id,gates.length,'wall entrances, both directions, 3 lanes');
}
