// Actual CP3.D4 factory assembly, adapted only at dependency boundary. Requires original asset tree.
const DEFAULT_FACTORY_SECTORS=[
  {id:'Q1',name:'PRODUCTION',color:'#00d7ed',cx:-60,cz:-60},
  {id:'Q2',name:'ASSEMBLY',color:'#ee48bf',cx:60,cz:-60},
  {id:'Q3',name:'POWER SYSTEMS',color:'#27d899',cx:-60,cz:60},
  {id:'Q4',name:'SHIPPING',color:'#f2b64d',cx:60,cz:60}
];
export function buildFactoryExample(THREE,environment,bounds,surface,obstacles=[],{resolveAsset=p=>p,buildFactoryActors=()=>{}}={}){
  const FACTORY_SECTORS=DEFAULT_FACTORY_SECTORS;
  const factorySectorIndex=(x,z)=>(z>=0?2:0)+(x>=0?1:0);
  bounds.half=120;

  const root='images/01_materials/';
  const variationMats=new Set();

  function photo(path,color,roughness,metalness,repeat=1){
    const mat=surface(root+'v05_photoreal/'+path,color,roughness,metalness,repeat,repeat);
    variationMats.add(mat);
    return mat;
  }

  // CP3: a coordinated structural palette, not random wall finishes.

  // CP3.D2: persistent material tint and data-map cache.
  const finishLoader=new THREE.TextureLoader(),finishMaps=new Map();

  function finishMap(path,rx=1,ry=1,color=true){
    const key=path+'|'+rx+'|'+ry+'|'+color;

    if(finishMaps.has(key))return finishMaps.get(key);

    const tex=finishLoader.load(
      resolveAsset(path),undefined,undefined,
      ()=>console.warn('Factory texture unavailable:',path)
    );

    tex.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.repeat.set(rx,ry);

    finishMaps.set(key,tex);
    return tex;
  }

  function finish(path,color,roughness,metalness,rx=1,ry=1){
    return new THREE.MeshStandardMaterial({
      map:finishMap(path,rx,ry),
      color,roughness,metalness
    });
  }

  const slab=finish(
    root+'v05_photoreal/floors/concrete_clean_fine_aggregate_v05b04_diffuse_candidate.png',
    0x999999,0.76,0.02,2,2
  );

  const assemblyFloor=finish(
    root+'v05_photoreal/floors/epoxy_charcoal_scuffed_v05b04_diffuse_candidate.png',
    0xbbbbbb,0.62,0.02,2,2
  );

  const powerFloor=finish(
    root+'v05_photoreal/floors/epoxy_charcoal_scuffed_v05b04_diffuse_candidate.png',
    0xb9b9b9,0.47,0.05,2,2
  );

  const shippingFloor=finish(
    root+'v05_photoreal/floors/concrete_clean_fine_aggregate_v05b04_diffuse_candidate.png',
    0x929292,0.52,0.04,2,2
  );

  const floorMats=[slab,assemblyFloor,powerFloor,shippingFloor];

  const concrete=finish(
    root+'concrete_slab.png',
    0xa0a0a0,0.89,0.02,1,1
  );

  const steel=finish(
    root+'v05_photoreal/walls/steel_brushed_wall_clean_basecolor.png',
    0xb0b0b0,0.52,0.55
  );

  const galvanized=surface(
    root+'v05_photoreal/walls/corrugated_galvanized_wall_diffuse_candidate.png',
    0x83888b,0.85,0.15
  );

  const cladding=finish(
    root+'v05_photoreal/walls/steel_riveted_wall_panel_basecolor.png',
    0x999999,0.59,0.48
  );

  const gateMat=surface('images/02_facades/security_gate.png',0x39454c,0.86,0.15);
  const dark=new THREE.MeshStandardMaterial({color:0x29333b,roughness:0.88,metalness:0.12});
  const safety=new THREE.MeshStandardMaterial({color:0xd99c20,roughness:0.72,metalness:0.12});
  const neon=FACTORY_SECTORS.map(s=>new THREE.MeshBasicMaterial({color:s.color,toneMapped:false}));

  const batches=new Map();
  const boxGeo=new THREE.BoxGeometry(1,1,1);
  const tileGeo=new THREE.PlaneGeometry(12,12);
  tileGeo.rotateX(-Math.PI/2);
  const temp=new THREE.Object3D();

  function batch(geo,mat,x,y,z,w=1,h=1,d=1,angle=0){
    let byMat=batches.get(geo);
    if(!byMat){byMat=new Map();batches.set(geo,byMat);}
    let matrices=byMat.get(mat);
    if(!matrices){matrices=[];byMat.set(mat,matrices);}
    temp.position.set(x,y,z);temp.rotation.set(0,angle,0);temp.scale.set(w,h,d);
    temp.updateMatrix();matrices.push(temp.matrix.clone());
  }

  function obstacle(id,x,z,w,d){
    obstacles.push(Object.freeze({id,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2}));
  }

  function box(id,x,z,w,h,d,mat,y=h/2,solid=true){
    batch(boxGeo,mat,x,y,z,w,h,d);
    if(solid)obstacle(id,x,z,w,d);
  }

  function hash(x,z,salt){
    let n=Math.imul(x+101,73856093)^Math.imul(z+103,19349663)^Math.imul(salt,83492791);
    n=Math.imul(n^(n>>>16),0x45d9f3b);return (n^(n>>>16))>>>0;
  }

  // Retain all eight UV orientations without making eight texture copies.
  const uvGeos=[boxGeo];

  function orientedBox(code){
    if(uvGeos[code])return uvGeos[code];
    const g=boxGeo.clone(),uv=g.getAttribute('uv');
    for(let j=0;j<uv.count;j++){
      let u=uv.getX(j),v=uv.getY(j);
      if(code&4)u=1-u;
      for(let k=0;k<(code&3);k++){const old=u;u=1-v;v=old;}
      uv.setXY(j,u,v);
    }
    uv.needsUpdate=true;uvGeos[code]=g;return g;
  }

  for(let z=0;z<20;z++)for(let x=0;x<20;x++){
    const xx=-114+x*12,zz=-114+z*12;
    const q=factorySectorIndex(xx,zz);
    batch(tileGeo,floorMats[q],xx,-0.035,zz,1,1,1,(hash(x,z,2)%2)*Math.PI);
  }

  // No decorative arena grid on the factory floor.
  for(let i=0;i<4;i++){
    const q=FACTORY_SECTORS[i];
    const light=new THREE.PointLight(i===3?0xffe1b0:0xe3efff,95,42,2);
    light.position.set(q.cx,7,q.cz);environment.add(light);
  }

  let wallSerial=0;

  function wall(axis,fixed,a,b,gate=false){
    const count=gate?1:Math.ceil((b-a)/12);
    for(let i=0;i<count;i++){
      const len=(b-a)/count,t=a+(i+0.5)*len;
      const x=axis==='x'?t:fixed,z=axis==='x'?fixed:t;
      const inside=fixed===0,w=axis==='x'?len:1.4,d=axis==='x'?1.4:len;
      const id='factory-wall-'+wallSerial++;

      if(gate){
        box(id,x,z,w,11.5,d,gateMat);
      }else{
        obstacle(id,x,z,w,d);

        // Upper concrete, lower protected core, flush steel skins and trim.
        const geom=orientedBox((i%2)*4);
        batch(geom,concrete,x,7.36,z,w,8.28,d);
        box('',x,z,axis==='x'?w:1.24,3.1,axis==='x'?1.24:d,concrete,1.55,false);
        box('',x,z,w,0.12,d,dark,3.16,false);

        for(const side of [-1,1]){
          const nx=x+(axis==='z'?side*0.66:0),nz=z+(axis==='x'?side*0.66:0);
          batch(geom,cladding,nx,1.55,nz,axis==='x'?w:0.08,3.1,axis==='x'?0.08:d);
        }
      }

      for(const side of (inside?[-1,1]:[-Math.sign(fixed)])){
        const nx=x+(axis==='z'?side*0.76:0),nz=z+(axis==='x'?side*0.76:0);
        const tint=factorySectorIndex(nx,nz);
        box('',nx,nz,axis==='x'?len:0.12,0.16,axis==='x'?0.12:len,neon[tint],11.40,false);
      }

      if(!gate&&i%2===0){
        const rw=axis==='x'?0.72:1.94,rd=axis==='x'?1.94:0.72;
        box('wall-support-'+wallSerial++,x,z,rw,1.2,rd,cladding);
        box('',x,z,rw,10.08,rd,concrete,6.24,false);
      }
    }
  }

  wall('x',-119.3,-120,0);wall('x',-119.3,0,52);
  wall('x',-119.3,52,68,true);wall('x',-119.3,68,120);
  wall('x',119.3,-120,0);wall('x',119.3,0,120);

  for(const fixed of [-119.3,119.3]){
    wall('z',fixed,-118.6,0);wall('z',fixed,0,118.6);
  }

  for(const axis of ['x','z']){
    wall(axis,0,-118.6,-68);wall(axis,0,-52,-0.7);
    wall(axis,0,0.7,52);wall(axis,0,68,118.6);
  }

  box('factory-center',0,0,1.4,11.5,1.4,steel);
  for(const axis of ['x','z'])for(const t of [-60,60]){
    const x=axis==='x'?t:0,z=axis==='x'?0:t;
    box('',x,z,axis==='x'?16:1.4,2.5,axis==='x'?1.4:16,steel,10.25,false);
    for(const side of [-1,1]){
      const nx=x+(axis==='z'?side*0.76:0),nz=z+(axis==='x'?side*0.76:0);
      box('',nx,nz,axis==='x'?16:0.12,0.16,axis==='x'?0.12:16,neon[factorySectorIndex(nx,nz)],11.40,false);
    }
  }
  box('office-north',-94,-100,16,4,1,concrete);
  box('office-west',-102,-93,1,4,14,concrete);
  box('office-east',-86,-93,1,4,14,concrete);
  box('office-south-a',-98.4,-86,7.2,4,1,concrete);
  box('office-south-b',-89.6,-86,7.2,4,1,concrete);

  const armor=photo('walls/brushed_steel_panel_aged_diffuse_candidate.png',0x687783,0.78,0.25);
  const vent=surface('images/06_props/v05_photoreal/ventilation/louvered_vent_face_diffuse_candidate.png',0x3f4a50,0.82,0.18);
  const hazard=surface(root+'hazard_diamond_plate.png',0xa48237,0.87,0.12);
  const cargo=galvanized;

  const cylinder=new THREE.CylinderGeometry(0.5,0.5,1,16);
  const pipeX=cylinder.clone();pipeX.rotateZ(Math.PI/2);
  const pipeZ=cylinder.clone();pipeZ.rotateX(Math.PI/2);
  function detail(x,z,w,h,d,mat,y){box('',x,z,w,h,d,mat,y,false);}


  for(let i=0;i<2;i++){


    const q=FACTORY_SECTORS[i];
    for(const [dx,dz,w,h,d] of [[-24,-12,8,3,5],[24,14,10,4,6],[-20,27,6,2.5,8],[27,-25,4,5,4]]){
      const x=q.cx+dx,z=q.cz+dz;
      box('equipment-'+wallSerial++,x,z,w,0.45,d,steel);
      detail(x,z,w*0.94,0.15,d*0.94,hazard,0.52);
      if(i===0){
        detail(x,z,w*0.84,h*0.55,d*0.78,armor,0.6+h*0.275);
        detail(x-w*0.24,z,w*0.21,h*0.84,d*0.65,vent,0.6+h*0.42);
        detail(x+w*0.2,z,w*0.29,h*0.7,d*0.64,steel,0.6+h*0.35);
        detail(x,z+d*0.405,w*0.40,0.25,0.12,neon[i],0.6+h*0.32);
        batch(pipeX,dark,x,0.9+h*0.82,z,w*0.70,0.24,0.24);
      }else if(i===1){
        detail(x,z,w*0.79,0.35,d*0.74,vent,0.8);
        for(const sx of [-1,1])for(const sz of [-1,1])detail(x+sx*w*0.36,z+sz*d*0.32,0.28,h,0.28,armor,0.6+h/2);
        for(const sz of [-1,1])detail(x,z+sz*d*0.32,w*0.82,0.36,0.38,steel,h+0.6);
        detail(x,z,w*0.34,0.75,d*0.50,armor,1.35);
        detail(x,z+d*0.32,w*0.74,0.14,0.42,neon[i],h+0.31);
      }else if(i===2){
        const diameter=Math.min(w*0.58,d*0.76);
        batch(cylinder,armor,x,0.6+h*0.5,z,diameter,h,diameter);
        for(const sy of [0.15,0.48,0.81])batch(cylinder,neon[i],x,0.6+h*sy,z,diameter*1.07,0.12,diameter*1.07);
        batch(cylinder,dark,x,h+0.73,z,diameter*0.85,0.25,diameter*0.85);
        detail(x+w*0.37,z,w*0.16,h*0.55,d*0.56,vent,0.6+h*0.275);
      }else{
        for(const sx of [-1,1]){
          const xx=x+sx*w*0.23;
          detail(xx,z,w*0.43,h*0.43,d*0.82,cargo,0.6+h*0.215);
          detail(xx,z,w*0.39,h*0.43,d*0.76,steel,0.6+h*0.66);
          for(const sz of [-1,1])detail(xx,z+sz*d*0.416,w*0.37,0.14,0.09,neon[i],0.6+h*0.3);
        }
      }
    }
  }


  // Reserve retired Q3 and Shipping equipment identifiers.
  wallSerial+=8;


  /* CP3: common ceiling structure and organized utility runs. */
  const roof=surface(root+'v05_photoreal/ceilings/concrete_ceiling_aged_diffuse_candidate.png',0x73777b,0.92,0.02);
  const duct=surface(root+'v05_photoreal/ducts/galvanized_duct_panel_diffuse_candidate.png',0x899298,0.83,0.15);
  const beam=surface(root+'v05_photoreal/architectural/steel_ibeam_panel_diffuse_candidate.png',0x454c53,0.82,0.18);
  const ceilingGeo=new THREE.PlaneGeometry(12,12);
  ceilingGeo.rotateX(Math.PI/2);
  const whiteLight=new THREE.MeshBasicMaterial({color:0xe8f5ff,toneMapped:false});
  const warmLight=new THREE.MeshBasicMaterial({color:0xffe0ab,toneMapped:false});
  box('',0,0,240,0.5,240,dark,11.8,false);
  for(let z=0;z<20;z++)for(let x=0;x<20;x++){
    batch(ceilingGeo,roof,-114+x*12,11.52,-114+z*12);
  }

  // Flange/web/flange I-sections, aligned with the column grid.
  for(let t=-108;t<=108;t+=24){
    detail(0,t,238,0.62,0.24,beam,10.94);
    for(const y of [10.55,11.33])detail(0,t,238,0.16,0.90,beam,y);
    detail(t,0,0.20,0.50,238,beam,10.15);
    for(const y of [9.82,10.48])detail(t,0,0.72,0.16,238,beam,y);
  }

  for(let i=0;i<4;i++){
    const q=FACTORY_SECTORS[i];
    for(const dx of [-36,-12,12,36])for(const dz of [-36,-12,12,36]){
      const x=q.cx+dx,z=q.cz+dz;
      detail(x,z,8.6,0.30,1.10,dark,9.55);
      detail(x,z,8.2,0.08,0.75,i===3?warmLight:whiteLight,9.36);
    }
    for(const dx of [-17,17]){
      const x=q.cx+dx;
      detail(x,q.cz,1.50,0.70,112,duct,9.20);
      for(let dz=-48;dz<=48;dz+=12){
        detail(x,q.cz+dz,1.64,0.79,0.12,steel,9.20);
        for(const side of [-1,1])detail(x+side*0.72,q.cz+dz,0.10,1.65,0.10,dark,10.36);
      }
      for(const dz of [-30,30])detail(x,q.cz+dz,1.3,0.12,1.9,vent,8.79);
    }
    for(const dx of [-28,28]){
      const x=q.cx+dx;
      batch(pipeZ,steel,x,9.05,q.cz,0.38,0.38,112);
      detail(x+1.25,q.cz,0.82,0.13,112,dark,9.1);
      for(let dz=-48;dz<=48;dz+=6){
        detail(x+1.25,q.cz+dz,0.94,0.14,0.12,steel,9.18);
      }
      for(const side of [-1,1])detail(x+1.25+side*0.42,q.cz,0.08,0.30,112,safety,9.26);
    }
  }
  environment.add(new THREE.HemisphereLight(0xc3d8ec,0x34383c,0.24));

  /* ===== CP2.8.2: Physical wayfinding ===== */
  const signGeo=new THREE.PlaneGeometry(1,1);
  function signMaterial(title,subtitle,color){
    const c=document.createElement('canvas');c.width=768;c.height=192;
    const ctx=c.getContext('2d');
    ctx.fillStyle='#101a23';ctx.fillRect(0,0,768,192);
    ctx.strokeStyle=color;ctx.lineWidth=8;ctx.strokeRect(8,8,752,176);
    ctx.fillStyle=color;ctx.fillRect(22,22,10,148);ctx.fillRect(736,22,10,148);
    ctx.textAlign='center';ctx.fillStyle='#eef9ff';ctx.font='bold 48px sans-serif';ctx.fillText(title,384,90,690);
    ctx.fillStyle=color;ctx.font='bold 25px sans-serif';ctx.fillText(subtitle,384,139,690);
    const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({map:tex,toneMapped:false});
  }
  const dept=FACTORY_SECTORS.map(q=>signMaterial(q.id+' / '+q.name,'INDUSTRIAL COMPLEX',q.color));
  function sign(mat,x,y,z,w,h,angle){batch(signGeo,mat,x,y,z,w,h,1,angle);}
  for(const t of [-60,60]){
    detail(t,0,10.4,2.2,1.4,dark,8.3);
    detail(0,t,1.4,2.2,10.4,dark,8.3);
    sign(dept[factorySectorIndex(t,1)],t,8.3,-0.72,10,2,Math.PI);
    sign(dept[factorySectorIndex(t,-1)],t,8.3,0.72,10,2,0);
    sign(dept[factorySectorIndex(1,t)],-0.72,8.3,t,10,2,-Math.PI/2);
    sign(dept[factorySectorIndex(-1,t)],0.72,8.3,t,10,2,Math.PI/2);
  }
  const exitSign=signMaterial('NORTH EXIT','GATE 01 / INDUSTRIAL DISTRICT','#f2b64d');
  sign(exitSign,60,8.1,-118.56,13,2.25,0);
  const officeSign=signMaterial('MAINTENANCE','PEDESTRIAN ACCESS','#00d7ed');
  detail(-94,-86,3.3,0.82,1,dark,3.15);
  sign(officeSign,-94,3.15,-85.47,3.25,0.76,0);
  const highVoltage=surface('images/04_signage/hazards/high_voltage.png',0xe2ad3b,0.85,0.02);
  sign(highVoltage,-36,5.3,0.73,3,3,0);
  const authority=surface('images/04_signage/factions/establishment_emblem.png',0x8596a4,0.8,0.08);
  sign(authority,-60,6.2,-118.30,5,5,0);

  /* CP3: physical travel lanes and Shipping construction. */
  const markGeo=new THREE.PlaneGeometry(1,1);markGeo.rotateX(-Math.PI/2);
  const yellowMark=new THREE.MeshBasicMaterial({color:0xd8a23b});
  const whiteMark=new THREE.MeshBasicMaterial({color:0xd5d9d6});
  const joint=new THREE.MeshBasicMaterial({color:0x30383e,transparent:true,opacity:0.40,depthWrite:false});
  const grate=surface(root+'v05_photoreal/industrial_grates/steel_floor_grate_diffuse_candidate.png',0x30383e,0.88,0.22,1,4);
  for(const q of FACTORY_SECTORS){
    for(const side of [-1,1]){
      for(const end of [-1,1]){
        batch(markGeo,yellowMark,q.cx+side*8,0.006,q.cz+end*34,0.20,1,50);
        batch(markGeo,yellowMark,q.cx+end*34,0.006,q.cz+side*8,50,1,0.20);
      }
    }
    for(let t=-48;t<=48;t+=12){
      batch(markGeo,joint,q.cx+t,-0.026,q.cz,0.055,1,118);
      batch(markGeo,joint,q.cx,-0.025,q.cz+t,118,1,0.055);
    }
  }
  for(const x of [49,71])for(let z=78;z<=114;z+=12){
    // Flush grate surface with shallow channel edging; no open pit.
    batch(markGeo,grate,x,-0.021,z,0.70,1,12);
    for(const side of [-1,1])batch(markGeo,joint,x+side*0.39,-0.018,z,0.09,1,12);
  }
  for(const z of [20,36,82,98]){
    for(const side of [-1,1]){
      batch(markGeo,whiteMark,60+side*0.9,0.012,z,0.30,1,2.65,side*Math.PI/4);
    }
  }

  const faceMats=new Map();
  function faceMaterial(path,cutout=false){
    const key=path+'|'+cutout;
    if(!faceMats.has(key)){
      const mat=surface(path,0x4b5156,0.82,0.05);
      if(cutout)mat.alphaTest=0.25;
      faceMats.set(key,mat);
    }
    return faceMats.get(key);
  }
  function wallFace(path,x,y,z,w,h,angle,cutout=false){
    sign(faceMaterial(path,cutout),x,y,z,w,h,angle);
  }
  const facade='images/02_facades/';
  const props='images/06_props/';
  const brand='images/04_signage/moonskai_labs/';
  function fixture(path,x,y,z,w,h,depth,angle,solid,cutout=false){
    const nx=Math.round(Math.sin(angle)),nz=Math.round(Math.cos(angle));
    const fx=x+nx*depth/2,fz=z+nz*depth/2;
    box('factory-fixture-'+wallSerial++,fx,fz,nx?depth:w,h,nx?w:depth,armor,y,solid);
    wallFace(path,x+nx*(depth+0.025),y,z+nz*(depth+0.025),w,h,angle,cutout);
  }

  // CP3.D3: shared detailed industrial finishes.

  const treadRoot=root+'v10_pbr/diamond_tread_steel/diamond_tread_steel_';

  const tread=finish(
    treadRoot+'basecolor.png',
    0xbdbdbd,.85,.78,2,.45
  );

  tread.normalMap=finishMap(treadRoot+'normal.png',2,.45,false);
  tread.roughnessMap=finishMap(treadRoot+'roughness.png',2,.45,false);
  tread.normalScale.set(.38,.38);

  const wornSteel=finish(
    root+'v05_photoreal/walls/brushed_steel_panel_aged_diffuse_candidate.png',
    0xbdbdbd,.65,.65
  );

  const cabinetSkin=finish(
    root+'v05_photoreal/walls/steel_brushed_wall_clean_basecolor.png',
    0xc2c2c2,.55,.55
  );

  const paintedEquipment=finish(
    root+'v05_photoreal/machinery/crane_safety_yellow_chipped_v05b04_diffuse_candidate.png',
    0xffffff,.66,.28
  );

  const gridSteel=finish(
    root+'v05_photoreal/industrial_grates/steel_bar_grating_basecolor.png',
    0xbebebe,.63,.72
  );

  gridSteel.alphaTest=.48;
  gridSteel.side=THREE.DoubleSide;

  // CP3.D4: shared artistic industrial materials and chamfered solids.
  const arsGeometry=new Map();
  const arsGrain=finishMap(root+'v10_pbr/brushed_titanium/brushed_titanium_normal.png',1,1,false);

  function industrialFinish(color,roughness,metalness,envMapIntensity,map=null,grain=0){
    const mat=new THREE.MeshStandardMaterial({color,roughness,metalness,envMapIntensity,map});
    if(grain>0){mat.normalMap=arsGrain;mat.normalScale.set(grain,grain);}
    return mat;
  }

  const arsSteel=industrialFinish(0xe0e4e8,.32,.94,1.55,cabinetSkin.map,.16);
  const arsEdge=industrialFinish(0xdce2e8,.21,.98,1.60);
  const arsFrame=industrialFinish(0x65717c,.40,.85,1.25);
  const arsDark=industrialFinish(0x151b21,.68,.15,.55);
  const arsPaint=industrialFinish(0x95a9b6,.43,.12,1.0,wornSteel.map,.08);
  const arsWorn=industrialFinish(0xbfc6cb,.46,.76,1.25,wornSteel.map,.13);
  const arsYellow=industrialFinish(0xffffff,.44,.10,1.0,paintedEquipment.map);
  const arsRed=new THREE.MeshStandardMaterial({color:0xa52218,roughness:.32,emissive:0x350904,emissiveIntensity:.65});

  function industrialChamfer(w,h,d,r){
    const half=[w/2,h/2,d/2];
    const b=Math.min(r,...half.map(v=>v*.45));
    const key=[w,h,d,b].join('|');
    if(arsGeometry.has(key))return arsGeometry.get(key);
    const core=half.map(v=>v-b),positions=[],normals=[],uvs=[];

    function face(points){
      const a=points[0],p=points[1],q=points[2];
      const u=p.map((v,i)=>v-a[i]),v=q.map((n,i)=>n-a[i]);
      let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      if(n.reduce((sum,value,i)=>sum+value*a[i],0)<0){points.reverse();n=n.map(value=>-value);}
      const length=Math.hypot(...n);n=n.map(value=>value/length);
      const axis=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));
      const uvAxes=axis===0?[2,1]:axis===1?[0,2]:[0,1];
      for(let j=1;j<points.length-1;j++)for(const point of [points[0],points[j],points[j+1]]){
        positions.push(...point);normals.push(...n);
        uvs.push(...uvAxes.map(k=>point[k]/(2*half[k])+.5));
      }
    }

    // Six broad faces, twelve light-catching edge facets, eight corners.
    for(let a=0;a<3;a++)for(const s of [-1,1]){
      const j=(a+1)%3,k=(a+2)%3;
      face([[-1,-1],[1,-1],[1,1],[-1,1]].map(([t,v])=>{
        const p=[0,0,0];p[a]=s*half[a];p[j]=t*core[j];p[k]=v*core[k];return p;
      }));
    }
    for(let a=0;a<3;a++)for(let j=a+1;j<3;j++)for(const s of [-1,1])for(const t of [-1,1]){
      const k=3-a-j;
      face([[0,-1],[1,-1],[1,1],[0,1]].map(([side,v])=>{
        const p=[0,0,0];p[a]=s*(side?core[a]:half[a]);p[j]=t*(side?half[j]:core[j]);p[k]=v*core[k];return p;
      }));
    }
    for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]){
      const s=[sx,sy,sz];
      face([0,1,2].map(a=>s.map((v,i)=>v*(i===a?half[i]:core[i]))));
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    geo.computeBoundingBox();geo.computeBoundingSphere();
    arsGeometry.set(key,geo);return geo;
  }

  function industrialPart(x,y,z,w,h,d,mat,r=.035){
    batch(industrialChamfer(w,h,d,r),mat,x,y,z);
  }
  const cargoLabels=[
    signMaterial('MACHINE PARTS','STORE / 01','#b2bec8'),
    signMaterial('SERVICE EQUIPMENT','STORE / 02','#eab44c'),
    signMaterial('COMPONENTS','STORE / 03','#a9d4e8')
  ];

  const forkliftLabel=signMaterial(
    'MOONSKAI LABS','FL-01','#f2b64d'
  );

  const workLamp=new THREE.MeshBasicMaterial({
    color:0xffe6b5,
    toneMapped:false
  });

  wallFace(facade+'industrial/v03_garage_door.png',-102,2.15,-118.55,7.8,4.3,0);
  wallFace(facade+'storefronts/v03_industrial_double_door.png',-54,1.6,-118.55,3.6,3.2,0);
  wallFace(facade+'storefronts/v03_roller_shutter.png',31,2.25,-118.55,7.0,4.5,0);
  wallFace(facade+'upper_city/v03_armored_door_a.png',-102,1.65,118.55,3.4,3.3,Math.PI);

  // Frame the actual open maintenance entrance, not the rear wall.
  for(const side of [-1,1])
    detail(-94+side*.88,-86,.14,2.56,1.04,wornSteel,1.28);

  detail(-94,-86,1.90,.16,1.04,wornSteel,2.56);
  fixture(props+'power_and_ventilation/v03_electrical_cabinet.png',-78,1.35,-118.6,2.3,2.5,0.65,0,true,true);
  fixture(props+'power_and_ventilation/v03_open_circuit_cabinet.png',20,1.3,-118.6,2.5,2.6,0.65,0,true,true);
  fixture(props+'power_and_ventilation/v03_green_power_cabinet.png',-78,1.45,118.6,2.0,2.9,0.65,Math.PI,true,true);
  fixture(props+'v05_photoreal/ventilation/fan_housing_panel_diffuse_candidate.png',-102,7.0,-118.6,3.0,3.0,0.45,0,false);
  fixture(props+'v05_photoreal/ventilation/louvered_vent_face_diffuse_candidate.png',31,7.0,-118.6,3.5,2.5,0.45,0,false);
  fixture(props+'power_and_ventilation/v03_dual_fan_hvac.png',-102,7.0,118.6,4.4,3.0,0.55,Math.PI,false,true);
  wallFace(brand+'department_signage/branded_production_clean.png',-78,6.0,-118.55,6,2,0);
  wallFace(brand+'department_signage/branded_assembly_weathered.png',19,5.4,-118.55,6,2,0);
  wallFace(brand+'department_signage/branded_power_systems_clean.png',-78,6.0,118.55,6,2,Math.PI);

  /* CP3.D2: Q3 generator plant, physical machinery and shared PBR finishes. */
  {
    const pbr=root+'v10_pbr/brushed_titanium/brushed_titanium_';
    const grain=finishMap(pbr+'normal.png',1,1,false);
    const rough=finishMap(pbr+'roughness.png',1,1,false);
    const metal=(color,roughness,metalness,envMapIntensity=1)=>new THREE.MeshStandardMaterial({
      color,roughness,metalness,envMapIntensity
    });
    const shell=metal(0x34383d,0.57,0.88,0.85);
    const rim=metal(0xbec1c4,0.82,0.98,1.12);
    rim.normalMap=grain;
    rim.normalScale.set(0.23,0.23);
    rim.roughnessMap=rough;
    const machined=metal(0x96999c,0.44,0.94,1.05);
    const recess=metal(0x101419,0.88,0.24,0.32);
    const frame=metal(0x50555a,0.57,0.74,0.85);
    const yellow=metal(0xe4a623,0.32,0.28,0.86);
    const copper=metal(0xbd7928,0.43,0.76,0.92);
    const panel=metal(0x555b60,0.54,0.40,0.72);
    const platform=metal(0x45494d,0.48,0.62,0.85);
    const lit=new THREE.MeshBasicMaterial({color:0xffe6bc,toneMapped:false});
    const greenLamp=new THREE.MeshBasicMaterial({color:0x48e6a1,toneMapped:false});
    const tinyScreen=new THREE.MeshBasicMaterial({color:0x78cde0,toneMapped:false});
    panel.map=wornSteel.map;
    panel.color.setHex(0xb0b0b0);

    platform.map=wornSteel.map;
    platform.color.setHex(0xbdbdbd);

    platform.normalMap=grain;
    platform.normalScale.set(.20,.20);
    platform.roughnessMap=rough;
    platform.roughness=.75;

    const displayCanvas=document.createElement('canvas');

    displayCanvas.width=256;
    displayCanvas.height=96;

    const dc=displayCanvas.getContext('2d');

    dc.fillStyle='#08171e';
    dc.fillRect(0,0,256,96);

    dc.fillStyle='#a3e3eb';
    dc.font='bold 17px monospace';
    dc.fillText('SYSTEM ONLINE',12,24);

    dc.font='12px monospace';
    dc.fillText('LOAD   STABLE',12,44);

    dc.fillStyle='#1e5566';
    dc.fillRect(12,57,232,12);

    dc.fillStyle='#55d5c3';
    dc.fillRect(12,57,168,12);

    dc.fillStyle='#a3e3eb';
    dc.fillText('STATUS: NORMAL',12,85);

    tinyScreen.map=new THREE.CanvasTexture(displayCanvas);
    tinyScreen.map.colorSpace=THREE.SRGBColorSpace;
    tinyScreen.color.setHex(0xffffff);
    // Shared local contact-shading texture, not a screen-space outline.
    const sc=document.createElement('canvas');
    sc.width=sc.height=128;
    const sx=sc.getContext('2d');
    const grad=sx.createRadialGradient(64,64,8,64,64,63);
    grad.addColorStop(0,'rgba(0,0,0,0.70)');
    grad.addColorStop(0.6,'rgba(0,0,0,0.45)');
    grad.addColorStop(1,'rgba(0,0,0,0)');
    sx.fillStyle=grad;
    sx.fillRect(0,0,128,128);
    const shade=new THREE.MeshBasicMaterial({
      map:new THREE.CanvasTexture(sc),
      transparent:true,
      depthWrite:false,
      polygonOffset:true,
      polygonOffsetFactor:-1
    });

    function contact(x,z,w,d,y){
      batch(markGeo,shade,x,y,z,w,1,d);
    }

    // Lathe profiles are in axial X/radius coordinates.
    // All machine copies share geometry.
    function turned(profile,n=48){
      const g=new THREE.LatheGeometry(
        profile.map(([x,r])=>new THREE.Vector2(r,x)),n
      );
      g.rotateZ(-Math.PI/2);
      return g;
    }

    const body=turned([
      [-4.35,0],[-4.35,1.91],[-4.12,2.06],
      [3.75,2.06],[4.18,1.85],[4.18,0]
    ]);

    const lip=turned([
      [-4.83,1.49],[-4.83,1.89],[-4.72,2.13],
      [-4.55,2.18],[-4.37,2.12],[-4.37,1.49],
      [-4.83,1.49]
    ],64);

    const ring=turned([
      [-0.19,2.02],[-0.13,2.17],[0.13,2.17],
      [0.19,2.02],[0.19,1.99],[-0.19,1.99],
      [-0.19,2.02]
    ]);

    const groove=turned([
      [-0.055,2.07],[-0.055,2.10],
      [0.055,2.10],[0.055,2.07]
    ]);

    const fin=turned([
      [-0.06,2.02],[-0.035,2.14],
      [0.035,2.14],[0.06,2.02]
    ]);

    const hub=turned([
      [-4.97,0],[-4.97,0.34],[-4.87,0.49],
      [-4.63,0.53],[-4.54,0.45],[-4.54,0]
    ],48);

    const bladeShapes=[];

    for(let j=0;j<16;j++){
      const a=j*Math.PI/8,s=new THREE.Shape();
      const p=(r,t)=>[r*Math.sin(t),r*Math.cos(t)];
      const pts=[
        p(.43,a),
        p(1.43,a+.09),
        p(1.43,a+.28),
        p(.43,a+.19)
      ];
      s.moveTo(...pts[0]);
      for(const v of pts.slice(1))s.lineTo(...v);
      s.closePath();
      bladeShapes.push(s);
    }

    const blades=new THREE.ExtrudeGeometry(bladeShapes,{
      depth:0.075,
      bevelEnabled:true,
      bevelThickness:0.025,
      bevelSize:0.018,
      bevelSegments:1,
      steps:1,
      curveSegments:1
    });

    blades.rotateY(Math.PI/2);
    blades.translate(-4.68,0,0);

    const bolt=new THREE.CylinderGeometry(.5,.5,1,6);
    bolt.rotateZ(Math.PI/2);

    const bendPoints=[];

    for(let j=0;j<=12;j++){
      const a=j*Math.PI/24;
      bendPoints.push(new THREE.Vector3(
        5.3+.9*Math.sin(a),
        4.4+.9*(1-Math.cos(a)),
        0
      ));
    }

    const elbow=new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(bendPoints),
      16,.27,12,false
    );

    const genZ=[20,38,84,102],gx=-28,gy=3.48;

    for(let i=0;i<genZ.length;i++){
      const z=genZ[i];

      // Conservative equipment and guard assembly footprint.
      obstacle('q3-generator-'+(i+1),gx-0.5,z,17,11);

      detail(gx,z,13.2,.68,9.2,concrete,.34);

      for(const side of [-1,1]){

        for(let j=0;j<6;j++){
          detail(
            gx-5.5+j*2.2,z+side*4.606,
            2.17,.58,.04,wornSteel,.34
          );
        }

        for(let j=0;j<4;j++){
          detail(
            gx+side*6.606,z-3.45+j*2.3,
            .04,.58,2.27,wornSteel,.34
          );
        }
      }

      detail(gx,z,12.8,.20,8.8,platform,.78);
      contact(gx,z,11.8,7.6,.884);

      for(const dx of [-2.8,2.8]){
        detail(gx+dx,z,1.5,.30,3.8,recess,1.03);
        detail(gx+dx,z,1.28,.37,3.2,frame,1.365);

        for(const dz of [-1.45,1.45]){
          batch(cylinder,machined,gx+dx,1.59,z+dz,.24,.20,.24);
        }
      }

      batch(body,shell,gx,gy,z);
      batch(lip,rim,gx,gy,z);
      batch(pipeX,recess,gx-4.47,gy,z,.11,2.98,2.98);
      batch(blades,machined,gx,gy,z);
      batch(hub,rim,gx,gy,z);

      for(const dx of [-3.65,-2.8,2.8,3.8]){
        batch(ring,rim,gx+dx,gy,z);
        batch(groove,recess,gx+dx+.25,gy,z);
      }

      // Recessed washers and machined fastening bolts.
      for(let j=0;j<16;j++){
        const a=j*Math.PI/8;
        const y=gy+Math.cos(a)*1.88;
        const zz=z+Math.sin(a)*1.88;

        batch(pipeX,recess,gx-4.82,y,zz,.055,.27,.27);
        batch(bolt,machined,gx-4.89,y,zz,.16,.19,.19);
      }

      // Copper cooling bars and metallic casing ribs.
      for(let j=0;j<24;j++){
        const a=j*Math.PI/12;
        const y=gy+2.075*Math.cos(a);
        const zz=z+2.075*Math.sin(a);

        batch(pipeX,copper,gx-1.77,y,zz,1.34,.13,.13);
        batch(pipeX,frame,gx+1.04,y,zz,3.30,.12,.12);
      }

      for(let dx=-.55;dx<=2.65;dx+=.53){
        batch(fin,machined,gx+dx,gy,z);
      }

      // Upper equipment housing.
      detail(gx+1.5,z,4.4,.45,3.5,frame,5.77);
      detail(gx+1.5,z,4.0,.46,3.1,panel,6.225);

      for(let j=0;j<9;j++){
        detail(gx+1.5,z-1.28+j*.32,4.02,.15,.10,recess,6.30);
      }

      sign(
        signMaterial('G'+(i+1),'MAIN GENERATOR UNIT','#e8b443'),
        gx-0.52,6.22,z,2.8,.55,-Math.PI/2
      );

      // Continuous cooling pipe connection.
      batch(pipeX,machined,gx+4.74,4.4,z,1.12,.54,.54);
      batch(elbow,machined,gx,0,z);
      batch(cylinder,machined,gx+6.2,6.45,z,.54,2.30,.54);
      batch(cylinder,yellow,gx+6.2,6.65,z,.77,.19,.77);

      // Maintenance safety rail.
      for(const dz of [-4.2,-1.4,1.4,4.2]){
        batch(cylinder,yellow,gx-7.35,.83,z+dz,.14,1.66,.14);
      }

      for(const y of [.84,1.65]){
        batch(pipeZ,yellow,gx-7.35,y,z,.15,.15,8.4);
      }

      for(const dz of [-4.2,4.2]){
        detail(gx-7.35,z+dz,.46,.16,.46,frame,.08);
      }

      // Raised service grate and stepped access geometry.
      detail(gx,z-4.95,12.0,.46,.88,frame,.23);
      batch(markGeo,grate,gx,.466,z-4.95,11.8,1,.82);

      for(let j=0;j<3;j++){
        const h=(j+1)*.88/3,zz=z+5.34-j*.30;

        detail(gx-4.5,zz,1.35,h,.30,wornSteel,h/2);

        batch(markGeo,tread,gx-4.5,h+.006,zz,1.35,1,.30);

        detail(gx-4.5,zz+.138,1.35,.035,.024,rim,h-.018);
      }

      detail(gx-4.5,z+4.50,1.35,.20,.20,platform,.78);

      detail(gx-6.54,z+3.95,.16,.22,.42,lit,.24);
    }

    // Cooling manifold connects all machines above the equipment zone.
    batch(pipeZ,machined,gx+6.2,7.6,61,.76,.76,82);

    for(const z of genZ){
      batch(pipeZ,frame,gx+6.2,7.6,z,.92,.92,.30);
      detail(gx+6.2,z,.14,1.55,.14,frame,8.65);
    }

      // CP3.D4: reusable switchgear construction with physical highlight edges.
      function gaugeFace(label,reading){
        const c=document.createElement('canvas');c.width=c.height=256;
        const ctx=c.getContext('2d');
        ctx.fillStyle='#e1e3dc';ctx.fillRect(0,0,256,256);
        ctx.strokeStyle='#282e33';ctx.lineWidth=4;
        ctx.beginPath();ctx.arc(128,144,94,.8*Math.PI,2.2*Math.PI);ctx.stroke();
        for(let i=0;i<=20;i++){
          const a=(.8+i*1.4/20)*Math.PI;
          const r=i%5===0?73:84;
          ctx.beginPath();ctx.moveTo(128+r*Math.cos(a),144+r*Math.sin(a));
          ctx.lineTo(128+94*Math.cos(a),144+94*Math.sin(a));ctx.stroke();
        }
        ctx.fillStyle='#252b30';ctx.textAlign='center';ctx.font='bold 26px sans-serif';
        ctx.fillText(label,128,104);
        const a=(.8+reading*1.4)*Math.PI;
        ctx.strokeStyle='#a3261e';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(128,144);
        ctx.lineTo(128+79*Math.cos(a),144+79*Math.sin(a));ctx.stroke();
        ctx.fillStyle='#30363b';ctx.beginPath();ctx.arc(128,144,9,0,Math.PI*2);ctx.fill();
        ctx.font='18px sans-serif';ctx.fillText('POWER SYSTEMS',128,228);
        const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
        return new THREE.MeshBasicMaterial({map:tex});
      }
      const arsGauges=[gaugeFace('V',.64),gaugeFace('A',.42)];

      function cabinetVent(x,y,z){
        industrialPart(x+1.365,y,z,.055,.40,2.04,arsDark,.018);
        for(let n=0;n<5;n++){
          industrialPart(x+1.407,y-.144+n*.072,z,.075,.041,1.94,arsEdge,.012);
        }
      }

      function switchgearDoor(x,z,skin,analog){
        industrialPart(x,2.025,z,2.35,3.65,2.84,skin,.075);
        industrialPart(x+1.195,2.03,z,.09,3.38,2.62,arsFrame,.025);
        industrialPart(x+1.25,2.03,z,.065,3.28,2.52,arsDark,.018);
        industrialPart(x+1.30,2.04,z,.10,3.15,2.38,skin,.035);
        cabinetVent(x,3.36,z);cabinetVent(x,.73,z);

        if(analog){
          for(let n=0;n<2;n++){
            const zz=z+(n-.5)*.76;
            industrialPart(x+1.39,2.87,zz,.11,.64,.66,arsDark,.025);
            industrialPart(x+1.455,2.87,zz,.04,.56,.58,arsEdge,.012);
            sign(arsGauges[n],x+1.482,2.87,zz,.48,.48,Math.PI/2);
          }
        }else{
          industrialPart(x+1.39,2.87,z,.12,.64,1.56,arsDark,.035);
          industrialPart(x+1.46,2.87,z,.05,.54,1.44,arsFrame,.015);
          sign(tinyScreen,x+1.491,2.87,z,1.30,.43,Math.PI/2);
        }
        for(let n=0;n<3;n++){
          const zz=z-.48+n*.48;
          batch(pipeX,arsDark,x+1.38,2.32,zz,.065,.23,.23);
          batch(pipeX,arsEdge,x+1.43,2.32,zz,.055,.19,.19);
          batch(pipeX,[arsRed,yellow,greenLamp][n],x+1.47,2.32,zz,.07,.145,.145);
        }
        for(const dz of [-.25,.25]){
          batch(pipeX,arsFrame,x+1.40,2.02,z+dz,.09,.20,.20);
          industrialPart(x+1.47,2.02,z+dz,.07,.17,.075,arsDark,.018);
        }
        sign(highVoltage,x+1.358,1.49,z-.42,.50,.50,Math.PI/2);
        for(const y of [1.51,1.91]){
          industrialPart(x+1.39,y,z+.96,.08,.12,.18,arsDark,.018);
          industrialPart(x+1.46,y,z+.96,.12,.08,.10,arsEdge,.02);
        }
        industrialPart(x+1.51,1.71,z+.96,.08,.40,.09,arsEdge,.025);
        for(const y of [1.10,3.02]){
          industrialPart(x+1.37,y,z-1.17,.10,.29,.18,arsDark,.018);
          batch(cylinder,arsEdge,x+1.43,y,z-1.17,.11,.31,.11);
        }
        for(const y of [.55,3.54])for(const dz of [-1.09,1.09]){
          batch(pipeX,arsDark,x+1.36,y,z+dz,.025,.095,.095);
          batch(pipeX,arsEdge,x+1.385,y,z+dz,.035,.061,.061);
        }
      }

      for(const [k,z] of genZ.entries()){
        const x=-98,skin=k%2===0?arsSteel:arsPaint;
        obstacle('q3-switchgear-'+k,x,z,3.2,12.4);
        contact(x,z,3.12,12.4,.006);
        industrialPart(x,.10,z,2.8,.20,12.2,arsFrame,.045);
        for(let j=0;j<4;j++){
          const zz=z-4.5+j*3;
          switchgearDoor(x,zz,skin,j===1||j===2);
          batch(cylinder,machined,x,4.82,zz,.22,2.0,.22);
          batch(cylinder,arsEdge,x,4.69,zz,.34,.16,.34);
        }
        batch(pipeZ,machined,x,5.82,z,.48,.48,12.2);
        industrialPart(x,4.30,z,2.8,.72,11.6,arsFrame,.06);
        industrialPart(x,4.68,z,2.86,.12,11.8,arsEdge,.025);
        sign(signMaterial('SWITCHGEAR '+(k+1),'AUTHORIZED PERSONNEL','#e8b443'),
          x+1.412,4.32,z,7.5,.56,Math.PI/2);
      }

    // Cooling pump stations with flanges, motors and connected risers.
    for(const z of [28,92]){
      const x=-81;

      obstacle('q3-pump-'+z,x,z,8.4,6.8);
      detail(x,z,8,.35,6,concrete,.175);
      contact(x,z,7.5,5.5,.354);

      batch(pipeX,shell,x-1.15,1.12,z,3.4,1.64,1.64);

      for(let j=0;j<7;j++){
        batch(pipeX,frame,x-2.5+j*.4,1.12,z,.12,1.76,1.76);
      }

      batch(pipeX,rim,x+.72,1.12,z,.30,1.76,1.76);
      batch(pipeX,frame,x+1.5,1.12,z,1.45,1.5,1.5);

      batch(cylinder,machined,x+1.5,4.65,z,.60,5.90,.60);

      batch(
        pipeX,machined,
        (x+1.5+gx+6.2)/2,7.6,z,
        gx+6.2-(x+1.5),.60,.60
      );

      batch(cylinder,frame,x+1.5,7.6,z,.75,.32,.75);
      batch(cylinder,yellow,x+1.5,2.75,z,.91,.20,.91);

      detail(x-3.2,z+1.5,.85,1.6,.8,panel,.80);
      detail(x-2.75,z+1.5,.04,.35,.5,tinyScreen,1.30);
      // Guard mesh stays inside the established pump footprint.
      sign(gridSteel,x+4.02,1.25,z,6.10,2.10,Math.PI/2);

      for(const dz of [-3.05,0,3.05]){
        detail(x+4.02,z+dz,.18,2.40,.18,wornSteel,1.20);
      }

      for(const y of [.20,2.30])
        detail(x+4.02,z,.14,.13,6.20,wornSteel,y);
    }
  }


  // Q4: column grid with protected bases.
  const columnSign=signMaterial('Q4 / SHIPPING','KEEP AISLES CLEAR','#f2b64d');
  for(const x of [36,84])for(const z of [36,84]){
    box('shipping-column-'+x+'-'+z,x,z,3.4,1.2,3.4,cladding);
    detail(x,z,2.8,9.35,2.8,concrete,5.875);
    detail(x,z,3.1,0.3,3.1,steel,10.40);
    for(const side of [-1,1]){
      detail(x,z+side*1.50,3.1,0.16,0.15,safety,0.88);
      detail(x+side*1.50,z,0.15,0.16,3.1,safety,0.88);
      sign(columnSign,x,3.3,z+side*1.415,2.3,0.65,side===1?0:Math.PI);
    }
  }
  function bollard(id,x,z){
    obstacle(id,x,z,0.72,0.72);
    batch(cylinder,dark,x,0.09,z,0.72,0.18,0.72);
    batch(cylinder,safety,x,0.71,z,0.42,1.24,0.42);
    batch(cylinder,dark,x,1.04,z,0.44,0.22,0.44);
  }

  // Four CLOSED loading bays with real frames and bumper protection.
  const bayCenters=[18,42,90,108];
  for(let i=0;i<bayCenters.length;i++){
    const x=bayCenters[i],doorH=5.8,doorW=8.6;
    const door=i%2===0?'storefronts/v04_rolling_shutter.png':'storefronts/v03_roller_shutter.png';
    box('shipping-door-'+i,x,118.38,doorW,doorH,0.36,dark);
    wallFace(facade+door,x,doorH/2,118.18,doorW,doorH,Math.PI);
    for(const side of [-1,1]){
      box('shipping-jamb-'+i+'-'+side,x+side*4.65,118.10,0.70,6.35,0.90,steel);
      bollard('shipping-bollard-'+i+'-'+side,x+side*5.5,114.5);
    }
    detail(x,118.10,10.0,0.55,0.90,steel,6.08);
    sign(signMaterial('0'+(i+1),'LOADING BAY','#f2b64d'),x,7.5,118.52,5.5,1.35,Math.PI);
  }
  wallFace(brand+'department_signage/branded_shipping_weathered.png',60,8.9,118.52,12,2.9,Math.PI);
  fixture(props+'power_and_ventilation/v04_triple_fan_unit.png',60,7.0,118.6,5.1,1.8,0.55,Math.PI,false,true);

  // CP3.D3: modular shipping cargo and parked forklift.
    function cargoUnit(x,y,z,w,h,d,kind){
      const p=.18,rail=.16;
      const open=kind===3;
      if(open){
        industrialPart(x,y+.08,z,w,.16,d,arsWorn,.025);
        for(const sx of [-1,1])for(const sz of [-1,1]){
          industrialPart(x+sx*(w/2-p/2),y+(h+.16)/2,z+sz*(d/2-p/2),p,h-.16,p,arsFrame,.025);
        }
        for(const s of [-1,1]){
          sign(gridSteel,x,y+h/2,z+s*(d/2-.065),w-2*p,h-.32,s===1?0:Math.PI);
          sign(gridSteel,x+s*(w/2-.065),y+h/2,z,d-2*p,h-.32,s*Math.PI/2);
          industrialPart(x,y+h-rail/2,z+s*(d/2-rail/2),w-2*p,rail,rail,arsWorn,.02);
          industrialPart(x+s*(w/2-rail/2),y+h-rail/2,z,rail,rail,d-2*p,arsWorn,.02);
        }
        for(const dz of [-.22,.22])batch(pipeX,arsWorn,x,y+.39,z+dz*d,w*.72,.42,.42);
        return;
      }

      const mat=[arsWorn,arsYellow,cladding][kind];
      // The body is inset on all six faces; trim is never coplanar with it.
      industrialPart(x,y+h/2,z,w-.20,h-.20,d-.20,mat,.035);
      for(const sx of [-1,1])for(const sz of [-1,1]){
        industrialPart(x+sx*(w/2-p/2),y+h/2,z+sz*(d/2-p/2),p,h,p,arsFrame,.025);
      }
      for(const s of [-1,1]){
        for(const yy of [y+rail/2,y+h-rail/2]){
          industrialPart(x,yy,z+s*(d/2-rail/2),w-2*p,rail,rail,arsFrame,.025);
          industrialPart(x+s*(w/2-rail/2),yy,z,rail,rail,d-2*p,arsFrame,.025);
        }
        sign(cargoLabels[kind],x,y+h*.69,z+s*(d/2-.084),w*.55,h*.21,s===1?0:Math.PI);
        industrialPart(x,y+h*.37,z+s*(d/2-.077),w*.34,.19,.036,arsDark,.015);
        industrialPart(x,y+h*.37,z+s*(d/2-.039),w*.24,.075,.045,arsEdge,.015);
      }
    }

  function rack(x,z,id){
    obstacle(id,x,z,12.5,5.5);

    for(const dx of [-6,0,6])for(const dz of [-2.5,2.5]){
      detail(x+dx,z+dz,.34,7.7,.34,wornSteel,3.85);
      detail(x+dx,z+dz,.48,.55,.48,safety,.275);
    }

    for(const y of [.35,2.95,5.55]){
      detail(x,z,12,.18,5,wornSteel,y);

      for(const dz of [-2.5,2.5])
        detail(x,z+dz,12.4,.22,.27,wornSteel,y);

      for(const dx of [-4.4,-1.5,1.5,4.4]){
        const k=hash(Math.round((x+dx)*10),z,Math.round(y*100));

        if(k%7!==0)
          cargoUnit(x+dx,y+.09,z,2.55,2.05,4.1,k%4);
      }
    }
  }

  for(const x of [24,96])for(const z of [26,40])
    rack(x,z,'shipping-rack-'+x+'-'+z);

  for(const x of [24,96])for(const z of [88,102]){
    obstacle('shipping-cargo-'+x+'-'+z,x,z,10,6);

    const stacked=(x===24&&z===102)||(x===96&&z===88);

    for(const dx of [-2.5,2.5]){
      const k=hash(x+dx*2,z,31);

      cargoUnit(x+dx,0,z,4.8,2.65,5.8,stacked?k%3:k%4);

      if(stacked)
        cargoUnit(x+dx,2.65,z,4.8,2.5,5.8,(k+1)%3);
    }
  }

  const fx=99,fz=76;
  obstacle('shipping-forklift',fx,fz+.4,3,6.4);

  const tireGeo=new THREE.CylinderGeometry(.5,.5,1,32);
  tireGeo.rotateZ(Math.PI/2);

  const tireMat=finish(
    root+'v10_pbr/rubber_grip/rubber_grip_basecolor.png',
    0x474747,.92,.03
  );

  const hoodShape=new THREE.Shape();

  hoodShape.moveTo(-.96,-.55);
  hoodShape.lineTo(.96,-.55);
  hoodShape.quadraticCurveTo(1.12,-.55,1.12,-.39);
  hoodShape.lineTo(1.12,.51);
  hoodShape.quadraticCurveTo(1.12,.67,.96,.67);
  hoodShape.lineTo(-.96,.67);
  hoodShape.quadraticCurveTo(-1.12,.67,-1.12,.51);
  hoodShape.lineTo(-1.12,-.39);
  hoodShape.quadraticCurveTo(-1.12,-.55,-.96,-.55);
  hoodShape.closePath();

  const hoodGeo=new THREE.ExtrudeGeometry(hoodShape,{
    depth:.68,
    bevelEnabled:true,
    bevelSize:.10,
    bevelThickness:.10,
    bevelSegments:2,
    curveSegments:5,
    steps:1
  });

  hoodGeo.rotateX(-Math.PI/2);

  detail(fx,fz,2.4,.54,3.85,paintedEquipment,.75);
  batch(hoodGeo,paintedEquipment,fx,.94,fz-1.34);
  detail(fx,fz,1.84,.12,2.0,tread,1.08);

  for(const [dz,dia] of [[1.26,1.25],[-1.36,.94]])
    for(const side of [-1,1]){

      batch(
        tireGeo,tireMat,
        fx+side*1.16,dia/2,fz+dz,
        .48,dia,dia
      );

      batch(
        pipeX,wornSteel,
        fx+side*1.43,dia/2,fz+dz,
        .12,dia*.57,dia*.57
      );

      for(let j=0;j<6;j++){
        const a=j*Math.PI/3;

        batch(
          pipeX,steel,
          fx+side*1.493,
          dia/2+Math.cos(a)*dia*.17,
          fz+dz+Math.sin(a)*dia*.17,
          .009,.07,.07
        );
      }
    }

  for(const dx of [-.98,.98])for(const dz of [-.84,.94]){
    detail(fx+dx,fz+dz,.18,2.25,.18,dark,2.245);
  }

  for(const dx of [-1.02,1.02])
    detail(fx+dx,fz+.05,.20,.16,2.0,wornSteel,3.43);

  for(let j=0;j<6;j++)
    detail(fx,fz-.82+j*.35,2.14,.12,.12,steel,3.43);

  detail(fx,fz-.48,.74,.18,.70,tireMat,1.50);
  detail(fx,fz-.81,.72,.69,.16,tireMat,1.86);
  detail(fx,fz+.55,1.56,.27,.38,dark,1.72);

  batch(cylinder,steel,fx-.34,1.83,fz+.31,.075,.32,.075);

  const steering=new THREE.TorusGeometry(.23,.027,8,24);
  steering.rotateX(Math.PI/2);

  batch(steering,dark,fx-.34,2.0,fz+.31);

  for(const side of [-1,1]){
    const x=fx+side*.70;

    detail(x,fz+1.76,.24,3.55,.38,dark,1.875);
    detail(x,fz+1.96,.13,3.16,.10,steel,1.80);

    batch(cylinder,wornSteel,fx+side*.42,1.21,fz+1.51,.20,1.68,.20);
    batch(cylinder,steel,fx+side*.42,2.35,fz+1.51,.11,1.10,.11);

    detail(x,fz+2.48,.24,.13,1.96,wornSteel,.18);
    detail(x,fz+1.99,.24,.75,.14,wornSteel,.55);

    detail(fx+side*.82,fz+.94,.27,.20,.22,dark,3.21);
    detail(fx+side*.82,fz+1.06,.21,.13,.04,workLamp,3.21);
  }

  detail(fx,fz+1.76,1.65,.27,.38,wornSteel,.91);
  detail(fx,fz+1.76,1.65,.18,.38,wornSteel,3.53);

  sign(forkliftLabel,fx,1.32,fz-2.122,1.55,.36,Math.PI);


  // Vary appearance within shared batches, without cloning textures.
  const tint=new THREE.Color();
  for(const [geo,byMat] of batches)for(const [mat,matrices] of byMat){
    const mesh=new THREE.InstancedMesh(geo,mat,matrices.length);
    matrices.forEach((matrix,i)=>{
      mesh.setMatrixAt(i,matrix);
      if(variationMats.has(mat)){
        const e=matrix.elements;
        const r=hash(Math.round(e[12]*10),Math.round(e[14]*10),17+Math.round(e[13]*10));
        const v=0.84+(r%17)/100;
        tint.setRGB(v,Math.min(1,v+((r>>>8)%4)/100),Math.min(1,v+((r>>>12)%5)/100));
        mesh.setColorAt(i,tint);
      }
    });
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();environment.add(mesh);
  }

  buildFactoryActors(environment,steel);
  return obstacles;
}
