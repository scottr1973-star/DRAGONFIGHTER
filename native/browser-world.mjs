import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_PATH).href);
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:800,height:450},deviceScaleFactor:1});
const errs=[];page.on('pageerror',e=>errs.push(String(e)));page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
try{
 const home=await page.request.get('http://127.0.0.1:8765/');
 const root=await home.text();assert.match(root,/href="\.\/openworld\.html" class="cta"/);
 await page.goto('http://127.0.0.1:8765/native/?qa=1');
 await page.waitForFunction(()=>window.__dragonError||window.__dragonQA?.snapshot()?.metrics,{},{timeout:120000});
 const inspect=async()=>{const s=await page.evaluate(()=>{window.__dragonQA.pause();return {s:window.__dragonQA.snapshot(),error:window.__dragonError}});assert.ok(!s.error,s.error);assert.ok(s.s?.metrics?.triangles>1000,JSON.stringify(s));assert.equal(s.s.webglError,0);return s.s};
 let s=await inspect();console.log('Initial native view:',s.realm,s.metrics.triangles,s.metrics.drawCalls);
 const roofs={european:10.1,aztec:14.5,chinese:13.2,nordic:10.7};
 for(const [key,roof] of Object.entries(roofs)){
  if(key!=='european'){await page.evaluate(async key=>{await window.__dragonQA.loadRealm(key)},key);await page.waitForFunction(()=>window.__dragonError||window.__dragonQA?.snapshot()?.metrics,{},{timeout:120000});await inspect()}
  await page.locator('#quality').selectOption('2');await page.evaluate(()=>window.__dragonQA.render());await inspect();
  await page.screenshot({path:'native-'+key+'-opening.jpg',type:'jpeg',quality:95});
  await page.evaluate(({roof})=>window.__dragonQA.place([0,roof+.3,-42]),{roof});
  await page.evaluate(()=>{window.__dragonQA.step(.05,['ShiftLeft']);window.__dragonQA.action('KeyE');window.__dragonQA.render()});
  s=await inspect();assert.equal(s.mounted,false);assert.ok(Math.abs(s.position[1]-roof)<.01);
  await page.evaluate(()=>window.__dragonQA.place([0,22,24]));
  await page.locator('#quality').selectOption('2');await page.evaluate(()=>window.__dragonQA.render());
  s=await inspect();assert.equal(s.metrics.shadowCascades,2);assert.ok(s.forest[0]<=5);assert.ok(s.camera.eye[1]>30);
  await page.screenshot({path:'native-'+key+'.jpg',type:'jpeg',quality:78});
  console.log('PASS',key,'roof landing, dismount, native cinematic rendering',s.metrics.triangles,s.metrics.drawCalls);
  await page.evaluate(()=>window.__dragonQA.place([0,.1,-36],false));await inspect();
  await page.screenshot({path:'native-'+key+'-hall.jpg',type:'jpeg',quality:90});
  await page.evaluate(()=>window.__dragonQA.place([-30,3,10],false));await inspect();
  await page.screenshot({path:'native-'+key+'-ground.jpg',type:'jpeg',quality:85});
  // Capture the exact same tree and camera angles used for the photograph comparison below.
  for(const [name,above,angle] of [['ground',false,.32],['rotate',false,1.4],['above',true,.32]]){
   await page.evaluate(([above,angle])=>window.__dragonQA.treeView(above,angle),[above,angle]);await inspect();
   await page.screenshot({path:'native-compare-old-'+key+'-'+name+'.jpg',type:'jpeg',quality:93});
  }
  await page.evaluate(()=>window.__dragonQA.clearView());
  await page.locator('#quality').selectOption('0');
 }
 await page.evaluate(()=>window.__dragonQA.place([32,-6,-52],false));await inspect();
 await page.screenshot({path:'native-dungeon.jpg',type:'jpeg',quality:78});
 // Same real scenes, same camera coordinates, with the original image assets instead of solid geometric leaves.
 await page.goto('http://127.0.0.1:8765/native/?qa=1&photo=1');
 await page.waitForFunction(()=>window.__dragonError||window.__dragonQA?.snapshot()?.metrics,{},{timeout:120000});
 await inspect();
 for(const key of Object.keys(roofs)){
  if(key!=='european'){await page.evaluate(async key=>{await window.__dragonQA.loadRealm(key)},key);await page.waitForFunction(()=>window.__dragonError||window.__dragonQA?.snapshot()?.metrics,{},{timeout:120000});await inspect();}
  await page.locator('#quality').selectOption('2');
  for(const [name,above,angle] of [['ground',false,.32],['rotate',false,1.4],['above',true,.32]]){
   await page.evaluate(([above,angle])=>window.__dragonQA.treeView(above,angle),[above,angle]);
   const s=await inspect();assert.equal(s.photographic,true);
   await page.screenshot({path:'native-compare-photo-'+key+'-'+name+'.jpg',type:'jpeg',quality:93});
  }
  await page.evaluate(()=>{window.__dragonQA.clearView();window.__dragonQA.place([0,22,24]);});
  await inspect();
  await page.screenshot({path:'native-compare-photo-'+key+'-world.jpg',type:'jpeg',quality:93});
  console.log('PASS',key,'photographic assets, ground, rotation, overhead and full scene');
  await page.locator('#quality').selectOption('0');
 }
 // Exercise Classic in a separate page so the native game keeps its independent module graph.
 const classic=await browser.newPage();
 await classic.route('**/openworld.html',async route=>{
  const response=await route.fetch();
  const map=(await response.text()).match(/<script type="importmap">[\s\S]*?<\/script>/);
  if(!map)throw Error('Missing Classic import map');
  await route.fulfill({contentType:'text/html',body:'<!doctype html>'+map[0]});
 });
 await classic.goto('http://127.0.0.1:8765/openworld.html');
 const counts=await classic.evaluate(async()=>{
  const THREE=await import('three');
  const {OpenWorldBuilder,REALM_WORLD_DEFS,getTerrainHeight}=await import('./src/openworld/OpenWorldBuilder.js');
  const material=new THREE.MeshStandardMaterial();
  const counts={};
  for(const def of Object.values(REALM_WORLD_DEFS)){
   const w=Object.assign(Object.create(OpenWorldBuilder.prototype),{realmGroup:new THREE.Group(),colliders:[],destructibles:[],matStone:material,matTimber:material,_archWinMat:material,_archDoorMat:material,_getArchMaterials:()=>new Proxy({},{get:()=>material})});
   w._buildDestructibleCastleWalls(def.id,def);
   const gates=w.destructibles.filter(d=>d.kind==='wall').map(d=>d.mesh);
   if(def.id==='european'){
    gates.push(w._buildReal3DBuilding('gatehouse',0,-266,0,1.25,8));
    gates.push(w._buildReal3DBuilding('gatehouse',185,233,0,1,6));
   }
   for(const g of gates)for(const dir of [-1,1])for(const offset of [-.9,0,.9]){
    const c=Math.cos(g.rotation.y),s=Math.sin(g.rotation.y);
    for(let i=-60;i<=60;i++){
     const x=g.position.x+offset*c+dir*i*.1*s,z=g.position.z-offset*s+dir*i*.1*c;
     const p=new THREE.Vector3(x,Math.max(2.65,getTerrainHeight(x,z)),z);
     w.resolveGroundCollision(p,.7,true,true);
     if(Math.hypot(p.x-x,p.z-z)>.001)throw Error('Blocked '+def.id+' at '+x+','+z);
    }
   }
   counts[def.id]=gates.length;
  }
  return counts;
 });
 await classic.close();
 assert.equal(Object.keys(counts).length,4);console.log('PASS Classic gates',counts);
 assert.deepEqual(errs,[]);
 console.log('PASS native browser draw, error-free 4 realms, roof dismount, dungeon');
}finally{await browser.close()}
