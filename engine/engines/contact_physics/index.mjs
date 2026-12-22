// Moonskai contact physics. Planar continuous circle contacts; renderer independent.
// Distances in project units, velocities in units/second, time in seconds.
const EPS=1e-8, MAX=256, norm=(x,y)=>{const l=Math.hypot(x,y);return l>EPS?[x/l,y/l]:[1,0]};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),copy=x=>JSON.parse(JSON.stringify(x));
const num=(x,a,b,name)=>{if(!Number.isFinite(x)||x<a||x>b)throw Error('Invalid '+name);return x};
const id=x=>{if(typeof x!=='string'||!x||x.length>80)throw Error('Invalid contact id');return x};
const vec=x=>{if(!Array.isArray(x)||x.length!==2)throw Error('Expected planar vector');return x.map(v=>num(v,-1000000000,1000000000,'vector'))};
/** Specular bounce against a stationary surface; normal faces the approaching body. */
export function reflectContactVelocity(velocity,normal,restitution=1){
 const [vx,vy]=vec(velocity),[x,y]=vec(normal);num(restitution,0,1,'restitution');if(Math.hypot(x,y)<EPS)throw Error('Zero normal');
 const [nx,ny]=norm(x,y),vn=vx*nx+vy*ny;
 return vn<0?[vx-(1+restitution)*vn*nx,vy-(1+restitution)*vn*ny]:[vx,vy];
}
/** Deliberately nonphysical arcade steering; bounded boost and angle. */
export function directedContactRebound({offset,velocity,normal=[0,-1],maxAngle=.8,boost=1,speedLimit=1000}){
 num(offset,-1,1,'offset');num(maxAngle,0,1.5,'angle');num(boost,0,2,'boost');num(speedLimit,0,100000,'speed cap');
 const [vx,vy]=vec(velocity),[x,y]=vec(normal);if(Math.hypot(x,y)<EPS)throw Error('Zero normal');
 const [nx,ny]=norm(x,y),s=Math.min(speedLimit,Math.hypot(vx,vy)*boost),a=offset*maxAngle;
 return [s*(nx*Math.cos(a)-ny*Math.sin(a)),s*(ny*Math.cos(a)+nx*Math.sin(a))];
}
function circleTOI(px,py,vx,vy,r,t){
 const a=vx*vx+vy*vy,b=px*vx+py*vy,c=px*px+py*py-r*r;
 if(c<=EPS){if(b<-EPS)return 0;return null}
 if(a<EPS||b>=0)return null;const d=b*b-a*c;if(d<0)return null;
 const hit=c/(-b+Math.sqrt(Math.max(0,d)));return hit>=-EPS&&hit<=t+EPS?clamp(hit,0,t):null;
}
/** A moving circle against an axis-aligned stationary rectangle. Rounded corners, not an expanded square. */
export function sweepContactCircleBox(p,v,r,box,t){
 const [x,y]=vec(p),[vx,vy]=vec(v);num(r,EPS,10000,'radius');num(t,0,10,'time');
 const {minX:a,maxX:b,minY:c,maxY:d}=box;
 if(![a,b,c,d].every(Number.isFinite)||a>=b||c>=d)throw Error('Invalid box');
 let best=null;
 const offer=(time,nx,ny)=>{if(time>=-EPS&&time<=t+EPS&&vx*nx+vy*ny<-EPS&&(!best||time<best.time-EPS))best={time:clamp(time,0,t),normal:[nx,ny]}};
 if(vx>EPS){const s=(a-r-x)/vx,z=y+s*vy;if(z>=c-EPS&&z<=d+EPS)offer(s,-1,0)}
 if(vx<-EPS){const s=(b+r-x)/vx,z=y+s*vy;if(z>=c-EPS&&z<=d+EPS)offer(s,1,0)}
 if(vy>EPS){const s=(c-r-y)/vy,z=x+s*vx;if(z>=a-EPS&&z<=b+EPS)offer(s,0,-1)}
 if(vy<-EPS){const s=(d+r-y)/vy,z=x+s*vx;if(z>=a-EPS&&z<=b+EPS)offer(s,0,1)}
 for(const [cx,cy,sx,sy] of [[a,c,-1,-1],[a,d,-1,1],[b,c,1,-1],[b,d,1,1]]){
  const h=circleTOI(x-cx,y-cy,vx,vy,r,t);if(h===null)continue;
  const dx=x+h*vx-cx,dy=y+h*vy-cy;if(dx*sx<-EPS||dy*sy<-EPS)continue;offer(h,...norm(dx,dy));
 }
 return best;
}
export function validateContactScene(input){
 if(input?.format!=='moonskai.contacts.v1')throw Error('Expected moonskai.contacts.v1');
 const width=num(input.width,1,10000,'width'),height=num(input.height,1,10000,'height');
 const settings={gravity:vec(input.settings?.gravity??[0,0]).map(v=>num(v,-100000,100000,'gravity')),drag:num(input.settings?.drag??0,0,100,'drag'),restitution:num(input.settings?.restitution??.9,0,1,'restitution'),stopSpeed:num(input.settings?.stopSpeed??0,0,100,'stop speed')};
 if(!Array.isArray(input.bodies)||!Array.isArray(input.boxes)||!Array.isArray(input.sensors)||input.bodies.length+input.boxes.length+input.sensors.length>MAX)throw Error('Contact object budget exceeded');
 const bodies=input.bodies.map(b=>({id:id(b.id),position:vec(b.position),velocity:vec(b.velocity??[0,0]),radius:num(b.radius,.01,Math.min(width,height)/2-EPS,'radius'),mass:num(b.mass??1,.001,100000,'mass'),restitution:num(b.restitution??1,0,1,'body restitution'),drag:num(b.drag??0,0,100,'body drag')}));
 const boxes=input.boxes.map(b=>{const box={id:id(b.id),minX:num(b.minX,0,width,'box left'),maxX:num(b.maxX,0,width,'box right'),minY:num(b.minY,0,height,'box top'),maxY:num(b.maxY,0,height,'box bottom'),restitution:num(b.restitution??1,0,1,'box restitution'),arcade:b.arcade===true};if(box.minX>=box.maxX||box.minY>=box.maxY)throw Error('Invalid box dimensions');return box});
 const sensors=input.sensors.map(s=>({id:id(s.id),position:vec(s.position),radius:num(s.radius,.01,Math.max(width,height),'sensor radius')}));
 if(new Set([...bodies,...boxes,...sensors].map(x=>x.id)).size!==bodies.length+boxes.length+sensors.length)throw Error('Duplicate contact id');
 for(const b of bodies)if(Math.hypot(...b.velocity)>100000||b.position[0]<b.radius-EPS||b.position[0]>width-b.radius+EPS||b.position[1]<b.radius-EPS||b.position[1]>height-b.radius+EPS)throw Error('Body position or speed is outside bounds: '+b.id);
 for(const s of sensors)if(s.position[0]<0||s.position[0]>width||s.position[1]<0||s.position[1]>height)throw Error('Sensor outside bounds');
 for(let i=0;i<bodies.length;i++){const b=bodies[i];for(const c of bodies.slice(i+1))if(Math.hypot(b.position[0]-c.position[0],b.position[1]-c.position[1])<b.radius+c.radius-EPS)throw Error('Overlapping starting circles');for(const box of boxes)if(Math.hypot(b.position[0]-clamp(b.position[0],box.minX,box.maxX),b.position[1]-clamp(b.position[1],box.minY,box.maxY))<b.radius-EPS)throw Error('Body starts inside obstacle: '+b.id)}
 return {format:'moonskai.contacts.v1',width,height,settings,bodies,boxes,sensors};
}
/** Fixed 120 Hz simulation. Continuous TOI per tick avoids fast collision tunneling.
 * Events are plain data. At the bounded contact limit remaining time is dropped, never advanced through solid geometry. */
