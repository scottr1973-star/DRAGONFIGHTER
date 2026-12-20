// Moonskai Game Engine Suite 0.1 | collision
// Source-derived portable extraction; independent browser qualification pending.
export function pointSegmentDistanceXZ(p,a,b){const dx=b.x-a.x,dz=b.z-a.z,len=dx*dx+dz*dz;const t=len?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/len)):0;return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);}
export function segmentDistanceXZ(a1,a2,b1,b2){
  const u = {x:a2.x-a1.x, z:a2.z-a1.z};
  const v = {x:b2.x-b1.x, z:b2.z-b1.z};
  const w0= {x:a1.x-b1.x, z:a1.z-b1.z};
  const a = u.x*u.x + u.z*u.z;
  const b = u.x*v.x + u.z*v.z;
  const c = v.x*v.x + v.z*v.z;
  const d = u.x*w0.x + u.z*w0.z;
  const e = v.x*w0.x + v.z*w0.z;
  if(a<1e-16)return pointSegmentDistanceXZ(a1,b1,b2);
  if(c<1e-16)return pointSegmentDistanceXZ(b1,a1,a2);
  const DEN = a*c - b*b;
  let sc, sN, sD = DEN;
  let tc, tN, tD = DEN;
  const EPS=1e-8;
  if(DEN < EPS){ sN = 0; sD = 1; tN = e; tD = c; }
  else{
    sN = (b*e - c*d); tN = (a*e - b*d);
    if(sN < 0){ sN = 0; tN = e; tD = c; }
    else if(sN > sD){ sN = sD; tN = e + b; tD = c; }
  }
  if(tN < 0){ tN = 0; if(-d < 0) sN = 0; else if(-d > a) sN = sD; else { sN = -d; sD = a; } }
  else if(tN > tD){ tN = tD; if((-d + b) < 0) sN = 0; else if((-d + b) > a) sN = sD; else { sN = (-d + b); sD = a; } }
  sc = (Math.abs(sN) < EPS ? 0 : sN / sD);
  tc = (Math.abs(tN) < EPS ? 0 : tN / tD);
  const dx = w0.x + (sc*u.x) - (tc*v.x);
  const dz = w0.z + (sc*u.z) - (tc*v.z);
  return Math.hypot(dx,dz);
}
export function segmentHitsObstacle(a,b,obstacle,padding=1){
  let enter=0,exit=1;
  for(const [origin,delta,min,max] of [
    [a.x,b.x-a.x,obstacle.minX-padding,obstacle.maxX+padding],
    [a.z,b.z-a.z,obstacle.minZ-padding,obstacle.maxZ+padding]
  ]){
    if(Math.abs(delta)<1e-9){
      if(origin<min || origin>max) return false;
      continue;
    }
    const t1=(min-origin)/delta,t2=(max-origin)/delta;
    enter=Math.max(enter,Math.min(t1,t2));
    exit=Math.min(exit,Math.max(t1,t2));
    if(enter>exit) return false;
  }
  return true;
}
export function circleClear(a,b,pos,radius){return pointSegmentDistanceXZ(pos,a,b)>radius;}
export function staticClear(a,b,{half=Infinity,obstacles=[],padding=0}={}){return [a,b].every(p=>Math.abs(p.x)+padding<=half&&Math.abs(p.z)+padding<=half)&&!obstacles.some(o=>segmentHitsObstacle(a,b,o,padding));}
export function stepMovement(position,delta,canMove,maxStep=.18){
 if(!Number.isFinite(maxStep)||maxStep<=0)throw new RangeError('maxStep');const n=Math.max(1,Math.ceil(Math.hypot(delta.x,delta.z)/maxStep));let moved=0;
 for(let i=0;i<n;i++){const b={x:position.x+delta.x/n,z:position.z+delta.z/n};if(!canMove(position,b))break;position.x=b.x;position.z=b.z;moved++;}return moved/n;
}
