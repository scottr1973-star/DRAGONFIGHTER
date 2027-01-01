// Centripetal Catmull-Rom in metres with an arc-length table and eased shutter time.
export function cameraRail(points){
 if(!Array.isArray(points)||points.length<2||points.some(p=>p.length!==3||!p.every(Number.isFinite)))throw RangeError('Invalid rail');
 const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
 const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 const pts=points.map(v=>v.slice());
 const span=pts.length-1;
 function sample(t){
  const i=Math.min(span-1,Math.floor(t)),b=pts[i],c=pts[i+1],a=pts[i-1]??mix(b,c,-1),d=pts[i+2]??mix(c,b,-1);
  const step=(p,q)=>Math.sqrt(Math.max(1e-8,dist(p,q)));
  const u=step(a,b),v=step(b,c),w=step(c,d),s=(t-i)*v;
  const x=mix(a,b,(u+s)/u),y=mix(b,c,s/v),z=mix(c,d,(s-v)/w);
  return mix(mix(x,y,(s+u)/(u+v)),mix(y,z,s/(v+w)),s/v);
 }
 const steps=span*40,table=[0];
 let prev=pts[0];
 for(let j=1;j<=steps;j++){
  const next=sample(j/40);
  table.push(table[j-1]+dist(next,prev));prev=next;
 }
 const length=table[steps];
 return {length,at(t){
  if(!Number.isFinite(t))throw RangeError('Invalid rail time');
  if(t<=0)return pts[0].slice();if(t>=1)return pts[span].slice();
  const d=length*t;let lo=0,hi=steps;
  while(hi-lo>1){const mid=(hi+lo)>>1;if(table[mid]<d)lo=mid;else hi=mid}
  return sample((lo+(d-table[lo])/Math.max(1e-10,table[hi]-table[lo]))/40);
 }};
}
export function easeShot(t){
 const u=Math.min(1,Math.max(0,t));return u*u*u*(10-15*u+6*u*u);
}
