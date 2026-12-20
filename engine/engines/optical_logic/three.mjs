import {createOpticalField} from './index.mjs';

/** Bind a renderer-neutral optical field to actual scene transforms.
 * Discs and emitters face local +Z. Uniform scale is supported.
 * Beam visual group stays outside editable/collidable geometry.
 */
export function createOpticalSceneAdapter(T,parent,{emitters=[],surfaces=[],maxBounces=12,maxRange=100}={}) {
  const field=createOpticalField({maxBounces,maxRange});
  const root=new T.Group();root.name='Optical rays';root.userData.mskNoCollision=true;
  parent.add(root);
  const geometry=new T.CylinderGeometry(1,1,1,8,1,true);
  const pool=[],up=new T.Vector3(0,1,0),z=new T.Vector3(0,0,1);
  const a=new T.Vector3(),b=new T.Vector3(),delta=new T.Vector3(),v=new T.Vector3(),scale=new T.Vector3(),nm=new T.Matrix3();
  let last=null,signature='';
  function contact(desc) {
    const o=desc.object;
    o.updateWorldMatrix(true,false);
    o.getWorldPosition(v);
    const center=v.toArray();
    const normal=z.clone().applyNormalMatrix(nm.getNormalMatrix(o.matrixWorld)).normalize().toArray();
    o.getWorldScale(scale);
    const radius=(desc.radius??1)*Math.min(Math.abs(scale.x),Math.abs(scale.y));
    return {center,normal,radius};
  }
  function beam(index) {
    if(!pool[index]){
      const mat=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.8,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide});
      const mesh=new T.Mesh(geometry,mat);root.add(mesh);pool.push(mesh);
    }
    return pool[index];
  }
  function update(force=false) {
    parent.updateWorldMatrix(true,true);
    const ms=surfaces.map(s=>({...s,...contact(s)}));
    const es=emitters.map(e=>{const p=contact(e);return {...e,origin:p.center,direction:p.normal};});
    const sig=JSON.stringify([ms.map(s=>[s.id,s.type,s.center,s.normal,s.radius,s.transmission,s.efficiency,s.target,s.threshold,s.tolerance,s.oneSided]),
      es.map(e=>[e.id,e.origin,e.direction,e.color,e.energy])]);
    if(!force&&sig===signature&&last)return last;
    signature=sig;
    field.clear();
    ms.forEach(s=>field.setSurface(s));es.forEach(e=>field.setEmitter(e));
    last=field.solve();
    last.segments.forEach((s,i)=>{
      const m=beam(i);a.fromArray(s.from);b.fromArray(s.to);
      root.worldToLocal(a);root.worldToLocal(b);
      delta.subVectors(b,a);const len=delta.length();
      m.visible=len>.00001;
      if(m.visible){
        m.position.copy(a).addScaledVector(delta,.5);
        m.quaternion.setFromUnitVectors(up,delta.normalize());
        m.scale.set(.035,len,.035);
        m.material.color.setRGB(...s.color);
        m.material.opacity=Math.min(1,Math.max(.08,s.energy*.8));
      }
    });
    for(let i=last.segments.length;i<pool.length;i++)pool[i].visible=false;
    for(const s of surfaces)if(s.type==='receiver'&&s.onReceive)s.onReceive(last.receivers[s.id]);
    return last;
  }
  function dispose(){root.removeFromParent();geometry.dispose();for(const m of pool)m.material.dispose();pool.length=0;}
  return {root,update,dispose,field};
}

