import assert from 'node:assert/strict';
import * as T from 'three';
import {createDreamGarden,createMirrorLaboratory,createSurfaceBody,createSurfaceField,updateSurfaceCamera,createMovementPowers} from '../index.mjs';

const scene=new T.Scene();
{
 const lab=createMirrorLaboratory(T,scene);
 assert.equal(lab.update().receivers.receiver.lit,false);
 assert.equal(lab.rotateMirror().receivers.receiver.lit,false);
 assert.equal(lab.rotateMirror().receivers.receiver.lit,true);
 assert.equal(lab.rotateMirror().receivers.receiver.lit,false);
 lab.dispose();assert.equal(scene.children.length,0);
 console.log('PASS Three.js mirror transform and receiver integration');
}
{
 const garden=createDreamGarden(T,{seed:9,flowerCount:4,butterflyCount:3});
 scene.add(garden.root);
 assert.equal(garden.root.children.length,5);
 const before=Array.from(garden.root.children[3].instanceMatrix.array);
 garden.update(.8,true);
 assert.notDeepEqual(Array.from(garden.root.children[3].instanceMatrix.array),before);
 assert.ok(garden.root.children.every(m=>m.instanceMatrix.array.every(Number.isFinite)));
 garden.dispose();assert.equal(scene.children.length,0);
 console.log('PASS Three.js instanced flora and butterfly matrices');
}
function box(field,size,xyz,climb=false){
 const m=new T.Mesh(new T.BoxGeometry(...size),new T.MeshBasicMaterial());m.position.set(...xyz);field.add(m,{climb});return m;
}
{
 const field=createSurfaceField(T);box(field,[30,1,30],[0,-.5,0]);box(field,[.5,6,8],[2,3,0],true);
 const p=new T.Vector3(),body=createSurfaceBody(T,field,p);
 for(let i=0;i<120;i++)body.tick(1/60,new T.Vector3(1,0,0),3,false);
 assert.ok(p.x>1.1&&p.x<1.5);
 console.log('PASS GL-D03 compatible wall stop');
}
{
 const field=createSurfaceField(T);box(field,[50,1,50],[0,-.5,0]);
 const p=new T.Vector3(),body=createSurfaceBody(T,field,p),powers=createMovementPowers();
 const zero=new T.Vector3();
 body.tick(1/60,zero,0,false,true);let base=0;
 for(let i=0;i<120;i++){body.tick(1/60,zero,0,false);base=Math.max(base,p.y);}
 assert.ok(body.grounded);
 powers.activate('superJump');
 const profile=powers.resolve();body.tick(1/60,zero,0,false,true,profile);let high=0;
 for(let i=0;i<160;i++){body.tick(1/60,zero,0,false,false,profile);high=Math.max(high,p.y);}
 assert.ok(high>base*2);assert.ok(body.grounded);
 const camera=new T.PerspectiveCamera();updateSurfaceCamera(T,camera,field,{position:p,up:body.up,visualFrame:body.frame,yaw:0,pitch:0});
 assert.ok(camera.position.y>1);
 console.log('PASS traversal profile super-jump and first-person camera');
}
{
 const {createReflectorStation}=await import('../index.mjs');
 const station=createReflectorStation(T,scene,{start:new T.Vector3(0,2,0),receiver:new T.Vector3(0,2,-5),initialSteps:2});
 assert.equal(station.evaluate(),false);assert.equal(station.rotate(),false);assert.equal(station.rotate(),true);assert.equal(station.rotate(),false);
 station.dispose();assert.equal(scene.children.length,0);console.log('PASS adventure reflector station detents');
}
