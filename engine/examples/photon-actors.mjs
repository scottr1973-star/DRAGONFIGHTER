// Earlier CP2.8.2 character and rover visual source, retained as an example.
export function buildPhotonActorExamples(THREE,environment,steel){
 const factoryActors=[];
function buildFactoryActors(environment,steel){
  factoryActors.length=0;
  const cube=new THREE.BoxGeometry(1,1,1);
  const sphere=new THREE.SphereGeometry(0.5,12,8);
  const cyl=new THREE.CylinderGeometry(0.5,0.5,1,12);
  const mat=(color,metalness=0)=>new THREE.MeshStandardMaterial({color,metalness,roughness:0.76});
  const cloth=mat(0x35434d),vest=mat(0xb98631),skin=mat(0x98745b),rubber=mat(0x171c23),metal=mat(0x8497a1,0.2);
  const lamp=new THREE.MeshBasicMaterial({color:0xffb84e,toneMapped:false});
  const scanner=new THREE.MeshBasicMaterial({color:0xff4242,toneMapped:false});
  function part(parent,geo,material,x,y,z,w,h,d){
    const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m;
  }
  const worker=new THREE.Group();worker.name='NPC / maintenance technician';
  part(worker,cube,cloth,0,0.87,0,0.40,0.25,0.27);
  part(worker,cube,vest,0,1.18,0,0.44,0.49,0.30);
  for(const x of [-0.12,0.12]){
    part(worker,cube,cloth,x,0.48,0,0.17,0.67,0.21);
    part(worker,cube,rubber,x,0.10,0.035,0.21,0.20,0.32);
  }
  for(const x of [-0.29,0.29]){
    part(worker,sphere,cloth,x,1.34,0,0.21,0.22,0.22);
    part(worker,cube,cloth,x,1.10,0,0.16,0.42,0.18);
    part(worker,sphere,skin,x,0.85,0,0.15,0.18,0.15);
  }
  part(worker,sphere,skin,0,1.64,0,0.27,0.32,0.27);
  part(worker,sphere,metal,0,1.73,-0.015,0.34,0.25,0.34);
  part(worker,cube,metal,0,1.69,0.09,0.38,0.05,0.31);
  for(const z of [-0.157,0.157])part(worker,cube,lamp,0,1.14,z,0.36,0.045,0.015);
  environment.add(worker);
  factoryActors.push({id:'maintenance-01',kind:'human',mesh:worker,pos:worker.position,radius:0.48});
  const rover=new THREE.Group();rover.name='NPC / security patrol rover';
  part(rover,cube,rubber,0,0.32,0,1.34,0.40,1.68);
  part(rover,cube,steel,0,0.64,0,1.42,0.48,1.72);
  part(rover,cube,metal,0,0.91,-0.12,1.10,0.16,1.32);
  for(const x of [-0.72,0.72])for(const z of [-0.58,0.58]){
    part(rover,cyl,rubber,x,0.30,z,0.56,0.28,0.56).rotation.z=Math.PI/2;
    part(rover,cyl,metal,x*1.20,0.30,z,0.28,0.06,0.28).rotation.z=Math.PI/2;
  }
  for(const z of [-0.866,0.866])part(rover,cube,lamp,0,0.70,z,1.08,0.09,0.025);
  part(rover,cyl,metal,0,1.06,-0.12,0.54,0.22,0.54);
  const turret=new THREE.Group();turret.position.set(0,1.20,-0.12);rover.add(turret);
  part(turret,cube,steel,0,0,0,0.76,0.31,0.58);
  part(turret,cube,rubber,0,0,0.301,0.64,0.20,0.035);
  part(turret,cube,scanner,0,0,0.327,0.43,0.08,0.025);
  part(rover,cyl,metal,0.40,1.16,-0.56,0.045,0.55,0.045);
  part(rover,sphere,lamp,0.40,1.45,-0.56,0.10,0.10,0.10);
  const route=[[-48,-60],[-48,-20],[-15,-20],[-15,-98],[-48,-98]].map(([x,z])=>new THREE.Vector3(x,0,z));
  environment.add(rover);
  factoryActors.push({id:'security-01',kind:'robot',mesh:rover,pos:rover.position,radius:1.35,turret,route,next:1,wait:0,phase:0});
  resetFactoryActors();
}
function resetFactoryActors(){
  for(const actor of factoryActors){
    if(actor.kind==='human'){
      actor.pos.set(-43,0,-46);actor.mesh.rotation.set(0,Math.PI/2,0);
    }else{
      actor.pos.copy(actor.route[0]);actor.next=1;actor.wait=0.8;actor.phase=0;
      actor.mesh.rotation.set(0,0,0);actor.turret.rotation.y=0;
    }
  }
}

 buildFactoryActors(environment,steel);return factoryActors;
}
