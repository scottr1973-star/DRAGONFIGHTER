/** Moonskai timed movement effects. No renderer or wall-clock dependency. */
const BASE=Object.freeze({
  walkSpeed:5.7,runSpeed:9.6,jumpSpeed:8.3,gravity:22,runJumpScale:1.12
});
const DEFAULT=Object.freeze({
  superJump:Object.freeze({duration:14,jump:1.65}),
  prismDash:Object.freeze({duration:5,speed:1.55}),
  featherfall:Object.freeze({duration:12,fallGravity:.28})
});
function positive(value,name,min=0,max=1000) {
  if(!Number.isFinite(value)||value<=min||value>max) throw new RangeError(name);
  return value;
}
export function createMovementPowers({base={},definitions=DEFAULT}={}) {
  const config={...BASE,...base};
  for(const key of Object.keys(BASE)) positive(config[key],key);
  const defs=new Map();
  for(const [id,value] of Object.entries(definitions)) {
    const d={duration:positive(value.duration,'duration',0,3600),
      jump:positive(value.jump??1,'jump',0,4),speed:positive(value.speed??1,'speed',0,4),
      fallGravity:positive(value.fallGravity??1,'fallGravity',0,1)};
    defs.set(id,d);
  }
  const active=new Map();
  function activate(id,duration=defs.get(id)?.duration) {
    if(!defs.has(id)) throw new RangeError('unknown movement power: '+id);
    active.set(id,Math.max(active.get(id)||0,positive(duration,'duration',0,3600)));
  }
  function tick(dt,{paused=false}={}) {
    if(!Number.isFinite(dt)||dt<0) throw new RangeError('nonnegative simulated dt required');
    if(!paused) for(const [id,t] of active) {
      if(t<=dt+1e-9) active.delete(id);
      else active.set(id,t-dt);
    }
  }
  function resolve({running=false}={}) {
    let jump=1,speed=1,fallGravity=1;
    for(const id of active.keys()) {
      const d=defs.get(id);
      jump=Math.max(jump,d.jump);speed=Math.max(speed,d.speed);fallGravity=Math.min(fallGravity,d.fallGravity);
    }
    return {
      speed:(running?config.runSpeed:config.walkSpeed)*speed,
      jumpSpeed:config.jumpSpeed*(running?config.runJumpScale:1)*jump,
      gravity:config.gravity,
      fallGravity:config.gravity*fallGravity,
      powers:[...active].map(([id,remaining])=>({id,remaining}))
    };
  }
  return {activate,tick,resolve,remove:id=>active.delete(id),clear:()=>active.clear()};
}
/** Analytic flat-ground trajectory for tuning / editor previews; no collision. */
export function sampleJumpArc({speed,jumpSpeed,gravity,fallGravity=gravity}, samples=32) {
  positive(speed,'speed');positive(jumpSpeed,'jumpSpeed');positive(gravity,'gravity');positive(fallGravity,'fallGravity');
  if(!Number.isInteger(samples)||samples<2||samples>512) throw new RangeError('samples');
  const apexTime=jumpSpeed/gravity, apex=jumpSpeed*apexTime/2;
  const duration=apexTime+Math.sqrt(2*apex/fallGravity);
  const points=Array.from({length:samples+1},(_,i)=>{
    const t=duration*i/samples;
    const y=t<=apexTime?jumpSpeed*t-gravity*t*t/2:apex-fallGravity*(t-apexTime)**2/2;
    return [speed*t,Math.max(0,y),0];
  });
  return {points,duration,apex,range:speed*duration};
}
