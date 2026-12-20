/** GL-D03 compatibility source reconstructed from the published construction block.
 * Do not overwrite the live game module without comparing it to the checked-out source.
 */
export function createSurfaceField(T) {
  const entries=[],ray=new T.Raycaster(),bounds=new T.Box3(),end=new T.Vector3(),normalMatrix=new T.Matrix3();
  function add(mesh,{climb=true}={}){
    mesh.updateWorldMatrix(true,false);
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    entries.push({mesh,climb,box:mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld)});
  }
  function cast(origin,direction,distance,accept=()=>true){
    if(distance<=0)return null;
    ray.set(origin,direction);ray.near=.0001;ray.far=distance;
    end.copy(origin).addScaledVector(direction,distance);
    bounds.min.copy(origin).min(end);bounds.max.copy(origin).max(end);
    let best=null;
    for(const entry of entries){
      if(!entry.box.intersectsBox(bounds))continue;
      for(const h of ray.intersectObject(entry.mesh,false)){
        if(!h.face||(best&&h.distance>=best.distance))continue;
        const normal=h.face.normal.clone().applyNormalMatrix(normalMatrix.getNormalMatrix(entry.mesh.matrixWorld));
        if(normal.dot(direction)>0)normal.negate();
        const hit={point:h.point,normal,distance:h.distance,mesh:entry.mesh,climb:entry.climb};
        if(accept(hit))best=hit;
      }
    }
    return best;
  }
  return {add,cast,get size(){return entries.length;}};
}

