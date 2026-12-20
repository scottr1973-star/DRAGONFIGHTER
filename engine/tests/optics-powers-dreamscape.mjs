import assert from 'node:assert/strict';
import {createOpticalField,reflectOpticalDirection,createMovementPowers,sampleJumpArc,createDreamLayout,sampleDreamFlower,sampleDreamButterfly,updateWingRig,updateSpineRig,updateTentacleRig} from '../index.mjs';
let n=0;
function check(label,f){f();n++;console.log('PASS',label);}
function close(a,b,e=1e-6){assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`);}
function near(a,b){a.forEach((x,i)=>close(x,b[i]));}
const mir={id:'mirror',type:'mirror',center:[0,0,0],normal:[1,0,-1],radius:1};
const rec={id:'receiver',type:'receiver',center:[0,0,4],normal:[0,0,-1],radius:.6,threshold:.5};
const src={id:'source',origin:[-4,0,0],direction:[1,0,0]};
check('specular reflection unit normal and direction',()=>{
 near(reflectOpticalDirection([2,0,0],[1,0,-1]),[0,0,1]);
 near(reflectOpticalDirection([0,0,-1],[0,0,1]),[0,0,1]);
});
check('mirror orientation recomputes ray and receiver, not activation flag',()=>{
 const f=createOpticalField({maxRange:20});f.setEmitter(src);f.setSurface(mir);f.setSurface(rec);
 let s=f.solve();assert.equal(s.receivers.receiver.lit,true);assert.equal(s.segments.length,2);near(s.segments[1].to,[0,0,4]);
 f.setSurface({...mir,normal:[1,0,0]});s=f.solve();assert.equal(s.receivers.receiver.lit,false);assert.ok(s.segments[1].to[0]<0);
 f.setSurface(mir);assert.equal(f.solve().receivers.receiver.lit,true);
});
check('finite surface aperture miss',()=>{
 const f=createOpticalField();f.setEmitter({...src,origin:[-4,1.5,0]});f.setSurface(mir);assert.equal(f.solve().segments[0].hit,null);
});
check('nearest physical blocker occludes mirror',()=>{
 const f=createOpticalField();f.setEmitter(src);f.setSurface(mir);f.setSurface(rec);
 f.setSurface({id:'wall',type:'blocker',center:[-2,0,0],normal:[1,0,0],radius:.8});
 const s=f.solve();assert.equal(s.segments[0].hit,'wall');assert.equal(s.receivers.receiver.lit,false);
});
check('filter transmits spectral components, receiver enforces hue and intensity',()=>{
 const f=createOpticalField();f.setEmitter(src);f.setSurface({id:'filter',type:'filter',center:[-2,0,0],normal:[1,0,0],radius:1,transmission:[1,0,0],efficiency:.8});
 f.setSurface(mir);f.setSurface({...rec,target:[1,0,0],threshold:.7});
 let s=f.solve();near(s.receivers.receiver.spectrum,[.8,0,0]);assert.equal(s.receivers.receiver.lit,true);
 f.setSurface({...rec,target:[0,1,0]});assert.equal(f.solve().receivers.receiver.lit,false);
 f.setSurface({...rec,target:[1,0,0],threshold:.9});assert.equal(f.solve().receivers.receiver.lit,false);
});
check('two emitters mix spectra at receiver',()=>{
 const f=createOpticalField();
 f.setEmitter({id:'a',origin:[0,0,-4],direction:[0,0,1],color:[1,0,0]});
 f.setEmitter({id:'b',origin:[0,0,-2],direction:[0,0,1],color:[0,0,1]});
 f.setSurface({...rec,target:[1,0,1]});const r=f.solve().receivers.receiver;near(r.spectrum,[1,0,1]);assert.ok(r.lit);assert.equal(r.emitters.length,2);
});
check('multiple bounces and finite distance budget',()=>{
 const f=createOpticalField({maxRange:20,maxBounces:4});f.setEmitter(src);f.setSurface(mir);
 f.setSurface({id:'mirror2',type:'mirror',center:[0,0,3],normal:[-1,0,1],radius:1});
 f.setSurface({id:'finish',type:'receiver',center:[4,0,3],normal:[1,0,0],radius:1});
 const s=f.solve();assert.equal(s.receivers.finish.lit,true);assert.equal(s.segments.length,3);
});
check('trapped light terminates at bounce cap',()=>{
 const f=createOpticalField({maxBounces:3,maxRange:100});f.setEmitter({id:'a',origin:[0,0,0],direction:[1,0,0]});
 f.setSurface({id:'b',type:'mirror',center:[1,0,0],normal:[1,0,0],radius:1});
 f.setSurface({id:'c',type:'mirror',center:[-1,0,0],normal:[1,0,0],radius:1});
 assert.equal(f.solve().segments.length,4);
});
check('invalid direction and unbounded inputs rejected',()=>{
 assert.throws(()=>reflectOpticalDirection([0,0,0],[1,0,0]));
 assert.throws(()=>createOpticalField({maxBounces:100}));
 const f=createOpticalField();assert.throws(()=>f.setSurface({...mir,radius:-1}));
});
check('run increases speed, jump apex and horizontal range',()=>{
 const p=createMovementPowers(),a=sampleJumpArc(p.resolve()),b=sampleJumpArc(p.resolve({running:true}));
 assert.ok(b.range>a.range&&b.apex>a.apex);close(a.points.at(-1)[1],0);
});
check('temporary super jump, pause, expiration, refresh without stacking',()=>{
 const p=createMovementPowers(),base=p.resolve().jumpSpeed;
 p.activate('superJump',2);p.tick(1,{paused:true});close(p.resolve().powers[0].remaining,2);
 p.activate('superJump',4);close(p.resolve().jumpSpeed,base*1.65);
 p.tick(3);close(p.resolve().powers[0].remaining,1);
 p.activate('superJump',.1);close(p.resolve().powers[0].remaining,1);
 p.tick(1);close(p.resolve().jumpSpeed,base);assert.equal(p.resolve().powers.length,0);
});
check('featherfall slows descent without changing ascent',()=>{
 const p=createMovementPowers(),a=sampleJumpArc(p.resolve());
 p.activate('featherfall');const b=sampleJumpArc(p.resolve());close(a.apex,b.apex);assert.ok(b.duration>a.duration);
});
check('dash and super-jump combine distinct attributes; no repeat stack',()=>{
 const p=createMovementPowers();p.activate('prismDash');p.activate('superJump');const a=p.resolve();p.activate('prismDash');assert.equal(p.resolve().speed,a.speed);assert.equal(p.resolve().jumpSpeed,a.jumpSpeed);
 assert.throws(()=>p.activate('not-defined'));assert.throws(()=>p.tick(-1));
});
check('seeded fantasy layout deterministic and bounded',()=>{
 const a=createDreamLayout({seed:7,flowerCount:5,butterflyCount:7,radius:8}),b=createDreamLayout({seed:7,flowerCount:5,butterflyCount:7,radius:8});
 assert.deepEqual(a,b);assert.notDeepEqual(a,createDreamLayout({seed:8,flowerCount:5,butterflyCount:7,radius:8}));
 for(const v of [...a.flowers,...a.butterflies])assert.ok(Math.hypot(v.position[0],v.position[2])<=8);
 assert.throws(()=>createDreamLayout({flowerCount:241}));
});
check('fantasy motion is animated, bounded and reproducible',()=>{
 const a=createDreamLayout({seed:4});
 const f=sampleDreamFlower(a.flowers[0],1),g=sampleDreamFlower(a.flowers[0],2);
 assert.notDeepEqual(f,g);assert.ok(f.bloom>=.64&&f.bloom<=1);
 const b=sampleDreamButterfly(a.butterflies[0],1);assert.deepEqual(b,sampleDreamButterfly(a.butterflies[0],1));assert.ok(b.position.every(Number.isFinite));
});
check('procedural bilateral creature articulation and phase variation',()=>{
 const j=()=>({rotation:{x:0,y:0,z:0}}),left=[j(),j()],right=[j(),j()];
 updateWingRig({left,right},1);close(left[0].rotation.z,-right[0].rotation.z);assert.notEqual(left[0].rotation.z,left[1].rotation.z);
 const spine=[j(),j()];updateSpineRig(spine,1);assert.notEqual(spine[0].rotation.y,spine[1].rotation.y);
 const chain={segments:[j(),j()]};updateTentacleRig([chain],1);assert.notEqual(chain.segments[0].rotation.x,chain.segments[1].rotation.x);
});
console.log('GL-D04_CORE_CHECKS='+n+' PASS');
