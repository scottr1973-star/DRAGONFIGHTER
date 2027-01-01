import assert from 'node:assert/strict';
import {createWorld,REALMS,supportAt,walkStep,blocked,landingAt,terrainSupport} from './world.mjs';
import {canopyPlacements,photoCard} from './engine/engines/native_scene_renderer/photo-grove.mjs';
import {buildMeshBuffers} from './engine/engines/mesh_authoring/index.mjs';
import {createCinematicRenderer} from './engine/engines/native_scene_renderer/cinematic.mjs';
import {importRuntimeGlb} from './engine/engines/native_scene/vehicle.mjs';
import {readFile} from 'node:fs/promises';
const cards=canopyPlacements({x:0,z:0});
assert.equal(cards.length,12);assert.equal(new Set(cards.map(c=>c.position.join(','))).size,12);
assert.ok(buildMeshBuffers(photoCard())[0].uv.every(n=>n>=0&&n<=1));
assert.throws(()=>createCinematicRenderer(null,{projectedTextures:{leaves:{mode:'world',alphaCutoff:.4,width:1,height:1,pixels:new Uint8Array(4)}}}),/alphaCutoff/);
let count=0;
function walk(w,p,dx,dz,n){for(let i=0;i<n;i++)p=walkStep(w,p,dx,dz,.02);return p}
for(const key of Object.keys(REALMS)){
 const w=createWorld(key);
 const y=supportAt(w,0,-42);
 assert.ok(y>5&&y<20);
 assert.equal(landingAt(w,0,-42,y+3,y-.1),y);
 assert.ok(supportAt(w,0,-42,1)<1);
 assert.ok(!blocked(w,0,supportAt(w,0,-42,1),-42));
 const p=walk(w,[32,terrainSupport(32,-10),-10],0,-.1,420);
 assert.ok(p[2]<-51&&Math.abs(p[1]+6)<.05,'crypt accessible '+key);
 assert.ok(w.graph.stats().nodes>1000);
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
console.log('PASS',count,'realm graphs, sky-independent terrain, canopy uniqueness, GLB parse, castle door/stairs, dungeon traversal and roof landing');
