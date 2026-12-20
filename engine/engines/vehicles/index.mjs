// Moonskai Game Engine Suite 0.1 | vehicles
// Source-derived portable extraction; independent browser qualification pending.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function createVehicleController({x=0,z=0,heading=0,maxSpeed=26,boostMax=1.8,canMove=()=>true,onTurn=()=>{},onBlocked=()=>{}}={}){
 const state={x,z,heading,throttle:0,speed:0,boost:1,bank:0,turnCD:0,repeatTimer:0,lastSide:0,travel:0,snapFrame:false};
 function snap(side,{force=false,minTravel=0}={}){if(side!==-1&&side!==1)return false;if(!force&&(state.turnCD>0||state.travel<minTravel||(state.lastSide===side&&state.repeatTimer>0)))return false;onTurn(state);state.heading+=side*Math.PI/2;state.turnCD=.2;state.repeatTimer=.45;state.lastSide=side;state.travel=0;state.snapFrame=true;state.bank=0;return true;}
 function update(dt,{accelerate=false,brake=false,steer=0,boost=false}={}){if(!Number.isFinite(dt)||dt<0)throw new RangeError('dt');state.turnCD=Math.max(0,state.turnCD-dt);state.repeatTimer=Math.max(0,state.repeatTimer-dt);state.throttle=clamp(state.throttle+(Number(accelerate&&!brake)-Number(brake))*.7*dt,0,1);const target=boost&&!brake?boostMax:1;state.boost+=Math.sign(target-state.boost)*Math.min(Math.abs(target-state.boost),(target>1?2.4:3.2)*dt);const desired=maxSpeed*state.throttle,delta=desired-state.speed;state.speed+=Math.sign(delta)*Math.min(Math.abs(delta),(delta<0?32:16)*dt);steer=clamp(steer,-1,1);if(state.snapFrame){steer=0;state.snapFrame=false;}if(steer){onTurn(state);state.heading+=steer*2.1*dt;}state.bank+=(-steer*.22-state.bank)*(1-Math.exp(-10*dt));const distance=state.speed*state.boost*dt,b={x:state.x+Math.cos(state.heading)*distance,z:state.z+Math.sin(state.heading)*distance};if(distance>0){if(canMove(state,b)){state.x=b.x;state.z=b.z;state.travel+=distance;}else{state.speed=0;state.throttle=0;state.boost=1;onBlocked(state);}}return state;}
 return {state,snap,update};
}
export function buildSculptedRacer(THREE,colorHex=0x00f0ff){
  const g = new THREE.Group();

  const armor=new THREE.MeshStandardMaterial({
    color:0x62788b, metalness:0.62, roughness:0.32,
    envMapIntensity:1.25
  });
  const titanium=new THREE.MeshStandardMaterial({
    color:0xa1b2c2, metalness:0.78, roughness:0.27,
    envMapIntensity:1.3
  });
  const carbon=new THREE.MeshStandardMaterial({
    color:0x26303c, metalness:0.24, roughness:0.48,
    envMapIntensity:0.8
  });
  const glass=new THREE.MeshPhysicalMaterial({
    color:0x244969, metalness:0.32, roughness:0.16,
    clearcoat:1, clearcoatRoughness:0.08,
    envMapIntensity:1.15
  });
  const neon=new THREE.MeshStandardMaterial({
    color:colorHex, emissive:colorHex, emissiveIntensity:1.6,
    metalness:0.15, roughness:0.25
  });
  const core=new THREE.MeshBasicMaterial({
    color:new THREE.Color(colorHex).lerp(new THREE.Color(0xffffff),0.65)
  });
  const seam=new THREE.MeshStandardMaterial({
    color:0x080c12, roughness:0.7
  });

  const exhaustMaterial=new THREE.ShaderMaterial({
    uniforms:{
      uTime:{value:0},
      uBoost:{value:0},
      uColor:{value:new THREE.Color(colorHex)}
    },
    vertexShader:`
      varying vec2 vUv;
      void main(){
        vUv=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      uniform float uTime;
      uniform float uBoost;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main(){
        float fade=pow(max(0.0,1.0-vUv.y),1.8);
        float pulse=0.84+0.16*sin(vUv.y*24.0-uTime*25.0);
        vec3 hot=mix(uColor,vec3(1.0),0.55*fade);
        gl_FragColor=vec4(hot,fade*pulse*(0.36+0.32*uBoost));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent:true,
    depthWrite:false,
    blending:THREE.AdditiveBlending,
    side:THREE.DoubleSide
  });
  g.userData.exhaustMaterial=exhaustMaterial;
  g.userData.exhausts=[];

  function mesh(geometry, material, x=0, y=0, z=0){
    const obj = new THREE.Mesh(geometry, material);
    obj.position.set(x,y,z);
    g.add(obj);
    return obj;
  }

  function box(w,h,d,x,y,z,material){
    return mesh(
      new THREE.BoxGeometry(w,h,d),
      material,x,y,z
    );
  }

  function loft(rings, material){
    const positions = [];
    const count = rings[0].length;

    function triangle(a,b,c){
      positions.push(...a,...b,...c);
    }

    for(let j=0;j<rings.length-1;j++){
      for(let i=0;i<count;i++){
        const k = (i+1)%count;
        triangle(rings[j][i],rings[j][k],rings[j+1][k]);
        triangle(rings[j][i],rings[j+1][k],rings[j+1][i]);
      }
    }

    for(let i=1;i<count-1;i++){
      triangle(rings[0][0],rings[0][i+1],rings[0][i]);
      const end = rings[rings.length-1];
      triangle(end[0],end[i],end[i+1]);
    }

    const geo = new THREE.BufferGeometry();

    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(positions,3)
    );

    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    return mesh(geo,material);
  }

  function section(z,w,b,t,x=0){
    return [
      [x-w*0.72,b,z],
      [x+w*0.72,b,z],
      [x+w,b+0.07,z],
      [x+w,t-0.07,z],
      [x+w*0.72,t,z],
      [x-w*0.72,t,z],
      [x-w,t-0.07,z],
      [x-w,b+0.07,z]
    ];
  }

  function panel(points,thickness,material){
    const low = points.map(
      p=>[p[0],p[1]-thickness,p[2]]
    );

    const high = points.map(
      p=>[p[0],p[1],p[2]]
    );

    return loft([low,high],material);
  }

  function strip(points,width,material){
    for(let i=0;i<points.length-1;i++){
      const a = new THREE.Vector3(...points[i]);
      const b = new THREE.Vector3(...points[i+1]);
      const delta = b.clone().sub(a);

      const light = mesh(
        new THREE.BoxGeometry(
          width,width,delta.length()+0.012
        ),
        material
      );

      light.position.copy(a).add(b).multiplyScalar(0.5);

      light.quaternion.setFromUnitVectors(
        new THREE.Vector3(0,0,1),
        delta.normalize()
      );
    }
  }

  /* Low-profile structural underbody */

  loft([
    section(-1.66,0.09,0.11,0.26),
    section(-1.10,0.40,0.08,0.30),
    section(-0.10,0.62,0.06,0.34),
    section( 0.90,0.65,0.06,0.34),
    section( 1.46,0.48,0.10,0.29)
  ],carbon);

  /* Sculpted primary metallic chassis */

  loft([
    section(-1.72,0.065,0.21,0.29),
    section(-1.38,0.22,0.18,0.37),
    section(-0.78,0.44,0.17,0.49),
    section( 0.00,0.59,0.16,0.55),
    section( 0.74,0.63,0.16,0.53),
    section( 1.35,0.48,0.18,0.40)
  ],armor);

  /* Raised armored nose */

  panel([
    [-0.065,0.30,-1.73],
    [ 0.065,0.30,-1.73],
    [ 0.30,0.48,-0.65],
    [-0.30,0.48,-0.65]
  ],0.045,titanium);

  /* Sculpted cockpit canopy */

  loft([
    section(-0.88,0.10,0.46,0.48),
    section(-0.54,0.23,0.48,0.65),
    section(-0.12,0.30,0.52,0.80),
    section( 0.35,0.31,0.52,0.79),
    section( 0.68,0.23,0.50,0.66),
    section( 0.93,0.14,0.43,0.49)
  ],glass);

  /* Twin wing assemblies and propulsion units */

  for(const s of [-1,1]){

    /* Swept structural wing */

    panel([
      [s*0.35,0.38,-0.88],
      [s*0.87,0.27,-0.32],
      [s*1.22,0.21, 0.70],
      [s*1.17,0.25, 1.25],
      [s*0.50,0.40, 0.95]
    ],0.13,carbon);

    /* Layered upper wing armor */

    panel([
      [s*0.40,0.44,-0.77],
      [s*0.83,0.34,-0.25],
      [s*1.15,0.28, 0.72],
      [s*1.09,0.32, 1.13],
      [s*0.54,0.45, 0.87]
    ],0.065,armor);

    /* Metallic wing reinforcement */

    panel([
      [s*0.63,0.40,-0.30],
      [s*0.84,0.36,-0.12],
      [s*1.13,0.30, 0.73],
      [s*0.98,0.34, 0.65]
    ],0.035,titanium);

    /* Integrated wing lighting */

    strip([
      [s*0.48,0.455,-0.61],
      [s*0.86,0.365,-0.12],
      [s*1.16,0.310, 0.73],
      [s*1.10,0.345, 1.13]
    ],0.032,neon);

    /* Longitudinal chassis lighting */

    strip([
      [s*0.10,0.315,-1.53],
      [s*0.25,0.405,-1.05],
      [s*0.46,0.515,-0.38],
      [s*0.57,0.555, 0.36]
    ],0.027,neon);

    /* Cockpit perimeter lighting */

    strip([
      [s*0.10,0.490,-0.88],
      [s*0.23,0.500,-0.54],
      [s*0.30,0.535,-0.12],
      [s*0.31,0.535, 0.35],
      [s*0.23,0.515, 0.68],
      [s*0.14,0.460, 0.93]
    ],0.014,neon);

    /* Recessed lateral intake housing */

    box(
      0.32,0.10,0.44,
      s*0.68,0.385,0.33,carbon
    );

    for(let i=0;i<5;i++){
      box(
        0.29,0.025,0.026,
        s*0.68,0.447,0.17+i*0.075,
        titanium
      );
    }

    /* Independent rear propulsion housing */

    const x = s*0.48;

    loft([
      section(0.42,0.16,0.13,0.38,x),
      section(0.82,0.25,0.10,0.47,x),
      section(1.30,0.28,0.09,0.49,x),
      section(1.58,0.24,0.12,0.44,x)
    ],armor);

    /* Dark exhaust recess */

    loft([
      section(1.575,0.205,0.15,0.41,x),
      section(1.60,0.205,0.15,0.41,x)
    ],carbon);

    /* Luminous exhaust aperture */

    loft([
      section(1.602,0.164,0.185,0.375,x),
      section(1.615,0.164,0.185,0.375,x)
    ],neon);

    box(
      0.225,0.075,0.012,
      x,0.28,1.623,core
    );

    const exhaustGeo=new THREE.CylinderGeometry(0.025,0.115,0.9,16,1,true);
    exhaustGeo.rotateX(Math.PI/2);
    exhaustGeo.translate(0,0,0.45);
    const plume=mesh(exhaustGeo,exhaustMaterial,x,0.28,1.64);
    g.userData.exhausts.push(plume);

    /* Exhaust reinforcement bars */

    box(
      0.025,0.16,0.025,
      x-0.075,0.28,1.635,carbon
    );

    box(
      0.025,0.16,0.025,
      x+0.075,0.28,1.635,carbon
    );

    /* Rear stabilizer fin */

    panel([
      [s*0.83,0.35,0.51],
      [s*0.93,0.57,0.86],
      [s*0.97,0.55,1.22],
      [s*0.85,0.34,1.22]
    ],0.045,titanium);

    strip([
      [s*0.93,0.58,0.86],
      [s*0.97,0.56,1.22]
    ],0.025,neon);

    /* Body panel seams */

    strip([
      [s*0.39,0.48,-0.48],
      [s*0.52,0.54,0.06],
      [s*0.56,0.54,0.43]
    ],0.013,seam);

    /* Underside anti-gravity emitters */

    box(
      0.32,0.07,0.85,
      s*0.48,0.045,0.42,carbon
    );

    box(
      0.22,0.025,0.68,
      s*0.48,0.001,0.42,neon
    );

  }

  /* Illuminated central nose detail */

  strip([
    [-0.064,0.312,-1.70],
    [0,0.322,-1.74],
    [0.064,0.312,-1.70]
  ],0.028,neon);

  /* Central rear structural assembly */

  box(0.32,0.19,0.24,0,0.25,1.35,carbon);

  for(let i=0;i<4;i++){
    box(
      0.22,0.018,0.025,
      0,0.20+i*0.035,1.478,titanium
    );
  }

  /* Ensure consistent surface visibility */

  g.traverse(obj=>{
    if(obj.isMesh){
      obj.material.side = THREE.DoubleSide;
    }
  });

  /* Match the existing vehicle placement */

  g.position.set(0,0,0);

  return g;
}
export function updateRacerVisual(THREE,ent){
  const mesh=ent.ship;
  mesh.position.copy(ent.pos).add(new THREE.Vector3(0,0.6,0));
  mesh.rotation.y=Math.atan2(-ent.dir.x,-ent.dir.z);
  mesh.rotation.z=ent.bank||0;

  const thrust=THREE.MathUtils.clamp((ent.boost-1)/0.8,0,1);
  const exhaust=mesh.userData.exhaustMaterial;
  exhaust.uniforms.uTime.value=performance.now()*0.001;
  exhaust.uniforms.uBoost.value=thrust;
  for(const plume of mesh.userData.exhausts){
    plume.visible=ent.alive;
    plume.scale.z=0.65+thrust*0.85;
  }
}
