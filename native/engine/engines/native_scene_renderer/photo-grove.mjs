import {createMeshDocument,validateMeshDocument} from '../mesh_authoring/index.mjs';
// One shared vertical photographic card, with consistent 0–1 UVs on the X/Y plane.
// Radial offset makes 12 azimuths physically distinct, rather than six overlapping pairs.
export function photoCard(){
 const m=createMeshDocument('empty');m.name='Photographic canopy';
 m.vertices=[[-.5,0,0],[.5,0,0],[.5,1,0],[-.5,1,0]].map(([x,y,z])=>[x+.5,y,z]);
 m.faces=[{v:[0,1,2,3],m:0}];
 m.materials[0]={...m.materials[0],color:'#ffffff',roughness:.94};
 return validateMeshDocument(m);
}
export function canopyPlacements({x,z,y=0,height=9,width=7,cards=12,phase=0}){
 if(![x,z,y,height,width,phase].every(Number.isFinite)||width<=0||height<=0||![4,6,8,12].includes(cards))throw RangeError('Invalid canopy');
 return Array.from({length:cards},(_,i)=>{
  const a=phase+i*2*Math.PI/cards,r=width*.115;
  // Center of each vertical card has a small independent radial offset.
  return {position:[x+Math.sin(a)*r-Math.cos(a)*width*.5,y,z+Math.cos(a)*r+Math.sin(a)*width*.5],rotation:[0,Math.sin(a/2),0,Math.cos(a/2)],scale:[width,height,1]};
 });
}
