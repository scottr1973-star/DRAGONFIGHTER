import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_PATH).href);
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:800,height:450},deviceScaleFactor:1});
const errs=[];page.on('pageerror',e=>errs.push(String(e)));page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
try{
 const home=await page.request.get('http://127.0.0.1:8765/');
 const root=await home.text();assert.match(root,/href="\.\/native\/" class="cta"/);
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
  await page.locator('#quality').selectOption('0');
 }
 await page.evaluate(()=>window.__dragonQA.place([32,-6,-52],false));await inspect();
 await page.screenshot({path:'native-dungeon.jpg',type:'jpeg',quality:78});
 assert.deepEqual(errs,[]);
 console.log('PASS native browser draw, error-free 4 realms, roof dismount, dungeon');
}finally{await browser.close()}
