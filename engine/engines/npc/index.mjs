// Moonskai Game Engine Suite 0.1 | npc
// Source-derived portable extraction; independent browser qualification pending.
import {circleClear} from '../collision/index.mjs';
export function createActorEngine({canMove=()=>true}={}){
 const actors=new Map();function add({id,mesh,route=[],radius=.48,speed=2.6,dwell=.85,onAnimate=()=>{}}){if(actors.has(id))throw new Error('Duplicate actor '+id);const a={id,mesh,pos:mesh.position,route:route.map(p=>({x:p.x,z:p.z})),radius,speed,dwell,next:route.length>1?1:0,wait:0,phase:0,onAnimate};if(route.length){a.pos.x=route[0].x;a.pos.z=route[0].z;}actors.set(id,a);return a;}
 function clear(a,b,pad=0,ignore=null){return [...actors.values()].every(o=>o===ignore||circleClear(a,b,o.pos,o.radius+pad));}
 function update(dt){if(!Number.isFinite(dt)||dt<0)throw new RangeError('dt');for(const a of actors.values()){a.phase+=dt;a.onAnimate(a,dt);if(a.route.length<2)continue;if(a.wait>0){a.wait=Math.max(0,a.wait-dt);continue;}const t=a.route[a.next],dx=t.x-a.pos.x,dz=t.z-a.pos.z,dist=Math.hypot(dx,dz);if(dist<.015){a.next=(a.next+1)%a.route.length;a.wait=a.dwell;continue;}const step=Math.min(dist,a.speed*dt),b={x:a.pos.x+dx*step/dist,z:a.pos.z+dz*step/dist};if(!canMove(a.pos,b,a.radius,a)||!clear(a.pos,b,a.radius,a)){a.wait=.3;continue;}a.mesh.rotation.y=Math.atan2(dx,dz);a.pos.x=b.x;a.pos.z=b.z;}}
 return {add,clear,update,remove(id){return actors.delete(id);},get(id){return actors.get(id);},get actors(){return [...actors.values()];}};
}
