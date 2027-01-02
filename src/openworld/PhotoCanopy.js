export function crownGeometry(Moon,image,detail=true) {
  let data=null;
  if(image){const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,128,128);
  data=ctx.getImageData(0,0,128,128).data;}
  const sample=(u,v,i)=>data[4*(Math.max(0,Math.min(127,Math.floor((1-v)*128)))*128+Math.max(0,Math.min(127,Math.floor(u*128))))+i];
  const pos=[],uv=[],patch=[],idx=[];
  const add=(p,u,v,a,b)=>{pos.push(...p);uv.push(u,v);patch.push(a,b);return pos.length/3-1};
  // Four gently curved continuous photo projections retain the photograph's trunk and silhouette.
  const nStep=detail?8:4;
  for(let k=0;k<4;k++){
    const base=pos.length/3;
    for(let j=0;j<=nStep;j++)for(let i=0;i<=nStep;i++){
      const u=i/nStep,v=j/nStep,x=u-.5,f=Math.min(1,v*4)*Math.sin(Math.PI*v);
      const t=k*Math.PI/4+f*(.75*x+.22*Math.sin(10*v+2*k+4*x));
      const n=add([x*Math.cos(t),v-.5+.06*f*x*Math.cos(8*v+k),-x*Math.sin(t)],u,v,0,0);
      if(i&&j)idx.push(n-nStep-2,n-nStep-1,n,n-nStep-2,n,n-1);
    }
  }
  let seed=7187;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Pixel patches radiate from the branch locations present in the photograph.
  // Vary depth and orientation while preserving source height and radial reach.
  const cols=detail?15:9,rows=detail?18:11;
  if(data)for(let j=1;j<rows;j++)for(let i=0;i<cols;i++){
    const u=(i+.5)/cols,v=(j+.5)/rows,r=Math.abs(u-.5);
    if(r<.055||v<.16||sample(u,v,3)<95)continue;
    const copies=detail?(r>.2?5:4):3;
    for(let k=0;k<copies;k++){
      const a=(k+rand()*.8)*Math.PI*2/copies+(u<.5?0:Math.PI);
      const radius=r*(.76+.29*rand()),h=v-.5+(rand()-.5)*.045;
      const C=[radius*Math.cos(a),h,radius*Math.sin(a)];
      const t=a+(rand()-.5)*1.3,pitch=(rand()-.5)*1.9;
      const du=(.045+rand()*.018)*(detail?1:1.45),dv=(.036+rand()*.018)*(detail?1:1.45);
      const w=du*(.95+rand()*.3),d=dv*(.95+rand()*.3);
      const R=[-Math.sin(t)*w,0,Math.cos(t)*w];
      const U=[Math.cos(t)*Math.sin(pitch)*d,Math.cos(pitch)*d,Math.sin(t)*Math.sin(pitch)*d];
      const base=pos.length/3;
      for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]])add(C.map((q,k)=>q+x*R[k]+y*U[k]),Math.min(1,Math.max(0,u+x*du)),Math.min(1,Math.max(0,v+y*dv)),x,y);
      idx.push(base,base+1,base+2,base,base+2,base+3);
    }
  }
  const g=new Moon.BufferGeometry();
  g.setAttribute('position',new Moon.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new Moon.Float32BufferAttribute(uv,2));
  g.setAttribute('photoPatch',new Moon.Float32BufferAttribute(patch,2));
  g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
// Cache geometry per species and distance, shared across the existing forest.
export function canopyFactory(Moon){
  const distant=crownGeometry(Moon,null,false), cache=new Map();
  return (mat,w,h)=>{
    if(!cache.has(mat))cache.set(mat,[]);
    const levels=cache.get(mat);
    const mesh=new Moon.Mesh(distant,mat);
    mesh.castShadow=true;
    mesh.scale.set(w,h,w);
    mesh.position.y=h*.46;
    mesh.selectGeometry=range=>{
      const image=mat.map?.image;
      if(!image?.width||mat.map.pending||range>h*12)return distant;
      const near=Number(range<h*5);
      if(!levels[near]){
        try{levels[near]=crownGeometry(Moon,image,!!near)}
        catch(error){console.warn('Canopy pixel sampling failed',error);levels[near]=distant}
      }
      return levels[near];
    };
    return mesh;
  };
}
