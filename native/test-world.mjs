import assert from 'node:assert/strict';
import {createWorld,REALMS,supportAt,walkStep,blocked,landingAt,terrainSupport,updateForestLOD} from './world.mjs';
import {createForestTree} from './engine/engines/native_scene_renderer/forest.mjs';
import {buildMeshBuffers} from './engine/engines/mesh_authoring/index.mjs';
import {createCinematicRenderer} from './engine/engines/native_scene_renderer/cinematic.mjs';
import {importRuntimeGlb} from './engine/engines/native_scene/vehicle.mjs';
import {readFile} from 'node:fs/promises';
for(const species of ['oak','birch','tropical','cherry','pine','snow']){
 const tiers=[0,1,2].map(lod=>createForestTree({species,lod}));
 for(const t of tiers){assert.ok(t.bark.faces.length>300);assert.ok(t.crown.faces.length>300);assert.ok(buildMeshBuffers(t.crown).every(b=>b.positions.every(Number.isFinite)));}
 assert.ok(tiers[0].crown.faces.length>tiers[1].crown.faces.length&&tiers[1].crown.faces.length>tiers[2].crown.faces.length);
}
assert.throws(()=>createCinematicRenderer(null,{projectedTextures:{leaves:{mode:'world',alphaCutoff:.4,width:1,height:1,pixels:new Uint8Array(4)}}}),/alphaCutoff/);
let count=0;
function walk(w,p,dx,dz,n){for(let i=0;i<n;i++)p=walkStep(w,p,dx,dz,.02);return p}
for(const key of Object.keys(REALMS)){
 const w=createWorld(key);
 const y=supportAt(w,0,-42);
 assert.ok(terrainSupport(-68,-180)>25,'river closes beneath ridge');
 assert.ok(w.graph.node('mound').visible);
 const hall=key==='aztec'?walk(w,walk(w,[-4,0,-28],.1,0,40),0,-.1,100):walk(w,[0,0,-14],0,-.1,240);
 assert.ok(hall[2]<-37&&Math.abs(hall[1]-.1)<.01,'ground floor approach '+key);
 assert.ok(w.graph.document().nodes.filter(n=>n.meshId==='ember').length>=7);

 assert.ok(y>5&&y<20);
 assert.equal(landingAt(w,0,-42,y+3,y-.1),y);
 assert.ok(supportAt(w,0,-42,1)<1);
 assert.ok(!blocked(w,0,supportAt(w,0,-42,1),-42));
 const p=walk(w,[32,terrainSupport(32,-10),-10],0,-.1,420);
 assert.ok(p[2]<-51&&Math.abs(p[1]+6)<.05,'crypt accessible '+key);
 assert.ok(w.graph.stats().nodes>350);
 assert.ok(w.forest.length>90);
 assert.ok(w.graph.document().nodes.every(n=>!['foliage','foliage2'].includes(n.meshId)));
 updateForestLOD(w,[0,5,8],2);assert.ok(w.forest.filter(t=>t.lod===0).length<=5);assert.ok(w.forest.some(t=>t.lod<2));
 assert.ok(w.graph.document().nodes.some(n=>n.meshId==='vessel'));

 assert.ok(w.encounters.some(e=>e.kind==='guardian'));
 const bytes=await readFile(new URL('../assets/models/'+REALMS[key].dragon+'.glb',import.meta.url));
 const model=await importRuntimeGlb(bytes,{decodeImage:async()=>({width:1,height:1,close(){}})});
 assert.ok(model.primitives.length>0);model.dispose();
 count++;
 console.log(key,w.graph.stats().nodes,'nodes; roof',y,'crypt',p);
}
const w=createWorld('european'),inside=walk(w,[0,0,-29],0,-.1,100);
assert.ok(inside[2]<-38&&inside[1]<1);
const top=walk(w,[9.4,.1,-34.9],0,-.1,143);
assert.ok(top[1]>5.9&&top[1]<6.3);
console.log('PASS',count,'realm graphs, sky-independent terrain, botanical meshes and LOD, GLB parse, castle door/stairs, dungeon traversal and roof landing');
import {flightCamera,poseFlight} from './flight.mjs';
const rider={pos:[0,22,24],yaw:0,reveal:true,airborne:true,mounted:true,pitch:0,bank:0};
const opening=flightCamera(rider,0,0),chase=flightCamera(rider,0,6);
assert.deepEqual(opening.eye,[10,37,53]);assert.deepEqual(chase.eye,[6,36,47]);
poseFlight(rider,.1,1,1);assert.ok(rider.bank>0&&rider.pitch>0);
rider.airborne=false;poseFlight(rider,2,0,0);assert.ok(Math.abs(rider.bank)<.001);
assert.deepEqual(rider.pos,[0,22,24]);
console.log('PASS camera reveal, bank, pitch, landing recovery');
