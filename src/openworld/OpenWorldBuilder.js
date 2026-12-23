// Dragon Fighter v8.0 — Expansive 2,400m x 2,400m Multi-Biome Open World (Villages, Castles, Forests, Cliffs, Mountains & Rivers)
import * as THREE from 'three';

export const WORLD_SIZE = 2200;
export const WATER_LEVEL = 2.5;

// Smooth deterministic terrain heightmap covering valleys, lake, castle plateau, villages, cliffs & alpine peaks
export function getTerrainHeight(x, z) {
  // Distance from world center
  const r = Math.hypot(x, z);

  // Base rolling hills & layered mountain ridges
  const broad = Math.sin(x * 0.0042) * Math.cos(z * 0.0042) * 28
              + Math.sin(x * 0.009 + 1.2) * Math.sin(z * 0.0085 - 0.6) * 14
              + Math.cos((x + z) * 0.0031) * 18;
  const ridge = Math.abs(Math.sin(x * 0.0065 - z * 0.0045)) * 22;
  const detail = Math.sin(x * 0.032) * Math.cos(z * 0.029) * 2.2;

  let h = 14 + broad * 0.65 + ridge * 0.55 + detail;

  // Dramatic outer mountain ring & sheer coastal cliffs beyond r = 680
  if (r > 620) {
    const t = Math.min(1, (r - 620) / 420);
    const peakNoise = 0.65 + 0.35 * Math.sin(Math.atan2(z, x) * 9.0 + r * 0.01);
    h += t * t * 155 * peakNoise;
  }

  // Central Sparkling Lake & Winding River Valley (carved gently down to WATER_LEVEL - 4)
  const lakeDist = Math.hypot(x - 10, z - 80);
  if (lakeDist < 185) {
    const t = 1 - lakeDist / 185;
    const smooth = t * t * (3 - 2 * t);
    h = h * (1 - smooth) + (-3.5) * smooth;
  }
  // Winding river flowing south-west from the lake
  const riverCenterX = -40 + Math.sin(z * 0.012) * 75;
  if (z > 120 && z < 750) {
    const rd = Math.abs(x - riverCenterX);
    if (rd < 44) {
      const t = 1 - rd / 44;
      const smooth = t * t * (3 - 2 * t);
      h = h * (1 - smooth) + (-2.2) * smooth;
    }
  }

  // Flat Walkable Landmarks & Village Plazas (smoothly blended plateaus!)
  const plateaus = [
    // 1. Emberhearth Starter Village (south-east of lake, gentle green meadow)
    { cx: 185, cz: 195, rad: 82, blend: 55, targetH: 13.0 },
    // 2. Highland Citadel Castle (commanding northern cliff plateau!)
    { cx: 0, cz: -310, rad: 92, blend: 68, targetH: 52.0 },
    // 3. Jade Cliff Sanctuary (eastern mountain terrace)
    { cx: 440, cz: -140, rad: 78, blend: 58, targetH: 46.0 },
    // 4. Frosthold Alpine Outpost (north-western snowy ridge)
    { cx: -420, cz: -280, rad: 74, blend: 56, targetH: 64.0 },
    // 5. Solar Quetzal Pyramid Mesa (south-western canyon mesa)
    { cx: -380, cz: 310, rad: 80, blend: 58, targetH: 34.0 },
  ];

  for (const p of plateaus) {
    const d = Math.hypot(x - p.cx, z - p.cz);
    if (d < p.rad + p.blend) {
      const t = d <= p.rad ? 1 : 1 - (d - p.rad) / p.blend;
      const smooth = t * t * (3 - 2 * t);
      h = h * (1 - smooth) + p.targetH * smooth;
    }
  }

  return h;
}

export const LANDMARKS = [
  { id: 'emberhearth', name: 'Emberhearth Village', x: 185, z: 195, hasMarket: true, color: '#ffaa44' },
  { id: 'citadel',     name: 'Highland Citadel Castle', x: 0, z: -310, hasMarket: true, color: '#ffe078' },
  { id: 'jade_cliff',  name: 'Jade Cliff Sanctuary', x: 440, z: -140, hasMarket: true, color: '#44ffaa' },
  { id: 'frosthold',   name: 'Frosthold Outpost', x: -420, z: -280, hasMarket: true, color: '#66ddff' },
  { id: 'sun_mesa',    name: 'Solar Pyramid Mesa', x: -380, z: 310, hasMarket: false, color: '#ffcc33' },
];

