// Moonskai Game Engine Suite 0.1 | trails
// Source-derived portable extraction; independent browser qualification pending.
import {segmentDistanceXZ} from '../collision/index.mjs';
export function createTrailMaterial(THREE,hex,nearFade={value:0}){
  const material=new THREE.MeshBasicMaterial({
    color:hex,transparent:true,opacity:0.58,
    blending:THREE.NormalBlending,depthWrite:false,
    side:THREE.DoubleSide,forceSinglePass:true
  });
  material.onBeforeCompile=shader=>{
    shader.uniforms.uTrailNearFade=nearFade;
    shader.vertexShader=`attribute float aTrailOpacity;
      varying float vTrailOpacity;
      varying vec3 vTrailWorld;
      varying float vTrailHeight;
      ${shader.vertexShader}`.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vTrailWorld=(modelMatrix*vec4(transformed,1.0)).xyz;
        vTrailHeight=position.y;
        vTrailOpacity=aTrailOpacity;`
      );
    shader.fragmentShader=`uniform float uTrailNearFade;
      varying float vTrailOpacity;
      varying vec3 vTrailWorld;
      varying float vTrailHeight;
      ${shader.fragmentShader}`.replace(
        '#include <alphatest_fragment>',
        `float nearFactor=mix(1.0,
          mix(0.18,1.0,smoothstep(3.0,11.0,
            distance(vTrailWorld.xz,cameraPosition.xz))),
          uTrailNearFade);
        float rim=smoothstep(1.72,1.98,vTrailHeight);
        diffuseColor.a*=vTrailOpacity*nearFactor*mix(0.52,1.0,rim);
        #include <alphatest_fragment>`
      );
  };
  return material;
}
export function buildTrailRibbon(THREE,len,wallHeight=2,wallHalf=.08){
  const h=len/2, y=wallHeight, w=wallHalf;
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute([
    -h,0,0, h,0,0, h,y,0, -h,y,0,
    -h,y,-w, h,y,-w, h,y,w, -h,y,w
  ],3));
  geo.setAttribute('aTrailOpacity',
    new THREE.Float32BufferAttribute(new Float32Array(8).fill(1),1));
  geo.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  geo.computeBoundingSphere();
  return geo;
}
export function createTrailEngine(THREE,world,{height=2,halfWidth=.08,lifetimeMs=8000,fadeMs=3000}={}){
 let clock=0,nextId=1;const segments=[];const materials=new Map();
 function add(owner,a,b,{mode='permanent',solid=true,color=0x007f9e}={}){
  if(!['permanent','temporary'].includes(mode))throw new Error('Unknown trail mode');const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.01)return null;
  if(!materials.has(color))materials.set(color,createTrailMaterial(THREE,color));const mesh=new THREE.Mesh(buildTrailRibbon(THREE,len,height,halfWidth),materials.get(color));mesh.position.set((a.x+b.x)/2,a.y??0,(a.z+b.z)/2);mesh.rotation.y=Math.atan2(-dz,dx);world.add(mesh);
  const s={id:nextId++,owner,mode,solid,a:{...a,x:a.x,z:a.z},b:{...b,x:b.x,z:b.z},mesh,halfWidth,createdAt:clock,expiresAt:mode==='temporary'?clock+lifetimeMs:Infinity,opacity:1};segments.push(s);return s;
 }
 function remove(s){world.remove(s.mesh);s.mesh.geometry.dispose();}
 function tick(ms){if(!Number.isFinite(ms)||ms<0)throw new RangeError('elapsed ms');clock+=ms;let write=0;for(const s of segments){if(s.expiresAt<=clock){remove(s);continue;}if(s.mode==='temporary'){const alpha=Math.min(1,(s.expiresAt-clock)/Math.max(fadeMs,1));if(s.opacity!==alpha){s.opacity=alpha;const a=s.mesh.geometry.getAttribute('aTrailOpacity');a.array.fill(alpha);a.needsUpdate=true;}}segments[write++]=s;}segments.length=write;}
 function hits(a,b,{padding=.3,owner=null,selfImmuneMs=400}={}){return segments.some(s=>s.solid&&s.expiresAt>clock&&!(owner!==null&&owner===s.owner&&clock-s.createdAt<selfImmuneMs)&&segmentDistanceXZ(a,b,s.a,s.b)<=s.halfWidth+padding);}
 return {add,tick,hits,get clock(){return clock;},get segments(){return segments.slice();},clear(){for(const s of segments)remove(s);segments.length=0;clock=0;},dispose(){this.clear();for(const m of materials.values())m.dispose();materials.clear();}};
}
