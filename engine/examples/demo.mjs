import * as THREE from '../node_modules/three/build/three.module.js';
import {createRenderer,installStudioLighting,createGeometryEngine,createMaterialEngine,createBatchBuilder,obstacle,staticClear,stepMovement,createInputEngine,updateWalkingCamera,createActorEngine,createFrameLoop} from '../index.mjs';
const canvas=document.querySelector('#view'),status=document.querySelector('#status');
const renderer=createRenderer(THREE,{canvas});
const scene=new THREE.Scene();scene.background=new THREE.Color(0x273440);
const camera=new THREE.PerspectiveCamera(70,1,.05,100);
const lighting=installStudioLighting(THREE,scene,renderer);
const geometry=createGeometryEngine(THREE),materials=createMaterialEngine(THREE),palette=materials.palette();
const world=new THREE.Group();scene.add(world);
const batches=createBatchBuilder(THREE,world),obstacles=[];
const floorGeo=geometry.chamfer(24,.2,24,.02);batches.add(floorGeo,palette.dark,0,-.1,0);
for(const x of [-7,7])for(const z of [-7,0,7]){
  batches.add(geometry.chamfer(2.5,2.7,1.8,.06),palette.paint,x,1.35,z);
  batches.add(geometry.chamfer(.18,2.35,.08,.015),palette.edge,x+.8,1.35,z+.94);
  obstacles.push(obstacle(`cabinet-${x}-${z}`,x,z,2.5,2.0));
}
for(const x of [-11,11])batches.add(geometry.chamfer(.4,3,24,.04),palette.frame,x,1.5,0);
for(const z of [-11,11])batches.add(geometry.chamfer(24,3,.4,.04),palette.frame,0,1.5,z);
batches.commit();
const pos=new THREE.Vector3(0,0,-5);let yaw=0;
const actorMesh=new THREE.Mesh(geometry.chamfer(.9,.6,1.3,.09),palette.yellow);actorMesh.position.y=.3;scene.add(actorMesh);
const actors=createActorEngine({canMove:(a,b,r)=>staticClear(a,b,{half:10.7,obstacles,padding:r})&&Math.hypot(b.x-pos.x,b.z-pos.z)>r+.35});
actors.add({id:'demo-rover',mesh:actorMesh,route:[{x:-3,z:-8},{x:3,z:-8},{x:3,z:8},{x:-3,z:8}],radius:.8,speed:2});
const input=createInputEngine();
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
window.addEventListener('resize',resize);resize();
const loop=createFrameLoop({update(dt){yaw+=(Number(input.held('ArrowLeft'))-Number(input.held('ArrowRight')))*1.7*dt;const f=Number(input.held('KeyW'))-Number(input.held('KeyS')),s=Number(input.held('KeyD'))-Number(input.held('KeyA'));const norm=Math.max(1,Math.hypot(f,s));const delta={x:(Math.sin(yaw)*f-Math.cos(yaw)*s)*4*dt/norm,z:(Math.cos(yaw)*f+Math.sin(yaw)*s)*4*dt/norm};stepMovement(pos,delta,(a,b)=>staticClear(a,b,{half:10.7,obstacles,padding:.35})&&actors.clear(a,b,.35));actors.update(dt);updateWalkingCamera(THREE,camera,pos,yaw,0);},render(){renderer.render(scene,camera);},onSample(s){status.textContent=`${s.fps.toFixed(1)} FPS | ${s.p95Ms.toFixed(1)} ms p95`}});
let stopped=false;function stop(){if(stopped)return;stopped=true;loop.stop();input.dispose();window.removeEventListener('resize',resize);window.removeEventListener('pagehide',stop);batches.dispose();scene.remove(actorMesh,world);geometry.dispose();materials.dispose();lighting.dispose();renderer.dispose();status.textContent='Stopped — reload to restart.';}
document.querySelector('#stop').addEventListener('click',stop);window.addEventListener('pagehide',stop);loop.start();
