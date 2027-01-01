import assert from 'node:assert/strict';
import {createPhotoForestTree,createPhotoUnderstory,buildFoliageAtlas} from './engine/engines/native_scene_renderer/photo_forest.mjs';
import {buildMeshBuffers} from './engine/engines/mesh_authoring/index.mjs';
import {createWorld,REALMS,updateForestLOD,walkStep,supportAt} from './world.mjs';
for(const species of ['oak','birch','tropical','cherry','pine','snow']){
 const tiers=[0,1,2].map(lod=>createPhotoForestTree({species,lod}));
 assert.ok(tiers[0].crown.faces.length>tiers[1].crown.faces.length&&tiers[1].crown.faces.length>tiers[2].crown.faces.length);
 for(const {crown,bark} of tiers){
  assert.equal(crown.surface.uvMode,'continuous');
  assert.ok(crown.faces.length<250);
  assert.ok(bark.faces.length<100);
  assert.ok(crown.surface.uvs.some(u=>u.some(p=>p[0]>.5)),'missing oblique canopy layer');
  for(const b of buildMeshBuffers(crown)){assert.ok(b.uv.every(x=>x>=0&&x<=1));assert.ok(b.positions.every(Number.isFinite))}
 }
}
const pixel=new Uint8Array(16*16*4);
for(let y=0;y<16;y++)for(let x=0;x<16;x++){const k=(y*16+x)*4;pixel.set([50,100,70,x>=3&&x<13&&y>=3&&y<13?255:0],k);}
const output=buildFoliageAtlas({width:16,height:16,pixels:pixel});
assert.equal(output.width,32);assert.equal(output.height,16);
for(let y=0;y<16;y++)assert.deepEqual(output.pixels.slice(y*32*4,y*32*4+16*4),pixel.slice(y*16*4,(y+1)*16*4));
assert.equal(output.pixels[16*4+3],0,'top-view crop has an opaque rectangle corner');
assert.throws(()=>buildFoliageAtlas({width:16,height:16,pixels:new Uint8Array(16*16*4)}),/silhouette/);
assert.ok(createPhotoUnderstory().surface.uvs.length>0);
for(const realm of Object.keys(REALMS)){
 const a=createWorld(realm),b=createWorld(realm,{photographic:true});
 assert.deepEqual(a.solids,b.solids);assert.deepEqual(a.landmarks,b.landmarks);assert.deepEqual(a.forest,b.forest);
 assert.equal(b.photographic,true);assert.deepEqual(a.graph.document().nodes,b.graph.document().nodes);
 updateForestLOD(b,[0,5,8],2);assert.ok(b.forest.some(f=>f.lod===0));assert.ok(b.forest.filter(f=>f.lod===0).length<=5);
 const t=b.forest[0];assert.equal(b.graph.mesh(b.graph.node(t.crown).meshId).mesh.surface.uvMode,'continuous');
 assert.equal(supportAt(a,0,-42),supportAt(b,0,-42));
 assert.deepEqual(walkStep(a,[0,0,-14],0,-.1,.02),walkStep(b,[0,0,-14],0,-.1,.02));
 console.log('PASS',realm,'original landmarks, collision, world layout and photographic foliage LOD');
}
console.log('PASS photographic alpha-preserving atlas, original pixels, continuous UV and oblique canopy geometry');
