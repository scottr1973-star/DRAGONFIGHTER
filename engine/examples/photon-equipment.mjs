// CP3.D4 cosmetic equipment model. No firing functionality.
export function buildPhotonEquipment(THREE){
 const model=new THREE.Group();
  const shell=new THREE.MeshStandardMaterial({
    color:0x303841,
    metalness:0.65,
    roughness:0.42
  });

  const metal=new THREE.MeshStandardMaterial({
    color:0x89949e,
    metalness:0.8,
    roughness:0.32
  });

  const dark=new THREE.MeshStandardMaterial({
    color:0x14191e,
    metalness:0.35,
    roughness:0.74
  });

  const glove=new THREE.MeshStandardMaterial({
    color:0x252b32,
    roughness:0.88
  });

  const glow=new THREE.MeshStandardMaterial({
    color:0x229dcc,
    emissive:0x098fca,
    emissiveIntensity:1.8,
    roughness:0.35
  });

  function part(geo,mat,x,y,z){
    const mesh=new THREE.Mesh(geo,mat);
    mesh.position.set(x,y,z);
    model.add(mesh);
    return mesh;
  }

  function block(mat,x,y,z,w,h,d){
    return part(
      new THREE.BoxGeometry(w,h,d),
      mat,x,y,z
    );
  }

  function housing(points,width,mat){
    const shape=new THREE.Shape();

    shape.moveTo(...points[0]);

    for(const p of points.slice(1)){
      shape.lineTo(...p);
    }

    shape.closePath();

    const geo=new THREE.ExtrudeGeometry(shape,{
      depth:width,
      bevelEnabled:true,
      bevelSize:0.009,
      bevelThickness:0.009,
      bevelSegments:2,
      steps:1
    });

    geo.translate(0,0,-width/2);
    geo.rotateY(Math.PI/2);

    return part(geo,mat,0,0,0);
  }

  /* Main futuristic equipment housing */

  housing([
    [-.30,-.05],
    [-.25,.075],
    [.22,.075],
    [.29,.025],
    [.24,-.065],
    [-.12,-.08]
  ],.14,shell);

  housing([
    [.24,-.048],
    [.28,.048],
    [.57,.055],
    [.64,.015],
    [.60,-.045]
  ],.105,metal);

  housing([
    [-.32,-.045],
    [-.29,.065],
    [-.22,.07],
    [-.20,-.10],
    [-.31,-.105]
  ],.155,dark);

  /* Upper assembly and optical display */

  block(dark,0,.095,-.02,.095,.026,.40);
  block(metal,0,.115,-.12,.072,.035,.08);
  block(dark,0,.15,-.12,.08,.045,.075);
  block(glow,0,.153,-.077,.038,.018,.005);

  /* Lower housing and visual energy emitter */

  block(
    dark,0,-.083,.09,.09,.14,.10
  ).rotation.x=-.22;

  block(dark,0,-.075,-.20,.10,.09,.13);
  block(glow,0,.012,-.642,.073,.034,.012);

  /* Metallic trim and recessed details */

  for(const side of [-1,1]){

    block(
      metal,side*.080,.022,-.035,
      .013,.035,.28
    );

    block(
      glow,side*.088,.015,-.035,
      .008,.012,.14
    );

    for(let i=0;i<5;i++){
      block(
        dark,side*.061,.015,-.31-i*.045,
        .008,.035,.018
      );
    }
  }

  /* Initial gloved hand and sleeve geometry */

  const palm=part(
    new THREE.SphereGeometry(.065,12,8),
    glove,.018,-.13,.095
  );

  palm.scale.set(.83,1.12,1.30);

  const sleeve=part(
    new THREE.CapsuleGeometry(.057,.25,4,10),
    glove,.075,-.245,.22
  );

  sleeve.rotation.x=-.85;
  sleeve.rotation.z=.25;

  const support=part(
    new THREE.SphereGeometry(.058,12,8),
    glove,-.035,-.085,-.30
  );

  support.scale.set(1.05,.72,1.55);

  const arm=part(
    new THREE.CapsuleGeometry(.052,.32,4,10),
    glove,-.115,-.195,-.14
  );

  arm.rotation.x=-.95;
  arm.rotation.z=-.35;

 return model;
}