export class OpenWorldBuilder {
  constructor(scene, texLoader, gltfLoader) {
    this.scene = scene;
    this.texLoader = texLoader;
    this.gltfLoader = gltfLoader;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.colliders = []; // { x, z, r } cylindrical obstacle colliders for walking & crawling
    this.marketZones = []; // { x, z, r, name }
    this.relics = []; // collectible golden relics & sky rings
    this.clouds = [];
    this.waterMeshes = [];
    this.flickerLights = [];
    this.villagers = [];
    this.skyMesh = null;

    this._initMaterials();
    this._buildSkyAndLighting();
    this._buildTerrain();
    this._buildWater();
    this._buildClouds();
    this._buildVillagesAndCastles();
    this._buildForests();
    this._buildRelicsAndSkyRings();
  }

  _loadTex(path, rx = 1, ry = 1, isColor = true) {
    const t = this.texLoader.load(path);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  _initMaterials() {
    this.matStone = new THREE.MeshStandardMaterial({
      map: this._loadTex('./assets/textures/tex_castle_ashlar_albedo.jpg', 2, 2),
      normalMap: this._loadTex('./assets/textures/tex_castle_ashlar_normal.jpg', 2, 2, false),
      roughness: 0.78, metalness: 0.12,
    });
    this.matTimber = new THREE.MeshStandardMaterial({
      map: this._loadTex('./assets/textures/tex_norse_stave_albedo.jpg', 2, 2),
      normalMap: this._loadTex('./assets/textures/tex_norse_stave_normal.jpg', 2, 2, false),
      roughness: 0.72, metalness: 0.1,
    });
    this.matPlaster = new THREE.MeshStandardMaterial({ color: 0xe6dac4, roughness: 0.86, metalness: 0.04 });
    this.matRoofRed = new THREE.MeshStandardMaterial({ color: 0x7b2b1e, roughness: 0.76, metalness: 0.08 });
    this.matRoofSlate = new THREE.MeshStandardMaterial({ color: 0x32404f, roughness: 0.72, metalness: 0.18 });
    this.matRoofJade = new THREE.MeshStandardMaterial({ color: 0x1d6852, roughness: 0.55, metalness: 0.22 });
    this.matGold = new THREE.MeshStandardMaterial({ color: 0xf4c44e, roughness: 0.24, metalness: 0.88, emissive: 0x6b4508, emissiveIntensity: 0.35 });
    this.matWarmGlow = new THREE.MeshBasicMaterial({ color: 0xffbe62 });
    this.matAwningA = new THREE.MeshStandardMaterial({ color: 0xb8281c, roughness: 0.75 });
    this.matAwningB = new THREE.MeshStandardMaterial({ color: 0x1f5c8a, roughness: 0.75 });
    this.matCobble = new THREE.MeshStandardMaterial({
      map: this._loadTex('./assets/textures/tex_fortress_stone_albedo.jpg', 8, 8),
      normalMap: this._loadTex('./assets/textures/tex_fortress_stone_normal.jpg', 8, 8, false),
      roughness: 0.82, metalness: 0.08,
    });
    this.matGrassDetail = this._loadTex('./assets/textures/tex_highland_valley_albedo.jpg', 46, 46);
    this.matGrassNormal = this._loadTex('./assets/textures/tex_highland_valley_normal.jpg', 46, 46, false);

    // Studio-rendered crossed-card tree sprites
    this.treeMats = {
      alpine: this._makeSpriteMat('./assets/fantasy/tree_alpine_pine.png'),
      cherry: this._makeSpriteMat('./assets/fantasy/tree_cherry_blossom.png'),
      jungle: this._makeSpriteMat('./assets/fantasy/tree_jungle_canopy.png'),
      snow:   this._makeSpriteMat('./assets/fantasy/tree_nordic_snow_pine.png'),
    };
  }

  _makeSpriteMat(path) {
    const tex = this.texLoader.load(path);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
      map: tex, transparent: true, alphaTest: 0.35, roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide,
    });
  }

  _buildSkyAndLighting() {
    const skyTex = this.texLoader.load('./assets/textures/sky_dragon_realm.jpg');
    skyTex.colorSpace = THREE.SRGBColorSpace;
    this.skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1450, 36, 24),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    this.scene.add(this.skyMesh);

    this.scene.fog = new THREE.FogExp2(0x9cb8cf, 0.00072);

    const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x3b4a2e, 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d4, 2.35);
    sun.position.set(240, 320, 180);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 950;
    const d = 280;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
    this.sunLight = sun;
  }

  _buildTerrain() {
    const segs = 190;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cSand = new THREE.Color(0xc9b48a);
    const cGrass = new THREE.Color(0x4b7a38);
    const cMeadow = new THREE.Color(0x618c42);
    const cCliff = new THREE.Color(0x5d5852);
    const cSnow = new THREE.Color(0xeef5fc);
    const cMesa = new THREE.Color(0x9a6d46);
    const tmpC = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      // Compute approximate slope for natural cliff rock blending
      const hx = getTerrainHeight(x + 4, z);
      const hz = getTerrainHeight(x, z + 4);
      const slope = Math.hypot(hx - y, hz - y) / 4;

      if (y < WATER_LEVEL + 2.8) {
        tmpC.copy(cSand);
      } else if (x < -220 && z > 140 && y < 55) {
        tmpC.copy(cMesa).lerp(cCliff, Math.min(1, slope * 1.1));
      } else if (y > 60 || (x < -280 && z < -150 && y > 48)) {
        const snowT = Math.min(1, Math.max(0, (y - 54) / 22));
        tmpC.copy(cCliff).lerp(cSnow, snowT * (slope < 0.7 ? 1 : 0.35));
      } else if (slope > 0.55) {
        tmpC.copy(cGrass).lerp(cCliff, Math.min(1, (slope - 0.55) * 1.7));
      } else {
        const n = 0.5 + 0.5 * Math.sin(x * 0.02 + z * 0.018);
        tmpC.copy(cGrass).lerp(cMeadow, n);
      }
      colors[i * 3] = tmpC.r;
      colors[i * 3 + 1] = tmpC.g;
      colors[i * 3 + 2] = tmpC.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.matGrassDetail,
      normalMap: this.matGrassNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.88,
      metalness: 0.04,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  _buildWater() {
    // Shimmering GLSL water sheet across central lake & river basin
    const geo = new THREE.PlaneGeometry(980, 1200, 64, 64);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uDeepColor: { value: new THREE.Color(0x0d455e) },
        uShallowColor: { value: new THREE.Color(0x2692a6) },
        uFoamColor: { value: new THREE.Color(0xdbf4ff) },
        uSunDir: { value: new THREE.Vector3(240, 320, 180).normalize() },
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(p.x * 0.045 + uTime * 1.35) * 0.22
                     + cos(p.z * 0.038 - uTime * 1.1) * 0.18;
          p.y += wave;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uFoamColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vec2 p = vWorldPos.xz * 0.035;
          float r1 = sin(p.x * 2.1 + uTime * 1.2 + cos(p.y * 1.7 - uTime * 0.8));
          float r2 = cos(p.y * 2.6 - uTime * 1.5 + sin(p.x * 1.4 + uTime * 0.9));
          float ripple = (r1 + r2) * 0.5;
          vec3 n = normalize(vec3(ripple * 0.14, 1.0, (r1 - r2) * 0.14));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
          vec3 baseCol = mix(uDeepColor, uShallowColor, 0.45 + 0.35 * fresnel + 0.12 * ripple);
          vec3 halfDir = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(n, halfDir), 0.0), 72.0) * 0.85;
          float foam = smoothstep(0.76, 0.96, ripple) * 0.18;
          vec3 col = baseCol + uFoamColor * (spec + foam);
          gl_FragColor = vec4(col, 0.88);
        }
      `,
    });
    const water = new THREE.Mesh(geo, mat);
    water.position.set(0, WATER_LEVEL, 240);
    this.group.add(water);
    this.waterMeshes.push(water);
  }

  _buildClouds() {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 1.0, metalness: 0.0, transparent: true, opacity: 0.78,
    });
    const puffGeo = new THREE.SphereGeometry(1, 12, 10);
    for (let i = 0; i < 28; i++) {
      const grp = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        m.position.set((p - 1) * 18, (p % 2) * 4, (Math.random() - 0.5) * 12);
        m.scale.set(22 + Math.random() * 14, 7 + Math.random() * 4, 16 + Math.random() * 10);
        grp.add(m);
      }
      grp.position.set((Math.random() - 0.5) * 1600, 175 + Math.random() * 75, (Math.random() - 0.5) * 1600);
      this.group.add(grp);
      this.clouds.push({ grp, speed: 3.5 + Math.random() * 4.5 });
    }
  }

  _addCottage(x, z, rotY = 0, roofMat = this.matRoofRed) {
    const y = getTerrainHeight(x, z);
    const grp = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.4, 6.2), this.matPlaster);
    base.position.y = 2.2;
    base.castShadow = true; base.receiveShadow = true;

    // Deep stone foundation plinth so no corner ever floats on hillside slopes
    const trim = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.6, 6.6), this.matStone);
    trim.position.y = -1.1;

    // Pitched roof (4-sided cone rotated 45 deg)
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 3.4, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 6.0;
    roof.castShadow = true;

    // Chimney
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.6, 0.95), this.matStone);
    chim.position.set(1.8, 6.4, -1.0);

    // Warm glowing windows & oak door
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 0.18), this.matTimber);
    door.position.set(0, 1.35, 3.12);
    for (const wx of [-2.1, 2.1]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.16), this.matWarmGlow);
      win.position.set(wx, 2.6, 3.12);
      grp.add(win);
    }

    grp.add(base, trim, roof, chim, door);
    grp.position.set(x, y - 0.25, z);
    grp.rotation.y = rotY;
    this.group.add(grp);
    this.colliders.push({ x, z, r: 4.4 });
  }

  _addMarketStall(x, z, rotY, awningMat, labelName) {
    const y = getTerrainHeight(x, z);
    const grp = new THREE.Group();
    // Wooden counter + 4 corner posts + pitched awning + glowing lantern
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.6, 3.4), this.matStone);
    plinth.position.y = -1.25;
    grp.add(plinth);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.15, 2.6), this.matTimber);
    counter.position.y = 0.58;
    const postGeo = new THREE.CylinderGeometry(0.11, 0.12, 3.4, 10);
    for (const [px, pz] of [[-2.6, -1.1], [2.6, -1.1], [-2.6, 1.1], [2.6, 1.1]]) {
      const p = new THREE.Mesh(postGeo, this.matTimber);
      p.position.set(px, 1.7, pz);
      grp.add(p);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.22, 3.4), awningMat);
    awning.position.set(0, 3.45, 0);
    awning.rotation.x = 0.16;

    // Merchant NPC standing behind stall
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.45, 12), this.matAwningB);
    body.position.set(0, 1.0, -0.7);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), new THREE.MeshStandardMaterial({ color: 0xe6b898, roughness: 0.7 }));
    head.position.set(0, 1.95, -0.7);

    // Floating golden dragon-market beacon ring overhead
    const beacon = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.08, 10, 22), this.matGold);
    beacon.position.set(0, 4.9, 0);
    const light = new THREE.PointLight(0xffb44c, 6, 18, 1.5);
    light.position.set(0, 3.0, 0.8);
    this.flickerLights.push({ light, base: 6, phase: x });

    grp.add(counter, awning, body, head, beacon, light);
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    this.group.add(grp);

    this.colliders.push({ x, z, r: 2.5 });
    this.marketZones.push({ x, z, r: 9.5, name: labelName, beacon });
  }

  _addVillager(x, z, tunicColor) {
    const y = getTerrainHeight(x, z);
    const grp = new THREE.Group();
    const tunic = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.38, 1.25, 12),
      new THREE.MeshStandardMaterial({ color: tunicColor, roughness: 0.78 })
    );
    tunic.position.y = 0.85;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xe8bc9c, roughness: 0.72 })
    );
    head.position.y = 1.68;
    grp.add(tunic, head);
    grp.position.set(x, y, z);
    this.group.add(grp);
    this.villagers.push({ grp, baseX: x, baseZ: z, phase: Math.random() * 6.28, rad: 3.5 + Math.random() * 4.5 });
  }

  _addCastleWallSegment(ax, az, bx, bz, height = 10) {
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const len = Math.hypot(bx - ax, bz - az);
    const ang = Math.atan2(bx - ax, bz - az);
    const my = getTerrainHeight(mx, mz);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.4, height, len), this.matStone);
    wall.position.set(mx, my + height / 2 - 1.5, mz);
    wall.rotation.y = ang;
    wall.castShadow = true; wall.receiveShadow = true;
    this.group.add(wall);
  }

  _addTower(x, z, r = 4.2, h = 18) {
    const y = getTerrainHeight(x, z);
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 1.06, h, 20), this.matStone);
    body.position.y = h / 2 - 1.5;
    body.castShadow = true; body.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 1.18, 6.5, 20), this.matRoofSlate);
    cap.position.y = h + 1.7;
    grp.add(body, cap);
    grp.position.set(x, y, z);
    this.group.add(grp);
    this.colliders.push({ x, z, r: r + 0.5 });
  }

  _placeLandmarkGlb(url, x, z, scale = 1.0, rotY = 0) {
    const y = getTerrainHeight(x, z);
    this.gltfLoader.load(url, (gltf) => {
      const m = gltf.scene;
      m.position.set(x, y - 0.5, z);
      m.scale.setScalar(scale);
      m.rotation.y = rotY;
      m.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      this.group.add(m);
    }, undefined, () => {});
  }

  _buildVillagesAndCastles() {
    // 1. EMBERHEARTH VILLAGE (Starter Valley Hub: Plaza, Cottages, Dragon Market & Stable, Villagers)
    const vx = 185, vz = 195, vy = getTerrainHeight(vx, vz);
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(36, 38, 0.4, 32), this.matCobble);
    plaza.position.set(vx, vy + 0.05, vz);
    plaza.receiveShadow = true;
    this.group.add(plaza);

    // Central stone well
    const well = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 1.3, 18), this.matStone);
    well.position.set(vx, vy + 0.7, vz);
    this.group.add(well);
    this.colliders.push({ x: vx, z: vz, r: 2.5 });

    // Ring of cozy medieval cottages
    const cottageOffsets = [
      [-26, -22, 0.5], [0, -32, 0.0], [26, -20, -0.5],
      [30, 10, -1.3], [22, 28, -2.4], [-24, 24, 2.4], [-32, 2, 1.4],
    ];
    cottageOffsets.forEach(([ox, oz, rot], i) => {
      this._addCottage(vx + ox, vz + oz, rot, i % 2 === 0 ? this.matRoofRed : this.matRoofSlate);
    });

    // Emberhearth Dragon Market & Accessories Trader
    this._addMarketStall(vx + 12, vz - 12, -0.6, this.matAwningA, 'Emberhearth Dragon Market');
    this._addMarketStall(vx - 13, vz - 10,  0.5, this.matAwningB, 'Emberhearth Saddle & Armor Forge');

    // Strolling villagers
    this._addVillager(vx + 6, vz + 6, 0x3b6e4c);
    this._addVillager(vx - 8, vz + 9, 0x7c3428);
    this._addVillager(vx + 14, vz + 4, 0x3a527a);
    this._addVillager(vx - 6, vz - 14, 0x8c6828);

    // 2. HIGHLAND CITADEL CASTLE (Northern Plateau: Full Curtain Walls, 4 Corner Towers, Keep GLB & Royal Market)
    const cx = 0, cz = -310, cy = getTerrainHeight(cx, cz);
    const castleCourt = new THREE.Mesh(new THREE.CylinderGeometry(58, 62, 0.6, 36), this.matCobble);
    castleCourt.position.set(cx, cy + 0.08, cz);
    castleCourt.receiveShadow = true;
    this.group.add(castleCourt);

    const cw = 48;
    this._addTower(cx - cw, cz - cw, 5.2, 24);
    this._addTower(cx + cw, cz - cw, 5.2, 24);
    this._addTower(cx - cw, cz + cw, 5.2, 22);
    this._addTower(cx + cw, cz + cw, 5.2, 22);
    this._addCastleWallSegment(cx - cw, cz - cw, cx + cw, cz - cw, 11);
    this._addCastleWallSegment(cx - cw, cz - cw, cx - cw, cz + cw, 11);
    this._addCastleWallSegment(cx + cw, cz - cw, cx + cw, cz + cw, 11);
    // Front gatehouse with wide dragon-walkable archway
    this._addCastleWallSegment(cx - cw, cz + cw, cx - 12, cz + cw, 11);
    this._addCastleWallSegment(cx + 12, cz + cw, cx + cw, cz + cw, 11);
    this._addTower(cx - 12, cz + cw, 3.8, 17);
    this._addTower(cx + 12, cz + cw, 3.8, 17);

    this._placeLandmarkGlb('./assets/models/kit_european_castle.glb', cx, cz - 14, 4.2, 0);
    this._addMarketStall(cx + 22, cz + 14, -1.1, this.matAwningA, 'Royal Citadel Dragon Stable');
    this._addVillager(cx - 14, cz + 16, 0x9c2424);
    this._addVillager(cx + 10, cz + 22, 0x26487a);

    // 3. JADE CLIFF SANCTUARY (Eastern Pagoda Village)
    const jx = 440, jz = -140, jy = getTerrainHeight(jx, jz);
    const jPlaza = new THREE.Mesh(new THREE.CylinderGeometry(34, 36, 0.4, 28), this.matCobble);
    jPlaza.position.set(jx, jy + 0.05, jz);
    this.group.add(jPlaza);
    this._placeLandmarkGlb('./assets/models/kit_chinese_pagoda.glb', jx, jz - 16, 4.0, -0.4);
    this._addCottage(jx - 24, jz + 10, 1.1, this.matRoofJade);
    this._addCottage(jx + 22, jz + 12, -1.2, this.matRoofJade);
    this._addMarketStall(jx + 10, jz + 18, -2.5, this.matAwningB, 'Jade Sanctuary Dragon Trader');

    // 4. FROSTHOLD OUTPOST (Northwestern Snowy Ridge Village)
    const fx = -420, fz = -280, fy = getTerrainHeight(fx, fz);
    const fPlaza = new THREE.Mesh(new THREE.CylinderGeometry(32, 34, 0.4, 28), this.matCobble);
    fPlaza.position.set(fx, fy + 0.05, fz);
    this.group.add(fPlaza);
    this._placeLandmarkGlb('./assets/models/kit_norse_stave.glb', fx, fz - 14, 3.8, 0.5);
    this._addCottage(fx - 22, fz + 12, 0.9, this.matRoofSlate);
    this._addCottage(fx + 22, fz + 10, -0.8, this.matRoofSlate);
    this._addMarketStall(fx - 8, fz + 16, 2.7, this.matAwningA, 'Frosthold Drake Outfitter');

    // 5. SOLAR QUETZAL PYRAMID MESA (Southwestern Ancient Temple)
    const sx = -380, sz = 310;
    this._placeLandmarkGlb('./assets/models/kit_aztec_pyramid.glb', sx, sz, 4.4, 0.4);
  }

  _buildForests() {
    // Place 280 studio-rendered crossed-card trees across forests, hills & mountain slopes
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    let placed = 0;
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let tries = 0; tries < 900 && placed < 280; tries++) {
      const x = (rand() - 0.5) * 1450;
      const z = (rand() - 0.5) * 1450;
      const y = getTerrainHeight(x, z);
      if (y < WATER_LEVEL + 3.8 || y > 86) continue;
      // Reject steep mountain cliffs so zero trees ever float or overhang rock faces
      const sxSlope = Math.abs(getTerrainHeight(x + 3.5, z) - getTerrainHeight(x - 3.5, z)) / 7.0;
      const szSlope = Math.abs(getTerrainHeight(x, z + 3.5) - getTerrainHeight(x, z - 3.5)) / 7.0;
      if (Math.max(sxSlope, szSlope) > 0.40) continue;

      // Keep village plazas and castle courtyard clear
      let tooClose = false;
      for (const lm of LANDMARKS) {
        if (Math.hypot(x - lm.x, z - lm.z) < 62) { tooClose = true; break; }
      }
      if (tooClose) continue;

      // Pick biome-appropriate studio tree sprite
      let mat = this.treeMats.alpine;
      if (x > 220 && z < 80) mat = this.treeMats.cherry;
      else if (x < -180 && z < -60) mat = this.treeMats.snow;
      else if (x < -160 && z > 120) mat = this.treeMats.jungle;

      const h = 11 + rand() * 11;
      const w = h * 0.85;
      const grp = new THREE.Group();
      const m1 = new THREE.Mesh(planeGeo, mat);
      m1.scale.set(w, h, 1);
      m1.position.y = h * 0.48;
      const m2 = new THREE.Mesh(planeGeo, mat);
      m2.scale.set(w, h, 1);
      m2.rotation.y = Math.PI / 2;
      m2.position.y = h * 0.48;
      grp.add(m1, m2);
      grp.position.set(x, y - 1.15, z);
      grp.rotation.y = rand() * Math.PI;
      this.group.add(grp);
      placed++;
    }
  }

  _buildRelicsAndSkyRings() {
    // 18 Golden Treasure Relics (walkable/flyable) + 10 Sky-Flight Rings across the world!
    const relicSpots = [
      [155, 170, 0, 80], [215, 220, 0, 80], [110, 120, 0, 100],
      [0, -275, 0, 120], [32, -335, 0, 120], [-36, -320, 0, 120],
      [420, -110, 0, 140], [470, -165, 0, 140],
      [-405, -255, 0, 150], [-445, -305, 0, 150],
      [-355, 285, 0, 160], [-405, 335, 0, 160],
      // Sky rings high over lake, castle, cliffs & canyons
      [10, 80, 38, 120], [85, -80, 55, 130], [-95, -140, 62, 130],
      [280, 30, 58, 140], [-220, 150, 52, 140], [0, -170, 68, 160],
    ];

    const gemGeo = new THREE.OctahedronGeometry(1.4, 0);
    const ringGeo = new THREE.TorusGeometry(6.5, 0.42, 12, 32);

    for (const [x, z, airOffset, gold] of relicSpots) {
      const groundY = Math.max(WATER_LEVEL + 1, getTerrainHeight(x, z));
      const isRing = airOffset > 10;
      const mesh = isRing
        ? new THREE.Mesh(ringGeo, this.matGold)
        : new THREE.Mesh(gemGeo, this.matGold);
      const y = isRing ? groundY + airOffset : groundY + 1.8;
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      this.relics.push({
        mesh, x, y, z, gold, isRing, collected: false, pickupRadius: isRing ? 9.5 : 4.2,
      });
    }
  }

  resolveGroundCollision(pos, radius = 0.8) {
    for (const c of this.colliders) {
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const d = Math.hypot(dx, dz);
      const minD = c.r + radius;
      if (d < minD && d > 0.001) {
        const push = minD - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
      }
    }
  }

  update(dt, time, playerPos) {
    if (this.skyMesh) this.skyMesh.position.copy(playerPos);

    for (const wm of this.waterMeshes) {
      if (wm.material && wm.material.uniforms && wm.material.uniforms.uTime) {
        wm.material.uniforms.uTime.value = time;
      }
    }
    for (const c of this.clouds) {
      c.grp.position.x += c.speed * dt;
      if (c.grp.position.x > 950) c.grp.position.x = -950;
    }
    for (const fl of this.flickerLights) {
      fl.light.intensity = fl.base * (0.85 + 0.2 * Math.sin(time * 9 + fl.phase));
    }
    for (const mz of this.marketZones) {
      mz.beacon.rotation.y += dt * 1.8;
    }
    for (const r of this.relics) {
      if (!r.collected) {
        r.mesh.rotation.y += dt * (r.isRing ? 0.9 : 2.1);
        if (!r.isRing) r.mesh.position.y = r.y + Math.sin(time * 3.0 + r.x) * 0.35;
      }
    }
    for (const v of this.villagers) {
      const a = time * 0.35 + v.phase;
      const nx = v.baseX + Math.cos(a) * v.rad;
      const nz = v.baseZ + Math.sin(a) * v.rad;
      v.grp.rotation.y = Math.atan2(nx - v.grp.position.x, nz - v.grp.position.z);
      v.grp.position.set(nx, getTerrainHeight(nx, nz), nz);
    }
  }
}
