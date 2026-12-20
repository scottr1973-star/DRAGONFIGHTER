/** Deterministic original Moonskai fantasy ecology. Pure layout + injected renderer. */
export function seededDreamRandom(seed=1) {
  let s=Number(seed)>>>0;
  return () => {
    s=(s+0x6D2B79F5)>>>0;
    let t=Math.imul(s^(s>>>15),1|s);
    t^=t+Math.imul(t^(t>>>7),61|t);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}
const TAU=Math.PI*2;
const PALETTE=[0xff639d,0x9d75ff,0xffd351,0x3ff3c8,0x5cc9ff,0xff7a55];
function bounded(n,max,name) {
  if(!Number.isInteger(n)||n<0||n>max) throw new RangeError(name);
  return n;
}
export function createDreamLayout({seed=1,flowerCount=48,butterflyCount=18,radius=9,floorY=0}={}) {
  bounded(flowerCount,240,'flowerCount');bounded(butterflyCount,100,'butterflyCount');
  if(!Number.isFinite(radius)||radius<=0||!Number.isFinite(floorY)) throw new RangeError('layout bounds');
  const random=seededDreamRandom(seed), pick=()=>PALETTE[Math.floor(random()*PALETTE.length)];
  function point(){const r=Math.sqrt(random())*radius,a=random()*TAU;return [r*Math.cos(a),floorY,r*Math.sin(a)];}
  const flowers=Array.from({length:flowerCount},()=>({position:point(),height:.32+random()*1.3,size:.16+random()*.28,
    phase:random()*TAU,color:pick(),petals:5+Math.floor(random()*3)}));
  const butterflies=Array.from({length:butterflyCount},()=>({position:point(),height:.7+random()*2.8,
    size:.13+random()*.20,phase:random()*TAU,rate:.35+random()*.65,color:pick()}));
  return {seed,radius,floorY,flowers,butterflies};
}
export function sampleDreamFlower(f,t) {
  return {swayX:Math.sin(t*1.35+f.phase)*.13,swayZ:Math.cos(t*1.12+f.phase)*.09,
    bloom:.82+.18*Math.sin(t*1.8+f.phase)};
}
export function sampleDreamButterfly(b,t) {
  const a=t*b.rate+b.phase;
  return {position:[b.position[0]+Math.cos(a)*.65,b.position[1]+b.height+Math.sin(a*2)*.27,b.position[2]+Math.sin(a)*.65],
    heading:-a,flap:.12+1.28*Math.sin(t*15+b.phase)};
}
/** Instanced 3D flowers and paired independently animated wings. No external assets. */
export function createDreamGarden(T, options={}) {
  const layout=createDreamLayout(options);
  const root=new T.Group();root.name='Moonskai Dream Garden';
  root.userData.mskNoCollision=true;
  const owned=[];
  const own=x=>(owned.push(x),x);
  const white=own(new T.MeshStandardMaterial({color:0xffffff,roughness:.4,metalness:.08}));
  const green=own(new T.MeshStandardMaterial({color:0x43ad74,roughness:.63}));
  const wingMat=own(new T.MeshStandardMaterial({color:0xffffff,roughness:.35,metalness:.08,side:T.DoubleSide,emissive:0x23152d,emissiveIntensity:.22}));
  const sphere=own(new T.SphereGeometry(1,8,6)), tube=own(new T.CylinderGeometry(.035,.06,1,5));
  const wingShape=new T.Shape();
  wingShape.moveTo(0,0);wingShape.bezierCurveTo(.16,.45,.8,.9,1,.43);
  wingShape.bezierCurveTo(1.16,.05,.44,-.2,0,0);
  const wingGeo=own(new T.ShapeGeometry(wingShape,7));
  const mesh=(geo,mat,count)=>{
    const m=new T.InstancedMesh(geo,mat,count);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.frustumCulled=false; // Moving instances; avoid stale bounds.
    root.add(m);return m;
  };
  const stems=mesh(tube,green,layout.flowers.length);
  const petals=mesh(sphere,white,layout.flowers.reduce((n,f)=>n+f.petals,0));
  const centers=mesh(sphere,white,layout.flowers.length);
  const wings=mesh(wingGeo,wingMat,layout.butterflies.length*2);
  const bodies=mesh(sphere,white,layout.butterflies.length);
  const dummy=new T.Object3D(), pivot=new T.Object3D(), wing=new T.Object3D(), color=new T.Color();
  let k=0;
  layout.flowers.forEach((f,i)=>{
    centers.setColorAt(i,color.setHex(0xffdc65));
    for(let j=0;j<f.petals;j++) petals.setColorAt(k++,color.setHex(f.color));
  });
  layout.butterflies.forEach((b,i)=>{
    wings.setColorAt(i*2,color.setHex(b.color));
    wings.setColorAt(i*2+1,color.setHex(b.color));
    bodies.setColorAt(i,color.setHex(0x35234e));
  });
  for(const m of [petals,centers,wings,bodies]) if(m.instanceColor)m.instanceColor.needsUpdate=true;
  let last=-Infinity;
  function update(t,force=false) {
    if(!Number.isFinite(t)||(!force&&t>=last&&t-last<1/30)) return;
    last=t;k=0;
    layout.flowers.forEach((f,i)=>{
      const {swayX,swayZ,bloom}=sampleDreamFlower(f,t),[x,y,z]=f.position;
      dummy.position.set(x+swayX*.5,y+f.height*.5,z+swayZ*.5);
      dummy.rotation.set(swayZ/f.height,0,-swayX/f.height);dummy.scale.set(1,f.height,1);dummy.updateMatrix();stems.setMatrixAt(i,dummy.matrix);
      dummy.position.set(x+swayX,y+f.height,z+swayZ);dummy.rotation.set(0,0,0);dummy.scale.setScalar(f.size*.53);dummy.updateMatrix();centers.setMatrixAt(i,dummy.matrix);
      for(let j=0;j<f.petals;j++){
        const a=j/f.petals*TAU+f.phase;
        dummy.position.set(x+swayX+Math.cos(a)*f.size*.83*bloom,y+f.height+.035*Math.sin(t*2+f.phase+j),z+swayZ+Math.sin(a)*f.size*.83*bloom);
        dummy.rotation.set(.16,-a,0);dummy.scale.set(f.size*.8*bloom,f.size*.23,f.size*.39*bloom);
        dummy.updateMatrix();petals.setMatrixAt(k++,dummy.matrix);
      }
    });
    layout.butterflies.forEach((b,i)=>{
      const s=sampleDreamButterfly(b,t);
      pivot.position.set(...s.position);pivot.rotation.set(0,s.heading,0);pivot.scale.setScalar(b.size);pivot.updateMatrix();
      dummy.position.set(...s.position);dummy.rotation.set(0,s.heading,0);dummy.scale.set(b.size*.12,b.size*.14,b.size*.55);dummy.updateMatrix();bodies.setMatrixAt(i,dummy.matrix);
      for(let side=0;side<2;side++){
        wing.position.set(0,0,0);wing.rotation.set(0,0,0);
        // Paired mirrored lobes; hinge about local forward axis.
        wing.rotateZ(side?-s.flap:s.flap);wing.rotateX(-Math.PI/2);if(side)wing.rotateY(Math.PI);wing.scale.set(1,1,1);wing.updateMatrix();
        dummy.matrix.multiplyMatrices(pivot.matrix,wing.matrix);
        wings.setMatrixAt(i*2+side,dummy.matrix);
      }
    });
    for(const m of [stems,petals,centers,wings,bodies])m.instanceMatrix.needsUpdate=true;
  }
  update(0,true);
  function dispose(){root.removeFromParent();for(const m of [stems,petals,centers,wings,bodies])m.dispose?.();for(const o of owned)o.dispose();}
  return {root,layout,update,dispose};
}
