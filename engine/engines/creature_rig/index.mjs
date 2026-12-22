/** Named local-axis profiles for arbitrary creatures. No assumed human skeleton.
 * Static bind/rest-space overrides; sample procedural phases in preview or explicit
 * procedural gameplay states. Do not blend over a mixer without a policy.
 */
const finite=(x)=>typeof x==='number'&&Number.isFinite(x);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const unit3=(a)=>{
 if(!Array.isArray(a)||a.length!==3||!a.every(finite)||Math.hypot(...a)<1e-8)throw Error('invalid local axis');
 const len=Math.hypot(...a);return a.map(x=>x/len);
};
const normQ=q=>{
 const a=[q.x,q.y,q.z,q.w],l=Math.hypot(...a);if(!a.every(finite)||l<1e-8)throw Error('invalid rest quaternion');return a.map(x=>x/l);
};
const mul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
const rot=(axis,ang)=>[...axis.map(v=>Math.sin(ang/2)*v),Math.cos(ang/2)];
export function validateCreatureRigProfile(profile){
 if(profile?.format!=='moonskai.creature-rig.v1'||!Array.isArray(profile.controls)||profile.controls.length<1||profile.controls.length>128)throw Error('invalid creature profile');
 const seen=new Set(),mapped=new Set();
 return {format:profile.format,controls:profile.controls.map(c=>{
  if(typeof c.name!=='string'||!c.name.trim()||c.name.length>96||seen.has(c.name)||!Array.isArray(c.joints)||!c.joints.length||c.joints.length>64)throw Error('invalid or duplicate control');
  seen.add(c.name);
  const wave=c.wave;
  if(wave&&(!finite(wave.frequencyHz)||wave.frequencyHz<0||wave.frequencyHz>12||!finite(wave.amplitude)||wave.amplitude<0||wave.amplitude>1||!finite(wave.phase??0)||!finite(wave.bias??0)||Math.abs(wave.bias??0)>1))throw Error('invalid wave');
  return {name:c.name,joints:c.joints.map(j=>{
   if(typeof j.joint!=='string'||!j.joint.trim()||mapped.has(j.joint)||!finite(j.radians)||Math.abs(j.radians)>Math.PI)throw Error('invalid or duplicate joint mapping');
   mapped.add(j.joint);return {joint:j.joint,axis:unit3(j.axis),radians:j.radians};
  }),...(wave?{wave:{frequencyHz:wave.frequencyHz,amplitude:wave.amplitude,phase:wave.phase??0,bias:wave.bias??0}}:{})};
 })};
}
function sampleValidated(p,time,intensity=1){
 if(!finite(time)||!finite(intensity))throw Error('invalid motion time/intensity');
 intensity=clamp(intensity,0,1);
 return Object.fromEntries(p.controls.map(({name,wave:w})=>[name,w?clamp((w.bias+w.amplitude*Math.sin(time*w.frequencyHz*2*Math.PI+w.phase))*intensity,-1,1):0]));
}
export function sampleCreatureRigPose(profile,time,intensity=1){
 return sampleValidated(validateCreatureRigProfile(profile),time,intensity);
}
export function createCreatureRigController(root,profile){
 if(typeof root?.traverse!=='function')throw Error('traversable scene required');
 const p=validateCreatureRigProfile(profile),available=new Map(),ambiguous=new Set();
 root.traverse(n=>{if(!n.isBone)return;if(available.has(n.name))ambiguous.add(n.name);else available.set(n.name,n)});
 const bindings=p.controls.map(c=>({name:c.name,joints:c.joints.map(j=>{
  const node=available.get(j.joint);if(!node||ambiguous.has(j.joint)||typeof node.quaternion?.set!=='function')throw Error('missing or ambiguous bone: '+j.joint);
  return {...j,q:node.quaternion,rest:normQ(node.quaternion)};
 })}));
 const api={
  controls:()=>p.controls.map(c=>({name:c.name,joints:c.joints.map(j=>j.joint)})),
  apply(weights){
   if(!weights||typeof weights!=='object')throw Error('pose weights required');
   // Validate the entire input before touching any joints.
   for(const {name} of bindings)if(Object.hasOwn(weights,name)&&!finite(weights[name]))throw Error('invalid control: '+name);
   for(const c of bindings){
    const w=Object.hasOwn(weights,c.name)?clamp(weights[c.name],-1,1):0;
    for(const j of c.joints)j.q.set(...mul(j.rest,rot(j.axis,w*j.radians)));
   }
  },
  sample(time,intensity=1){api.apply(sampleValidated(p,time,intensity));},
  reset(){for(const c of bindings)for(const j of c.joints)j.q.set(...j.rest);}
 };
 return Object.freeze(api);
}
