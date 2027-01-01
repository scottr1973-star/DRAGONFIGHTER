import {createMeshDocument,validateMeshDocument} from '../mesh_authoring/index.mjs';
// Whorled lateral sprays with independent length, droop, fork angle and crown taper.
export function createConifer({seed=1,layers=10,color='#304938',trunk='#4c3729',compact=false}={}){
 if(!Number.isInteger(seed)||!Number.isInteger(layers)||layers<4||layers>18)throw RangeError('Invalid conifer parameters');
 let state=seed>>>0;
 const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
 const m=createMeshDocument('empty');m.name='Whorled conifer';
 const bark={...m.materials[0],color:trunk,roughness:.96};
 m.materials[0]={...m.materials[0],color,roughness:.82};
 m.materials.push(bark);
 const add=(x,y,z)=>m.vertices.push([x,y,z])-1;
 const face=(a,b,c,material=0)=>m.faces.push({v:[a,b,c],m:material});
 const top=add(0,4.62,0);
 for(let i=0;i<5;i++)add(.084*Math.sin(i*1.256637),-.36,.084*Math.cos(i*1.256637));
 for(let i=0;i<5;i++)face(1+i,1+(i+1)%5,top,1);
 const count=compact?6:layers;
 for(let k=0;k<count;k++){
  const f=k/count,base=.39+3.86*f;
  const branches=compact?5:Math.round(9-4*f);
  const spread=(.92-.82*f)*(.88+random()*.27);
  for(let j=0;j<branches;j++){
   const angle=6.283185*j/branches+2.39996*k+.27*random();
   const y=base+.17*random(),radius=spread*(.71+.52*random());
   const point=(u,v,lift)=>add(radius*(u*Math.cos(angle)-v*Math.sin(angle)),y+lift,radius*(u*Math.sin(angle)+v*Math.cos(angle)));
   const root=point(0,0,.58),tip=point(1,0,-.16*random());
   const a=point(.48,-.36,.08),b=point(.48,.36,.08);
   face(root,b,tip);face(root,tip,a);
   if(!compact){
    const crest=point(.57,0,.34);
    for(const side of [-1,1]){
     const wing=point(.84,.46*side,-.13*random()),inner=point(.17,.11*side,.22);
     if(side===1){face(crest,inner,wing);face(crest,wing,tip)}
     else{face(crest,wing,inner);face(crest,tip,wing)}
    }
   }
  }
 }
 return validateMeshDocument(m);
}
export const windVertex=`
uniform vec2 uBreeze;
vec4 bendBranches(mat4 model,vec3 local){
 vec4 pos=model*vec4(local,1.);
 if(uBreeze.y==0.)return pos;
 float h=clamp(local.y/4.65,0.,1.);
 float phase=dot(model[3].xz,vec2(.081,.125)),t=uBreeze.x;
 float mainBend=sin(phase+t*1.31)+.37*sin(phase*1.73+t*2.04);
 float flutter=sin(dot(local.xz,vec2(3.,4.))+phase+t*4.6);
 pos.xz+=uBreeze.y*h*(vec2(.079,.034)*h*mainBend+local.xz*.035*flutter);
 pos.y+=uBreeze.y*h*.024*flutter*length(local.xz);
 return pos;
}
`;