/** Original interactive mirror experiment, reused by Studio and games. */
export function createMirrorLaboratory(T,parent) {
  const root=new T.Group();root.name='Mirror Laboratory';parent.add(root);
  const owned=[],own=o=>(owned.push(o),o);
  const gold=own(new T.MeshStandardMaterial({color:0xc7a05b,metalness:.82,roughness:.28}));
  const jade=own(new T.MeshPhysicalMaterial({color:0x2e6a83,metalness:.35,roughness:.21,clearcoat:1}));
  const mirrorMat=own(new T.MeshPhysicalMaterial({color:0xceeafa,metalness:.88,roughness:.09,side:T.DoubleSide,clearcoat:1}));
  const sourceMat=own(new T.MeshStandardMaterial({color:0x56eaff,emissive:0x56eaff,emissiveIntensity:1.5}));
  const receiveMat=own(new T.MeshStandardMaterial({color:0x8b72b0,emissive:0x462873,emissiveIntensity:.35,side:T.DoubleSide}));
  const floor= new T.Mesh(own(new T.CylinderGeometry(8,8.3,.42,48)),jade);
  floor.position.y=-.23;floor.receiveShadow=true;root.add(floor);
  const pedestal=own(new T.CylinderGeometry(.42,.65,1.15,12));
  const disc=own(new T.CircleGeometry(.82,40));
  const ring=own(new T.TorusGeometry(.87,.07,8,40));
  const baseRing=own(new T.TorusGeometry(.53,.045,8,24));
  function station(name,x,z,faceMaterial){
    const stand=new T.Mesh(pedestal,gold);stand.position.set(x,.575,z);root.add(stand);
    const trim=new T.Mesh(baseRing,sourceMat);trim.rotation.x=Math.PI/2;trim.position.set(x,.1,z);root.add(trim);
    const node=new T.Group();node.name=name;node.position.set(x,1.55,z);root.add(node);
    node.add(new T.Mesh(disc,faceMaterial),new T.Mesh(ring,gold));return node;
  }
  const emitter=station('Sunbeam emitter',-5,0,sourceMat);emitter.rotation.y=Math.PI/2;
  const mirror=station('Rotatable mirror',0,0,mirrorMat);mirror.rotation.y=105*Math.PI/180;
  const receiver=station('Prism receiver',0,5,receiveMat);receiver.rotation.y=Math.PI;
  const crystal=new T.Mesh(own(new T.OctahedronGeometry(.65,0)),receiveMat);
  crystal.position.set(0,2.7,5);root.add(crystal);
  const rgb=[.35,.9,1];
  const rig=createOpticalSceneAdapter(T,root,{
    emitters:[{id:'source',object:emitter,color:rgb}],
    surfaces:[{id:'mirror',type:'mirror',object:mirror,radius:.82,efficiency:.97},
      {id:'receiver',type:'receiver',object:receiver,radius:.82,target:rgb,threshold:.65,
       onReceive:r=>{
        receiveMat.color.setHex(r.lit?0x68ffcb:0x8b72b0);
        receiveMat.emissive.setHex(r.lit?0x56ffba:0x462873);
        receiveMat.emissiveIntensity=r.lit?1.8:.35;
       }}],maxRange:14
  });
  function rotateMirror(degrees=15){mirror.rotation.y+=degrees*Math.PI/180;return rig.update(true);}
  function update(t=0){crystal.rotation.y=t*.6;return rig.update();}
  function dispose(){rig.dispose();root.removeFromParent();for(const x of owned)x.dispose();}
  update();
  return {root,mirror,receiver,rotateMirror,update,dispose};
}

/** Solvable rotating reflector station suitable for adventure puzzle kits.
 * All placement inputs are parent-local. One 15-degree detent is one action.
 * No invisible alignment flag: receiver state is solved from the optical contacts.
 */
export function createReflectorStation(T,parent,{start,receiver,sourceOffset=[-2.4,0,3.2],initialSteps=2,color=[1,.82,.36]}){
  if(!Number.isInteger(initialSteps)||initialSteps<0||initialSteps>11)throw new RangeError('initialSteps');
  const root=new T.Group();root.name='Moonskai reflector station';root.userData.mskNoCollision=true;parent.add(root);
  const s=start.clone(),r=receiver.clone(),a=s.clone().add(new T.Vector3(...sourceOffset));
  const incident=s.clone().sub(a).normalize(),out=r.clone().sub(s).normalize(),normal=incident.clone().sub(out).normalize();
  if(normal.lengthSq()<.01)throw new RangeError('Emitter and receiver cannot be collinear forwards');
  // This puzzle uses yaw-only detents, so the optical plane must be horizontal.
  if(Math.abs(incident.y)>.0001||Math.abs(out.y)>.0001)throw new RangeError('Reflector station heights must match');
  const worldZ=new T.Vector3(0,0,1),mirror=new T.Group(),emitter=new T.Group(),target=new T.Object3D();
  root.add(mirror,emitter,target);
  mirror.position.copy(s);mirror.rotation.y=Math.atan2(normal.x,normal.z)-initialSteps*Math.PI/12;
  emitter.position.copy(a);emitter.quaternion.setFromUnitVectors(worldZ,incident);
  target.position.copy(r);target.quaternion.setFromUnitVectors(worldZ,out.clone().negate());
  const owned=[],own=x=>(owned.push(x),x);
  const face=own(new T.MeshPhysicalMaterial({color:0xdfedfb,metalness:.88,roughness:.09,clearcoat:1,side:T.DoubleSide}));
  const frame=own(new T.MeshStandardMaterial({color:0xffda83,metalness:.75,roughness:.25}));
  const glow=own(new T.MeshStandardMaterial({color:0xffecb3,emissive:0xffcb55,emissiveIntensity:1.4}));
  mirror.add(new T.Mesh(own(new T.CircleGeometry(.78,32)),face),new T.Mesh(own(new T.TorusGeometry(.83,.055,8,32)),frame));
  emitter.add(new T.Mesh(own(new T.CylinderGeometry(.25,.35,1.9,10)),frame));
  emitter.children[0].position.y=-.95;
  emitter.add(new T.Mesh(own(new T.OctahedronGeometry(.32,0)),glow));
  const rig=createOpticalSceneAdapter(T,root,{maxRange:26,emitters:[{id:'source',object:emitter,color}],
    surfaces:[{id:'mirror',type:'mirror',object:mirror,radius:.78,efficiency:.96},
      {id:'receiver',type:'receiver',object:target,radius:.85,target:color,threshold:.65}]});
  function evaluate(){return rig.update().receivers.receiver.lit;}
  function rotate(){mirror.rotation.y+=Math.PI/12;return evaluate();}
  function dispose(){rig.dispose();root.removeFromParent();for(const o of owned)o.dispose();}
  evaluate();return {root,mirror,emitter,target,rotate,evaluate,dispose};
}