export function createContactWorld2D(input){
 const scene=validateContactScene(input),{settings,width,height,bodies,boxes,sensors}=scene;
 const dt=1/120, MAX_CONTACTS=64;let accumulator=0,totalTicks=0,saturatedTicks=0,droppedTime=0,contactCount=0;
 const active=new Map(bodies.map(b=>[b.id,true])),inside=new Set();
 const key=(a,b)=>JSON.stringify([a.id,b.id]);
 function stepMany(amount,events){
  if(amount<=0)return;
  for(const b of bodies){if(!active.get(b.id))continue;
   for(const s of sensors){const k=key(b,s),px=b.position[0]-s.position[0],py=b.position[1]-s.position[1],r=s.radius+b.radius;const start=Math.hypot(px,py)<=r+EPS;
    if(!inside.has(k)&&(start||circleTOI(px,py,...b.velocity,r,amount)!==null))events.push({type:'sensorEnter',body:b.id,sensor:s.id,tick:totalTicks});
    const end=Math.hypot(px+amount*b.velocity[0],py+amount*b.velocity[1])<=r+EPS;if(end)inside.add(k);else inside.delete(k);
   }
   b.position[0]+=amount*b.velocity[0];b.position[1]+=amount*b.velocity[1];
   // Avoid numerical drift beyond containment walls.
   b.position[0]=clamp(b.position[0],b.radius,width-b.radius);b.position[1]=clamp(b.position[1],b.radius,height-b.radius);
  }
 }
 function tick(events){
  totalTicks++;
  for(const b of bodies){if(!active.get(b.id))continue;const decay=Math.exp(-(settings.drag+b.drag)*dt);b.velocity=b.velocity.map((v,i)=>(v+settings.gravity[i]*dt)*decay);const speed=Math.hypot(...b.velocity);if(speed>100000)b.velocity=b.velocity.map(v=>v/speed*100000);}
  let left=dt;
  for(let count=0;left>EPS;count++){
   if(count>=MAX_CONTACTS){saturatedTicks++;droppedTime+=left;break}
   let best=null;const offer=(time,record)=>{if(time!==null&&time>=-EPS&&time<=left+EPS&&(!best||time<best.time-EPS))best={...record,time:clamp(time,0,left)}};
   for(let i=0;i<bodies.length;i++){
    const a=bodies[i];if(!active.get(a.id))continue;const [x,y]=a.position,[vx,vy]=a.velocity,r=a.radius;
    if(vx<-EPS)offer((r-x)/vx,{a,normal:[1,0],target:'left'});
    if(vx>EPS)offer((width-r-x)/vx,{a,normal:[-1,0],target:'right'});
    if(vy<-EPS)offer((r-y)/vy,{a,normal:[0,1],target:'top'});
    if(vy>EPS)offer((height-r-y)/vy,{a,normal:[0,-1],target:'bottom'});
    for(const box of boxes){const h=sweepContactCircleBox(a.position,a.velocity,r,box,left);if(h)offer(h.time,{a,box,normal:h.normal,target:box.id});}
    for(let j=i+1;j<bodies.length;j++){const b=bodies[j];if(!active.get(b.id))continue;const h=circleTOI(b.position[0]-x,b.position[1]-y,b.velocity[0]-vx,b.velocity[1]-vy,r+b.radius,left);offer(h,{a,b,target:b.id});}
   }
   if(!best){stepMany(left,events);break}
   stepMany(best.time,events);left-=best.time;
   const {a,b,box,target}=best;let impulse=0,normal=best.normal;
   if(b){
    normal=norm(b.position[0]-a.position[0],b.position[1]-a.position[1]);const [nx,ny]=normal;
    const vn=(b.velocity[0]-a.velocity[0])*nx+(b.velocity[1]-a.velocity[1])*ny;
    if(vn<-EPS){const e=Math.min(settings.restitution,a.restitution,b.restitution);impulse=-(1+e)*vn/(1/a.mass+1/b.mass);
     a.velocity[0]-=impulse*nx/a.mass;a.velocity[1]-=impulse*ny/a.mass;b.velocity[0]+=impulse*nx/b.mass;b.velocity[1]+=impulse*ny/b.mass;}
   }else{
    const old=[...a.velocity];const e=Math.min(settings.restitution,a.restitution,box?.restitution??1);
    if(box?.arcade&&normal[1]<-.999){a.velocity=directedContactRebound({offset:clamp((a.position[0]-(box.minX+box.maxX)/2)/((box.maxX-box.minX)/2),-1,1),velocity:old,normal,maxAngle:.8,boost:1.03,speedLimit:1000});}
    else a.velocity=reflectContactVelocity(old,normal,e);
    impulse=a.mass*Math.hypot(a.velocity[0]-old[0],a.velocity[1]-old[1]);
   }
   if(impulse>EPS){contactCount++;events.push({type:'contact',body:a.id,target,normal:[...normal],impulse,tick:totalTicks});}
  }
  if(settings.stopSpeed&&Math.hypot(...settings.gravity)===0)for(const b of bodies)if(Math.hypot(...b.velocity)<settings.stopSpeed)b.velocity=[0,0];
 }
 const api={
  advance(seconds){num(seconds,0,1,'elapsed time');const events=[];accumulator+=seconds;let n=0;while(accumulator+EPS>=dt&&n<120){accumulator=Math.max(0,accumulator-dt);tick(events);n++;}return events},
  snapshot(){return copy({...scene,bodies:bodies.filter(b=>active.get(b.id))})},
  metrics(){return {ticks:totalTicks,contacts:contactCount,saturatedTicks,droppedTime,remainder:accumulator,kineticEnergy:bodies.filter(b=>active.get(b.id)).reduce((s,b)=>s+.5*b.mass*(b.velocity[0]**2+b.velocity[1]**2),0)}},
  launch(body,velocity){const b=bodies.find(x=>x.id===body&&active.get(x.id));if(!b)throw Error('Unknown active body: '+body);const v=vec(velocity);if(Math.hypot(...v)>100000)throw Error('Launch speed exceeds budget');b.velocity=v;return api},
  remove(body){if(!active.has(body))throw Error('Unknown body');active.set(body,false);return api}
 };
 return api;
}
export function createContactPreset(name='pool'){
 const scene={format:'moonskai.contacts.v1',width:12,height:7,settings:{gravity:[0,0],drag:.2,restitution:.92,stopSpeed:.015},bodies:[],boxes:[],sensors:[]};
 const ball=(id,x,y,r=.28,mass=1,velocity=[0,0])=>({id,position:[x,y],radius:r,mass,velocity});
 const box=(id,minX,minY,maxX,maxY,arcade=false)=>({id,minX,minY,maxX,maxY,arcade});
 if(name==='pool'){
  scene.bodies.push(ball('cue',2.1,3.5));for(let i=0;i<4;i++)for(let j=0;j<=i;j++)scene.bodies.push(ball('ball-'+i+'-'+j,7.2+i*.52,3.5+(j-i/2)*.60));
  for(const x of [.28,6,11.72])for(const y of [.28,6.72])scene.sensors.push({id:'pocket-'+x+'-'+y,position:[x,y],radius:.2});
 }else if(name==='ricochet'){
  scene.settings.drag=0;scene.settings.restitution=1;scene.bodies.push(ball('orb',6,5.65,.17,1,[3,-5]));
  for(let i=0;i<6;i++)scene.boxes.push(box('block-'+i,1.1+i*1.65,1.2,2.5+i*1.65,1.65));
  scene.boxes.push(box('paddle',4.4,6.25,7.6,6.55,true));
 }else if(name==='gravity'){
  scene.settings.gravity=[0,8];scene.settings.restitution=.7;scene.bodies.push(ball('light',3,1,.3,1,[2,0]),ball('heavy',9,1,.5,4,[-2,0]));scene.boxes.push(box('platform',4,4,8,4.3));
 }else if(name!=='blank')throw Error('Unknown contact preset');
 return validateContactScene(scene);
}
