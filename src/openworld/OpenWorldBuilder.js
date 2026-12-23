// Dragon Fighter v10.0 — Realm-Pure Streaming Open World Builder
// Strict 1-theme-per-world architecture (ZERO cross-pollination), seamless 360° sky & horizon blending,
// full memory disposal on realm transitions, Realm Border Portal Gates, sky-reflective GLSL water,
// waterfalls, PBR stone viaducts, and 3-plane sun-dappled forests.
import * as THREE from 'three';
import { createKeyStarFlare } from '../graphics/lensFlare.js';
import { REALMS } from '../skins/realmRegistry.js';

export const WORLD_SIZE = 2200;
export const WATER_LEVEL = 2.5;

const SUN_DIR_RAW = new THREE.Vector3(280, 340, 210);
const SUN_DIR = SUN_DIR_RAW.clone().normalize();

// Smooth deterministic terrain heightmap covering valleys, lake, citadel plateau, village & mountain rim
export function getTerrainHeight(x, z) {
  const r = Math.hypot(x, z);

  const broad = Math.sin(x * 0.0042) * Math.cos(z * 0.0042) * 28
              + Math.sin(x * 0.009 + 1.2) * Math.sin(z * 0.0085 - 0.6) * 14
              + Math.cos((x + z) * 0.0031) * 18;
  const ridge = Math.abs(Math.sin(x * 0.0065 - z * 0.0045)) * 22;
  const detail = Math.sin(x * 0.032) * Math.cos(z * 0.029) * 2.2;

  let h = 14 + broad * 0.65 + ridge * 0.55 + detail;

  // Dramatic outer mountain ring beyond r = 640
  if (r > 640) {
    const t = Math.min(1, (r - 640) / 420);
    const peakNoise = 0.65 + 0.35 * Math.sin(Math.atan2(z, x) * 9.0 + r * 0.01);
    h += t * t * 148 * peakNoise;
  }

  // Central Sparkling Lake & Winding River Valley
  const lakeDist = Math.hypot(x - 10, z - 80);
  if (lakeDist < 185) {
    const t = 1 - lakeDist / 185;
    const smooth = t * t * (3 - 2 * t);
    h = h * (1 - smooth) + (-3.5) * smooth;
  }
  const riverCenterX = -40 + Math.sin(z * 0.012) * 75;
  if (z > 120 && z < 750) {
    const rd = Math.abs(x - riverCenterX);
    if (rd < 44) {
      const t = 1 - rd / 44;
      const smooth = t * t * (3 - 2 * t);
      h = h * (1 - smooth) + (-2.2) * smooth;
    }
  }

  // Flat Walkable Settlement, Citadel & Border Gate Plateaus
  const plateaus = [
    { cx: 185, cz: 195, rad: 84, blend: 56, targetH: 13.0 },
    { cx: 0, cz: -310, rad: 96, blend: 68, targetH: 52.0 },
    { cx: 520, cz: 0, rad: 48, blend: 42, targetH: 26.0 },
    { cx: -520, cz: 0, rad: 48, blend: 42, targetH: 28.0 },
    { cx: 0, cz: 560, rad: 48, blend: 42, targetH: 22.0 },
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

export const REALM_WORLD_DEFS = {
  european: {
    id: 'european',
    title: 'Highlands of Valdoria',
    subtitle: 'Sunlit European Castles, Windmills & Alpine Forests',
    fogColor: 0xc2def4,
    terrainColors: { sand: 0xf5e5c0, grass: 0x90be70, meadow: 0xbbe090, cliff: 0xbcb4a8, peak: 0xf4f7fa },
    treeTex: './assets/fantasy/tree_alpine_pine.png',
    bannerTex: './assets/fantasy/banner_european.png',
    landmarks: [
      { id: 'emberhearth', name: 'Emberhearth Village', x: 185, z: 195, color: '#ffaa44' },
      { id: 'citadel',     name: 'Highland Citadel Castle', x: 0, z: -310, color: '#ffe078' },
    ],
    portals: [
      { targetRealm: 'chinese', name: 'East Gate → Imperial Jade Sky', x: 520, z: 0, color: 0x44ffaa },
      { targetRealm: 'nordic',  name: 'West Pass → Frostspire Fjord',  x: -520, z: 0, color: 0x66ddff },
      { targetRealm: 'aztec',   name: 'South Canyon → Solar Quetzal',  x: 0, z: 560, color: 0xffcc33 },
    ],
  },
  chinese: {
    id: 'chinese',
    title: 'Imperial Jade Sky',
    subtitle: 'Pagoda Sanctuaries, Blossom Groves & Misty Ridges',
    fogColor: 0xcce8dc,
    terrainColors: { sand: 0xebdcb8, grass: 0x7cb884, meadow: 0xa4d9a0, cliff: 0x9ea8a4, peak: 0xeaf4f0 },
    treeTex: './assets/fantasy/tree_cherry_blossom.png',
    bannerTex: './assets/fantasy/banner_chinese.png',
    landmarks: [
      { id: 'jade_village', name: 'Blossom Terrace Sanctuary', x: 185, z: 195, color: '#44ffaa' },
      { id: 'jade_citadel', name: 'Grand Imperial Pagoda', x: 0, z: -310, color: '#88ffd4' },
    ],
    portals: [
      { targetRealm: 'european', name: 'West Gate → Highlands of Valdoria', x: -520, z: 0, color: 0xffaa44 },
      { targetRealm: 'nordic',   name: 'East Pass → Frostspire Fjord',      x: 520, z: 0, color: 0x66ddff },
      { targetRealm: 'aztec',    name: 'South Pass → Solar Quetzal',        x: 0, z: 560, color: 0xffcc33 },
    ],
  },
  nordic: {
    id: 'nordic',
    title: 'Frostspire Fjord',
    subtitle: 'Glacial Peaks, Norse Stave Halls & Snow-Laden Pines',
    fogColor: 0xc8dff4,
    terrainColors: { sand: 0xd2dce6, grass: 0xb6cad8, meadow: 0xdce8f2, cliff: 0x8e9aa8, peak: 0xffffff },
    treeTex: './assets/fantasy/tree_nordic_snow_pine.png',
    bannerTex: './assets/fantasy/banner_nordic.png',
    landmarks: [
      { id: 'frost_outpost', name: 'Frosthold Stave Village', x: 185, z: 195, color: '#66ddff' },
      { id: 'frost_hall',    name: 'Frostspire Jarl Hall', x: 0, z: -310, color: '#a8ecff' },
    ],
    portals: [
      { targetRealm: 'european', name: 'East Pass → Highlands of Valdoria', x: 520, z: 0, color: 0xffaa44 },
      { targetRealm: 'chinese',  name: 'West Pass → Imperial Jade Sky',     x: -520, z: 0, color: 0x44ffaa },
      { targetRealm: 'aztec',    name: 'South Fjord → Solar Quetzal',       x: 0, z: 560, color: 0xffcc33 },
    ],
  },
  aztec: {
    id: 'aztec',
    title: 'Solar Quetzal Mesa',
    subtitle: 'Golden Sun Pyramids, Emerald Jungles & Canyon Temples',
    fogColor: 0xf2dfc0,
    terrainColors: { sand: 0xefd09a, grass: 0xa69c56, meadow: 0xc9ab66, cliff: 0xc28a5c, peak: 0xe6be8a },
    treeTex: './assets/fantasy/tree_jungle_canopy.png',
    bannerTex: './assets/fantasy/banner_aztec.png',
    landmarks: [
      { id: 'sun_plaza',   name: 'Quetzal Sun Plaza', x: 185, z: 195, color: '#ffcc33' },
      { id: 'sun_pyramid', name: 'Great Temple of the Sun', x: 0, z: -310, color: '#ffe078' },
    ],
    portals: [
      { targetRealm: 'european', name: 'North Pass → Highlands of Valdoria', x: 0, z: 560, color: 0xffaa44 },
      { targetRealm: 'chinese',  name: 'East Mesa → Imperial Jade Sky',      x: 520, z: 0, color: 0x44ffaa },
      { targetRealm: 'nordic',   name: 'West Mesa → Frostspire Fjord',       x: -520, z: 0, color: 0x66ddff },
    ],
  },
};

export let LANDMARKS = REALM_WORLD_DEFS.european.landmarks;

function makeSoftCloudTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  const lobes = [
    [128, 128, 108, 0.42], [94, 118, 76, 0.36], [164, 124, 72, 0.34],
    [122, 96, 68, 0.32],   [142, 148, 66, 0.24], [80, 144, 54, 0.20],
  ];
  for (const [cx, cy, r, a] of lobes) {
    const grd = g.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    grd.addColorStop(0.0, `rgba(255, 253, 248, ${a})`);
    grd.addColorStop(0.45, `rgba(245, 248, 255, ${a * 0.62})`);
    grd.addColorStop(0.80, `rgba(222, 234, 248, ${a * 0.18})`);
    grd.addColorStop(1.0, 'rgba(222, 234, 248, 0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTreeShadowTex() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 6, 64, 64, 60);
  grd.addColorStop(0.0, 'rgba(18, 28, 16, 0.52)');
  grd.addColorStop(0.55, 'rgba(18, 28, 16, 0.24)');
  grd.addColorStop(1.0, 'rgba(18, 28, 16, 0.0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class OpenWorldBuilder {
  constructor(scene, texLoader, gltfLoader, renderer = null) {
    this.scene = scene;
    this.texLoader = texLoader;
    this.gltfLoader = gltfLoader;
    this.renderer = renderer;

    this.staticGroup = new THREE.Group();
    this.realmGroup = new THREE.Group();
    this.scene.add(this.staticGroup);
    this.scene.add(this.realmGroup);

    this.currentRealmId = 'european';
    this.realmDef = REALM_WORLD_DEFS.european;
    this.colliders = [];
    this.marketZones = [];
    this.portals = [];
    this.destructibles = [];
    this.debris = [];
    this.firePatches = [];
    this._scorchGeo = new THREE.CircleGeometry(1, 14);
    this._scorchGeo.rotateX(-Math.PI / 2);
    this._flameGeo = new THREE.ConeGeometry(1, 2.8, 7);
    this._smokeGeo = new THREE.DodecahedronGeometry(1, 0);
    this._debrisGeo = new THREE.DodecahedronGeometry(0.68, 0);
    this.relics = [];
    this.clouds = [];
    this.cloudMats = [];
    this.waterMeshes = [];
    this.waterfallUniforms = [];
    this.flickerLights = [];
    this.banners = [];
    this.skyMesh = null;
    this.horizonMistRing = null;
    this.skyTex = null;
    this.sunFlare = null;
    this.hemiLight = null;
    this.sunLight = null;
    this.rimLight = null;
    this.envRT = null;
    this.loadSeq = 0;

    this._initSharedMaterials();
    this._buildSkyAndLighting();
    this._buildWater();
    this._buildWaterfalls();
    this._buildClouds();
    this._buildStoneViaducts();
    this.loadRealmWorld('european');
  }

  _loadTex(path, rx = 1, ry = 1, isColor = true) {
    const t = this.texLoader.load(path);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  _loadSpriteTex(path) {
    const tex = this.texLoader.load(path);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  _initSharedMaterials() {
    this.matStone = new THREE.MeshStandardMaterial({
      map: this._loadTex('./assets/textures/tex_castle_ashlar_albedo.jpg', 2, 2),
      normalMap: this._loadTex('./assets/textures/tex_castle_ashlar_normal.jpg', 2, 2, false),
      color: 0xeee9df, roughness: 0.72, metalness: 0.08,
    });
    this.matTimber = new THREE.MeshStandardMaterial({
      map: this._loadTex('./assets/textures/tex_norse_stave_albedo.jpg', 2, 2),
      normalMap: this._loadTex('./assets/textures/tex_norse_stave_normal.jpg', 2, 2, false),
      color: 0xd9c2a8, roughness: 0.72, metalness: 0.06,
    });
    this.matCobble = new THREE.MeshStandardMaterial({
      map: this._loadTex('./assets/textures/tex_fortress_stone_albedo.jpg', 8, 8),
      normalMap: this._loadTex('./assets/textures/tex_fortress_stone_normal.jpg', 8, 8, false),
      color: 0xe2ddd4, roughness: 0.76, metalness: 0.06,
    });
    this.matGold = new THREE.MeshStandardMaterial({
      color: 0xffd25a, roughness: 0.22, metalness: 0.88,
      emissive: 0x805208, emissiveIntensity: 0.40,
    });
    this.matBoulder = new THREE.MeshStandardMaterial({
      map: this._loadTex('./assets/textures/tex_mossy_cliff_albedo.jpg', 2, 2),
      normalMap: this._loadTex('./assets/textures/tex_mossy_cliff_normal.jpg', 2, 2, false),
      color: 0xd4d0c8, roughness: 0.85, metalness: 0.05,
    });
    this.matTreeShadow = new THREE.MeshBasicMaterial({
      map: makeTreeShadowTex(), transparent: true, depthWrite: false, opacity: 0.85,
    });
    this.matGrassDetail = this._loadTex('./assets/textures/tex_highland_valley_albedo.jpg', 48, 48);
    this.matGrassNormal = this._loadTex('./assets/textures/tex_highland_valley_normal.jpg', 48, 48, false);
    this.softCloudTex = makeSoftCloudTex();
    this.relicTextures = [
      this._loadSpriteTex('./assets/fantasy/relic_dragonfire.png'),
      this._loadSpriteTex('./assets/fantasy/relic_inferno.png'),
      this._loadSpriteTex('./assets/fantasy/relic_vitality.png'),
    ];
  }

  _makeFoliageMat(path) {
    const tex = this._loadSpriteTex(path);
    return new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: new THREE.Color(0xfff8ee), emissiveIntensity: 0.34,
      transparent: true, alphaTest: 0.30, roughness: 0.86, metalness: 0.0, side: THREE.DoubleSide,
    });
  }

  _makePaintedPlateMat(path, emissiveBoost = 0.22) {
    const tex = this._loadSpriteTex(path);
    return new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: new THREE.Color(0xfff5e4), emissiveIntensity: emissiveBoost,
      transparent: true, alphaTest: 0.28, roughness: 0.72, metalness: 0.08, side: THREE.DoubleSide,
    });
  }

  _buildSkyAndLighting() {
    this.skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1550, 48, 32),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, fog: false })
    );
    this.scene.add(this.skyMesh);

    // Soft atmospheric horizon-blend cylinder skirt so mountains and sky melt seamlessly together
    const mistGeo = new THREE.CylinderGeometry(1280, 1280, 460, 48, 1, true);
    const mistMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      uniforms: { uColor: { value: new THREE.Color(0xc2def4) } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float fade = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.45, 0.96, vUv.y));
          gl_FragColor = vec4(uColor, fade * 0.72);
        }
      `,
    });
    this.horizonMistRing = new THREE.Mesh(mistGeo, mistMat);
    this.horizonMistRing.position.y = 95;
    this.scene.add(this.horizonMistRing);

    this.scene.fog = new THREE.FogExp2(0xc2def4, 0.00048);

    this.hemiLight = new THREE.HemisphereLight(0xf4faff, 0x849c6a, 1.95);
    this.scene.add(this.hemiLight);

    const sun = new THREE.DirectionalLight(0xfff6e2, 3.45);
    sun.position.copy(SUN_DIR_RAW);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 920;
    const d = 220;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    this.rimLight = new THREE.DirectionalLight(0xc6e6ff, 1.5);
    this.rimLight.position.set(-260, 180, -220);
    this.scene.add(this.rimLight);

    try {
      this.sunFlare = createKeyStarFlare({ sunColor: 0xfff5d6, laserColor: 0xffd28a });
      if (this.sunFlare && this.sunFlare.group) {
        this.sunFlare.group.position.copy(SUN_DIR).multiplyScalar(920);
        this.scene.add(this.sunFlare.group);
      }
    } catch {
      this.sunFlare = null;
    }
  }

  // Dispose outgoing realm meshes & textures cleanly to free RAM/VRAM before streaming the next realm!
  unloadRealmWorld() {
    this.loadSeq++;
    const sharedMats = new Set([
      this.matStone, this.matTimber, this.matCobble, this.matGold, this.matBoulder, this.matTreeShadow,
    ]);
    while (this.realmGroup.children.length > 0) {
      const child = this.realmGroup.children[0];
      this.realmGroup.remove(child);
      child.traverse?.((o) => {
        if (o.geometry) o.geometry.dispose?.();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (!sharedMats.has(m)) {
              m.dispose?.();
            }
          }
        }
      });
    }
    this.colliders = [];
    this.marketZones = [];
    this.portals = [];
    this.destructibles = [];
    this.debris = [];
    this.firePatches = [];
    this.relics = [];
    this.flickerLights = [];
    this.banners = [];
  }

  // Stream a 100% theme-pure realm world (zero cross-pollination!)
  loadRealmWorld(realmId = 'european') {
    this.unloadRealmWorld();
    const mySeq = this.loadSeq;
    const realm = REALMS[realmId] || REALMS.european;
    const def = REALM_WORLD_DEFS[realm.id] || REALM_WORLD_DEFS.european;
    this.currentRealmId = realm.id;
    this.realmDef = def;
    LANDMARKS = def.landmarks;

    // Seamless 360° Skybox + PMREM Environment Lighting + Fog Blend
    const skyPath = realm.skyTexture || './assets/textures/sky_dragon_realm.jpg';
    const nextTex = this.texLoader.load(skyPath, (tex) => {
      if (mySeq !== this.loadSeq) return;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.mapping = THREE.EquirectangularReflectionMapping;
      if (this.renderer) {
        try {
          const pmrem = new THREE.PMREMGenerator(this.renderer);
          pmrem.compileEquirectangularShader();
          const envRT = pmrem.fromEquirectangular(tex);
          if (this.envRT) this.envRT.dispose();
          this.envRT = envRT;
          this.scene.environment = envRT.texture;
          pmrem.dispose();
        } catch {}
      }
      for (const wm of this.waterMeshes) {
        if (wm.material?.uniforms?.uSkyMap) wm.material.uniforms.uSkyMap.value = tex;
      }
    });
    nextTex.colorSpace = THREE.SRGBColorSpace;
    nextTex.wrapS = THREE.RepeatWrapping;
    nextTex.wrapT = THREE.ClampToEdgeWrapping;
    this.skyTex = nextTex;
    if (this.skyMesh) {
      this.skyMesh.material.map = nextTex;
      this.skyMesh.material.needsUpdate = true;
    }

    const fogCol = new THREE.Color(def.fogColor);
    if (this.scene.fog) this.scene.fog.color.copy(fogCol);
    if (this.horizonMistRing?.material?.uniforms?.uColor) {
      this.horizonMistRing.material.uniforms.uColor.value.copy(fogCol);
    }
    if (this.hemiLight) {
      this.hemiLight.color.setHex(realm.hemiTop ?? 0xf4faff);
      this.hemiLight.groundColor.setHex(realm.hemiBottom ?? 0x849c6a);
      this.hemiLight.intensity = Math.max(1.7, (realm.hemiIntensity ?? 1.8) * 1.05);
    }
    if (this.sunLight) {
      this.sunLight.color.setHex(realm.sunColor ?? 0xfff6e2);
      this.sunLight.intensity = Math.max(3.15, realm.sunIntensity ?? 3.4);
    }
    for (const wm of this.waterMeshes) {
      const u = wm.material?.uniforms;
      if (!u) continue;
      if (u.uSkyMap) u.uSkyMap.value = nextTex;
      if (u.uFogColor) u.uFogColor.value.copy(fogCol);
      if (u.uSunColor) u.uSunColor.value.setHex(realm.sunColor ?? 0xfff4d2);
    }
    const cloudTint = new THREE.Color(0xffffff).lerp(new THREE.Color(realm.sunColor ?? 0xfff6e2), 0.20);
    for (const cm of this.cloudMats) cm.color.copy(cloudTint);

    // Build theme-pure Terrain, Settlements, Forests, Boulders, Relics & Realm Border Gates
    this._buildTerrain(def.terrainColors);
    this._buildThemePureArchitecture(realm.id, def, mySeq);
    this._buildDestructibleCastleWalls(realm.id, def);
    this._buildRealmBorderPortals(def.portals);
    this._buildForestsAndBoulders(def.treeTex, def.landmarks);
    this._buildRelicsAndSkyRings();

    return def;
  }

  _buildTerrain(pal) {
    const segs = 190;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cSand   = new THREE.Color(pal.sand);
    const cGrass  = new THREE.Color(pal.grass);
    const cMeadow = new THREE.Color(pal.meadow);
    const cCliff  = new THREE.Color(pal.cliff);
    const cPeak   = new THREE.Color(pal.peak);
    const tmpC    = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      const hx = getTerrainHeight(x + 4, z);
      const hz = getTerrainHeight(x, z + 4);
      const slope = Math.hypot(hx - y, hz - y) / 4;

      if (y < WATER_LEVEL + 3.2) {
        tmpC.copy(cSand);
      } else if (y > 60) {
        const snowT = Math.min(1, Math.max(0, (y - 54) / 22));
        tmpC.copy(cCliff).lerp(cPeak, snowT * (slope < 0.72 ? 1 : 0.45));
      } else if (slope > 0.50) {
        tmpC.copy(cGrass).lerp(cCliff, Math.min(1, (slope - 0.50) * 1.65));
      } else {
        const n = 0.5 + 0.5 * Math.sin(x * 0.02 + z * 0.018);
        tmpC.copy(cGrass).lerp(cMeadow, n);
      }
      colors[i * 3]     = tmpC.r;
      colors[i * 3 + 1] = tmpC.g;
      colors[i * 3 + 2] = tmpC.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.matGrassDetail,
      normalMap: this.matGrassNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.84,
      metalness: 0.02,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.realmGroup.add(mesh);
  }

  _buildWater() {
    const geo = new THREE.PlaneGeometry(1100, 1280, 96, 96);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSkyMap:       { value: this.skyTex },
        uTime:         { value: 0 },
        uDeepColor:    { value: new THREE.Color(0x0c4c6e) },
        uShallowColor: { value: new THREE.Color(0x28b6be) },
        uSunColor:     { value: new THREE.Color(0xfff4d2) },
        uSunDir:       { value: SUN_DIR.clone() },
        uFogColor:     { value: new THREE.Color(0xc2def4) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWorldPos;
        void main() {
          vec3 p = position;
          float w1 = sin(p.x * 0.042 + uTime * 1.45 + p.z * 0.025) * 0.18;
          float w2 = cos(p.z * 0.055 - uTime * 1.25 - p.x * 0.02) * 0.14;
          p.y += w1 + w2;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uSkyMap;
        uniform float uTime;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        varying vec3 vWorldPos;
        const float PI = 3.14159265359;
        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float noise2(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float waveH(vec2 p, float t) {
          return noise2(p * 0.075 + vec2(t * 0.28, -t * 0.42)) * 0.52
               + noise2(p * 0.19  + vec2(-t * 0.45, t * 0.34)) * 0.31
               + noise2(p * 0.46  + vec2(t * 0.62, -t * 0.78)) * 0.17;
        }
        vec3 sampleSky(vec3 dir) {
          vec3 d = normalize(dir);
          float u = atan(d.z, d.x) / (2.0 * PI) + 0.5;
          float v = asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5;
          return texture2D(uSkyMap, vec2(u, v)).rgb;
        }
        void main() {
          vec2 wp = vWorldPos.xz;
          float eps = 0.55;
          float hC = waveH(wp, uTime);
          float hX = waveH(wp + vec2(eps, 0.0), uTime);
          float hZ = waveH(wp + vec2(0.0, eps), uTime);
          vec3 N = normalize(vec3((hC - hX) * 1.85, 1.0, (hC - hZ) * 1.85));
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          float lakeD = length(wp - vec2(10.0, 80.0)) / 145.0;
          float riverCenterX = -40.0 + sin(wp.y * 0.012) * 75.0;
          float riverD = (wp.y > 110.0 && wp.y < 760.0) ? (abs(wp.x - riverCenterX) / 36.0) : 2.0;
          float shoreFactor = clamp(min(lakeD, riverD), 0.0, 1.2);

          vec3 bodyCol = mix(uDeepColor, uShallowColor, smoothstep(0.38, 0.96, shoreFactor));
          bodyCol += uShallowColor * (hC - 0.48) * 0.25;

          vec3 R = reflect(-V, N);
          R.y = abs(R.y) * 0.85 + 0.08;
          vec3 skyRefl = sampleSky(R) * 1.18;
          float fresnel = clamp(0.08 + 0.86 * pow(1.0 - max(dot(N, V), 0.0), 3.4), 0.0, 0.94);

          vec3 col = mix(bodyCol, skyRefl, fresnel);
          vec3 H = normalize(L + V);
          col += uSunColor * (pow(max(dot(N, H), 0.0), 42.0) * 0.45 + pow(max(dot(N, H), 0.0), 260.0) * 2.4);

          float foamNoise = noise2(wp * 0.22 + vec2(uTime * 0.55, -uTime * 0.45));
          float shoreFoam = smoothstep(0.80, 1.02, shoreFactor + (foamNoise - 0.5) * 0.22);
          float crestFoam = smoothstep(0.76, 0.90, hC) * 0.14;
          col = mix(col, vec3(0.95, 0.98, 1.0), clamp(shoreFoam * 0.65 + crestFoam, 0.0, 0.78));

          float dist = length(cameraPosition - vWorldPos);
          float fogF = 1.0 - exp(-pow(dist * 0.00048, 2.0));
          col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
          gl_FragColor = vec4(col, 0.92);
        }
      `,
    });

    const water = new THREE.Mesh(geo, mat);
    water.position.set(0, WATER_LEVEL, 240);
    this.staticGroup.add(water);
    this.waterMeshes.push(water);
  }

  _buildWaterfalls() {
    const wfVert = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
    const wfFrag = `
      uniform float uTime;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        float s1 = noise(vec2(vUv.x * 10.0, vUv.y * 5.0 + uTime * 3.4));
        float s2 = noise(vec2(vUv.x * 22.0, vUv.y * 9.0 + uTime * 5.2));
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float mist = smoothstep(0.0, 0.25, vUv.y);
        float foam = clamp(s1 * 0.65 + s2 * 0.55, 0.0, 1.0);
        vec3 col = mix(vec3(0.55, 0.84, 0.96), vec3(0.96, 0.99, 1.0), smoothstep(0.32, 0.78, foam));
        gl_FragColor = vec4(col, edge * (0.55 + 0.40 * foam) * (0.65 + 0.35 * mist));
      }
    `;
    const spots = [
      { x: -18, z: -135, rotY: 0.12, w: 14, h: 32 },
      { x: 34,  z: -145, rotY: -0.18, w: 11, h: 28 },
    ];
    for (const s of spots) {
      const uniforms = { uTime: { value: 0 } };
      this.waterfallUniforms.push(uniforms);
      const mat = new THREE.ShaderMaterial({
        uniforms, vertexShader: wfVert, fragmentShader: wfFrag,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      });
      const yBase = Math.max(WATER_LEVEL, getTerrainHeight(s.x, s.z));
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h, 4, 8), mat);
      mesh.position.set(s.x, yBase + s.h * 0.42, s.z);
      mesh.rotation.y = s.rotY;
      mesh.rotation.x = 0.24;
      this.staticGroup.add(mesh);

      const sprayMat = new THREE.SpriteMaterial({
        map: this.softCloudTex, color: 0xeef9ff, transparent: true, opacity: 0.55, depthWrite: false,
      });
      for (let m = 0; m < 4; m++) {
        const sp = new THREE.Sprite(sprayMat);
        sp.position.set(s.x + (m - 1.5) * 4.5, yBase + 3.2 + (m % 2) * 2.2, s.z + 3.5);
        sp.scale.set(16 + m * 2, 11 + m, 1);
        this.staticGroup.add(sp);
      }
    }
  }

  _buildClouds() {
    const cloudMatBright = new THREE.SpriteMaterial({
      map: this.softCloudTex, color: 0xfffdf8, transparent: true, opacity: 0.58, depthWrite: false, fog: true,
    });
    const cloudMatSoft = new THREE.SpriteMaterial({
      map: this.softCloudTex, color: 0xdce8f6, transparent: true, opacity: 0.40, depthWrite: false, fog: true,
    });
    this.cloudMats.push(cloudMatBright, cloudMatSoft);

    for (let i = 0; i < 38; i++) {
      const grp = new THREE.Group();
      const puffs = 4 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const sp = new THREE.Sprite(p % 2 === 0 ? cloudMatBright : cloudMatSoft);
        const angle = (p / puffs) * Math.PI * 2 + i * 0.5;
        const rad = p === 0 ? 0 : 22 + (p % 3) * 16;
        sp.position.set(Math.cos(angle) * rad, p === 0 ? 6 : (p % 2 === 0 ? 2 : -4), Math.sin(angle) * rad * 0.6);
        const w = p === 0 ? 125 : 78 + (p % 3) * 24;
        sp.scale.set(w, w * (0.42 + (p % 2) * 0.12), 1);
        grp.add(sp);
      }
      grp.position.set((Math.random() - 0.5) * 1900, 160 + Math.random() * 90, (Math.random() - 0.5) * 1900);
      this.staticGroup.add(grp);
      this.clouds.push({ grp, speed: 2.4 + Math.random() * 3.4 });
    }
  }

  _buildStoneViaducts() {
    const bridges = [
      { x: -40 + Math.sin(290 * 0.012) * 75, z: 290, rotY: 0, span: 96, height: 22 },
      { x: 10, z: -16, rotY: 0.25, span: 118, height: 28 },
    ];
    for (const b of bridges) {
      const grp = new THREE.Group();
      const deckY = WATER_LEVEL + b.height;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(b.span, 2.4, 12.0), this.matCobble);
      deck.position.y = deckY; deck.castShadow = true; deck.receiveShadow = true;
      grp.add(deck);
      for (const pz of [-5.5, 5.5]) {
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(b.span, 1.8, 1.0), this.matStone);
        parapet.position.set(0, deckY + 1.8, pz); parapet.castShadow = true;
        grp.add(parapet);
      }
      for (let i = 0; i < 4; i++) {
        const px = -b.span * 0.38 + (i / 3) * (b.span * 0.76);
        const pierH = b.height + 10;
        const pier = new THREE.Mesh(new THREE.BoxGeometry(5.2, pierH, 13.0), this.matStone);
        pier.position.set(px, deckY - pierH * 0.5, 0);
        pier.castShadow = true; pier.receiveShadow = true;
        grp.add(pier);
      }
      grp.position.set(b.x, 0, b.z);
      grp.rotation.y = b.rotY;
      this.staticGroup.add(grp);
    }
  }

  _placeLandmarkGlb(url, x, z, scale, rotY, colliderR, mySeq) {
    const y = getTerrainHeight(x, z);
    this.gltfLoader.load(url, (gltf) => {
      if (mySeq !== this.loadSeq) return;
      const m = gltf.scene;
      m.position.set(x, y - 0.5, z);
      m.scale.setScalar(scale);
      m.rotation.y = rotY;
      m.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true; o.receiveShadow = true;
          if (o.material) o.material.envMapIntensity = 1.15;
        }
      });
      this.realmGroup.add(m);
    }, undefined, () => {});
    if (colliderR > 0) this.colliders.push({ x, z, r: colliderR });
  }

  _placePaintedStructure(texPath, x, z, width, height, rotY = 0, crossed = false, colliderR = 5) {
    const y = getTerrainHeight(x, z);
    const mat = this._makePaintedPlateMat(texPath, 0.22);
    const grp = new THREE.Group();
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    p1.position.y = height * 0.47;
    grp.add(p1);
    if (crossed) {
      const p2 = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
      p2.position.y = height * 0.47;
      p2.rotation.y = Math.PI / 2;
      grp.add(p2);
    }
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.30, width * 0.36, 2.0, 14), this.matStone);
    plinth.position.y = -0.65;
    plinth.receiveShadow = true;
    grp.add(plinth);
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    this.realmGroup.add(grp);
    if (colliderR > 0) this.colliders.push({ x, z, r: colliderR });
  }

  _addBanner(x, z, texPath) {
    const y = getTerrainHeight(x, z);
    const grp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 12.5, 8), this.matTimber);
    pole.position.y = 5.8;
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.4, 8), this.matGold);
    cross.rotation.z = Math.PI / 2;
    cross.position.set(0, 11.4, 0);
    const tex = this._loadSpriteTex(texPath);
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 5.2, 2, 4),
      new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.7 })
    );
    cloth.position.set(0, 8.6, 0.16);
    grp.add(pole, cross, cloth);
    grp.position.set(x, y - 0.3, z);
    this.realmGroup.add(grp);
    this.banners.push({ cloth, phase: x * 0.2 + z * 0.1 });
  }

  _addDragonMarketShrine(x, z, labelName, bannerTex) {
    const y = getTerrainHeight(x, z);
    const grp = new THREE.Group();
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.4, 1.4, 24), this.matStone);
    dais.position.y = 0.2; dais.receiveShadow = true;
    grp.add(dais);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.16, 10, 32), this.matGold);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.95;
    grp.add(ring);
    const beacon = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.12, 12, 28), this.matGold);
    beacon.position.y = 6.2;
    grp.add(beacon);
    const emblem = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.relicTextures[0], transparent: true, depthWrite: false,
    }));
    emblem.position.set(0, 6.2, 0);
    emblem.scale.set(3.4, 3.4, 1);
    grp.add(emblem);
    const light = new THREE.PointLight(0xffb854, 10, 28, 1.5);
    light.position.set(0, 4.6, 0);
    grp.add(light);
    this.flickerLights.push({ light, base: 10, phase: x });
    grp.position.set(x, y, z);
    this.realmGroup.add(grp);
    if (bannerTex) {
      this._addBanner(x - 6.5, z - 2.0, bannerTex);
      this._addBanner(x + 6.5, z - 2.0, bannerTex);
    }
    this.marketZones.push({ x, z, r: 11.5, name: labelName, beacon });
  }

  // Strictly theme-pure architecture — ZERO cross-pollination across worlds!
  _buildThemePureArchitecture(realmId, def, mySeq) {
    const vx = 185, vz = 195, vy = getTerrainHeight(vx, vz);
    const cx = 0, cz = -310, cy = getTerrainHeight(cx, cz);

    const vPlaza = new THREE.Mesh(new THREE.CylinderGeometry(42, 46, 0.5, 36), this.matCobble);
    vPlaza.position.set(vx, vy + 0.06, vz); vPlaza.receiveShadow = true;
    this.realmGroup.add(vPlaza);

    const cPlaza = new THREE.Mesh(new THREE.CylinderGeometry(64, 68, 0.6, 36), this.matCobble);
    cPlaza.position.set(cx, cy + 0.08, cz); cPlaza.receiveShadow = true;
    this.realmGroup.add(cPlaza);

    if (realmId === 'european') {
      // Pure European Highlands: thatched cottages, windmill, fountain, merchant cart, castle keep, watchtowers & gatehouse
      this._placePaintedStructure('./assets/fantasy/euro_fountain.png', vx, vz, 11, 11, 0, true, 3.5);
      this._placePaintedStructure('./assets/fantasy/euro_cottage.png', vx - 28, vz - 18, 18, 16, 0.5, true, 6);
      this._placePaintedStructure('./assets/fantasy/euro_cottage.png', vx + 28, vz - 16, 18, 16, -0.5, true, 6);
      this._placePaintedStructure('./assets/fantasy/euro_cottage.png', vx - 26, vz + 22, 17, 15, 2.2, true, 6);
      this._placePaintedStructure('./assets/fantasy/euro_windmill.png', vx + 46, vz - 32, 22, 28, -0.4, true, 7);
      this._placePaintedStructure('./assets/fantasy/euro_cart.png', vx + 16, vz + 22, 9, 7, -0.8, false, 3);
      this._placePaintedStructure('./assets/fantasy/castle_gatehouse.png', vx, vz + 38, 26, 22, 0, false, 6);
      this._addDragonMarketShrine(vx + 16, vz + 2, 'Emberhearth Royal Dragon Market', def.bannerTex);

      this._placeLandmarkGlb('./assets/models/kit_european_castle.glb', cx, cz - 14, 6.2, 0.0, 22, mySeq);
      this._placePaintedStructure('./assets/fantasy/landmark_european_castle.png', cx, cz - 46, 56, 62, 0, false, 14);
      this._placePaintedStructure('./assets/fantasy/castle_gatehouse.png', cx, cz + 44, 34, 28, 0, false, 8);
      this._placePaintedStructure('./assets/fantasy/castle_watchtower.png', cx - 44, cz - 18, 22, 36, 0.4, true, 6);
      this._placePaintedStructure('./assets/fantasy/castle_watchtower.png', cx + 44, cz - 18, 22, 36, -0.4, true, 6);
      this._placePaintedStructure('./assets/fantasy/gargoyle_stone.png', cx - 18, cz + 46, 9, 11, 0.2, true, 3);
      this._placePaintedStructure('./assets/fantasy/gargoyle_stone.png', cx + 18, cz + 46, 9, 11, -0.2, true, 3);
      this._addDragonMarketShrine(cx + 22, cz + 14, 'Highland Citadel Dragon Stable', def.bannerTex);
    } else if (realmId === 'chinese') {
      // Pure Imperial Jade Sky: Pagoda sanctuaries & Chinese banners only!
      this._placeLandmarkGlb('./assets/models/kit_chinese_pagoda.glb', vx, vz - 18, 4.6, 0.2, 15, mySeq);
      this._placePaintedStructure('./assets/fantasy/landmark_chinese_pagoda.png', vx - 28, vz + 12, 26, 34, 0.5, true, 7);
      this._placePaintedStructure('./assets/fantasy/landmark_chinese_pagoda.png', vx + 28, vz + 14, 26, 34, -0.5, true, 7);
      this._addDragonMarketShrine(vx + 12, vz + 22, 'Blossom Terrace Dragon Trader', def.bannerTex);

      this._placeLandmarkGlb('./assets/models/kit_chinese_pagoda.glb', cx, cz - 12, 6.6, 0.0, 22, mySeq);
      this._placePaintedStructure('./assets/fantasy/landmark_chinese_pagoda.png', cx - 42, cz - 20, 34, 46, 0.4, true, 9);
      this._placePaintedStructure('./assets/fantasy/landmark_chinese_pagoda.png', cx + 42, cz - 20, 34, 46, -0.4, true, 9);
      this._addDragonMarketShrine(cx + 22, cz + 18, 'Imperial Jade Dragon Stable', def.bannerTex);
    } else if (realmId === 'nordic') {
      // Pure Frostspire Fjord: Norse Stave Halls, stone gargoyles & Nordic banners only!
      this._placeLandmarkGlb('./assets/models/kit_norse_stave.glb', vx, vz - 18, 4.5, 0.3, 15, mySeq);
      this._placePaintedStructure('./assets/fantasy/landmark_norse_stave.png', vx - 28, vz + 10, 26, 34, 0.6, true, 7);
      this._placePaintedStructure('./assets/fantasy/landmark_norse_stave.png', vx + 28, vz + 12, 26, 34, -0.6, true, 7);
      this._addDragonMarketShrine(vx - 10, vz + 22, 'Frosthold Drake Outfitter', def.bannerTex);

      this._placeLandmarkGlb('./assets/models/kit_norse_stave.glb', cx, cz - 14, 6.4, 0.0, 22, mySeq);
      this._placePaintedStructure('./assets/fantasy/landmark_norse_stave.png', cx - 42, cz - 16, 32, 42, 0.4, true, 9);
      this._placePaintedStructure('./assets/fantasy/landmark_norse_stave.png', cx + 42, cz - 16, 32, 42, -0.4, true, 9);
      this._placePaintedStructure('./assets/fantasy/gargoyle_stone.png', cx - 18, cz + 38, 9, 11, 0.2, true, 3);
      this._placePaintedStructure('./assets/fantasy/gargoyle_stone.png', cx + 18, cz + 38, 9, 11, -0.2, true, 3);
      this._addDragonMarketShrine(cx + 22, cz + 16, 'Frostspire Jarl Dragon Stable', def.bannerTex);
    } else if (realmId === 'aztec') {
      // Pure Solar Quetzal Mesa: Aztec Sun Pyramids, bronze guardians & Quetzal banners only!
      this._placeLandmarkGlb('./assets/models/kit_aztec_pyramid.glb', vx, vz - 20, 4.4, 0.3, 18, mySeq);
      this._placePaintedStructure('./assets/fantasy/landmark_aztec_pyramid.png', vx - 30, vz + 14, 30, 28, 0.5, false, 8);
      this._placePaintedStructure('./assets/fantasy/gargoyle_bronze.png', vx + 24, vz + 18, 9, 11, -0.4, true, 3);
      this._addDragonMarketShrine(vx + 10, vz + 24, 'Quetzal Sun Dragon Market', def.bannerTex);

      this._placeLandmarkGlb('./assets/models/kit_aztec_pyramid.glb', cx, cz - 14, 6.8, 0.0, 26, mySeq);
      this._placePaintedStructure('./assets/fantasy/landmark_aztec_pyramid.png', cx - 46, cz - 18, 42, 40, 0.5, false, 10);
      this._placePaintedStructure('./assets/fantasy/landmark_aztec_pyramid.png', cx + 46, cz - 18, 42, 40, -0.5, false, 10);
      this._placePaintedStructure('./assets/fantasy/gargoyle_bronze.png', cx - 22, cz + 38, 10, 12, 0.2, true, 3);
      this._placePaintedStructure('./assets/fantasy/gargoyle_bronze.png', cx + 22, cz + 38, 10, 12, -0.2, true, 3);
      this._addDragonMarketShrine(cx + 24, cz + 18, 'Solar Temple Dragon Stable', def.bannerTex);
    }
  }

  // Glowing Realm Border Gates that trigger the cinematic World Transition Scene to stream the next world!
  _buildRealmBorderPortals(portalDefs) {
    for (const p of portalDefs) {
      const y = Math.max(WATER_LEVEL + 1.0, getTerrainHeight(p.x, p.z));
      const grp = new THREE.Group();

      const outerRing = new THREE.Mesh(
        new THREE.TorusGeometry(14.5, 0.9, 14, 42),
        new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 1.4, roughness: 0.25, metalness: 0.6 })
      );
      outerRing.position.y = 15.5;
      grp.add(outerRing);

      const vortex = new THREE.Mesh(
        new THREE.CircleGeometry(13.6, 32),
        new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
      );
      vortex.position.y = 15.5;
      grp.add(vortex);

      grp.position.set(p.x, y, p.z);
      grp.lookAt(0, y, 0);
      this.realmGroup.add(grp);

      this.portals.push({
        ...p,
        pos: new THREE.Vector3(p.x, y + 14, p.z),
        outerRing,
        vortex,
      });
    }
  }

  _buildForestsAndBoulders(treeTexPath, landmarks) {
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    const treeMat = this._makeFoliageMat(treeTexPath);

    let placed = 0;
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let tries = 0; tries < 1100 && placed < 310; tries++) {
      const x = (rand() - 0.5) * 1420;
      const z = (rand() - 0.5) * 1420;
      const y = getTerrainHeight(x, z);
      if (y < WATER_LEVEL + 3.8 || y > 86) continue;
      const sxSlope = Math.abs(getTerrainHeight(x + 3.5, z) - getTerrainHeight(x - 3.5, z)) / 7.0;
      const szSlope = Math.abs(getTerrainHeight(x, z + 3.5) - getTerrainHeight(x, z - 3.5)) / 7.0;
      if (Math.max(sxSlope, szSlope) > 0.36) continue;

      let tooClose = false;
      for (const lm of landmarks) {
        if (Math.hypot(x - lm.x, z - lm.z) < 68) { tooClose = true; break; }
      }
      if (tooClose) continue;

      const h = 12 + rand() * 13;
      const w = h * 0.88;
      const grp = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const m = new THREE.Mesh(planeGeo, treeMat);
        m.scale.set(w, h, 1);
        m.rotation.y = (k * Math.PI) / 3;
        m.position.y = h * 0.48;
        grp.add(m);
      }
      const sh = new THREE.Mesh(shadowGeo, this.matTreeShadow);
      sh.scale.set(w * 0.85, 1, w * 0.85);
      sh.position.y = 1.35;
      grp.add(sh);

      grp.position.set(x, y - 1.2, z);
      grp.rotation.y = rand() * Math.PI;
      this.realmGroup.add(grp);
      placed++;
    }

    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    let rocksPlaced = 0;
    for (let tries = 0; tries < 220 && rocksPlaced < 60; tries++) {
      const x = (rand() - 0.5) * 1260;
      const z = (rand() - 0.5) * 1260;
      const y = getTerrainHeight(x, z);
      if (y < WATER_LEVEL + 0.5 || y > 78) continue;
      let tooClose = false;
      for (const lm of landmarks) {
        if (Math.hypot(x - lm.x, z - lm.z) < 66) { tooClose = true; break; }
      }
      if (tooClose) continue;
      const s = 2.0 + rand() * 4.2;
      const rock = new THREE.Mesh(rockGeo, this.matBoulder);
      rock.scale.set(s * (0.9 + rand() * 0.5), s * (0.55 + rand() * 0.4), s * (0.9 + rand() * 0.5));
      rock.position.set(x, y - s * 0.22, z);
      rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      rock.castShadow = true; rock.receiveShadow = true;
      this.realmGroup.add(rock);
      rocksPlaced++;
    }
  }

  _buildRelicsAndSkyRings() {
    const relicSpots = [
      [155, 170, 0, 80], [215, 220, 0, 80], [110, 120, 0, 100],
      [0, -275, 0, 120], [32, -335, 0, 120], [-36, -320, 0, 120],
      [10, 80, 38, 120], [85, -80, 55, 130], [-95, -140, 62, 130],
      [260, 30, 58, 140], [-220, 150, 52, 140], [0, -170, 68, 160],
    ];
    const ringGeo = new THREE.TorusGeometry(6.8, 0.46, 12, 32);
    relicSpots.forEach(([x, z, airOffset, gold], idx) => {
      const groundY = Math.max(WATER_LEVEL + 1, getTerrainHeight(x, z));
      const isRing = airOffset > 10;
      let mesh;
      if (isRing) {
        mesh = new THREE.Mesh(ringGeo, this.matGold);
      } else {
        const tex = this.relicTextures[idx % this.relicTextures.length];
        mesh = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
        mesh.scale.set(3.8, 3.8, 1);
      }
      const y = isRing ? groundY + airOffset : groundY + 2.4;
      mesh.position.set(x, y, z);
      this.realmGroup.add(mesh);
      this.relics.push({ mesh, x, y, z, gold, isRing, collected: false, pickupRadius: isRing ? 10.0 : 4.8 });
    });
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

  _buildDestructibleCastleWalls(realmId, def) {
    const wallPalette = {
      european: { stone: 0x6c6e72, trim: 0x4b4640, wood: 0x5d3d22, name: 'Castle Stone Wall' },
      chinese:  { stone: 0x8d2b24, trim: 0xd9a74a, wood: 0x4e2618, name: 'Imperial Fortress Wall' },
      nordic:   { stone: 0x525a64, trim: 0x7e6446, wood: 0x473322, name: 'Frost-Iron Palisade Wall' },
      aztec:    { stone: 0x9c825a, trim: 0x2d8a68, wood: 0x5c3c22, name: 'Sun-Temple Stone Wall' },
    }[realmId] || { stone: 0x6c6e72, trim: 0x4b4640, wood: 0x5d3d22, name: 'Castle Wall' };

    const wallMat = new THREE.MeshStandardMaterial({ color: wallPalette.stone, roughness: 0.86, metalness: 0.08 });
    const trimMat = new THREE.MeshStandardMaterial({ color: wallPalette.trim, roughness: 0.72, metalness: 0.18 });
    const woodMat = new THREE.MeshStandardMaterial({ color: wallPalette.wood, roughness: 0.90 });

    const targets = def.landmarks.slice(0, 3);
    targets.forEach((lm, lIdx) => {
      const ringR = lIdx === 0 ? 52 : 40;
      const segCount = lIdx === 0 ? 8 : 6;
      for (let i = 0; i < segCount; i++) {
        if (i === 0) continue;
        const ang = (i / segCount) * Math.PI * 2;
        const wx = lm.x + Math.cos(ang) * ringR;
        const wz = lm.z + Math.sin(ang) * ringR;
        const gy = Math.max(WATER_LEVEL + 0.5, getTerrainHeight(wx, wz));

        const segGrp = new THREE.Group();
        segGrp.position.set(wx, gy, wz);
        segGrp.rotation.y = -ang + Math.PI / 2;

        const mainWall = new THREE.Mesh(new THREE.BoxGeometry(16.5, 9.5, 3.4), wallMat.clone());
        mainWall.position.y = 4.75;
        mainWall.castShadow = true;
        mainWall.receiveShadow = true;
        segGrp.add(mainWall);

        for (let m = -6; m <= 6; m += 3) {
          const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 3.6), trimMat);
          merlon.position.set(m, 10.6, 0);
          segGrp.add(merlon);
        }

        if (i % 2 === 1) {
          const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.9, 14.5, 8), wallMat.clone());
          tower.position.set(8.2, 7.25, 0);
          const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 4.8, 8), trimMat);
          roof.position.set(8.2, 16.8, 0);
          segGrp.add(tower, roof);
        } else {
          const beam = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.7, 1.2), woodMat);
          beam.position.set(0, 7.2, 2.1);
          segGrp.add(beam);
        }

        this.worldGroup.add(segGrp);
        this.destructibles.push({
          mesh: segGrp,
          pos: new THREE.Vector3(wx, gy + 5.0, wz),
          groundY: gy,
          radius: 9.2,
          hp: 75,
          maxHp: 75,
          kind: i % 2 === 1 ? 'tower' : 'wall',
          label: i % 2 === 1 ? 'Castle Watchtower' : wallPalette.name,
          colorHex: wallPalette.stone,
          burning: false,
          burnTimer: 0,
          destroyed: false,
        });
      }

      for (let h = 0; h < 4; h++) {
        const hang = (h / 4) * Math.PI * 2 + 0.42;
        const hx = lm.x + Math.cos(hang) * (ringR + 24);
        const hz = lm.z + Math.sin(hang) * (ringR + 24);
        const gy = Math.max(WATER_LEVEL + 0.5, getTerrainHeight(hx, hz));

        const hut = new THREE.Group();
        hut.position.set(hx, gy, hz);
        hut.rotation.y = hang;
        const body = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 6.0), woodMat.clone());
        body.position.y = 2.6;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 3.8, 4), trimMat);
        roof.position.y = 7.1;
        roof.rotation.y = Math.PI / 4;
        hut.add(body, roof);
        this.worldGroup.add(hut);

        this.destructibles.push({
          mesh: hut,
          pos: new THREE.Vector3(hx, gy + 3.2, hz),
          groundY: gy,
          radius: 5.5,
          hp: 40,
          maxHp: 40,
          kind: 'building',
          label: 'Village Building',
          colorHex: wallPalette.wood,
          burning: false,
          burnTimer: 0,
          destroyed: false,
        });
      }
    });
  }

  _spawnFirePatch(pos, scale = 1.0, duration = 14.0) {
    if (this.firePatches.length > 44) {
      const old = this.firePatches.shift();
      this.worldGroup.remove(old.grp);
    }
    const gy = Math.max(WATER_LEVEL + 0.08, getTerrainHeight(pos.x, pos.z) + 0.08);
    const grp = new THREE.Group();
    grp.position.set(pos.x, gy, pos.z);

    const scorch = new THREE.Mesh(
      this._scorchGeo,
      new THREE.MeshBasicMaterial({ color: 0x140d0a, transparent: true, opacity: 0.84, depthWrite: false })
    );
    scorch.scale.setScalar(3.6 * scale);
    scorch.position.y = 0.06;
    grp.add(scorch);

    const emberRing = new THREE.Mesh(
      this._scorchGeo,
      new THREE.MeshBasicMaterial({ color: 0xff4a0a, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    emberRing.scale.setScalar(2.1 * scale);
    emberRing.position.y = 0.11;
    grp.add(emberRing);

    const flames = [];
    const flameColors = [0xff2a00, 0xff7b00, 0xffe04a];
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(
        this._flameGeo,
        new THREE.MeshBasicMaterial({ color: flameColors[i % flameColors.length], transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      const offA = (i / 4) * Math.PI * 2;
      f.position.set(Math.cos(offA) * 0.9 * scale, 1.4 * scale, Math.sin(offA) * 0.9 * scale);
      f.scale.set(1.15 * scale, (1.35 + (i % 2) * 0.45) * scale, 1.15 * scale);
      grp.add(f);
      flames.push(f);
    }

    const smoke = new THREE.Mesh(
      this._smokeGeo,
      new THREE.MeshBasicMaterial({ color: 0x1b1715, transparent: true, opacity: 0.56, depthWrite: false })
    );
    smoke.position.set(0, 3.8 * scale, 0);
    smoke.scale.setScalar(1.85 * scale);
    grp.add(smoke);

    this.worldGroup.add(grp);
    this.firePatches.push({
      grp,
      pos: new THREE.Vector3(pos.x, gy, pos.z),
      radius: 4.2 * scale,
      flames,
      smoke,
      emberRing,
      scale,
      life: duration,
      phase: Math.random() * 10,
    });
  }

  _spawnFlamingDebris(origin, blastDir, colorHex, count = 18) {
    const stoneMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.88 });
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xff5508 });
    for (let i = 0; i < count; i++) {
      if (this.debris.length > 140) {
        const old = this.debris.shift();
        this.worldGroup.remove(old.mesh);
      }
      const chunk = new THREE.Mesh(this._debrisGeo, i % 2 === 0 ? fireMat : stoneMat);
      const s = 0.55 + Math.random() * 1.35;
      chunk.scale.set(s * 1.2, s * 0.85, s);
      chunk.position.set(
        origin.x + (Math.random() - 0.5) * 6.5,
        origin.y + Math.random() * 5.0,
        origin.z + (Math.random() - 0.5) * 6.5
      );
      const vx = (Math.random() - 0.5) * 34 + (blastDir ? blastDir.x * 18 : 0);
      const vy = 10 + Math.random() * 24;
      const vz = (Math.random() - 0.5) * 34 + (blastDir ? blastDir.z * 18 : 0);
      this.worldGroup.add(chunk);
      this.debris.push({
        mesh: chunk,
        vel: new THREE.Vector3(vx, vy, vz),
        rot: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9),
        life: 3.5 + Math.random() * 2.5,
      });
    }
  }

  checkStructureHit(fbPos, radius = 4.5) {
    for (const d of this.destructibles) {
      if (d.destroyed) continue;
      if (fbPos.distanceTo(d.pos) < d.radius + radius * 0.55) {
        return d;
      }
    }
    return null;
  }

  handleFireballImpact(pos, radius, dmg, isNova = false, onDestroy = null) {
    this._spawnFirePatch(pos, isNova ? 2.1 : 1.25, isNova ? 18.0 : 12.0);
    let hitAny = false;

    for (const d of this.destructibles) {
      if (d.destroyed) continue;
      const dist = pos.distanceTo(d.pos);
      if (dist < d.radius + radius * (isNova ? 1.5 : 1.15)) {
        hitAny = true;
        d.hp -= isNova ? dmg * 1.65 : dmg;
        d.burning = true;
        d.burnTimer = Math.max(d.burnTimer, 14.0);
        this._spawnFirePatch(d.pos, isNova ? 1.85 : 1.35, 16.0);
        const blastDir = d.pos.clone().sub(pos).normalize();

        if (d.hp <= 0) {
          d.destroyed = true;
          d.mesh.visible = false;
          this._spawnFlamingDebris(d.pos, blastDir, d.colorHex, isNova ? 24 : 18);
          this._spawnFirePatch(new THREE.Vector3(d.pos.x + 2.5, d.groundY, d.pos.z - 2.0), 1.75, 20.0);

          const rubble = new THREE.Mesh(
            new THREE.DodecahedronGeometry(d.kind === 'building' ? 2.6 : 3.4, 0),
            new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.96 })
          );
          rubble.scale.set(1.6, 0.42, 1.25);
          rubble.position.set(d.pos.x, d.groundY + 0.55, d.pos.z);
          this.worldGroup.add(rubble);

          if (onDestroy) onDestroy(d);
        } else {
          this._spawnFlamingDebris(pos, blastDir, d.colorHex, 7);
        }
      }
    }
    return hitAny;
  }

  isPointInFire(pos) {
    for (const fp of this.firePatches) {
      if (fp.life > 1.0 && Math.hypot(pos.x - fp.pos.x, pos.z - fp.pos.z) < fp.radius) {
        return true;
      }
    }
    return false;
  }

  update(dt, time, playerPos) {
    if (this.skyMesh) this.skyMesh.position.copy(playerPos);
    if (this.horizonMistRing) {
      this.horizonMistRing.position.x = playerPos.x;
      this.horizonMistRing.position.z = playerPos.z;
    }
    if (this.sunFlare && this.sunFlare.group) {
      this.sunFlare.group.position.copy(playerPos).addScaledVector(SUN_DIR, 920);
      if (typeof this.sunFlare.update === 'function') this.sunFlare.update(time, true);
    }
    if (this.sunLight) {
      this.sunLight.target.position.copy(playerPos);
      this.sunLight.position.copy(playerPos).add(SUN_DIR_RAW);
      this.sunLight.target.updateMatrixWorld();
    }
    for (const wm of this.waterMeshes) {
      if (wm.material?.uniforms?.uTime) wm.material.uniforms.uTime.value = time;
    }
    for (const wu of this.waterfallUniforms) wu.uTime.value = time;
    for (const c of this.clouds) {
      c.grp.position.x += c.speed * dt;
      if (c.grp.position.x > 1020) c.grp.position.x = -1020;
    }
    for (const bn of this.banners) {
      bn.cloth.rotation.x = 0.08 + Math.sin(time * 3.2 + bn.phase) * 0.14;
    }
    for (const fl of this.flickerLights) {
      fl.light.intensity = fl.base * (0.86 + 0.18 * Math.sin(time * 8 + fl.phase));
    }
    for (const mz of this.marketZones) mz.beacon.rotation.y += dt * 1.8;
    for (const p of this.portals) {
      p.outerRing.rotation.z += dt * 0.7;
      p.vortex.material.opacity = 0.20 + 0.10 * Math.sin(time * 2.5 + p.x);
    }
    for (const r of this.relics) {
      if (!r.collected) {
        if (r.isRing) r.mesh.rotation.y += dt * 0.9;
        else r.mesh.position.y = r.y + Math.sin(time * 3.0 + r.x) * 0.45;
      }
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const db = this.debris[i];
      db.life -= dt;
      db.vel.y -= 28.0 * dt;
      db.mesh.position.addScaledVector(db.vel, dt);
      db.mesh.rotation.x += db.rot.x * dt;
      db.mesh.rotation.y += db.rot.y * dt;
      db.mesh.rotation.z += db.rot.z * dt;
      const gy = Math.max(WATER_LEVEL, getTerrainHeight(db.mesh.position.x, db.mesh.position.z));
      if (db.mesh.position.y < gy + 0.35) {
        db.mesh.position.y = gy + 0.35;
        db.vel.y = Math.abs(db.vel.y) * 0.32;
        db.vel.x *= 0.65;
        db.vel.z *= 0.65;
      }
      if (db.life <= 0) {
        this.worldGroup.remove(db.mesh);
        this.debris.splice(i, 1);
      }
    }

    for (let i = this.firePatches.length - 1; i >= 0; i--) {
      const fp = this.firePatches[i];
      fp.life -= dt;
      const fade = Math.min(1, fp.life / 2.2);
      for (let k = 0; k < fp.flames.length; k++) {
        const fl = fp.flames[k];
        const flick = 0.78 + Math.sin(time * 22 + fp.phase + k * 2.1) * 0.32;
        fl.scale.y = (1.35 + (k % 2) * 0.45) * fp.scale * flick * fade;
        fl.rotation.y += dt * (4.5 + k);
        fl.material.opacity = 0.85 * fade;
      }
      fp.smoke.position.y = (3.4 + ((time * 2.2 + fp.phase) % 4.5)) * fp.scale;
      fp.smoke.scale.setScalar((1.6 + ((time * 0.6 + fp.phase) % 1.4)) * fp.scale * fade);
      fp.smoke.material.opacity = 0.52 * fade;
      fp.emberRing.material.opacity = (0.55 + Math.sin(time * 14 + fp.phase) * 0.25) * fade;
      if (fp.life <= 0) {
        this.worldGroup.remove(fp.grp);
        this.firePatches.splice(i, 1);
      }
    }
  }
}