export function createSurfaceBody(T,field,position,options={}){
  const {radius=.28,height=1.35,stepHeight=.53,gravity=22,jumpSpeed=8.3,rescueY=-24,rescueRadius=85}=options;
  const Y=new T.Vector3(0,1,0),up=Y.clone(),frame=new T.Quaternion(),safe=position.clone(),skin=.035;
  let grounded=true,vertical=0,cooldown=0;
  function reset(p){position.copy(p);safe.copy(p);up.copy(Y);frame.identity();grounded=false;vertical=0;cooldown=.6;}
  function release(){
    if(up.dot(Y)>.999){cooldown=.65;return;}
    position.addScaledVector(up,radius+skin);
    const forward=new T.Vector3(0,0,-1).applyQuaternion(frame);forward.y=0;frame.identity();
    if(forward.lengthSq()>.01)frame.setFromAxisAngle(Y,Math.atan2(-forward.x,-forward.z));
    up.copy(Y);grounded=false;vertical=0;cooldown=.65;
  }
  function attach(hit){
    if(!hit)return false;
    frame.premultiply(new T.Quaternion().setFromUnitVectors(up,hit.normal)).normalize();
    up.copy(hit.normal);position.copy(hit.point).addScaledVector(up,skin);
    vertical=0;grounded=true;cooldown=.22;return true;
  }
  function groundAt(p,rise,drop){
    return field.cast(p.clone().addScaledVector(up,rise),up.clone().negate(),rise+drop,h=>h.normal.dot(up)>.65);
  }
  function obstacle(dir,distance){
    const side=new T.Vector3().crossVectors(up,dir).normalize();let best=null;
    for(const level of [grounded?stepHeight+.045:.12,height*.74,height-.06])
      for(const off of [0,-.72,.72]){
        const origin=position.clone().addScaledVector(up,level).addScaledVector(side,radius*off);
        const hit=field.cast(origin,dir,distance+radius,h=>h.normal.dot(dir)<-.15&&h.normal.dot(up)<.65);
        if(hit&&(!best||hit.distance<best.distance))best=hit;
      }
    return best;
  }
  function move(dir,distance,grip){
    if(distance<1e-6)return;
    const hit=obstacle(dir,distance);
    if(!hit){position.addScaledVector(dir,distance);return;}
    if(grip&&grounded&&cooldown<=0&&hit.climb&&hit.normal.dot(up)<.55&&hit.normal.dot(up)>-.65){attach(hit);return;}
    const advance=Math.min(distance,Math.max(0,hit.distance-radius-skin));
    position.addScaledVector(dir,advance);
    const slide=dir.clone().addScaledVector(hit.normal,-dir.dot(hit.normal));slide.addScaledVector(up,-slide.dot(up));
    const len=slide.length();
    if(len>.02){
      slide.normalize();const remaining=(distance-advance)*len,block=obstacle(slide,remaining);
      position.addScaledVector(slide,block?Math.min(remaining,Math.max(0,block.distance-radius-skin)):remaining);
    }
  }
  // Optional sixth argument is additive; preserves the GL-D03 five-argument API.
  function tick(dt,localMove,speed,grip=true,jump=false,profile={}){
    dt=Math.max(0,Math.min(.05,dt));
    const launch=Number.isFinite(profile.jumpSpeed)&&profile.jumpSpeed>0?profile.jumpSpeed:jumpSpeed;
    const grav=Number.isFinite(profile.gravity)&&profile.gravity>0?profile.gravity:gravity;
    const fall=Number.isFinite(profile.fallGravity)&&profile.fallGravity>0?profile.fallGravity:grav;
    if(jump&&grounded){vertical=launch;grounded=false;cooldown=.25;}
    const steps=Math.max(1,Math.ceil(dt/(1/100))),sub=dt/steps;
    for(let i=0;i<steps;i++){
      cooldown=Math.max(0,cooldown-sub);
      const motion=localMove.clone().applyQuaternion(frame);
      const length=Math.min(1,motion.length());
      if(length>.001)move(motion.normalize(),speed*length*sub,grip);
      if(grounded){
        const hit=groundAt(position,stepHeight+skin,stepHeight+skin);
        if(hit){
          position.copy(hit.point).addScaledVector(up,skin);
          if(grip&&hit.climb&&up.dot(Y)<.7&&hit.normal.dot(up)<.995){
            frame.premultiply(new T.Quaternion().setFromUnitVectors(up,hit.normal)).normalize();
            up.copy(hit.normal);position.copy(hit.point).addScaledVector(up,skin);
          }
          vertical=0;if(up.dot(Y)>.99)safe.copy(position);continue;
        }
        if(grip&&cooldown<=0&&up.dot(Y)<.7&&length>.01){
          const corner=field.cast(position.clone().addScaledVector(up,-.25),motion.clone().normalize().negate(),.42,
            h=>h.climb&&h.normal.dot(up)<.65&&h.normal.dot(up)>-.65);
          if(corner&&attach(corner))continue;
        }
        if(up.dot(Y)<.9)release();grounded=false;
      }
      vertical-=(vertical>0?grav:fall)*sub;
      const rise=vertical*sub;
      if(rise>0){
        const head=position.clone().addScaledVector(up,height),hit=field.cast(head,up,rise+skin);
        if(hit){position.addScaledVector(up,Math.max(0,hit.distance-skin));vertical=0;}
        else position.addScaledVector(up,rise);
      }else{
        const hit=groundAt(position,skin*2,-rise+skin*2);
        if(hit){position.copy(hit.point).addScaledVector(up,skin);vertical=0;grounded=true;if(up.dot(Y)>.99)safe.copy(position);}
        else position.addScaledVector(up,rise);
      }
    }
    if(position.y<rescueY||position.y>55||Math.hypot(position.x,position.z)>rescueRadius){
      position.copy(safe).addScaledVector(Y,.12);up.copy(Y);frame.identity();vertical=0;grounded=false;cooldown=.65;return {rescued:true};
    }
    return {rescued:false};
  }
  return {up,frame,tick,reset,attach,release,get grounded(){return grounded;}};
}
export function updateSurfaceCamera(T,camera,field,{position,up,visualFrame,yaw,pitch,distance=0,eyeHeight=1.17}){
  const y=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw),p=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),pitch);
  camera.quaternion.copy(visualFrame).multiply(y).multiply(p);
  const eye=position.clone().addScaledVector(up,eyeHeight),back=new T.Vector3(0,0,1).applyQuaternion(camera.quaternion);
  if(distance>0){
    const hit=field.cast(eye,back,distance);if(hit)distance=Math.max(0,hit.distance-.19);
  }
  camera.position.copy(eye).addScaledVector(back,distance);return distance;
}
