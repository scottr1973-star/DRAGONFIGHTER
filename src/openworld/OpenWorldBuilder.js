// Dragon Fighter v10.0 — Realm-Pure Streaming Open World Builder
// Strict 1-theme-per-world architecture (ZERO cross-pollination), seamless 360° sky & horizon blending,
// full memory disposal on realm transitions, Realm Border Portal Gates, sky-reflective GLSL water,
// waterfalls, PBR stone viaducts, and 3-plane sun-dappled forests.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createKeyStarFlare } from '../graphics/lensFlare.js';
import { REALMS } from '../skins/realmRegistry.js';

export const WORLD_SIZE = 4600;
export const WATER_LEVEL = 2.5;

const SUN_DIR_RAW = new THREE.Vector3(320, 390, 240);
const SUN_DIR = SUN_DIR_RAW.clone().normalize();

// Smooth deterministic terrain heightmap covering inner realm valleys, lake, citadel plateau,
// village & EXPANDED v11.0 Outer Wild Frontier (jagged alpine peaks, deep canyons, coastal sea bays)
export function getTerrainHeight(x, z) {
  const r = Math.hypot(x, z);
  const ang = Math.atan2(z, x);

  const broad = Math.sin(x * 0.0042) * Math.cos(z * 0.0042) * 28
              + Math.sin(x * 0.009 + 1.2) * Math.sin(z * 0.0085 - 0.6) * 14
              + Math.cos((x + z) * 0.0031) * 18;
  // v16.0: Domain-warped organic alpine mountains (breaks up straight/geometric cliff top lines!)
  const wx = x + Math.sin(z * 0.0048) * 62 + Math.cos((x - z) * 0.0029) * 34;
  const wz = z + Math.cos(x * 0.0044) * 58 + Math.sin((x + z) * 0.0031) * 30;
  const ridge = (0.55 + 0.45 * Math.sin(wx * 0.0058 - wz * 0.0041)) * 18
              + Math.sin(wx * 0.0092 + wz * 0.0074) * 9.5;
  const r1 = 1.0 - Math.abs(Math.sin(wx * 0.0075 + wz * 0.0056));
  const r2 = 1.0 - Math.abs(Math.cos(wx * 0.0155 - wz * 0.0132 + 0.7));
  const r3 = 1.0 - Math.abs(Math.sin(wx * 0.031 + wz * 0.027));
  const erode = 0.65 + 0.35 * Math.sin(wx * 0.0038 - wz * 0.0046);
  const crag = (Math.pow(r1, 1.55) * 15.0 + r2 * r2 * 6.8 + r3 * r3 * 2.8) * erode;
  const detail = Math.sin(wx * 0.029) * Math.cos(wz * 0.026) * 2.4
               + Math.sin(wx * 0.061 - wz * 0.054) * 0.9;

  let h = 14 + broad * 0.65 + ridge * 0.52 + detail;
  if (h > 20) {
    const mt = Math.min(1, (h - 20) / 42);
    const smoothMt = mt * mt * (3 - 2 * mt);
    h += smoothMt * crag * 1.18;
  }

  // Inner scenic mountain passes (r = 660..980)
  if (r > 660) {
    const t1 = Math.min(1, (r - 660) / 360);
    const passMod = 0.58 + 0.42 * Math.sin(ang * 7.0 + r * 0.006);
    h += t1 * t1 * 76 * passMod;
  }

  // v11.0 EXPANDED OUTER WILD FRONTIER (r = 960..2250): untamed alpine peaks, deep fjords & coastal sea bays
  if (r > 960) {
    const tf = Math.min(1, (r - 960) / 920);
    const smoothF = tf * tf * (3 - 2 * tf);
    const alpinePeaks = Math.pow(Math.abs(Math.sin(wx * 0.0023 + wz * 0.0018) * Math.cos(wz * 0.0026 - wx * 0.0015)), 1.25) * 185
                      + Math.sin(wx * 0.0041 - wz * 0.0037) * 24;
    const jaggedRidges = (0.5 + 0.5 * Math.sin(wx * 0.0049 - wz * 0.0044)) * 54 + Math.cos(wx * 0.011 + wz * 0.009) * 18;
    const canyonCarve = Math.sin(ang * 5.0 + Math.sin(r * 0.0035) * 1.4);
    if (canyonCarve < -0.35) {
      // Deep outer fjord / coastal sea bay plunging below water level
      const bayT = Math.min(1, (-0.35 - canyonCarve) / 0.65);
      h = h * (1 - bayT * smoothF * 0.85) + (-14.0) * (bayT * smoothF);
    } else {
      h += smoothF * (alpinePeaks + jaggedRidges);
    }
    // Outer horizon framing peaks near the very edge (r > 1920)
    if (r > 1920) {
      const edgeT = Math.min(1, (r - 1920) / 340);
      h += edgeT * edgeT * 110 * (0.65 + 0.35 * Math.cos(ang * 11.0));
    }
  }

  // v19.3 Smooth Organically Rounded Highland Pond & Gentle Shoreline Embankment
  const pdx = x - 10;
  const pdz = z - 80;
  const pondAng = Math.atan2(pdz, pdx);
  // Gentle rounded organic pond radius (no sharp corners or noisy jagged indentations)
  const pondRad = 158 * (1.0 + 0.07 * Math.sin(pondAng * 2.0 + 0.5) + 0.04 * Math.cos(pondAng * 3.0 - 0.35));
  const lakeDist = Math.hypot(pdx, pdz);
  const bankOuter = pondRad + 48;
  if (lakeDist < bankOuter) {
    // First gently flatten/round the surrounding shoreline rim so terrain bumps don't create jagged polygon edges
    const rimT = Math.max(0, Math.min(1, 1 - lakeDist / bankOuter));
    const rimSmooth = rimT * rimT * (3 - 2 * rimT);
    const roundedBankH = WATER_LEVEL + 3.4;
    h = h * (1 - rimSmooth * 0.72) + roundedBankH * (rimSmooth * 0.72);
    // Smooth rounded bowl depression for the pond itself
    if (lakeDist < pondRad) {
      const bt = 1 - lakeDist / pondRad;
      const bowl = bt * bt * (3 - 2 * bt);
      const pondFloorH = -3.8;
      h = h * (1 - bowl) + pondFloorH * bowl;
    }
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

function makeRealisticFlameTex() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 192;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 192);
  // Multi-tongue layered flame core (white-hot base -> golden mid -> crimson ragged tips)
  const tongues = [
    { x: 64, y: 122, rx: 44, ry: 66, c0: 'rgba(255,255,230,0.98)', c1: 'rgba(255,190,45,0.88)', c2: 'rgba(255,60,5,0.45)' },
    { x: 46, y: 108, rx: 28, ry: 64, c0: 'rgba(255,240,160,0.92)', c1: 'rgba(255,125,18,0.78)', c2: 'rgba(210,30,0,0.28)' },
    { x: 82, y: 104, rx: 26, ry: 62, c0: 'rgba(255,240,160,0.92)', c1: 'rgba(255,115,15,0.75)', c2: 'rgba(200,25,0,0.25)' },
    { x: 64, y: 74,  rx: 22, ry: 58, c0: 'rgba(255,215,90,0.85)',  c1: 'rgba(255,85,10,0.62)',  c2: 'rgba(160,15,0,0.0)' },
  ];
  for (const t of tongues) {
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.scale(1, t.ry / t.rx);
    const g = ctx.createRadialGradient(0, 10, 2, 0, 0, t.rx);
    g.addColorStop(0.0, t.c0);
    g.addColorStop(0.42, t.c1);
    g.addColorStop(0.78, t.c2);
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, t.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRealisticSmokeTex() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  const puffs = [
    [64, 64, 48, 0.72], [46, 54, 34, 0.56], [82, 58, 32, 0.54],
    [56, 80, 32, 0.50], [74, 42, 28, 0.45],
  ];
  for (const [px, py, pr, a] of puffs) {
    const g = ctx.createRadialGradient(px, py, 4, px, py, pr);
    g.addColorStop(0.0, `rgba(28,24,22,${a})`);
    g.addColorStop(0.55, `rgba(42,36,33,${a * 0.65})`);
    g.addColorStop(1.0, 'rgba(20,18,16,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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
    this.climbableRoots = [];
    this.marketZones = [];
    this.portals = [];
    this.destructibles = [];
    this.enterableBuildings = [];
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
    this.godRays = [];
    this.climbableRoots = [];
    this._grassWindUniform = null;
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
      normalScale: new THREE.Vector2(1.45, 1.45),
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
    this.realCloudTex = this._loadSpriteTex('./assets/textures/cloud_cumulus_real.png');
    this.realisticFlameTex = makeRealisticFlameTex();
    this.realisticSmokeTex = makeRealisticSmokeTex();
    this.shockwaves = [];
    this.treePositions = [];
    this.forestGroves = [];
    this.animatedFlames = [];
    this._firePlaneGeo = new THREE.PlaneGeometry(2.6, 4.4);
    this._firePlaneGeo.translate(0, 2.0, 0);
    this._emberGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this._charredStoneMat = new THREE.MeshStandardMaterial({
      map: this._loadTex('./assets/textures/tex_castle_ashlar_albedo.jpg', 2, 2),
      normalMap: this._loadTex('./assets/textures/tex_castle_ashlar_normal.jpg', 2, 2, false),
      normalScale: new THREE.Vector2(1.45, 1.45),
      color: 0x26211e, roughness: 0.94, metalness: 0.05,
    });
    this._charredTimberMat = new THREE.MeshStandardMaterial({
      map: this._loadTex('./assets/textures/tex_norse_stave_albedo.jpg', 2, 2),
      color: 0x1d1612, roughness: 0.96, metalness: 0.04,
    });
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
      new THREE.SphereGeometry(3400, 48, 32),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, fog: false })
    );
    this.scene.add(this.skyMesh);

    // Soft atmospheric horizon-blend cylinder skirt so outer frontier peaks and sky melt seamlessly
    const mistGeo = new THREE.CylinderGeometry(2650, 2650, 960, 56, 1, true);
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
          float fade = smoothstep(0.0, 0.32, vUv.y) * (1.0 - smoothstep(0.46, 0.95, vUv.y));
          // v19.0 Golden-Hour Sunset Atmospheric Horizon Glow
          vec3 sunsetCol = mix(uColor, vec3(1.0, 0.74, 0.46), smoothstep(0.55, 0.18, vUv.y) * 0.42);
          gl_FragColor = vec4(sunsetCol, fade * 0.74);
        }
      `,
    });
    this.horizonMistRing = new THREE.Mesh(mistGeo, mistMat);
    this.horizonMistRing.position.y = 95;
    this.scene.add(this.horizonMistRing);

    this.scene.fog = new THREE.FogExp2(0xc2def4, 0.00024);

    this.hemiLight = new THREE.HemisphereLight(0xf4faff, 0x849c6a, 1.88);
    this.scene.add(this.hemiLight);

    const sun = new THREE.DirectionalLight(0xfff5de, 3.55);
    sun.position.copy(SUN_DIR_RAW);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 1250;
    const d = 260;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 3.2;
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
    this.enterableBuildings = [];
    this.debris = [];
    this.firePatches = [];
    this.shockwaves = [];
    this.treePositions = [];
    this.forestGroves = [];
    this.animatedFlames = [];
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
    this._buildTerrain(def.terrainColors, realm.id);
    this._buildThemePureArchitecture(realm.id, def, mySeq);
    this._buildDestructibleCastleWalls(realm.id, def);
    this._buildRealmBorderPortals(def.portals);
    this._buildForestsAndBoulders(def.treeTex, def.landmarks, realm.id);
    this._build3DGrassFields(realm.id, def.landmarks);
    this._buildVolumetricGodRays(realm.id, def.landmarks);
    this._buildValleyHeightFog(realm.id, def);
    this._buildMoonskaiHeraldry(realm.id, def);
    this._buildRelicsAndSkyRings();

    return def;
  }

  _buildTerrain(pal, realmId = 'european') {
    const segs = 240;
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

      if (y < WATER_LEVEL + 5.2) {
        const wetPebble = new THREE.Color(0x52483c);
        const gravelSand = cSand.clone().lerp(new THREE.Color(0xcab68f), 0.35);
        if (y < WATER_LEVEL + 0.35) {
          tmpC.copy(wetPebble);
        } else if (y < WATER_LEVEL + 2.35) {
          const tShore = (y - (WATER_LEVEL + 0.35)) / 2.0;
          tmpC.copy(wetPebble).lerp(gravelSand, tShore);
        } else {
          const tGrass = (y - (WATER_LEVEL + 2.35)) / 2.85;
          tmpC.copy(gravelSand).lerp(cGrass, tGrass);
        }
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

    // v11.5: 2026 Cinematic Filmic Highland Terrain (Rich Deep Meadow Grass + Dark Stratified Granite + Ledge-Only Alpine Snow + Wet Pebble Shore)
    const cliffTex = this._loadTex('./assets/textures/tex_volcanic_cliff_albedo.jpg', 1, 1, true);
    const cliffRock2 = this._loadTex('./assets/textures/tex_mossy_cliff_albedo.jpg', 1, 1, true);
    const snowTex  = this._loadTex('./assets/textures/tex_frost_glacier_albedo.jpg', 1, 1, true);
    const grassTex = this._loadTex('./assets/textures/tex_meadow_grass_albedo.jpg', 1, 1, true);
    // v19.4: Hybrid pixel-first photographic woodland & snowy forest floor PBR textures
    const realSnowTex = this._loadTex('./assets/textures/tex_real_snow_woodland_albedo.jpg', 1, 1, true);
    const realWoodTex = this._loadTex('./assets/textures/tex_real_forest_floor_albedo.jpg', 1, 1, true);
    const terrainNormal = realmId === 'nordic'
      ? this._loadTex('./assets/textures/tex_real_snow_woodland_normal.jpg', 82, 82, false)
      : this._loadTex('./assets/textures/tex_real_forest_floor_normal.jpg', 88, 88, false);
    for (const tx of [cliffTex, cliffRock2, snowTex, grassTex, realSnowTex, realWoodTex]) {
      tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
      tx.anisotropy = 8;
    }

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: terrainNormal,
      normalScale: new THREE.Vector2(1.32, 1.32),
      roughness: 0.90,
      metalness: 0.02,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrassTex    = { value: grassTex };
      shader.uniforms.uCliffTex    = { value: cliffTex };
      shader.uniforms.uRock2Tex    = { value: cliffRock2 };
      shader.uniforms.uSnowTex     = { value: snowTex };
      shader.uniforms.uRealSnowTex = { value: realSnowTex };
      shader.uniforms.uRealWoodTex = { value: realWoodTex };
      shader.uniforms.uIsNordic    = { value: realmId === 'nordic' ? 1.0 : 0.0 };
      shader.uniforms.uWaterY      = { value: WATER_LEVEL };

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          varying vec3 vTriWorldPos;
          varying vec3 vTriWorldNorm;`)
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          vTriWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vTriWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`);

      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uGrassTex;
          uniform sampler2D uCliffTex;
          uniform sampler2D uRock2Tex;
          uniform sampler2D uSnowTex;
          uniform sampler2D uRealSnowTex;
          uniform sampler2D uRealWoodTex;
          uniform float uIsNordic;
          uniform float uWaterY;
          varying vec3 vTriWorldPos;
          varying vec3 vTriWorldNorm;

          vec3 triSample(sampler2D tex, vec3 p, vec3 n, float scale) {
            vec3 w = pow(max(abs(n), vec3(0.0001)), vec3(4.0));
            w /= max(w.x + w.y + w.z, 0.0001);
            vec3 cx = texture2D(tex, p.zy * scale).rgb;
            vec3 cy = texture2D(tex, p.xz * scale).rgb;
            vec3 cz = texture2D(tex, p.xy * scale).rgb;
            return cx * w.x + cy * w.y + cz * w.z;
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 wn = normalize(vTriWorldNorm);
          float flatness = clamp(wn.y, 0.0, 1.0);
          // v16.0: Organic noise-feathered cliff/ridge blending so mountain tops never have a hard polygon line!
          float ridgeNoise = sin(vTriWorldPos.x * 0.022 + cos(vTriWorldPos.z * 0.019) * 2.1) * 0.09
                           + cos(vTriWorldPos.x * 0.058 - vTriWorldPos.z * 0.052) * 0.05;
          float cliffMask = smoothstep(0.88 + ridgeNoise, 0.44 + ridgeNoise, flatness);
          float highRockMask = smoothstep(22.0, 66.0, vTriWorldPos.y + ridgeNoise * 48.0) * smoothstep(0.96, 0.58, flatness);
          float rockWeight = clamp(max(cliffMask, highRockMask * 0.88), 0.0, 1.0);
          float snowLineBase = mix(48.0, 6.0, uIsNordic);
          float snowWeight = smoothstep(snowLineBase + ridgeNoise * 34.0, snowLineBase + 34.0 + ridgeNoise * 34.0, vTriWorldPos.y) * smoothstep(0.50, 0.84, flatness);
          float shoreWeight = 1.0 - smoothstep(uWaterY + 0.3, uWaterY + 3.6, vTriWorldPos.y);

          // Rich filmic dual-octave highland grass blended with real photographic woodland forest floor (oak leaves, pine needles, moss)
          vec3 grassFine  = texture2D(uGrassTex, vTriWorldPos.xz * 0.14).rgb;
          vec3 grassBroad = texture2D(uGrassTex, vTriWorldPos.xz * 0.036 + vec2(0.41, 0.23)).rgb;
          float heather = 0.5 + 0.5 * sin(vTriWorldPos.x * 0.012 + cos(vTriWorldPos.z * 0.014) * 1.4);
          vec3 highlandTint = mix(vec3(0.76, 0.82, 0.68), vec3(0.90, 0.84, 0.64), heather * 0.45);
          vec3 meadowCol = mix(grassFine, grassBroad, 0.38) * highlandTint * 0.84;

          vec3 woodFine  = texture2D(uRealWoodTex, vTriWorldPos.xz * 0.12).rgb;
          vec3 woodBroad = texture2D(uRealWoodTex, vTriWorldPos.xz * 0.032 + vec2(0.37, 0.61)).rgb;
          vec3 woodFloorCol = mix(woodFine, woodBroad, 0.36) * vec3(0.94, 0.92, 0.88);

          vec3 realSnowFine  = texture2D(uRealSnowTex, vTriWorldPos.xz * 0.11).rgb;
          vec3 realSnowBroad = texture2D(uRealSnowTex, vTriWorldPos.xz * 0.029 + vec2(0.53, 0.19)).rgb;
          vec3 realSnowFloorCol = mix(realSnowFine, realSnowBroad, 0.38) * vec3(0.88, 0.91, 0.96);

          // Non-snowy woodland zones blend photographic leaf/pine-needle floor organically on wooded mid-slopes
          float woodPatch = smoothstep(0.28, 0.78, 0.5 + 0.5 * sin(vTriWorldPos.x * 0.016 - vTriWorldPos.z * 0.013 + cos(vTriWorldPos.z * 0.029) * 1.4));
          float woodElev = smoothstep(uWaterY + 5.0, uWaterY + 18.0, vTriWorldPos.y) * (1.0 - smoothstep(44.0, 62.0, vTriWorldPos.y));
          vec3 nonSnowGround = mix(meadowCol, woodFloorCol, clamp(woodPatch * woodElev * 0.78, 0.0, 0.78));
          // Nordic lowlands use real photographic snowy woodland floor directly
          vec3 grassCol = mix(nonSnowGround, realSnowFloorCol, uIsNordic * 0.92);

          // Dramatic dark stratified granite & basalt cliff rock
          vec3 cliffA   = triSample(uCliffTex, vTriWorldPos, wn, 0.045);
          vec3 cliffB   = triSample(uRock2Tex, vTriWorldPos, wn, 0.020);
          float strata  = 0.72 + 0.28 * sin(vTriWorldPos.y * 0.38 + sin(vTriWorldPos.x * 0.035) * 2.4);
          vec3 cliffCol = mix(cliffA, cliffB, 0.30) * vec3(0.64, 0.66, 0.70) * strata;

          // Mountain snowline blends photographic snowy woodland floor into high alpine glacier peaks
          vec3 alpineGlacier = triSample(uSnowTex, vTriWorldPos, wn, 0.032) * vec3(0.84, 0.88, 0.94);
          float highPeakMix = smoothstep(66.0, 108.0, vTriWorldPos.y);
          vec3 snowCol = mix(realSnowFloorCol, alpineGlacier, highPeakMix * 0.65);

          // Wet river pebbles & dark coastal sand
          float grain = 0.86 + 0.22 * sin(vTriWorldPos.x * 2.1) * cos(vTriWorldPos.z * 2.1);
          vec3 shoreCol = mix(vec3(0.24, 0.21, 0.17), vec3(0.50, 0.44, 0.35), smoothstep(uWaterY - 0.5, uWaterY + 2.2, vTriWorldPos.y)) * grain;

          vec3 splat = mix(grassCol, shoreCol, shoreWeight);
          splat = mix(splat, cliffCol, rockWeight);
          splat = mix(splat, snowCol, snowWeight);

          // v17.0 Atmospheric Valley Mist & Sunlit Aerial Perspective (Wyrmdread-beating depth!)
          vec3 realmTint = mix(vec3(1.0), diffuseColor.rgb * 1.35, 0.38);
          vec3 baseFinal = mix(splat * realmTint, splat * 0.96, max(rockWeight * 0.78, snowWeight * 0.75));
          float camD = length(cameraPosition - vTriWorldPos);
          // Low-lying sunlit mist hugging river valleys & lakeshores when viewed from the air
          float valleyMist = (1.0 - smoothstep(uWaterY + 2.0, uWaterY + 34.0, vTriWorldPos.y))
                           * smoothstep(95.0, 540.0, camD) * 0.46;
          // Soft blue-white alpine aerial perspective on distant mountain ridges
          float ridgeHaze = smoothstep(42.0, 175.0, vTriWorldPos.y) * smoothstep(130.0, 860.0, camD) * 0.52;
          float aerialBlend = clamp(max(valleyMist, ridgeHaze) + smoothstep(320.0, 1180.0, camD) * 0.28, 0.0, 0.72);
          // v19.0 Multi-Octave Procedural Noise & Crevice Ambient Occlusion (AO)
          float fbm = sin(vTriWorldPos.x * 0.045 + cos(vTriWorldPos.z * 0.041) * 1.7) * 0.5
                    + cos(vTriWorldPos.x * 0.115 - vTriWorldPos.z * 0.108) * 0.3
                    + sin(vTriWorldPos.x * 0.27 + vTriWorldPos.z * 0.24) * 0.2;
          baseFinal *= (0.93 + 0.11 * fbm);
          float creviceAO = mix(0.68, 1.0, smoothstep(0.18, 0.88, flatness))
                          * mix(0.82, 1.0, smoothstep(uWaterY - 1.0, uWaterY + 14.0, vTriWorldPos.y));
          baseFinal *= creviceAO;
          // v19.0 Warm Golden-Sunset Valley Height Fog
          float expHeightFog = exp(-max(0.0, vTriWorldPos.y - (uWaterY + 1.5)) * 0.048)
                             * smoothstep(55.0, 420.0, camD) * 0.58;
          float totalFog = clamp(max(aerialBlend, expHeightFog), 0.0, 0.78);
          vec3 mistCol = mix(vec3(0.95, 0.80, 0.64), vec3(0.74, 0.83, 0.94), smoothstep(14.0, 105.0, vTriWorldPos.y));
          diffuseColor.rgb = mix(baseFinal, mistCol, totalFog);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          // v19.0 PBR Wet Shoreline vs Dry Highland Granite Roughness Contrast
          float wetBand = 1.0 - smoothstep(uWaterY + 0.1, uWaterY + 3.2, vTriWorldPos.y);
          roughnessFactor = mix(roughnessFactor, 0.22, wetBand * 0.85);`);
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.realmGroup.add(mesh);
  }

  _build3DGrassFields(realmId, landmarks) {
    if (realmId === 'nordic') return; // Snowfield realm uses frost instead of green meadow grass
    const tuftTex = this._loadTex('./assets/textures/foliage_grass_tuft.png', 1, 1, true);
    this._grassWindUniform = { value: 0 };
    const mat = new THREE.MeshStandardMaterial({
      map: tuftTex,
      color: realmId === 'aztec' ? 0xc2b26e : 0xb8c89c,
      transparent: true,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.0,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this._grassWindUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float uWindTime;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float tipMask = smoothstep(0.05, 1.55, position.y);
          vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float gust = sin(uWindTime * 2.1 + instWorld.x * 0.09 + instWorld.z * 0.07) * 0.28
                     + cos(uWindTime * 3.4 - instWorld.x * 0.16 + instWorld.z * 0.14) * 0.12;
          transformed.x += gust * tipMask;
          transformed.z += gust * 0.45 * tipMask;`);
    };

    // Crossed X-quad geometry for lush 3D volumetric grass tufts from every angle
    const p1 = new THREE.PlaneGeometry(2.6, 1.85);
    p1.translate(0, 0.82, 0);
    const p2 = p1.clone();
    p2.rotateY(Math.PI * 0.5);
    // Merge both quads into a single BufferGeometry for 1 draw call across 3,800 tufts!
    const pos1 = p1.attributes.position.array, pos2 = p2.attributes.position.array;
    const norm1 = p1.attributes.normal.array, norm2 = p2.attributes.normal.array;
    const uv1 = p1.attributes.uv.array, uv2 = p2.attributes.uv.array;
    const idx1 = p1.index.array, idx2 = p2.index.array;
    const vCount1 = p1.attributes.position.count;
    const merged = new THREE.BufferGeometry();
    const mPos = new Float32Array(pos1.length + pos2.length);
    mPos.set(pos1, 0); mPos.set(pos2, pos1.length);
    const mNorm = new Float32Array(norm1.length + norm2.length);
    mNorm.set(norm1, 0); mNorm.set(norm2, norm1.length);
    const mUv = new Float32Array(uv1.length + uv2.length);
    mUv.set(uv1, 0); mUv.set(uv2, uv1.length);
    const mIdx = new Uint16Array(idx1.length + idx2.length);
    mIdx.set(idx1, 0);
    for (let i = 0; i < idx2.length; i++) mIdx[idx1.length + i] = idx2[i] + vCount1;
    merged.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(mNorm, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(mUv, 2));
    merged.setIndex(new THREE.BufferAttribute(mIdx, 1));

    // v16.0: Dense multi-layer grounded meadows (7,600 tall grasses + 1,800 wildflowers/ferns, ZERO floating!)
    const maxTufts = 7600;
    const inst = new THREE.InstancedMesh(merged, mat, maxTufts);
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let placed = 0;
    let seed = 1337;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    for (let attempt = 0; attempt < 24000 && placed < maxTufts; attempt++) {
      const nearVillage = attempt < 11000;
      const cx = nearVillage ? 185 : 0;
      const cz = nearVillage ? 195 : -120;
      const spread = nearVillage ? 260 : 540;
      const gx = cx + (rand() - 0.5) * spread * 2;
      const gz = cz + (rand() - 0.5) * spread * 2;

      if (Math.hypot(gx - 185, gz - 195) < 42) continue;
      if (Math.hypot(gx - 0, gz + 310) < 62) continue;

      const gy = getTerrainHeight(gx, gz);
      if (gy < WATER_LEVEL + 2.0 || gy > 50) continue;
      const gE = getTerrainHeight(gx + 1.2, gz), gW = getTerrainHeight(gx - 1.2, gz);
      const gN = getTerrainHeight(gx, gz + 1.2), gS = getTerrainHeight(gx, gz - 1.2);
      const slope = Math.hypot(gE - gW, gN - gS) / 2.4;
      if (slope > 0.52) continue;
      // Sample minimum terrain height across tuft footprint and sink -0.22m so ZERO grass blades float!
      const minY = Math.min(gy, gE, gW, gN, gS);

      const sc = 0.74 + rand() * 1.02;
      dummy.position.set(gx, minY - 0.22, gz);
      dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.12);
      dummy.scale.set(sc, sc * (0.85 + rand() * 0.50), sc);
      dummy.updateMatrix();
      inst.setMatrixAt(placed++, dummy.matrix);
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    this.realmGroup.add(inst);

    // Secondary grounded wildflower & forest fern undergrowth layer
    const fernMat = new THREE.MeshStandardMaterial({
      map: tuftTex,
      color: realmId === 'aztec' ? 0xd8a842 : 0x7aa458,
      transparent: true,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.85,
    });
    const maxFerns = 1800;
    const fernInst = new THREE.InstancedMesh(merged, fernMat, maxFerns);
    let fPlaced = 0;
    for (let attempt = 0; attempt < 6000 && fPlaced < maxFerns; attempt++) {
      const gx = (rand() - 0.5) * 1040;
      const gz = (rand() - 0.5) * 1040;
      if (Math.hypot(gx - 185, gz - 195) < 44) continue;
      if (Math.hypot(gx - 0, gz + 310) < 64) continue;
      const gy = getTerrainHeight(gx, gz);
      if (gy < WATER_LEVEL + 2.2 || gy > 48) continue;
      const minY = Math.min(
        gy,
        getTerrainHeight(gx + 1.1, gz), getTerrainHeight(gx - 1.1, gz),
        getTerrainHeight(gx, gz + 1.1), getTerrainHeight(gx, gz - 1.1)
      );
      const sc = 0.60 + rand() * 0.72;
      dummy.position.set(gx, minY - 0.20, gz);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(sc * 1.15, sc * 0.72, sc * 1.15);
      dummy.updateMatrix();
      fernInst.setMatrixAt(fPlaced++, dummy.matrix);
    }
    fernInst.count = fPlaced;
    fernInst.instanceMatrix.needsUpdate = true;
    this.realmGroup.add(fernInst);
  }

  _buildWater() {
    // v19.3 High-resolution water mesh (220x220) with per-vertex exact water depth for soft feathered rounded pond edges!
    const geo = new THREE.PlaneGeometry(4600, 4600, 220, 220);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const depths = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      const th = getTerrainHeight(wx, wz);
      depths[i] = WATER_LEVEL - th; // > 0 underwater, <= 0 dry land
    }
    geo.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSkyMap:       { value: this.skyTex },
        uTime:         { value: 0 },
        uDeepColor:    { value: new THREE.Color(0x062d42) },
        uShallowColor: { value: new THREE.Color(0x1f8e88) },
        uBedColor:     { value: new THREE.Color(0x4a4335) },
        uSunColor:     { value: new THREE.Color(0xfff4d2) },
        uSunDir:       { value: SUN_DIR.clone() },
        uFogColor:     { value: new THREE.Color(0xc2def4) },
      },
      vertexShader: /* glsl */ `
        attribute float aDepth;
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vDepth;
        void main() {
          vec3 p = position;
          vDepth = aDepth;
          // v19.3 Calm Pond Physics: minimal ebb & flow (<= 0.025m in pond, damped to 0 at shoreline!)
          float inPond = 1.0 - smoothstep(140.0, 220.0, length(p.xz - vec2(10.0, 80.0)));
          float shoreDamp = smoothstep(0.0, 1.8, max(0.0, aDepth));
          float amp = mix(0.055, 0.018, inPond) * shoreDamp;
          float w1 = sin(p.x * 0.048 + uTime * 0.65 + p.z * 0.032) * amp;
          float w2 = cos(p.z * 0.062 - uTime * 0.52 - p.x * 0.024) * (amp * 0.72);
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
        uniform vec3 uBedColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        varying vec3 vWorldPos;
        varying float vDepth;
        const float PI = 3.14159265359;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.53);
          return fract(p.x * p.y);
        }
        // v20.1 Skewed-lattice organic gradient-like noise (eliminates axis-aligned square grid artifacts!)
        float noise2(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        const mat2 WROT1 = mat2(0.80, -0.60, 0.60, 0.80);
        const mat2 WROT2 = mat2(-0.48, -0.877, 0.877, -0.48);
        const mat2 WROT3 = mat2(0.927, 0.374, -0.374, 0.927);
        // Subtle organic shallow-water sunlight dappling (non-orthogonal, zero floating grid!)
        float causticWeb(vec2 p, float t) {
          vec2 p1 = WROT1 * (p * 0.27) + vec2(t * 0.09, -t * 0.07);
          vec2 p2 = WROT2 * (p * 0.41) + vec2(-t * 0.08, t * 0.11) + 5.3;
          vec2 p3 = WROT3 * (p * 0.67) + vec2(t * 0.06, t * 0.05) - 2.9;
          float n1 = noise2(p1 + vec2(noise2(p2 * 0.7), noise2(p3 * 0.7)) * 0.65);
          float n2 = noise2(p2 - vec2(n1, noise2(p1 * 0.8)) * 0.55);
          float softDapple = smoothstep(0.42, 0.88, n1 * 0.55 + n2 * 0.45);
          return clamp(softDapple * 0.65, 0.0, 0.75);
        }
        vec3 submergedCobbles(vec2 p) {
          vec2 rp = WROT1 * p;
          float s1 = noise2(rp * 1.45);
          float s2 = noise2(WROT2 * p * 2.9 + 1.9);
          float mortar = smoothstep(0.22, 0.68, s1 * 0.62 + s2 * 0.38);
          vec3 slateBlue = vec3(0.10, 0.25, 0.30);
          vec3 warmOchre = vec3(0.29, 0.27, 0.21);
          vec3 paleQuartz = vec3(0.24, 0.42, 0.46);
          vec3 pebble = mix(slateBlue, warmOchre, smoothstep(0.32, 0.72, noise2(WROT3 * p * 0.78 + 7.2)));
          pebble = mix(pebble, paleQuartz, smoothstep(0.64, 0.90, s2));
          return pebble * mix(0.60, 1.18, mortar);
        }
        // Multi-angle irrational-frequency natural pond & stream ripples (zero rectangular grid!)
        float pondRippleH(vec2 p, float t) {
          vec2 q1 = WROT1 * (p * 0.062) + vec2(t * 0.08, -t * 0.11);
          vec2 q2 = WROT2 * (p * 0.148) + vec2(-t * 0.13, t * 0.09) + 3.1;
          vec2 q3 = WROT3 * (p * 0.317) + vec2(t * 0.17, -t * 0.15) - 4.7;
          vec2 q4 = WROT1 * (WROT3 * (p * 0.613)) + vec2(-t * 0.22, t * 0.19) + 1.8;
          return noise2(q1) * 0.46
               + noise2(q2) * 0.30
               + noise2(q3) * 0.16
               + noise2(q4) * 0.08;
        }
        vec3 sampleSky(vec3 dir) {
          vec3 d = normalize(dir);
          float u = atan(d.z, d.x) / (2.0 * PI) + 0.5;
          float v = asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5;
          return texture2D(uSkyMap, vec2(u, v)).rgb;
        }
        void main() {
          // Discard cleanly slightly past waterline so no artifacts appear on dry terrain
          if (vDepth < -0.12) discard;

          vec2 wp = vWorldPos.xz;
          float depth = max(0.0, vDepth);

          // River vs calm pond flow blending
          float riverCenterX = -40.0 + sin(wp.y * 0.012) * 75.0;
          float inRiver = (wp.y > 115.0 && wp.y < 765.0) ? (1.0 - smoothstep(18.0, 46.0, abs(wp.x - riverCenterX))) : 0.0;
          float riverSlopeX = cos(wp.y * 0.012) * 75.0 * 0.012;
          vec2 flowDir = normalize(vec2(riverSlopeX, 1.0));
          // Calm slow drift in pond, brisker current only in river
          vec2 flowUv = wp - flowDir * (uTime * (0.45 + inRiver * 2.8));

          // Calm natural pond & stream breeze modulation (glassy mirror patches + gentle organic breeze ripples)
          float windPatch = smoothstep(0.26, 0.82, noise2(WROT1 * wp * 0.018 + vec2(uTime * 0.03, -uTime * 0.025)));
          float rippleAmp = mix(0.22, 0.62, windPatch) * (0.55 + 0.45 * smoothstep(0.0, 1.8, depth)) * (1.0 + inRiver * 0.42);

          vec2 warp = vec2(noise2(WROT2 * flowUv * 0.055 + uTime * 0.05), noise2(WROT3 * flowUv * 0.055 - uTime * 0.045 + 4.3));
          vec2 wSample = wp + (warp - 0.5) * (0.95 + inRiver * 1.45);

          float eps = 0.55;
          float hC = pondRippleH(wSample, uTime);
          float hX = pondRippleH(wSample + vec2(eps, 0.0), uTime);
          float hZ = pondRippleH(wSample + vec2(0.0, eps), uTime);

          // Subtle rotated capillary micro-ripples (non-orthogonal)
          vec2 mUv = WROT2 * flowUv * 0.58;
          float microX = (noise2(mUv + vec2(0.22, 0.0)) - noise2(mUv)) * 0.12;
          float microZ = (noise2(mUv + vec2(0.0, 0.22)) - noise2(mUv)) * 0.12;

          vec3 N = normalize(vec3(((hC - hX) * 1.55 + microX) * rippleAmp, 1.0, ((hC - hZ) * 1.55 + microZ) * rippleAmp));
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          // v19.7 Crystal-clear Beer-Lambert depth absorption (inspired by volcanic springs & alpine tarns)
          float absorbShallow = 1.0 - exp(-depth * 0.58);
          float absorbDeep = 1.0 - exp(-depth * 0.28);
          vec2 refractUv = wp + N.xz * (0.35 + min(depth, 4.0) * 0.22);
          vec3 bedCobble = mix(uBedColor, submergedCobbles(refractUv), 0.72);
          vec3 crystalTurquoise = mix(uShallowColor, vec3(0.06, 0.62, 0.72), 0.48);
          vec3 deepSapphire = mix(uDeepColor, vec3(0.02, 0.20, 0.46), 0.42);
          vec3 waterBody = mix(bedCobble, crystalTurquoise, absorbShallow);
          waterBody = mix(waterBody, deepSapphire, absorbDeep);

          // Crisp sunlit dual-scale underwater caustics glowing through clear shallows to mid-depth (0.08m - 6.8m)
          float causticMask = smoothstep(0.05, 0.38, depth) * (1.0 - smoothstep(2.6, 6.8, depth));
          float caust = causticWeb(flowUv + N.xz * 2.4, uTime);
          waterBody += vec3(0.18, 0.46, 0.52) * caust * causticMask * 0.34;

          // Luminous subsurface sun scatter inside translucent turquoise water
          float sss = pow(max(0.0, dot(V, -L + N * 0.5)), 2.8) * 0.26;
          waterBody += vec3(0.04, 0.34, 0.38) * sss;

          // Schlick Fresnel tuned so looking down reveals the sunlit clear riverbed, grazing angles mirror the sky
          float cosTheta = max(dot(N, V), 0.0);
          float fresnel = 0.025 + 0.88 * pow(1.0 - cosTheta, 4.8);
          fresnel = clamp(fresnel, 0.03, 0.72);

          vec3 R = reflect(-V, N);
          R.y = abs(R.y) * 0.88 + 0.08;
          vec3 skyRefl = sampleSky(R) * vec3(0.76, 0.84, 0.92);

          vec3 col = mix(waterBody, skyRefl, fresnel);

          // Dual-lobe crisp solar specular sparkle (broad sheen + tight pinpoint sun glints on calm ripples)
          vec3 H = normalize(L + V);
          float specBroad = pow(max(dot(N, H), 0.0), 64.0) * 0.34;
          float specGlint = pow(max(dot(N, H), 0.0), 420.0) * 3.4;
          col += uSunColor * (specBroad + specGlint) * smoothstep(0.0, 0.35, depth);

          // Delicate translucent pond shoreline meniscus (NOT thick ocean surf!) + subtle river current streaks
          float meniscus = smoothstep(0.0, 0.08, depth) * (1.0 - smoothstep(0.08, 0.34, depth));
          float meniscusNoise = smoothstep(0.45, 0.78, noise2(flowUv * 0.45 + warp));
          float riverStreaks = inRiver * smoothstep(0.66, 0.86, noise2(flowUv * vec2(0.45, 0.14))) * 0.20;
          col = mix(col, vec3(0.88, 0.94, 0.98), clamp(meniscus * meniscusNoise * 0.28 + riverStreaks, 0.0, 0.42));

          // Distance atmospheric fog
          float dist = length(cameraPosition - vWorldPos);
          float fogF = 1.0 - exp(-pow(dist * 0.00022, 2.0));
          col = mix(col, uFogColor * 0.86, clamp(fogF, 0.0, 0.85));

          // Soft alpha feathering at the rounded shoreline edge (0% -> 96% opacity over first 0.55m depth)
          float alpha = smoothstep(0.0, 0.52, depth) * 0.96;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const water = new THREE.Mesh(geo, mat);
    water.position.set(0, WATER_LEVEL, 0);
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
        float s1 = noise(vec2(vUv.x * 11.0, vUv.y * 5.5 + uTime * 3.6));
        float s2 = noise(vec2(vUv.x * 24.0, vUv.y * 10.0 + uTime * 5.6));
        float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        float topFade = smoothstep(1.0, 0.90, vUv.y);
        float mist = smoothstep(0.0, 0.22, vUv.y);
        float foam = clamp(s1 * 0.62 + s2 * 0.58, 0.0, 1.0);
        vec3 col = mix(vec3(0.46, 0.78, 0.92), vec3(0.97, 0.99, 1.0), smoothstep(0.28, 0.76, foam));
        gl_FragColor = vec4(col, edge * topFade * (0.58 + 0.38 * foam) * (0.68 + 0.32 * mist));
      }
    `;
    // v11.1 GROUNDED CLIFFSIDE WATERFALLS: Each waterfall pours down a massive sculpted mossy PBR rock cliff
    // anchored deep into the terrain with flanking crag shoulders, upper rock lip, boulders & churning plunge pool!
    const spots = [
      { x: -18, z: -135, rotY: 0.12, w: 13, h: 30 },
      { x: 34,  z: -145, rotY: -0.18, w: 10.5, h: 26 },
    ];
    const poolMat = new THREE.MeshStandardMaterial({
      color: 0x2ca8b8, roughness: 0.18, metalness: 0.25, transparent: true, opacity: 0.86,
    });
    const foamRingMat = new THREE.MeshBasicMaterial({
      color: 0xeef9ff, transparent: true, opacity: 0.65, depthWrite: false,
    });

    for (const s of spots) {
      const uniforms = { uTime: { value: 0 } };
      this.waterfallUniforms.push(uniforms);
      const wfMat = new THREE.ShaderMaterial({
        uniforms, vertexShader: wfVert, fragmentShader: wfFrag,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      });

      const yBase = Math.max(WATER_LEVEL, getTerrainHeight(s.x, s.z));
      const grp = new THREE.Group();
      grp.position.set(s.x, yBase, s.z);
      grp.rotation.y = s.rotY;

      // 1. Sculpted craggy mossy rock cliff face BEHIND the waterfall (anchored deep into terrain, ZERO clipping!)
      const cliffBack = new THREE.Mesh(new THREE.DodecahedronGeometry(s.w * 1.45, 2), this.matBoulder);
      cliffBack.scale.set(1.45, (s.h + 14) / (s.w * 2.2), 0.95);
      cliffBack.position.set(0, s.h * 0.44 - 2.5, -s.w * 1.38);
      cliffBack.rotation.y = 0.35;
      cliffBack.castShadow = true;
      cliffBack.receiveShadow = true;
      grp.add(cliffBack);

      // Flanking jagged rock cliff shoulders framing both sides of the cascade
      for (const side of [-1, 1]) {
        const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(s.w * 0.82, 2), this.matBoulder);
        shoulder.scale.set(0.92, (s.h * 1.05) / (s.w * 1.35), 0.85);
        shoulder.position.set(side * (s.w * 0.92), s.h * 0.42, -s.w * 0.55);
        shoulder.rotation.set(side * 0.12, side * 0.7, side * 0.08);
        shoulder.castShadow = true;
        shoulder.receiveShadow = true;
        grp.add(shoulder);

        // Lower mossy boulders around the plunge pool
        const bld = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 1), this.matBoulder);
        bld.scale.set(1.3, 0.72, 1.1);
        bld.position.set(side * (s.w * 0.68), 1.2, 4.4);
        grp.add(bld);
      }

      // Upper mossy rock crag lip at top of cliff where the river pours over
      const topLip = new THREE.Mesh(new THREE.DodecahedronGeometry(s.w * 0.72, 1), this.matBoulder);
      topLip.scale.set(1.6, 0.45, 0.9);
      topLip.position.set(0, s.h + 0.6, -3.4);
      grp.add(topLip);

      // 2. Full unobstructed cascading GLSL water curtain pouring down the front face of the cliff
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w * 0.96, s.h + 2.0, 8, 12), wfMat);
      mesh.position.set(0, s.h * 0.5, 2.35);
      mesh.rotation.x = 0.10;
      grp.add(mesh);

      // 3. Foaming turquoise plunge pool & mist clouds at the base
      const pool = new THREE.Mesh(new THREE.CircleGeometry(s.w * 0.95, 24), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.28, 4.8);
      grp.add(pool);

      const foam = new THREE.Mesh(new THREE.RingGeometry(s.w * 0.25, s.w * 0.72, 24), foamRingMat);
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(0, 0.34, 4.2);
      grp.add(foam);

      const sprayMat = new THREE.SpriteMaterial({
        map: this.realCloudTex, color: 0xeef9ff, transparent: true, opacity: 0.48, depthWrite: false,
      });
      for (let m = 0; m < 4; m++) {
        const sp = new THREE.Sprite(sprayMat);
        sp.position.set((m - 1.5) * (s.w * 0.28), 2.8 + (m % 2) * 1.8, 4.2 + (m % 2));
        sp.scale.set(12 + m * 2, 7 + m, 1);
        grp.add(sp);
      }

      this.staticGroup.add(grp);
    }
  }

  _buildClouds() {
    // v11.1 REAL PHOTOREALISTIC VOLUMETRIC FLY-THROUGH CUMULUS CLOUDS
    const cloudMatSun = new THREE.SpriteMaterial({
      map: this.realCloudTex, color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, fog: true,
    });
    const cloudMatShade = new THREE.SpriteMaterial({
      map: this.realCloudTex, color: 0xdbe6f2, transparent: true, opacity: 0.78, depthWrite: false, fog: true,
    });
    const cloudMatWispy = new THREE.SpriteMaterial({
      map: this.realCloudTex, color: 0xf4f8fc, transparent: true, opacity: 0.54, depthWrite: false, fog: true,
    });
    this.cloudMats.push(cloudMatSun, cloudMatShade, cloudMatWispy);

    // 78 Multi-Altitude Real Cumulus Formations (low fly-through banks 68-130m, mid decks 145-235m, high skyscapes 255-350m)
    for (let i = 0; i < 78; i++) {
      const grp = new THREE.Group();
      const layer = i % 3;
      const puffs = layer === 1 ? 5 : 4;
      for (let p = 0; p < puffs; p++) {
        const mat = p === 0 ? cloudMatSun : (p % 2 === 0 ? cloudMatShade : cloudMatWispy);
        const sp = new THREE.Sprite(mat);
        const angle = (p / puffs) * Math.PI * 2 + i * 0.7;
        const rad = p === 0 ? 0 : (layer === 2 ? 48 : 34) + (p % 3) * 20;
        sp.position.set(
          Math.cos(angle) * rad,
          p === 0 ? 8 : (p % 2 === 0 ? -4 : 5),
          Math.sin(angle) * rad * 0.72
        );
        const w = (p === 0 ? 185 : 125 + (p % 3) * 28) * (layer === 2 ? 1.3 : 1.0);
        sp.scale.set(w, w * 0.56, 1);
        grp.add(sp);
      }
      const altBase = layer === 0 ? 68 : (layer === 1 ? 148 : 255);
      const altSpan = layer === 0 ? 58 : (layer === 1 ? 82 : 88);
      // Place first 12 low-mid clouds within immediate sightlines of the valley so players can fly right through them!
      const spread = i < 14 ? 950 : 4200;
      grp.position.set((Math.random() - 0.5) * spread, altBase + Math.random() * altSpan, (Math.random() - 0.5) * spread);
      this.staticGroup.add(grp);
      this.clouds.push({
        grp,
        speed: (layer === 2 ? 4.4 : 2.2) + Math.random() * 2.8,
        radiusX: layer === 2 ? 115 : 88,
        radiusY: layer === 2 ? 42 : 34,
      });
    }
  }

  // Returns 0..1 mist immersion density when the player/dragon flies inside a real cumulus cloud bank!
  getCloudDensityAt(pos) {
    let maxD = 0;
    for (const c of this.clouds) {
      const dx = (pos.x - c.grp.position.x) / c.radiusX;
      const dy = (pos.y - c.grp.position.y) / c.radiusY;
      const dz = (pos.z - c.grp.position.z) / c.radiusX;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 1.0) {
        const val = Math.pow(1.0 - Math.sqrt(d2), 1.35);
        if (val > maxD) maxD = val;
      }
    }
    return Math.min(1, maxD);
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

  _landmarkWalls(root) {
    root.updateWorldMatrix(true,true);
    const walls=[], v=new THREE.Vector3();
    root.traverse(o=>{
      if(!o.isMesh||!o.visible)return;
      const g=o.geometry,position=g.getAttribute('position'),index=g.index;
      const point=i=>v.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(o.matrixWorld).clone();
      for(let i=0;i<(index?index.count:position.count);i+=3){
        const a=point(i),b=point(i+1),c=point(i+2);
        const normal=v.subVectors(b,a).cross(c.clone().sub(a)).normalize();
        if(Math.abs(normal.y)>.56)continue;
        walls.push({points:[a,b,c],left:Math.min(a.x,b.x,c.x),right:Math.max(a.x,b.x,c.x),
          near:Math.min(a.z,b.z,c.z),far:Math.max(a.z,b.z,c.z),
          low:Math.min(a.y,b.y,c.y),high:Math.max(a.y,b.y,c.y)});
      }
    });
    return walls;
  }

  _resolveLandmark(walls,pos,radius){
    const waist=pos.y+(radius<=1?.98:2.3);
    for(const f of walls){
      if(waist<f.low||waist>=f.high||pos.x<f.left-radius||pos.x>f.right+radius||
        pos.z<f.near-radius||pos.z>f.far+radius)continue;
      let x,z;
      for(let i=0;i<3;i++){
        const a=f.points[i],b=f.points[(i+1)%3];
        if((a.y>waist)===(b.y>waist))continue;
        const t=(waist-a.y)/(b.y-a.y),u=a.x+t*(b.x-a.x),v=a.z+t*(b.z-a.z);
        if(x===undefined){x=u;z=v;continue;}
        const dx=u-x,dz=v-z;
        const k=Math.max(0,Math.min(1,((pos.x-x)*dx+(pos.z-z)*dz)/Math.max(1e-10,dx*dx+dz*dz)));
        const rx=pos.x-x-k*dx,rz=pos.z-z-k*dz,d=Math.hypot(rx,rz);
        if(d<radius&&d>1e-8){pos.x+=rx*(radius/d-1);pos.z+=rz*(radius/d-1);}
        break;
      }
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
      if(colliderR>0)this.colliders.push({x,z,walls:this._landmarkWalls(m)});
      this.climbableRoots = this.climbableRoots || [];
      this.climbableRoots.push({ obj: m, x, z, r: Math.max(48, (typeof width === 'number' ? width * 1.15 : 55)) });
    }, undefined, () => {});

  }

  _getVillageMaterials() {
    if (this._vMats) return this._vMats;
    const stoneTex = this._loadTex('./assets/textures/tex_castle_ashlar_albedo.jpg', 2, 2, true);
    const woodTex  = this._loadTex('./assets/textures/tex_norse_stave_albedo.jpg', 2, 2, true);
    this._vMats = {
      stone: new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xd6cfc2, roughness: 0.88, metalness: 0.04 }),
      plaster: new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.92, metalness: 0.02 }),
      timber: new THREE.MeshStandardMaterial({ map: woodTex, color: 0x5c3a21, roughness: 0.84, metalness: 0.04 }),
      slateRoof: new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.78, metalness: 0.08 }),
      thatchRoof: new THREE.MeshStandardMaterial({ color: 0x9c7a44, roughness: 0.94, metalness: 0.0 }),
      redRoof: new THREE.MeshStandardMaterial({ color: 0x7c3426, roughness: 0.82, metalness: 0.04 }),
      windowGlow: new THREE.MeshStandardMaterial({ color: 0xffe09a, emissive: 0xff9d24, emissiveIntensity: 2.35, roughness: 0.20 }),
      doorWood: new THREE.MeshStandardMaterial({ color: 0x452815, roughness: 0.85 }),
      clothRed: new THREE.MeshStandardMaterial({ color: 0x9e2a2b, roughness: 0.88, side: THREE.DoubleSide }),
      clothBlue: new THREE.MeshStandardMaterial({ color: 0x26547c, roughness: 0.88, side: THREE.DoubleSide }),
      clothGold: new THREE.MeshStandardMaterial({ color: 0xc98a2c, roughness: 0.88, side: THREE.DoubleSide }),
      waterBlue: new THREE.MeshStandardMaterial({ color: 0x2d8fb8, emissive: 0x0b354a, roughness: 0.15, metalness: 0.35 }),
    };
    return this._vMats;
  }

  _build3DMedievalBuilding(x, z, {
    w = 13, d = 10, h = 7.5, rotY = 0, roofType = 'slate',
    twoStory = false, steeple = false, chimney = true, porch = false, label = 'Village Cottage'
  } = {}) {
    const M = this._getVillageMaterials();
    const hw = w * 0.5, hd = d * 0.5;
    const y = Math.min(
      getTerrainHeight(x, z),
      getTerrainHeight(x + hw, z + hd),
      getTerrainHeight(x - hw, z + hd),
      getTerrainHeight(x + hw, z - hd),
      getTerrainHeight(x - hw, z - hd)
    ) - 0.35;

    const grp = new THREE.Group();

    // Deep stone foundation plinth so building NEVER floats on slopes
    const found = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, 5.2, d + 1.0), M.stone);
    found.position.y = -2.2;
    found.receiveShadow = true; found.castShadow = true;
    grp.add(found);

    // Lower stone story
    const lowerH = twoStory ? h * 0.52 : h;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(w, lowerH, d), M.stone);
    lower.position.y = lowerH * 0.5;
    lower.castShadow = true; lower.receiveShadow = true;
    grp.add(lower);

    let roofBaseY = lowerH;
    let upperW = w, upperD = d;

    // Optional overhanging half-timbered 2nd story (classic medieval tavern/inn)
    if (twoStory) {
      const upperH = h * 0.48;
      upperW = w + 1.1; upperD = d + 1.1;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(upperW, upperH, upperD), M.plaster);
      upper.position.y = lowerH + upperH * 0.5;
      upper.castShadow = true; upper.receiveShadow = true;
      grp.add(upper);

      // Timber corner & horizontal beams
      const beamH = new THREE.Mesh(new THREE.BoxGeometry(upperW + 0.16, 0.35, upperD + 0.16), M.timber);
      beamH.position.y = lowerH + 0.15;
      grp.add(beamH);
      const beamTop = new THREE.Mesh(new THREE.BoxGeometry(upperW + 0.16, 0.35, upperD + 0.16), M.timber);
      beamTop.position.y = lowerH + upperH - 0.1;
      grp.add(beamTop);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, upperH, 0.42), M.timber);
          post.position.set(sx * (upperW * 0.5 - 0.1), lowerH + upperH * 0.5, sz * (upperD * 0.5 - 0.1));
          grp.add(post);
        }
      }
      roofBaseY = lowerH + upperH;
    }

    // Pitched 3D gable roof (triangular prism built from extruded/rotated roof slopes)
    const roofMat = roofType === 'thatch' ? M.thatchRoof : roofType === 'red' ? M.redRoof : M.slateRoof;
    const roofH = Math.max(3.6, upperD * 0.46);
    const slopeLen = Math.hypot(upperD * 0.5 + 1.1, roofH);
    const slopeAng = Math.atan2(roofH, upperD * 0.5 + 1.1);
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(upperW + 1.6, 0.48, slopeLen), roofMat);
      panel.position.set(0, roofBaseY + roofH * 0.48, side * (upperD * 0.25 + 0.32));
      panel.rotation.x = side * slopeAng;
      panel.castShadow = true; panel.receiveShadow = true;
      grp.add(panel);
    }
    // Gable end triangles (solid stone/plaster fill under the roof)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-upperD * 0.5, 0);
    gableShape.lineTo(upperD * 0.5, 0);
    gableShape.lineTo(0, roofH);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.35, bevelEnabled: false });
    gableGeo.rotateY(Math.PI / 2);
    const gMat = twoStory ? M.plaster : M.stone;
    for (const sx of [-1, 1]) {
      const gMesh = new THREE.Mesh(gableGeo, gMat);
      gMesh.position.set(sx * (upperW * 0.5 - 0.18), roofBaseY, 0);
      grp.add(gMesh);
    }
    // Ridge beam
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(upperW + 1.8, 0.45, 0.45), M.timber);
    ridge.position.set(0, roofBaseY + roofH, 0);
    grp.add(ridge);

    // Arched oak front door
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.2, 0.32), M.doorWood);
    door.position.set(0, 1.6, d * 0.5 + 0.08);
    grp.add(door);

    // Warm glowing mullioned windows on front & back
    const winOffsets = w >= 15 ? [-w * 0.32, w * 0.32] : [-w * 0.28, w * 0.28];
    for (const wx of winOffsets) {
      for (const sz of [-1, 1]) {
        const win1 = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.8, 0.22), M.windowGlow);
        win1.position.set(wx, Math.min(3.0, lowerH * 0.56), sz * (d * 0.5 + 0.04));
        grp.add(win1);
        if (twoStory) {
          const win2 = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.8, 0.22), M.windowGlow);
          win2.position.set(wx, lowerH + (roofBaseY - lowerH) * 0.52, sz * (upperD * 0.5 + 0.05));
          grp.add(win2);
        }
      }
    }

    // Optional stone chimney
    if (chimney) {
      const chim = new THREE.Mesh(new THREE.BoxGeometry(1.5, roofH + 3.2, 1.5), M.stone);
      chim.position.set(upperW * 0.32, roofBaseY + roofH * 0.55, -upperD * 0.18);
      chim.castShadow = true;
      grp.add(chim);
    }

    // Optional chapel belltower steeple
    if (steeple) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(5.6, h + 9.5, 5.6), M.stone);
      tower.position.set(0, (h + 9.5) * 0.5, -d * 0.38);
      tower.castShadow = true; tower.receiveShadow = true;
      grp.add(tower);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(4.2, 11.5, 4), M.slateRoof);
      spire.rotation.y = Math.PI * 0.25;
      spire.position.set(0, h + 9.5 + 5.6, -d * 0.38);
      spire.castShadow = true;
      grp.add(spire);
      const belfryWin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.8, 5.9), M.windowGlow);
      belfryWin.position.set(0, h + 6.5, -d * 0.38);
      grp.add(belfryWin);
    }

    // Optional front wooden tavern porch
    if (porch) {
      const pRoof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.32, 3.0), M.timber);
      pRoof.position.set(0, 3.6, d * 0.5 + 1.5);
      pRoof.rotation.x = 0.22;
      grp.add(pRoof);
      for (const sx of [-2.8, 2.8]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.32), M.timber);
        post.position.set(sx, 1.8, d * 0.5 + 2.7);
        grp.add(post);
      }
    }

    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    this.realmGroup.add(grp);
    this.climbableRoots = this.climbableRoots || [];
    this.climbableRoots.push({ obj: grp, x, z, r: Math.max(w, d) * 1.15 + 6 });

    const colR = Math.max(w, d) * 0.54;
    const totalH = roofBaseY + roofH + (steeple ? 12 : 0);
    this.destructibles.push({
      mesh: grp, architecture: true,
      pos: new THREE.Vector3(x, y + roofBaseY * 0.65, z),
      groundY: y,
      roofY: y + roofBaseY + roofH * 0.55,
      rotY,
      width: w,
      height: totalH,
      radius: colR + 2.5,
      hp: twoStory || steeple ? 190 : 140,
      maxHp: twoStory || steeple ? 190 : 140,
      destroyed: false,
      kind: 'painted_structure',
      label,
      colorHex: 0x3b2a1e,
      burning: false,
      burnTimer: 0,
      burnHoles: 0,
    });
    return grp;
  }

  _build3DWindmill(x, z, rotY = -0.4) {
    const M = this._getVillageMaterials();
    const y = getTerrainHeight(x, z) - 0.5;
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 5.4, 16.5, 12), M.stone);
    body.position.y = 7.2; body.castShadow = true; body.receiveShadow = true;
    grp.add(body);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(4.2, 5.2, 12), M.slateRoof);
    cap.position.y = 17.8; cap.castShadow = true;
    grp.add(cap);
    const hub = new THREE.Group();
    hub.position.set(0, 14.5, 4.1);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.35, 9.8, 0.25), M.timber);
      spar.position.y = 4.9;
      const sail = new THREE.Mesh(new THREE.BoxGeometry(1.85, 7.6, 0.08), M.plaster);
      sail.position.set(0.85, 5.4, 0.06);
      arm.add(spar, sail);
      hub.add(arm);
    }
    grp.add(hub);
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    this.realmGroup.add(grp);
    this.colliders.push({ x, z, r: 5.8, maxY: y + 20 });
    return grp;
  }

  _build3DMarketStall(x, z, rotY = 0, colorIdx = 0) {
    const M = this._getVillageMaterials();
    const y = getTerrainHeight(x, z) - 0.15;
    const grp = new THREE.Group();
    const cloth = colorIdx % 3 === 0 ? M.clothRed : colorIdx % 3 === 1 ? M.clothBlue : M.clothGold;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.35, 2.2), M.timber);
    counter.position.y = 0.7; counter.castShadow = true;
    grp.add(counter);
    for (const sx of [-2.4, 2.4]) {
      for (const sz of [-0.95, 0.95]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.6, 0.22), M.timber);
        post.position.set(sx, 1.8, sz);
        grp.add(post);
      }
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.18, 3.0), cloth);
    awning.position.set(0, 3.7, 0);
    awning.rotation.x = 0.18;
    awning.castShadow = true;
    grp.add(awning);
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    this.realmGroup.add(grp);
    this.colliders.push({ x, z, r: 2.6, maxY: y + 3.8 });
    return grp;
  }

  _build3DFountain(x, z) {
    const M = this._getVillageMaterials();
    const y = getTerrainHeight(x, z) - 0.1;
    const grp = new THREE.Group();
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 1.4, 16), M.stone);
    basin.position.y = 0.7; basin.receiveShadow = true; basin.castShadow = true;
    grp.add(basin);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 0.25, 16), M.waterBlue);
    water.position.y = 1.25;
    grp.add(water);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.15, 4.6, 10), M.stone);
    spire.position.y = 2.6; spire.castShadow = true;
    grp.add(spire);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.1, 0.75, 12), M.stone);
    bowl.position.y = 4.6;
    grp.add(bowl);
    grp.position.set(x, y, z);
    this.realmGroup.add(grp);
    this.colliders.push({ x, z, r: 4.5, maxY: y + 5.2 });
    return grp;
  }

  _placePaintedStructure(texPath, x, z, width, height, rotY = 0, crossed = false, colliderR = 5) {
    // Sample lowest corner across footprint & sink foundation firmly into sloped ground (zero floating buildings!)
    const half = Math.max(4, width * 0.36);
    const y = Math.min(
      getTerrainHeight(x, z),
      getTerrainHeight(x + half, z),
      getTerrainHeight(x - half, z),
      getTerrainHeight(x, z + half),
      getTerrainHeight(x, z - half)
    ) - 0.55;
    const mat = this._makePaintedPlateMat(texPath, 0.22);
    const grp = new THREE.Group();
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    p1.position.y = height * 0.44;
    grp.add(p1);
    if (crossed) {
      const p2 = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
      p2.position.y = height * 0.44;
      p2.rotation.y = Math.PI / 2;
      grp.add(p2);
    }
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.38, width * 0.46, 4.6, 14), this.matStone);
    plinth.position.y = -1.95;
    plinth.receiveShadow = true;
    grp.add(plinth);
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    this.realmGroup.add(grp);
    if (colliderR > 0) this.colliders.push({ x, z, r: Math.max(colliderR, (typeof width === 'number' ? width * 0.36 : colliderR)), maxY: y + (typeof height === 'number' ? height * 0.92 : 28) });

    // v11.2: Register every village building, castle keep, gatehouse & watchtower so rooftops & towers can catch fire and take charred burn holes!
    const isIgnitable = height >= 12 && !texPath.includes('fountain') && !texPath.includes('gargoyle') && !texPath.includes('cart');
    if (isIgnitable) {
      const isTower = texPath.includes('tower') || texPath.includes('castle') || texPath.includes('gatehouse') || texPath.includes('windmill');
      const label = texPath.includes('watchtower') ? 'Castle Watchtower'
        : texPath.includes('gatehouse') ? 'Castle Gatehouse'
        : texPath.includes('castle') ? 'Highland Castle Keep'
        : texPath.includes('tavern') ? 'Village Tavern Rooftop'
        : texPath.includes('forge') ? 'Blacksmith Forge Rooftop'
        : texPath.includes('chapel') ? 'Stone Chapel Belfry'
        : texPath.includes('windmill') ? 'Highland Windmill'
        : 'Village Rooftop';
      this.destructibles.push({
        mesh: grp,
        pos: new THREE.Vector3(x, y + height * 0.48, z),
        groundY: y,
        roofY: y + height * 0.72,
        rotY,
        width,
        height,
        radius: Math.max(width * 0.45, colliderR + 3.5),
        hp: isTower ? 220 : 140,
        maxHp: isTower ? 220 : 140,
        destroyed: false,
        kind: 'painted_structure',
        label,
        colorHex: 0x3b2a1e,
        burning: false,
        burnTimer: 0,
        burnHoles: 0,
      });
    }
  }

  _getBurnHoleTexture() {
    if (this._burnHoleTex) return this._burnHoleTex;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    // Outer soot/scorch halo
    const soot = ctx.createRadialGradient(128, 128, 36, 128, 128, 122);
    soot.addColorStop(0.0, 'rgba(10, 6, 4, 0.96)');
    soot.addColorStop(0.42, 'rgba(22, 12, 7, 0.88)');
    soot.addColorStop(0.68, 'rgba(38, 18, 9, 0.52)');
    soot.addColorStop(1.0, 'rgba(20, 10, 5, 0.0)');
    ctx.fillStyle = soot;
    ctx.beginPath();
    ctx.arc(128, 128, 122, 0, Math.PI * 2);
    ctx.fill();

    // Jagged glowing ember rim around the blown-through burn hole
    ctx.save();
    ctx.translate(128, 128);
    ctx.beginPath();
    const pts = 26;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const r = 56 + Math.sin(a * 5.0) * 9 + Math.cos(a * 9.0) * 6;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(255, 110, 22, 0.92)';
    ctx.shadowColor = '#ff5a00';
    ctx.shadowBlur = 16;
    ctx.stroke();

    // Pitch-black burned-through hollow breach core
    ctx.fillStyle = '#070403';
    ctx.fill();
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._burnHoleTex = tex;
    return tex;
  }

  _stampBurnHole(hitPos, size = 5.5, rotY = 0) {
    const tex = this._getBurnHoleTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const grp = new THREE.Group();
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    p2.rotation.y = Math.PI / 2;
    const p3 = new THREE.Mesh(new THREE.PlaneGeometry(size * 0.9, size * 0.9), mat);
    p3.rotation.x = Math.PI / 2;
    grp.add(p1, p2, p3);
    grp.position.copy(hitPos);
    grp.rotation.y = rotY + (Math.random() - 0.5) * 0.6;
    this.realmGroup.add(grp);
    return grp;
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
  _getArchMaterials() {
    if (this._realArchMats) return this._realArchMats;
    const timberTex = this._loadTex('./assets/textures/arch_timber_plaster.jpg', 2, 1, true);
    const slateTex = this._loadTex('./assets/textures/arch_slate_roof.jpg', 3, 2, true);
    const stoneTex = this._loadTex('./assets/textures/tex_castle_ashlar_albedo.jpg', 2, 2, true);
    const stoneNorm = this._loadTex('./assets/textures/tex_castle_ashlar_normal.jpg', 2, 2, false);
    const pagodaTex = this._loadTex('./assets/textures/tex_chinese_pagoda_albedo.jpg', 2, 2, true);
    const staveTex = this._loadTex('./assets/textures/tex_norse_stave_albedo.jpg', 2, 2, true);
    const aztecTex = this._loadTex('./assets/textures/tex_aztec_temple_albedo.jpg', 2, 2, true);
    const winTex = this._loadTex('./assets/textures/arch_medieval_window.jpg', 1, 1, true);
    const doorTex = this._loadTex('./assets/textures/arch_medieval_door.jpg', 1, 1, true);

    this._realArchMats = {
      timber: new THREE.MeshStandardMaterial({ map: timberTex, roughness: 0.86, metalness: 0.04 }),
      slate: new THREE.MeshStandardMaterial({ map: slateTex, roughness: 0.78, metalness: 0.08 }),
      stone: new THREE.MeshStandardMaterial({ map: stoneTex, normalMap: stoneNorm, normalScale: new THREE.Vector2(0.85, 0.85), roughness: 0.88, metalness: 0.05 }),
      darkWood: new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('dark_timber'), roughness: 0.84, metalness: 0.05 }),
      goldTrim: new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('hammered_gold'), roughness: 0.32, metalness: 0.82 }),
      bannerRed: new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('banner_damask'), roughness: 0.72, side: THREE.DoubleSide }),
      pagoda: new THREE.MeshStandardMaterial({ map: pagodaTex, roughness: 0.70, metalness: 0.10 }),
      pagodaRoof: new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('jade_roof_tile'), roughness: 0.42, metalness: 0.24 }),
      stave: new THREE.MeshStandardMaterial({ map: staveTex, roughness: 0.88, metalness: 0.06 }),
      aztec: new THREE.MeshStandardMaterial({ map: aztecTex, roughness: 0.86, metalness: 0.06 }),
      win: new THREE.MeshStandardMaterial({ map: winTex, emissiveMap: winTex, emissive: new THREE.Color(0xffaa38), emissiveIntensity: 1.45, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      door: new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.82, metalness: 0.12, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      water: new THREE.MeshStandardMaterial({ color: 0x166d7a, roughness: 0.12, metalness: 0.28 }),
      forgeGlow: new THREE.MeshStandardMaterial({ color: 0xff6214, emissive: new THREE.Color(0xff4e08), emissiveIntensity: 2.2, roughness: 0.4 }),
    };
    return this._realArchMats;
  }

  // Helper: pitched 3D triangular prism gable roof
  _makeGableRoof(w, h, d, mat) {
    const shape = new THREE.Shape();
    shape.moveTo(-w * 0.5, 0);
    shape.lineTo(w * 0.5, 0);
    shape.lineTo(0, h);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
    geo.translate(0, 0, -d * 0.5);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // v12.0: 100% SOLID 3D ARCHITECTURAL BUILDINGS (Zero X-shaped fake billboards!)
  _buildReal3DBuilding(kind, x, z, rotY = 0, scale = 1.0, colRadius = 8.0) {
    const M = this._getArchMaterials();
    const y = Math.max(WATER_LEVEL + 0.4, getTerrainHeight(x, z));
    const grp = new THREE.Group();
    grp.position.set(x, y - 0.35, z);
    grp.rotation.y = rotY;
    grp.scale.setScalar(scale);

    const addWin = (px, py, pz, ry, w = 2.0, h = 2.6) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.win);
      m.position.set(px, py, pz);
      m.rotation.y = ry;
      grp.add(m);
    };
    const addDoor = (px, py, pz, ry, w = 2.6, h = 4.0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.door);
      m.position.set(px, py, pz);
      m.rotation.y = ry;
      grp.add(m);
    };

    if (kind === 'tavern') {
      // Stone lower story + overhanging half-timbered upper story + steep slate gable roof + chimney + porch
      const base = new THREE.Mesh(new THREE.BoxGeometry(15.5, 5.2, 11.5), M.stone);
      base.position.y = 2.6; base.castShadow = true; base.receiveShadow = true;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(16.6, 5.4, 12.6), M.timber);
      upper.position.y = 7.9; upper.castShadow = true; upper.receiveShadow = true;
      const roof = this._makeGableRoof(14.2, 5.8, 17.8, M.slate);
      roof.rotation.y = Math.PI / 2;
      roof.position.y = 10.5;
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(2.1, 6.4, 2.1), M.stone);
      chimney.position.set(5.2, 13.8, -2.8); chimney.castShadow = true;
      // Front wooden awning porch
      const awning = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 3.0), M.slate);
      awning.position.set(0, 4.5, 7.0); awning.rotation.x = 0.25;
      for (const px of [-2.4, 2.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.4, 0.35), M.darkWood);
        post.position.set(px, 2.2, 8.2);
        grp.add(post);
      }
      grp.add(base, upper, roof, chimney, awning);
      addDoor(0, 2.0, 5.94, 0, 2.6, 3.9);
      for (const wx of [-4.6, 4.6]) {
        addWin(wx, 3.0, 5.94, 0, 2.1, 2.5);
        addWin(wx, 8.0, 6.48, 0, 2.2, 2.7);
        addWin(wx, 8.0, -6.48, Math.PI, 2.2, 2.7);
      }
      addWin(0, 8.0, 6.48, 0, 2.2, 2.7);
      for (const wz of [-2.8, 2.8]) {
        addWin(8.48, 8.0, wz, Math.PI / 2, 2.1, 2.6);
        addWin(-8.48, 8.0, wz, -Math.PI / 2, 2.1, 2.6);
      }
    } else if (kind === 'forge') {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(13.5, 6.4, 10.5), M.stone);
      hall.position.y = 3.2; hall.castShadow = true; hall.receiveShadow = true;
      const roof = this._makeGableRoof(12.2, 4.8, 15.0, M.slate);
      roof.rotation.y = Math.PI / 2;
      roof.position.y = 6.35;
      const stack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.8, 2.6), M.stone);
      stack.position.set(-4.5, 9.6, -2.5); stack.castShadow = true;
      // Glowing smithy hearth & open timber porch
      const leanRoof = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.4, 5.2), M.slate);
      leanRoof.position.set(1.5, 4.8, 7.6); leanRoof.rotation.x = 0.22;
      const hearth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 2.2), M.stone);
      hearth.position.set(-1.2, 0.9, 6.4);
      const fire = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 1.2), M.forgeGlow);
      fire.position.set(-1.2, 1.9, 6.4);
      const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 0.8), M.darkWood);
      anvil.position.set(2.8, 0.55, 7.6);
      grp.add(hall, roof, stack, leanRoof, hearth, fire, anvil);
      addDoor(3.2, 2.0, 5.46, 0, 2.5, 3.8);
      addWin(-3.4, 3.6, 5.46, 0, 2.1, 2.5);
      addWin(6.94, 3.6, 0, Math.PI / 2, 2.1, 2.5);
      addWin(-6.94, 3.6, 0, -Math.PI / 2, 2.1, 2.5);
    } else if (kind === 'chapel') {
      // Grand 3D stone cathedral nave + twin square bell towers with steep slate spires & gilded crosses
      const nave = new THREE.Mesh(new THREE.BoxGeometry(14.5, 11.5, 22.0), M.stone);
      nave.position.y = 5.75; nave.castShadow = true; nave.receiveShadow = true;
      const naveRoof = this._makeGableRoof(16.0, 7.2, 23.2, M.slate);
      naveRoof.position.y = 11.45;
      grp.add(nave, naveRoof);
      for (const tx of [-5.8, 5.8]) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(5.6, 20.5, 5.6), M.stone);
        tower.position.set(tx, 10.25, 9.2); tower.castShadow = true;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(4.4, 10.5, 4), M.slate);
        spire.position.set(tx, 25.6, 9.2); spire.rotation.y = Math.PI / 4; spire.castShadow = true;
        const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.6, 0.24), M.goldTrim);
        crossV.position.set(tx, 31.8, 9.2);
        const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 0.24), M.goldTrim);
        crossH.position.set(tx, 32.3, 9.2);
        grp.add(tower, spire, crossV, crossH);
        addWin(tx, 16.0, 12.06, 0, 2.0, 3.2);
        addWin(tx, 9.5, 12.06, 0, 1.9, 2.8);
      }
      addDoor(0, 2.9, 11.08, 0, 4.2, 5.6);
      addWin(0, 8.6, 11.08, 0, 3.2, 3.6);
      for (const wz of [-6.0, 0.0, 6.0]) {
        addWin(7.32, 6.2, wz, Math.PI / 2, 2.2, 4.2);
        addWin(-7.32, 6.2, wz, -Math.PI / 2, 2.2, 4.2);
      }
    } else if (kind === 'cottage') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(11.0, 3.4, 8.8), M.stone);
      base.position.y = 1.7; base.castShadow = true; base.receiveShadow = true;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(11.6, 3.8, 9.4), M.timber);
      upper.position.y = 5.3; upper.castShadow = true; upper.receiveShadow = true;
      const roof = this._makeGableRoof(10.8, 4.6, 12.8, M.slate);
      roof.rotation.y = Math.PI / 2;
      roof.position.y = 7.15;
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.6, 4.8, 1.6), M.stone);
      chimney.position.set(3.4, 10.2, -1.8);
      grp.add(base, upper, roof, chimney);
      addDoor(0, 1.75, 4.46, 0, 2.2, 3.4);
      addWin(-3.4, 5.2, 4.76, 0, 1.8, 2.2);
      addWin(3.4, 5.2, 4.76, 0, 1.8, 2.2);
      addWin(0, 5.2, -4.76, Math.PI, 1.9, 2.2);
      addWin(5.86, 5.2, 0, Math.PI / 2, 1.8, 2.2);
      addWin(-5.86, 5.2, 0, -Math.PI / 2, 1.8, 2.2);
    } else if (kind === 'windmill') {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.8, 18.0, 12), M.stone);
      tower.position.y = 9.0; tower.castShadow = true; tower.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(4.6, 5.2, 12), M.slate);
      cap.position.y = 20.5; cap.castShadow = true;
      const hub = new THREE.Group();
      hub.position.set(0, 16.5, 4.5);
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.8, 8), M.darkWood);
      axle.rotation.x = Math.PI / 2;
      hub.add(axle);
      for (let b = 0; b < 4; b++) {
        const bladeGrp = new THREE.Group();
        bladeGrp.rotation.z = (b * Math.PI) / 2;
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.35, 10.5, 0.25), M.darkWood);
        spar.position.y = 5.4;
        const sail = new THREE.Mesh(new THREE.BoxGeometry(2.1, 8.2, 0.08), M.timber);
        sail.position.set(1.1, 6.0, 0.06);
        bladeGrp.add(spar, sail);
        hub.add(bladeGrp);
      }
      grp.add(tower, cap, hub);
      addDoor(0, 1.9, 5.55, 0, 2.2, 3.6);
      addWin(0, 9.5, 4.85, 0, 1.7, 2.3);
      if (!this.windmillHubs) this.windmillHubs = [];
      this.windmillHubs.push(hub);
    } else if (kind === 'fountain') {
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 1.5, 8), M.stone);
      basin.position.y = 0.75; basin.receiveShadow = true;
      const water = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 4.9, 0.2, 8), M.water);
      water.position.y = 1.45;
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 4.6, 8), M.stone);
      ped.position.y = 2.8;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 1.2, 0.9, 8), M.stone);
      bowl.position.y = 4.9;
      grp.add(basin, water, ped, bowl);
    } else if (kind === 'gatehouse') {
      for (const tx of [-7.5, 7.5]) {
        const tw = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.5, 19.5, 10), M.stone);
        tw.position.set(tx, 9.75, 0); tw.castShadow = true;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(4.8, 6.2, 10), M.slate);
        cap.position.set(tx, 22.4, 0); cap.castShadow = true;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.2, 6), M.darkWood);
        pole.position.set(tx, 27.0, 0);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.2), M.bannerRed);
        flag.position.set(tx + 1.4, 28.4, 0);
        grp.add(tw, cap, pole, flag);
        addWin(tx, 12.5, 4.25, 0, 2.0, 2.8);
        addWin(tx, 12.5, -4.25, Math.PI, 2.0, 2.8);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(11.5, 7.0, 6.5), M.stone);
      bridge.position.y = 11.5; bridge.castShadow = true;
      grp.add(bridge);
      addWin(0, 12.0, 3.32, 0, 2.4, 3.0);
    } else if (kind === 'pagoda') {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.8, 15.2), M.stone);
      plinth.position.y = 0.7; plinth.receiveShadow = true; plinth.castShadow = true;
      grp.add(plinth);
      for (let t = 0; t < 4; t++) {
        const r = 8.5 - t * 1.4;
        const h = 5.4;
        const y0 = 1.2 + t * 5.2 + h * 0.5;
        const tier = new THREE.Mesh(new THREE.BoxGeometry(r * 1.5, h, r * 1.5), M.pagoda);
        tier.position.y = y0; tier.castShadow = true; tier.receiveShadow = true;
        const eaves = new THREE.Mesh(new THREE.ConeGeometry(r * 1.48, 2.9, 4), M.pagodaRoof);
        eaves.position.y = y0 + h * 0.5 + 1.0; eaves.rotation.y = Math.PI / 4; eaves.castShadow = true;
        const rimTrim = new THREE.Mesh(new THREE.BoxGeometry(r * 1.62, 0.32, r * 1.62), M.goldTrim);
        rimTrim.position.y = y0 + h * 0.5 - 0.15;
        grp.add(tier, eaves, rimTrim);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, h, 10), M.darkWood);
            col.position.set(sx * (r * 0.75 + 0.08), y0, sz * (r * 0.75 + 0.08));
            grp.add(col);
          }
        }
      }
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.38, 4.2, 12), M.goldTrim);
      spire.position.y = 25.8;
      grp.add(spire);
      addDoor(0, 3.0, 6.42, 0, 2.8, 4.0);
    } else if (kind === 'stave') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(13.0, 7.0, 16.0), M.stave);
      base.position.y = 3.5; base.castShadow = true;
      const r1 = this._makeGableRoof(15.2, 6.5, 17.5, M.slate); r1.position.y = 6.9;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(8.0, 5.5, 10.0), M.stave);
      upper.position.y = 11.5;
      const r2 = this._makeGableRoof(9.6, 6.2, 11.4, M.slate); r2.position.y = 14.2;
      grp.add(base, r1, upper, r2);
      addDoor(0, 2.2, 8.08, 0, 2.8, 4.2);
      addWin(0, 11.8, 5.08, 0, 2.0, 2.6);
    } else if (kind === 'pyramid') {
      for (let s = 0; s < 5; s++) {
        const w = 22.0 - s * 3.6;
        const step = new THREE.Mesh(new THREE.BoxGeometry(w, 3.4, w), M.aztec);
        step.position.y = s * 3.4 + 1.7; step.castShadow = true; step.receiveShadow = true;
        grp.add(step);
      }
      const temple = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.2, 5.2), M.aztec);
      temple.position.y = 19.1;
      const goldCap = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.7, 5.6), M.goldTrim);
      goldCap.position.y = 21.5;
      grp.add(temple, goldCap);
    }

    // v13.0: Register enterable 3D buildings with a warm glowing doorway lantern!
    const enterableMeta = {
      tavern:  { label: 'Highland Tavern',    doorZ: 6.2,  style: 'tavern' },
      forge:   { label: 'Blacksmith Forge',   doorZ: 5.8,  style: 'forge' },
      chapel:  { label: 'Stone Chapel',       doorZ: 8.6,  style: 'chapel' },
      cottage: { label: 'Village Cottage',    doorZ: 5.0,  style: 'cottage' },
      pagoda:  { label: 'Jade Sanctuary Hall',doorZ: 6.4,  style: 'pagoda' },
      stave:   { label: 'Nordic Mead Hall',   doorZ: 6.6,  style: 'stave' },
      pyramid: { label: 'Sun Temple Chamber', doorZ: 7.4,  style: 'pyramid' },
    }[kind];
    if (enterableMeta) {
      const ldz = enterableMeta.doorZ;
      const lantern = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffd27a })
      );
      lantern.position.set(0, 4.35, ldz * 0.92);
      grp.add(lantern);
      const sinR = Math.sin(rotY);
      const cosR = Math.cos(rotY);
      const distOut = (ldz + 2.2) * scale;
      const doorX = x + sinR * distOut;
      const doorZ = z + cosR * distOut;
      this.enterableBuildings.push({
        id: `${kind}_${Math.round(x)}_${Math.round(z)}`,
        kind,
        style: enterableMeta.style,
        label: enterableMeta.label,
        x, z,
        doorX,
        doorZ,
        doorY: Math.max(WATER_LEVEL + 0.3, getTerrainHeight(doorX, doorZ)),
        rotY,
        scale,
        radius: Math.max(10.5, colRadius * scale + 3.2),
      });
    }

    this.realmGroup.add(grp);
    this.climbableRoots = this.climbableRoots || [];
    this.climbableRoots.push({ obj: grp, x, z, r: Math.max(22, (colRadius || 12) * scale + 10) });
    if (colRadius > 0 && Array.isArray(this.colliders)) this.colliders.push({ x, z, architecture: grp });
    return grp;
  }

  updateInterior(dt) {
    if (this._interiorMixer) this._interiorMixer.update(dt);
  }

  // v13.0: Build a real, warmly lit, furnished 3D Building Interior Chamber at Y = 1200!
  buildInteriorChamber(bldg) {
    this.clearInteriorChamber();
    const M = this._getArchMaterials();
    const grp = new THREE.Group();
    grp.position.set(0, 1200, 0);

    const W = 16.0, H = 5.6, D = 14.0;
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.matCobble.map || M.stone.map,
      color: 0x6b5c4d,
      roughness: 0.84,
      metalness: 0.06,
    });
    const wallMat = (bldg.style === 'pagoda')
      ? new THREE.MeshStandardMaterial({ color: 0x6f221c, roughness: 0.72, metalness: 0.08 })
      : (bldg.style === 'pyramid'
        ? new THREE.MeshStandardMaterial({ map: M.stone.map, color: 0x9b8763, roughness: 0.85, metalness: 0.05 })
        : M.timber);
    const stoneWallMat = M.stone;
    const beamMat = M.darkWood;

    // Floor & Ceiling
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    grp.add(floor);

    // Woven central hearth rug
    const rugColor = bldg.style === 'pagoda' ? 0x9b1c1c : (bldg.style === 'stave' ? 0x264b73 : (bldg.style === 'pyramid' ? 0xb57c24 : 0x6e1f24));
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 5.2),
      new THREE.MeshStandardMaterial({ color: rugColor, roughness: 0.94, metalness: 0.02 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.03, -0.4);
    grp.add(rug);

    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(W, D),
      new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.92 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = H;
    grp.add(ceil);

    // 4 Solid Interior Walls (lower stone wainscot + upper timber/plaster)
    const addWall = (w, h, x, y, z, ry, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.45), mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.receiveShadow = true;
      grp.add(m);
    };
    // Back (-Z), Front (+Z), Left (-X), Right (+X)
    addWall(W, 2.0, 0, 1.0, -D / 2, 0, stoneWallMat);
    addWall(W, H - 2.0, 0, 2.0 + (H - 2.0) / 2, -D / 2, 0, wallMat);
    addWall(W, 2.0, 0, 1.0, D / 2, 0, stoneWallMat);
    addWall(W, H - 2.0, 0, 2.0 + (H - 2.0) / 2, D / 2, 0, wallMat);
    addWall(D, 2.0, -W / 2, 1.0, 0, Math.PI / 2, stoneWallMat);
    addWall(D, H - 2.0, -W / 2, 2.0 + (H - 2.0) / 2, 0, Math.PI / 2, wallMat);
    addWall(D, 2.0, W / 2, 1.0, 0, Math.PI / 2, stoneWallMat);
    addWall(D, H - 2.0, W / 2, 2.0 + (H - 2.0) / 2, 0, Math.PI / 2, wallMat);

    // Exposed Ceiling Timber Rafters & Corner Pillars
    for (let bz = -5.2; bz <= 5.2; bz += 2.6) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(W - 0.5, 0.42, 0.42), beamMat);
      beam.position.set(0, H - 0.24, bz);
      grp.add(beam);
    }
    for (const px of [-W / 2 + 0.45, W / 2 - 0.45]) {
      for (const pz of [-D / 2 + 0.45, 0, D / 2 - 0.45]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, H, 0.55), beamMat);
        col.position.set(px, H / 2, pz);
        grp.add(col);
      }
    }

    // Glowing Sunlit Interior Windows on Left & Right Walls
    for (const side of [-1, 1]) {
      for (const wz of [-3.2, 2.6]) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.4), M.win);
        win.position.set(side * (W / 2 - 0.26), 3.2, wz);
        win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        grp.add(win);
      }
    }

    // Crackling Stone Fireplace / Forge Hearth on Back Wall
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.6, 1.4), stoneWallMat);
    hearth.position.set(0, 1.8, -D / 2 + 0.72);
    grp.add(hearth);
    const firebox = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.7, 0.8),
      new THREE.MeshBasicMaterial({ color: 0x1a0804 })
    );
    firebox.position.set(0, 0.95, -D / 2 + 1.15);
    grp.add(firebox);

    const fireCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.68, 1.45, 7),
      new THREE.MeshBasicMaterial({ color: 0xffaa2b })
    );
    fireCore.position.set(0, 1.05, -D / 2 + 1.52);
    grp.add(fireCore);

    const hearthLight = new THREE.PointLight(0xff9b3d, 6.2, 22, 1.4);
    hearthLight.position.set(0, 2.2, -D / 2 + 2.2);
    grp.add(hearthLight);

    const ambientFill = new THREE.PointLight(0xffe7c2, 3.2, 24, 1.2);
    ambientFill.position.set(0, 4.6, 1.5);
    grp.add(ambientFill);

    // Theme-specific 3D Furnishings
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.78, metalness: 0.05 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.42, metalness: 0.78 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a84e, roughness: 0.32, metalness: 0.82 });

    // Supply Counter & Glowing Supply Chest (Interactive Restock Station!)
    const counter = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.15, 1.25), woodMat);
    counter.position.set(-4.6, 0.58, -3.4);
    grp.add(counter);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.82, 0.9), woodMat);
    chest.position.set(-4.6, 1.56, -3.4);
    grp.add(chest);
    const chestTrim = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.14, 0.96), goldMat);
    chestTrim.position.set(-4.6, 1.62, -3.4);
    grp.add(chestTrim);

    // v14.0: Real 3D Rigged Village Blacksmith / Shopkeeper standing behind the Supply Counter!
    const keeperAnchor = new THREE.Group();
    keeperAnchor.position.set(-4.6, 0.0, -4.65);
    keeperAnchor.rotation.y = 0.25;
    grp.add(keeperAnchor);
    const keeperUrl = bldg.style === 'pagoda'
      ? './assets/npcs/npc_chinese_archer.glb'
      : (bldg.style === 'stave'
        ? './assets/npcs/npc_nordic_hunter.glb'
        : (bldg.style === 'pyramid'
          ? './assets/npcs/npc_aztec_jaguar.glb'
          : './assets/npcs/npc_european_blacksmith.glb'));
    if (!this._interiorLoader) this._interiorLoader = new GLTFLoader();
    this._interiorLoader.load(keeperUrl, (gltf) => {
      if (this.interiorGroup !== grp) return;
      const npc = gltf.scene;
      npc.scale.setScalar(1.16);
      let kRightHand = null, kLeftHand = null;
      npc.traverse((o) => {
        if (o.isBone && o.name === 'RightHand') kRightHand = o;
        if (o.isBone && o.name === 'LeftHand') kLeftHand = o;
        if (o.isMesh || o.isSkinnedMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          o.frustumCulled = false;
          if (o.material) {
            o.material.envMapIntensity = 1.25;
            if (o.material.normalScale) o.material.normalScale.set(1.35, 1.35);
            if (o.material.map) o.material.map.colorSpace = THREE.SRGBColorSpace;
            o.material.needsUpdate = true;
          }
        }
      });
      const kWpnUrl = bldg.style === 'pagoda' || bldg.style === 'stave'
        ? './assets/weapons/wpn_elven_longbow.glb'
        : (bldg.style === 'pyramid' ? './assets/weapons/wpn_flanged_mace.glb' : './assets/weapons/wpn_steel_warhammer.glb');
      const kHand = (bldg.style === 'pagoda' || bldg.style === 'stave') ? kLeftHand : kRightHand;
      if (kHand) {
        this._interiorLoader.load(kWpnUrl, (wg) => {
          if (this.interiorGroup !== grp) return;
          const wm = wg.scene.clone(true);
          wm.traverse((m) => {
            if (m.isMesh && m.material) {
              m.material.envMapIntensity = 1.4;
              if (m.material.map) m.material.map.colorSpace = THREE.SRGBColorSpace;
            }
          });
          wm.position.set(0, -0.02, 0.06);
          wm.rotation.set(bldg.style === 'pagoda' || bldg.style === 'stave' ? 0.08 : -0.22, 0, 0);
          kHand.add(wm);
        }, undefined, () => {});
      }
      keeperAnchor.add(npc);
      const mixer = new THREE.AnimationMixer(npc);
      const idleClip = (gltf.animations || []).find((c) => c.name === 'Idle') || (gltf.animations || [])[0];
      if (idleClip) mixer.clipAction(idleClip).play();
      this._interiorMixer = mixer;
    }, undefined, () => {});

    if (bldg.style === 'forge') {
      // Blacksmith Anvil + Quench Barrel + Weapon Rack
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.85, 10), woodMat);
      stump.position.set(0.4, 0.42, -1.2);
      const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.52, 0.62), ironMat);
      anvil.position.set(0.4, 1.08, -1.2);
      grp.add(stump, anvil);
    } else if (bldg.style === 'chapel' || bldg.style === 'pyramid') {
      // Sanctuary Altar + Twin Golden Braziers
      const altar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 1.4), stoneWallMat);
      altar.position.set(0, 0.6, -2.6);
      grp.add(altar);
      for (const bx of [-3.2, 3.2]) {
        const braz = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.34, 1.35, 10), goldMat);
        braz.position.set(bx, 0.68, -2.4);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 6), new THREE.MeshBasicMaterial({ color: 0xffb830 }));
        flame.position.set(bx, 1.62, -2.4);
        grp.add(braz, flame);
      }
    } else {
      // Tavern / Hall Long Oak Table + Benches + Ale Kegs
      const table = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 1.7), woodMat);
      table.position.set(3.2, 1.0, -0.4);
      grp.add(table);
      for (const lx of [1.2, 5.2]) {
        for (const lz of [-1.0, 0.2]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 0.18), beamMat);
          leg.position.set(lx, 0.5, lz);
          grp.add(leg);
        }
      }
      for (const bz of [-1.8, 1.0]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 0.52), woodMat);
        bench.position.set(3.2, 0.52, bz);
        grp.add(bench);
      }
    }

    // Wooden Barrels & Supply Crates in corners
    for (const [bx, bz] of [[5.8, -5.0], [6.4, -3.9], [-6.2, 3.6], [5.8, 4.2]]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.46, 1.28, 12), woodMat);
      barrel.position.set(bx, 0.64, bz);
      grp.add(barrel);
    }

    // Heavy Oak Exit Door on Front Wall (+Z) with glowing brass handle & lintel light
    const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(3.1, 4.1, 0.35), beamMat);
    exitFrame.position.set(0, 2.05, D / 2 - 0.26);
    const exitDoor = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 3.7), M.door);
    exitDoor.position.set(0, 1.88, D / 2 - 0.46);
    exitDoor.rotation.y = Math.PI;
    const exitBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe082 })
    );
    exitBeacon.position.set(0, 4.25, D / 2 - 0.55);
    grp.add(exitFrame, exitDoor, exitBeacon);

    this.scene.add(grp);
    this._interiorGroup = grp;
    this._interiorAnim = { fireCore, hearthLight };
    return {
      spawnPos: new THREE.Vector3(0, 1200, 4.6),
      supplyPos: new THREE.Vector3(-4.6, 1200, -3.4),
      exitPos: new THREE.Vector3(0, 1200, 6.2),
      bounds: { minX: -6.9, maxX: 6.9, minZ: -5.5, maxZ: 6.1, floorY: 1200 },
    };
  }

  _makeInteriorTex(kind) {
    this._intTexCache = this._intTexCache || {};
    if (this._intTexCache[kind]) return this._intTexCache[kind];
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    if (kind === 'oak_floor') {
      g.fillStyle = '#4e331e'; g.fillRect(0, 0, 512, 512);
      const planks = 8;
      const ph = 512 / planks;
      for (let i = 0; i < planks; i++) {
        const y = i * ph;
        const shade = (i % 3) * 9 - 8;
        g.fillStyle = `rgb(${82 + shade},${54 + shade},${31 + Math.floor(shade * 0.6)})`;
        g.fillRect(0, y + 2, 512, ph - 3);
        for (let k = 0; k < 24; k++) {
          g.strokeStyle = `rgba(34,18,8,${0.08 + (k % 4) * 0.04})`;
          g.beginPath(); g.moveTo(0, y + 4 + (k * 2.6) % (ph - 6));
          g.bezierCurveTo(170, y + (k * 5) % ph, 340, y + ((k + 3) * 4) % ph, 512, y + 4 + (k * 2.6) % (ph - 6));
          g.stroke();
        }
        const seamX = ((i * 173 + 90) % 420) + 45;
        g.fillStyle = '#24140a'; g.fillRect(seamX, y, 3, ph);
        g.fillRect(0, y, 512, 3);
        g.fillStyle = '#1d140f';
        g.beginPath(); g.arc(seamX - 10, y + 12, 2.5, 0, Math.PI * 2); g.arc(seamX + 12, y + ph - 12, 2.5, 0, Math.PI * 2); g.fill();
      }
    } else if (kind === 'stone_wall') {
      g.fillStyle = '#3b3732'; g.fillRect(0, 0, 512, 512);
      const rows = 8; const rh = 512 / rows;
      for (let r = 0; r < rows; r++) {
        let x = (r % 2) * -42;
        while (x < 512) {
          const w = 78 + ((r * 37 + Math.abs(x) * 13) % 54);
          const v = 76 + ((r * 19 + Math.abs(x) * 7) % 34);
          g.fillStyle = `rgb(${v + 4},${v},${v - 6})`;
          g.fillRect(x + 3, r * rh + 3, w - 6, rh - 6);
          g.strokeStyle = 'rgba(255,245,230,0.09)';
          g.strokeRect(x + 4, r * rh + 4, w - 8, rh - 8);
          x += w;
        }
      }
    } else if (kind === 'plaster_timber') {
      g.fillStyle = '#c8b89a'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = i % 2 ? 'rgba(92,72,48,0.06)' : 'rgba(255,248,230,0.07)';
        g.fillRect((i * 73) % 512, (i * 137) % 512, 18, 12);
      }
      g.fillStyle = '#3a2414';
      g.fillRect(0, 0, 512, 28); g.fillRect(0, 484, 512, 28);
      g.fillRect(0, 0, 30, 512); g.fillRect(241, 0, 30, 512); g.fillRect(482, 0, 30, 512);
      g.lineWidth = 22; g.strokeStyle = '#3a2414';
      g.beginPath(); g.moveTo(15, 240); g.lineTo(256, 15); g.moveTo(497, 240); g.lineTo(256, 15); g.stroke();
    } else if (kind === 'rug') {
      g.fillStyle = '#6f181d'; g.fillRect(0, 0, 512, 512);
      g.strokeStyle = '#d4a347'; g.lineWidth = 18; g.strokeRect(22, 22, 468, 468);
      g.strokeStyle = '#243a5e'; g.lineWidth = 10; g.strokeRect(48, 48, 416, 416);
      g.strokeStyle = '#e2be68'; g.lineWidth = 6; g.strokeRect(66, 66, 380, 380);
      g.fillStyle = '#922228';
      g.beginPath(); g.moveTo(256, 95); g.lineTo(405, 256); g.lineTo(256, 417); g.lineTo(107, 256); g.closePath(); g.fill();
      g.strokeStyle = '#e2be68'; g.lineWidth = 5; g.stroke();
      g.fillStyle = '#1e3554';
      g.beginPath(); g.arc(256, 256, 56, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#f0ca72'; g.lineWidth = 4; g.stroke();
    } else if (kind === 'carved_oak' || kind === 'dark_timber') {
      const dark = kind === 'dark_timber';
      g.fillStyle = dark ? '#341f11' : '#653e22';
      g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 120; i++) {
        const y = (i * 4.3) % 512;
        g.strokeStyle = i % 2 === 0
          ? (dark ? 'rgba(18,9,4,0.34)' : 'rgba(38,19,8,0.28)')
          : (dark ? 'rgba(104,68,38,0.16)' : 'rgba(176,120,66,0.20)');
        g.lineWidth = 1.5 + (i % 4);
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(160, y + Math.sin(i) * 14, 340, y - Math.cos(i) * 14, 512, y);
        g.stroke();
      }
      // Wood plank bevel seams & iron stud accents
      for (let p = 0; p < 4; p++) {
        const py = p * 128;
        g.fillStyle = 'rgba(16,8,3,0.52)'; g.fillRect(0, py, 512, 3);
        g.fillStyle = 'rgba(255,220,175,0.08)'; g.fillRect(0, py + 3, 512, 2);
      }
    } else if (kind === 'wrought_iron') {
      g.fillStyle = '#2d3238'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 900; i++) {
        const x = (i * 71) % 512, y = (i * 131) % 512;
        const r = 4 + (i % 9);
        g.fillStyle = i % 2 === 0 ? 'rgba(85,96,108,0.14)' : 'rgba(12,15,18,0.20)';
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < 80; i++) {
        g.strokeStyle = 'rgba(180,196,214,0.10)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, (i * 6.5) % 512); g.lineTo(512, (i * 6.5 + 14) % 512); g.stroke();
      }
    } else if (kind === 'hammered_gold') {
      const grad = g.createLinearGradient(0, 0, 512, 512);
      grad.addColorStop(0, '#c6922c'); grad.addColorStop(0.5, '#e8be58'); grad.addColorStop(1, '#a8751d');
      g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 650; i++) {
        const x = (i * 83) % 512, y = (i * 149) % 512;
        g.fillStyle = i % 2 === 0 ? 'rgba(255,244,195,0.14)' : 'rgba(88,52,8,0.14)';
        g.beginPath(); g.arc(x, y, 5 + (i % 7), 0, Math.PI * 2); g.fill();
      }
    } else if (kind === 'jade_roof_tile') {
      g.fillStyle = '#18423c'; g.fillRect(0, 0, 512, 512);
      const cols = 12, rows = 10;
      const cw = 512 / cols, rh = 512 / rows;
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const x = col * cw, y = r * rh;
          const tg = g.createLinearGradient(x, y, x + cw, y + rh);
          tg.addColorStop(0, '#2c6e62'); tg.addColorStop(0.55, '#1d5249'); tg.addColorStop(1, '#0e2d28');
          g.fillStyle = tg;
          g.fillRect(x + 2, y + 2, cw - 4, rh - 3);
          g.strokeStyle = 'rgba(190,245,230,0.16)';
          g.lineWidth = 2;
          g.beginPath(); g.arc(x + cw * 0.5, y + rh - 4, cw * 0.42, 0, Math.PI); g.stroke();
        }
      }
    } else if (kind === 'banner_damask') {
      g.fillStyle = '#8e181e'; g.fillRect(0, 0, 512, 512);
      g.strokeStyle = '#d8a640'; g.lineWidth = 18; g.strokeRect(18, 18, 476, 476);
      for (let y = 0; y < 512; y += 8) {
        g.fillStyle = y % 16 === 0 ? 'rgba(255,220,160,0.06)' : 'rgba(20,4,4,0.08)';
        g.fillRect(0, y, 512, 4);
      }
      g.fillStyle = 'rgba(226,184,84,0.35)';
      g.beginPath(); g.moveTo(256, 110); g.lineTo(356, 256); g.lineTo(256, 402); g.lineTo(156, 256); g.closePath(); g.fill();
    } else if (kind === 'arena_sand') {
      g.fillStyle = '#ccb48a'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 2400; i++) {
        const x = (i * 97) % 512, y = (i * 193) % 512;
        g.fillStyle = i % 3 === 0 ? 'rgba(130,104,68,0.16)' : (i % 3 === 1 ? 'rgba(246,232,202,0.18)' : 'rgba(92,70,44,0.12)');
        g.fillRect(x, y, 6 + (i % 8), 4 + (i % 6));
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    if (kind === 'oak_floor') tex.repeat.set(4, 3.5);
    if (kind === 'stone_wall') tex.repeat.set(4, 1.2);
    if (kind === 'plaster_timber') tex.repeat.set(3, 1);
    this._intTexCache[kind] = tex;
    return tex;
  }


  // v20.1 Real multi-plane animated volumetric fire (replaces ALL flat yellow triangle/cone flames!)
  _createRealisticFlameCluster(w = 1.25, h = 1.65, registerWorldAnim = false) {
    const grp = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      map: this.realisticFlameTex,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const planeGeo = new THREE.PlaneGeometry(w, h);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(planeGeo, mat);
      m.position.y = h * 0.44;
      m.rotation.y = (i * Math.PI) / 3;
      grp.add(m);
    }
    // Inner bright core tongue slightly offset for organic thickness
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.65, h * 0.78), mat);
    inner.position.set(0, h * 0.34, 0);
    inner.rotation.y = Math.PI / 6;
    grp.add(inner);
    if (registerWorldAnim) {
      this.animatedFlames = this.animatedFlames || [];
      this.animatedFlames.push({
        group: grp,
        speed: 4.5 + Math.random() * 2.5,
        phase: Math.random() * 6.28,
        baseRotY: Math.random() * Math.PI,
      });
    }
    return grp;
  }

  clearInteriorChamber() {
    this._interiorMixer = null;
    this._interiorAnim = null;
    if (this.staticGroup) this.staticGroup.visible = true;
    if (this.realmGroup) this.realmGroup.visible = true;
    if (this.interiorGroup) {
      this.scene.remove(this.interiorGroup);
      this.interiorGroup = null;
      this.interiorMeta = null;
    }
  }

  updateInterior(dt) {
    if (this._interiorMixer) this._interiorMixer.update(dt);
  }

  // v15.0: ZERO-SHAKE Photorealistic Furnished 3D Building Interior at World Origin (0,0,0) with Exterior Hidden!
  buildInteriorChamber(bldg) {
    this.clearInteriorChamber();
    if (this.staticGroup) this.staticGroup.visible = false;
    if (this.realmGroup) this.realmGroup.visible = false;
    const M = this._getArchMaterials();
    const grp = new THREE.Group();
    grp.position.set(0, 0, 0);

    const W = 16.0, H = 5.8, D = 14.0;
    const floorMat = new THREE.MeshStandardMaterial({
      map: this._makeInteriorTex('oak_floor'),
      roughness: 0.68,
      metalness: 0.06,
    });
    const stoneWallMat = new THREE.MeshStandardMaterial({
      map: this._makeInteriorTex('stone_wall'),
      roughness: 0.88,
      metalness: 0.04,
    });
    const wallMat = (bldg.style === 'pagoda')
      ? new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('plaster_timber'), color: 0xb85244, roughness: 0.72, metalness: 0.06 })
      : (bldg.style === 'pyramid'
        ? new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('stone_wall'), color: 0xc2ab82, roughness: 0.85, metalness: 0.04 })
        : new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('plaster_timber'), roughness: 0.82, metalness: 0.04 }));
    const beamMat = new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('dark_timber'), roughness: 0.82, metalness: 0.05 });

    // Hand-Hewn Oak Plank Floor & Timber Ceiling
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    grp.add(floor);

    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 4.8),
      new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('rug'), roughness: 0.92, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.4, 0.02, -0.4);
    grp.add(rug);

    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(W, D),
      new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('oak_floor'), color: 0x5c4230, roughness: 0.90 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = H;
    grp.add(ceil);

    // 4 Solid Photorealistic Walls (fieldstone wainscot + timber-framed upper plaster)
    const addWall = (w, h, x, y, z, ry, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.48), mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.receiveShadow = true;
      grp.add(m);
    };
    addWall(W, 2.0, 0, 1.0, -D / 2, 0, stoneWallMat);
    addWall(W, H - 2.0, 0, 2.0 + (H - 2.0) / 2, -D / 2, 0, wallMat);
    addWall(W, 2.0, 0, 1.0, D / 2, 0, stoneWallMat);
    addWall(W, H - 2.0, 0, 2.0 + (H - 2.0) / 2, D / 2, 0, wallMat);
    addWall(D, 2.0, -W / 2, 1.0, 0, Math.PI / 2, stoneWallMat);
    addWall(D, H - 2.0, -W / 2, 2.0 + (H - 2.0) / 2, 0, Math.PI / 2, wallMat);
    addWall(D, 2.0, W / 2, 1.0, 0, Math.PI / 2, stoneWallMat);
    addWall(D, H - 2.0, W / 2, 2.0 + (H - 2.0) / 2, 0, Math.PI / 2, wallMat);

    // Exposed Ceiling Timber Rafters & Corner Pillars
    for (let bz = -5.2; bz <= 5.2; bz += 2.6) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(W - 0.5, 0.40, 0.38), beamMat);
      beam.position.set(0, H - 0.22, bz);
      grp.add(beam);
    }
    for (const px of [-W / 2 + 0.42, W / 2 - 0.42]) {
      for (const pz of [-D / 2 + 0.42, 0, D / 2 - 0.42]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.52, H, 0.52), beamMat);
        col.position.set(px, H / 2, pz);
        grp.add(col);
      }
    }

    // Glowing Sunlit Windows + Diagonal Volumetric Sunbeam Shafts
    const beamLightMat = new THREE.MeshBasicMaterial({ color: 0xffe8b0, transparent: true, opacity: 0.11, depthWrite: false, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      for (const wz of [-3.2, 2.4]) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.4), M.win);
        win.position.set(side * (W / 2 - 0.28), 3.3, wz);
        win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        grp.add(win);
        if (side === 1) {
          const shaft = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 6.2), beamLightMat);
          shaft.position.set(W / 2 - 2.3, 2.0, wz);
          shaft.rotation.set(0, -Math.PI / 2, 0.55);
          grp.add(shaft);
        }
      }
    }

    // Wrought-Iron Hanging Medieval Chandelier with 6 Glowing Candles
    const ironMat = new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('wrought_iron'), roughness: 0.42, metalness: 0.78 });
    const goldMat = new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('hammered_gold'), roughness: 0.30, metalness: 0.84 });
    const woodMat = new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('carved_oak'), roughness: 0.68, metalness: 0.06 });
    const waxMat = new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.62 });
    const intFlames = [];

    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), ironMat);
    chain.position.set(0.2, H - 0.85, -0.4);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.07, 8, 24), ironMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(0.2, H - 1.65, -0.4);
    grp.add(chain, hoop);
    for (let ci = 0; ci < 6; ci++) {
      const ca = (ci / 6) * Math.PI * 2;
      const cx = 0.2 + Math.cos(ca) * 1.35;
      const cz = -0.4 + Math.sin(ca) * 1.35;
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.28, 6), waxMat);
      candle.position.set(cx, H - 1.48, cz);
      const fl = this._createRealisticFlameCluster(0.11, 0.20, false);
      fl.position.set(cx, H - 1.34, cz);
      intFlames.push({ group: fl, phase: ci * 1.1, speed: 6.2 });
      grp.add(candle, fl);
    }

    // Crackling Stone Fireplace / Forge Hearth on Back Wall with Logs & Embers
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.8, 1.5), stoneWallMat);
    hearth.position.set(0.4, 1.9, -D / 2 + 0.75);
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.28, 1.75), beamMat);
    mantle.position.set(0.4, 3.85, -D / 2 + 0.82);
    grp.add(hearth, mantle);
    const firebox = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.75, 0.85), new THREE.MeshBasicMaterial({ color: 0x160703 }));
    firebox.position.set(0.4, 0.95, -D / 2 + 1.18);
    grp.add(firebox);
    const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.38, 12), beamMat);
    log1.rotation.z = Math.PI / 2; log1.rotation.y = 0.18; log1.position.set(0.4, 0.22, -D / 2 + 1.48);
    const log2 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.24, 12), beamMat);
    log2.rotation.z = Math.PI / 2; log2.rotation.y = -0.32; log2.position.set(0.42, 0.34, -D / 2 + 1.42);
    const emberMat = new THREE.MeshStandardMaterial({ color: 0x3a0c04, emissive: 0xff4a0a, emissiveIntensity: 2.2, roughness: 0.85 });
    const embers = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.16, 0.68), emberMat);
    embers.position.set(0.4, 0.10, -D / 2 + 1.48);
    grp.add(log1, log2, embers);

    // v20.1 REAL animated multi-plane volumetric fireplace fire (matching dragon fire, zero yellow triangle!)
    const fireCore = this._createRealisticFlameCluster(1.55, 1.68, false);
    fireCore.position.set(0.4, 0.18, -D / 2 + 1.48);
    intFlames.push({ group: fireCore, phase: 0.0, speed: 5.4 });
    const fireSideL = this._createRealisticFlameCluster(0.85, 1.05, false);
    fireSideL.position.set(-0.18, 0.16, -D / 2 + 1.44);
    intFlames.push({ group: fireSideL, phase: 1.9, speed: 6.3 });
    const fireSideR = this._createRealisticFlameCluster(0.85, 1.08, false);
    fireSideR.position.set(0.95, 0.16, -D / 2 + 1.45);
    intFlames.push({ group: fireSideR, phase: 3.7, speed: 5.9 });
    grp.add(fireCore, fireSideL, fireSideR);

    const hearthLight = new THREE.PointLight(0xff9b3d, 6.8, 24, 1.35);
    hearthLight.position.set(0.4, 2.2, -D / 2 + 2.4);
    grp.add(hearthLight);

    const ambientFill = new THREE.PointLight(0xffe7c2, 3.8, 26, 1.15);
    ambientFill.position.set(0.2, H - 1.4, -0.4);
    grp.add(ambientFill);
    grp.add(new THREE.HemisphereLight(0xfff1dc, 0x3b281a, 0.85));

    // Carved Oak Supply Counter, Ale Barrels, Tankards & Brass-Bound Supply Chest
    const counter = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.15, 1.3), woodMat);
    counter.position.set(-4.6, 0.58, -3.4);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.12, 1.48), beamMat);
    counterTop.position.set(-4.6, 1.20, -3.4);
    grp.add(counter, counterTop);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.82, 0.9), woodMat);
    chest.position.set(-4.6, 1.66, -3.4);
    const chestTrim = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.14, 0.96), goldMat);
    chestTrim.position.set(-4.6, 1.72, -3.4);
    grp.add(chest, chestTrim);

    // Ale Barrels & Pewter Tankards
    for (const [bx, bz] of [[-6.8, -5.6], [-6.8, -4.4], [6.6, -5.4]]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.15, 12), woodMat);
      barrel.position.set(bx, 0.58, bz);
      const band1 = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 12), ironMat);
      band1.position.set(bx, 0.85, bz);
      const band2 = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 12), ironMat);
      band2.position.set(bx, 0.30, bz);
      grp.add(barrel, band1, band2);
    }

    // Wall-Mounted Crossed Steel Swords & Heraldic Shield above Fireplace
    const shieldWall = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.42, 0.12, 16), new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('banner_damask'), roughness: 0.45, metalness: 0.35 }));
    shieldWall.rotation.x = Math.PI / 2;
    shieldWall.position.set(0.4, 4.75, -D / 2 + 0.32);
    const sw1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.65, 0.04), new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.22, metalness: 0.88 }));
    sw1.position.set(0.4, 4.75, -D / 2 + 0.26); sw1.rotation.z = 0.65;
    const sw2 = sw1.clone(); sw2.rotation.z = -0.65;
    grp.add(shieldWall, sw1, sw2);

    // v15.0: R09-Organic Real 3D Rigged Village Blacksmith / Shopkeeper standing behind Supply Counter!
    const keeperAnchor = new THREE.Group();
    keeperAnchor.position.set(-4.6, 0.0, -4.75);
    keeperAnchor.rotation.y = 0.22;
    grp.add(keeperAnchor);
    const keeperUrl = bldg.style === 'pagoda'
      ? './assets/npcs/npc_chinese_archer.glb'
      : (bldg.style === 'stave'
        ? './assets/npcs/npc_nordic_hunter.glb'
        : (bldg.style === 'pyramid'
          ? './assets/npcs/npc_aztec_jaguar.glb'
          : './assets/npcs/npc_european_blacksmith.glb'));
    if (!this._interiorLoader) this._interiorLoader = new GLTFLoader();
    this._interiorLoader.load(keeperUrl, (gltf) => {
      if (this.interiorGroup !== grp) return;
      const npc = gltf.scene;
      npc.scale.setScalar(1.16);
      npc.traverse((o) => {
        if (o.isMesh || o.isSkinnedMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          o.frustumCulled = false;
          if (o.material && o.material.map) {
            o.material.map.colorSpace = THREE.SRGBColorSpace;
            o.material.needsUpdate = true;
          }
        }
      });
      keeperAnchor.add(npc);
      const mixer = new THREE.AnimationMixer(npc);
      const idleClip = (gltf.animations || []).find((c) => c.name === 'Idle') || (gltf.animations || [])[0];
      if (idleClip) mixer.clipAction(idleClip).play();
      this._interiorMixer = mixer;
    }, undefined, () => {});

    // Furnishings by Building Style
    if (bldg.style === 'forge') {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.85, 10), woodMat);
      stump.position.set(1.2, 0.42, -1.0);
      const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.52, 0.62), ironMat);
      anvil.position.set(1.2, 1.08, -1.0);
      grp.add(stump, anvil);
    } else if (bldg.style === 'chapel' || bldg.style === 'pyramid') {
      const altar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 1.4), stoneWallMat);
      altar.position.set(0.4, 0.6, -2.6);
      grp.add(altar);
      for (const bx of [-2.8, 3.6]) {
        const braz = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.34, 1.35, 10), goldMat);
        braz.position.set(bx, 0.68, -2.4);
        const fl = this._createRealisticFlameCluster(0.75, 0.98, false);
        fl.position.set(bx, 1.32, -2.4);
        intFlames.push({ group: fl, phase: bx, speed: 5.8 });
        grp.add(braz, fl);
      }
    } else {
      // v16.0: Crafted Oak Banquet Table with Stretcher Beams, High-Backed Chairs, Pewter Tankards & Carved Bench!
      const tblTop = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 1.85), woodMat);
      tblTop.position.set(3.8, 0.94, -0.6); tblTop.castShadow = true; tblTop.receiveShadow = true;
      const tblApron = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.16, 1.48), beamMat);
      tblApron.position.set(3.8, 0.80, -0.6);
      const stretcher = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 0.14), beamMat);
      stretcher.position.set(3.8, 0.26, -0.6);
      grp.add(tblTop, tblApron, stretcher);
      for (const lx of [1.95, 5.65]) {
        const tFoot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 1.60), beamMat);
        tFoot.position.set(lx, 0.06, -0.6);
        grp.add(tFoot);
        for (const lz of [-1.22, 0.02]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.88, 0.18), beamMat);
          leg.position.set(lx, 0.46, lz);
          const brk = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.10, 0.21), ironMat);
          brk.position.set(lx, 0.82, lz);
          grp.add(leg, brk);
        }
      }
      // 4 High-Backed Medieval Oak Chairs around the Banquet Table
      for (const [cx, cz, ry] of [[2.6, -1.95, 0], [4.8, -1.95, 0], [2.6, 0.78, Math.PI], [4.8, 0.78, Math.PI]]) {
        const ch = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.64), woodMat);
        seat.position.y = 0.50;
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.72, 0.09), beamMat);
        back.position.set(0, 0.90, -0.28);
        const crest = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.10, 0.11), ironMat);
        crest.position.set(0, 1.26, -0.28);
        ch.add(seat, back, crest);
        for (const slx of [-0.28, 0.28]) {
          for (const slz of [-0.26, 0.26]) {
            const cl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.50, 0.08), beamMat);
            cl.position.set(slx, 0.25, slz);
            ch.add(cl);
          }
        }
        ch.position.set(cx, 0, cz);
        ch.rotation.y = ry;
        grp.add(ch);
      }
      // Pewter Ale Tankards & Bread Trenchers on the Table
      for (const [mx, mz] of [[2.8, -0.8], [4.5, -0.35], [3.6, -0.9]]) {
        const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.22, 10), ironMat);
        mug.position.set(mx, 1.13, mz);
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.03, 12), woodMat);
        plate.position.set(mx + 0.28, 1.04, mz);
        grp.add(mug, plate);
      }
    }

    // v16.0: Mount Real Photorealistic Studio Fantasy Prop Assets (Weapon Rack, Potion Shelf, Candelabra, Treasure Chest, Spellbook)
    const addStudioProp = (path, x, y, z, w, h, ry = 0) => {
      const tex = this._loadTex(path, 1, 1, true);
      const pm = new THREE.MeshStandardMaterial({
        map: tex, transparent: true, alphaTest: 0.35, roughness: 0.72, metalness: 0.12, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pm);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      grp.add(mesh);
      return mesh;
    };
    addStudioProp('./assets/fantasy/prop_potion_shelf.png', -W / 2 + 0.52, 1.65, -0.8, 2.4, 3.0, Math.PI / 2);
    addStudioProp('./assets/fantasy/prop_weapon_rack.png', W / 2 - 0.52, 1.55, -3.4, 2.3, 2.8, -Math.PI / 2);
    addStudioProp('./assets/fantasy/prop_candelabra.png', 3.8, 1.56, -0.6, 0.95, 1.15, 0);
    addStudioProp('./assets/fantasy/prop_treasure_chest.png', -4.6, 1.85, -3.3, 1.45, 1.15, 0);
    addStudioProp('./assets/fantasy/prop_spellbook.png', -3.0, 1.55, -3.3, 0.75, 0.65, 0.25);

    // Heavy Timber Exit Door on South Wall (+Z)
    const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.6, 0.35), beamMat);
    exitFrame.position.set(0, 1.8, D / 2 - 0.26);
    const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.25, 0.42), woodMat);
    exitDoor.position.set(0, 1.62, D / 2 - 0.24);
    const exitGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.36),
      new THREE.MeshBasicMaterial({ color: 0xffd27d, side: THREE.DoubleSide })
    );
    exitGlow.position.set(0, 3.55, D / 2 - 0.48);
    grp.add(exitFrame, exitDoor, exitGlow);

    this.scene.add(grp);
    this.interiorGroup = grp;
    this.interiorMeta = {
      bldg,
      originY: 0,
      bounds: { minX: -W / 2 + 1.1, maxX: W / 2 - 1.1, minZ: -D / 2 + 1.2, maxZ: D / 2 - 1.2, floorY: 0.0 },
      spawnPos: new THREE.Vector3(0, 0.0, D / 2 - 2.3),
      exitPos: new THREE.Vector3(0, 0.0, D / 2 - 1.1),
      supplyPos: new THREE.Vector3(-4.6, 0.0, -2.0),
      fireCore,
      hearthLight,
    };
    this._interiorAnim = { fireCore, hearthLight, intFlames };
    return this.interiorMeta;
  }

  updateInteriorChamber(time) {
    if (!this._interiorAnim) return;
    const flames = this._interiorAnim.intFlames || [];
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      const t = time * f.speed + f.phase;
      const sy = 0.88 + Math.sin(t * 1.9) * 0.14 + Math.cos(t * 3.3) * 0.07;
      const sx = 0.93 + Math.cos(t * 2.4) * 0.08;
      f.group.scale.set(sx, sy, sx);
      f.group.rotation.y = Math.sin(t * 0.75) * 0.18;
    }
    this._interiorAnim.hearthLight.intensity = 6.4 + Math.sin(time * 7.2) * 0.75 + Math.cos(time * 13.1) * 0.35;
  }

  _buildThemePureArchitecture(realmId, def, mySeq) {
    this.windmillHubs = [];
    const vx = 185, vz = 195, vy = getTerrainHeight(vx, vz);
    const cx = 0, cz = -310, cy = getTerrainHeight(cx, cz);

    const vPlaza = new THREE.Mesh(new THREE.CylinderGeometry(42, 46, 0.5, 36), this.matCobble);
    vPlaza.position.set(vx, vy + 0.06, vz); vPlaza.receiveShadow = true;
    this.realmGroup.add(vPlaza);

    const cPlaza = new THREE.Mesh(new THREE.CylinderGeometry(64, 68, 0.6, 36), this.matCobble);
    cPlaza.position.set(cx, cy + 0.08, cz); cPlaza.receiveShadow = true;
    this.realmGroup.add(cPlaza);

    if (realmId === 'european') {
      // v12.0: 100% REAL SOLID 3D MEDIEVAL VILLAGE & CITADEL (Zero X-shaped fake billboards!)
      this._buildReal3DBuilding('fountain', vx, vz, 0, 1.0, 5.8);
      this._buildReal3DBuilding('tavern', vx - 28, vz - 18, 0.45, 1.05, 9.0);
      this._buildReal3DBuilding('forge', vx + 28, vz - 16, -0.5, 1.0, 8.0);
      this._buildReal3DBuilding('chapel', vx - 27, vz + 22, 2.1, 1.0, 10.5);
      this._buildReal3DBuilding('cottage', vx + 26, vz + 20, -1.8, 1.0, 7.0);
      this._buildReal3DBuilding('cottage', vx - 4, vz - 32, 0.1, 1.05, 7.0);
      this._buildReal3DBuilding('cottage', vx + 40, vz + 4, -1.3, 0.95, 6.5);
      this._buildReal3DBuilding('windmill', vx + 46, vz - 32, -0.4, 1.0, 6.5);
      // Lakeside Outpost Hamlet near the shore
      this._buildReal3DBuilding('tavern', 112, 145, -0.6, 0.92, 8.0);
      this._buildReal3DBuilding('forge', 136, 128, 0.4, 0.9, 7.5);
      this._buildReal3DBuilding('gatehouse', vx, vz + 38, 0, 1.0, 6.0);
      this._addDragonMarketShrine(vx + 16, vz + 2, 'Emberhearth Royal Dragon Market', def.bannerTex);

      this._placeLandmarkGlb('./assets/models/kit_european_castle.glb', cx, cz - 14, 6.2, 0.0, 22, mySeq);
      this._buildReal3DBuilding('gatehouse', cx, cz + 44, 0, 1.25, 8.0);
      this._buildReal3DBuilding('chapel', cx - 44, cz - 18, 0.4, 1.1, 11.0);
      this._buildReal3DBuilding('tavern', cx + 44, cz - 18, -0.4, 1.15, 9.5);
      this._addDragonMarketShrine(cx + 22, cz + 14, 'Highland Citadel Dragon Stable', def.bannerTex);
      // v17.0 Grand Stone Dragon Colosseum (Molten Arena Ring + Tournament Banners) & Striped Market Stalls!
      this._buildGrandColosseum(-165, 130, realmId);
      this._buildStripedMarketStalls(vx, vz, vy);
    } else if (realmId === 'chinese') {
      this._placeLandmarkGlb('./assets/models/kit_chinese_pagoda.glb', vx, vz - 18, 4.6, 0.2, 15, mySeq);
      this._buildReal3DBuilding('pagoda', vx - 28, vz + 12, 0.5, 1.0, 8.0);
      this._buildReal3DBuilding('pagoda', vx + 28, vz + 14, -0.5, 1.0, 8.0);
      this._addDragonMarketShrine(vx + 12, vz + 22, 'Blossom Terrace Dragon Trader', def.bannerTex);

      this._placeLandmarkGlb('./assets/models/kit_chinese_pagoda.glb', cx, cz - 12, 6.6, 0.0, 22, mySeq);
      this._buildReal3DBuilding('pagoda', cx - 42, cz - 20, 0.4, 1.25, 10.0);
      this._buildReal3DBuilding('pagoda', cx + 42, cz - 20, -0.4, 1.25, 10.0);
      this._addDragonMarketShrine(cx + 22, cz + 18, 'Imperial Jade Dragon Stable', def.bannerTex);
    } else if (realmId === 'nordic') {
      this._placeLandmarkGlb('./assets/models/kit_norse_stave.glb', vx, vz - 18, 4.5, 0.3, 15, mySeq);
      this._buildReal3DBuilding('stave', vx - 28, vz + 10, 0.6, 1.0, 8.5);
      this._buildReal3DBuilding('stave', vx + 28, vz + 12, -0.6, 1.0, 8.5);
      this._addDragonMarketShrine(vx - 10, vz + 22, 'Frosthold Drake Outfitter', def.bannerTex);

      this._placeLandmarkGlb('./assets/models/kit_norse_stave.glb', cx, cz - 14, 6.4, 0.0, 22, mySeq);
      this._buildReal3DBuilding('stave', cx - 42, cz - 16, 0.4, 1.2, 10.0);
      this._buildReal3DBuilding('stave', cx + 42, cz - 16, -0.4, 1.2, 10.0);
      this._addDragonMarketShrine(cx + 22, cz + 16, 'Frostspire Jarl Dragon Stable', def.bannerTex);
    } else if (realmId === 'aztec') {
      this._placeLandmarkGlb('./assets/models/kit_aztec_pyramid.glb', vx, vz - 20, 4.4, 0.3, 18, mySeq);
      this._buildReal3DBuilding('pyramid', vx - 30, vz + 14, 0.5, 0.85, 10.0);
      this._buildReal3DBuilding('pyramid', vx + 28, vz + 16, -0.4, 0.78, 9.0);
      this._addDragonMarketShrine(vx + 10, vz + 24, 'Quetzal Sun Dragon Market', def.bannerTex);

      this._placeLandmarkGlb('./assets/models/kit_aztec_pyramid.glb', cx, cz - 14, 6.8, 0.0, 26, mySeq);
      this._buildReal3DBuilding('pyramid', cx - 46, cz - 18, 0.5, 1.15, 12.0);
      this._buildReal3DBuilding('pyramid', cx + 46, cz - 18, -0.5, 1.15, 12.0);
      this._addDragonMarketShrine(cx + 24, cz + 18, 'Solar Temple Dragon Stable', def.bannerTex);
    }
  }

  // v17.0 Monumental Stone Dragon Colosseum with Arched Tiers, Banners & Glowing Molten Impact Ring
  _buildGrandColosseum(cx, cz, realmId = 'european') {
    const cy = Math.max(WATER_LEVEL + 3.0, getTerrainHeight(cx, cz));
    const grp = new THREE.Group();
    grp.position.set(cx, cy, cz);

    const R = 44;
    const stoneWallMat = this.matStone;
    const sandMat = new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('arena_sand'), roughness: 0.90, metalness: 0.02 });
    const tierMat = this.matStone;

    // Solid circular stone plinth & sandy combat floor
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(R + 4, R + 8, 8.0, 36), stoneWallMat);
    plinth.position.y = -3.8;
    plinth.receiveShadow = true;
    grp.add(plinth);

    const floor = new THREE.Mesh(new THREE.CylinderGeometry(R - 4.5, R - 4.5, 0.5, 36), sandMat);
    floor.position.y = 0.25;
    floor.receiveShadow = true;
    grp.add(floor);

    // Glowing procedural molten magma fissure ring in center of arena
    const magmaMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float a = atan(p.y, p.x);
          float cracks = abs(sin(a * 9.0 + sin(r * 14.0 - uTime * 1.6) * 1.4));
          float ring = smoothstep(1.0, 0.78, r) * smoothstep(0.12, 0.85, r);
          float lava = smoothstep(0.28, 0.04, cracks) * ring + smoothstep(0.96, 0.84, r) * smoothstep(0.76, 0.88, r);
          float pulse = 0.82 + 0.18 * sin(uTime * 3.4);
          vec3 col = mix(vec3(0.18, 0.04, 0.02), vec3(1.0, 0.42, 0.08) * pulse * 1.6, clamp(lava, 0.0, 1.0));
          float alpha = smoothstep(1.0, 0.82, r) * (0.38 + lava * 0.62);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const magmaDisc = new THREE.Mesh(new THREE.CircleGeometry(15.5, 36), magmaMat);
    magmaDisc.rotation.x = -Math.PI / 2;
    magmaDisc.position.y = 0.56;
    grp.add(magmaDisc);
    this.waterMeshes.push(magmaDisc); // Automatically receives uTime updates!

    // Stepped amphitheater seating rings
    for (let t = 0; t < 4; t++) {
      const seatRing = new THREE.Mesh(new THREE.TorusGeometry(R - 8.2 + t * 1.55, 0.95, 6, 36), tierMat);
      seatRing.rotation.x = Math.PI / 2;
      seatRing.position.y = 1.6 + t * 2.1;
      grp.add(seatRing);
    }

    // 24 Monumental Stone Bays, Upper Arched Ring & Colorful Tournament Banners
    const bannerCols = [0xc82428, 0x1d4ea8, 0xd89e22, 0x247a44];
    const pillarGeo = new THREE.BoxGeometry(2.6, 15.5, 3.8);
    const bannerGeo = new THREE.PlaneGeometry(2.4, 5.8);
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const isGate = (i === 0 || i === 12);
      const px = Math.cos(ang) * R;
      const pz = Math.sin(ang) * R;
      const pillar = new THREE.Mesh(pillarGeo, stoneWallMat);
      pillar.position.set(px, 7.6, pz);
      pillar.rotation.y = -ang;
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      grp.add(pillar);

      if (!isGate) {
        const midAng = ((i + 0.5) / 24) * Math.PI * 2;
        const wx = Math.cos(midAng) * R;
        const wz = Math.sin(midAng) * R;
        // Lower & upper spandrel wall segments leaving arched openings
        const wallBot = new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.2, 2.4), stoneWallMat);
        wallBot.position.set(wx, 2.1, wz);
        wallBot.rotation.y = -midAng + Math.PI / 2;
        const wallTop = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.6, 2.4), stoneWallMat);
        wallTop.position.set(wx, 13.4, wz);
        wallTop.rotation.y = -midAng + Math.PI / 2;
        grp.add(wallBot, wallTop);

        // Tournament banner hanging from outer cornice
        const bMat = new THREE.MeshStandardMaterial({
          map: this._makeInteriorTex('banner_damask'),
          color: bannerCols[i % bannerCols.length],
          roughness: 0.72,
          side: THREE.DoubleSide,
        });
        const bMesh = new THREE.Mesh(bannerGeo, bMat);
        bMesh.position.set(Math.cos(midAng) * (R + 1.45), 9.6, Math.sin(midAng) * (R + 1.45));
        bMesh.rotation.y = -midAng + Math.PI / 2;
        grp.add(bMesh);
      }
    }

    // Top cornice parapet ring + 8 flaming arena braziers
    const cornice = new THREE.Mesh(new THREE.TorusGeometry(R, 1.5, 8, 48), stoneWallMat);
    cornice.rotation.x = Math.PI / 2;
    cornice.position.y = 15.6;
    grp.add(cornice);

    for (let b = 0; b < 8; b++) {
      const ang = (b / 8) * Math.PI * 2;
      const bx = Math.cos(ang) * (R - 2.2), bz = Math.sin(ang) * (R - 2.2);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.65, 1.2, 12), this.matGold);
      bowl.position.set(bx, 16.4, bz);
      const fl = this._createRealisticFlameCluster(2.2, 3.2, true);
      fl.position.set(bx, 16.9, bz);
      grp.add(bowl, fl);
    }

    this.realmGroup.add(grp);
    // Register arena landmark on minimap
    if (LANDMARKS && !LANDMARKS.some((l) => l.id === 'colosseum')) {
      LANDMARKS.push({ id: 'colosseum', name: 'Grand Dragon Colosseum', x: cx, z: cz, color: '#ff5a24' });
    }
  }

  // v17.0 Living Castle Town Striped Market Stalls & Golden Dragon Fountain Crown
  _buildStripedMarketStalls(vx, vz, vy) {
    const stallSpecs = [
      { dx: -12, dz: 14, rot: 0.35, c1: '#c8262a', c2: '#f4efe6' },
      { dx: -4,  dz: 18, rot: 0.12, c1: '#1e7844', c2: '#f4efe6' },
      { dx: 6,   dz: 17, rot: -0.22, c1: '#2052a6', c2: '#f4efe6' },
    ];
    for (const st of stallSpecs) {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? st.c1 : st.c2;
        ctx.fillRect(i * 16, 0, 16, 128);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const canopyMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, side: THREE.DoubleSide });

      const g = new THREE.Group();
      const counter = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.35, 2.2), this.matTimber);
      counter.position.y = 0.68;
      g.add(counter);
      for (const px of [-2.4, 2.4]) {
        for (const pz of [-0.95, 0.95]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 0.18), this.matTimber);
          post.position.set(px, 1.6, pz);
          g.add(post);
        }
      }
      const awning = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 3.0), canopyMat);
      awning.position.set(0, 3.25, 0.15);
      awning.rotation.x = 0.22;
      g.add(awning);

      // Colorful fruit/spice crates on counter
      const goodsCols = [0xd63628, 0xe8a824, 0x3a8c3a, 0x8e38a8];
      for (let k = 0; k < 4; k++) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.85), new THREE.MeshStandardMaterial({ color: goodsCols[k], roughness: 0.7 }));
        crate.position.set(-1.6 + k * 1.08, 1.56, 0);
        g.add(crate);
      }
      const sy = getTerrainHeight(vx + st.dx, vz + st.dz);
      g.position.set(vx + st.dx, sy, vz + st.dz);
      g.rotation.y = st.rot;
      this.realmGroup.add(g);
    }

    // Golden Winged Dragon Statue crowning Emberhearth's central fountain
    const statG = new THREE.Group();
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 2.2, 12), this.matGold);
    ped.position.y = 3.2;
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.65, 1.6, 6, 10), this.matGold);
    torso.position.set(0, 4.9, 0);
    torso.rotation.x = -0.35;
    const wingGeo = new THREE.BoxGeometry(3.2, 0.12, 1.35);
    const wL = new THREE.Mesh(wingGeo, this.matGold); wL.position.set(-1.45, 5.4, -0.2); wL.rotation.set(0.25, 0.2, 0.48);
    const wR = new THREE.Mesh(wingGeo, this.matGold); wR.position.set(1.45, 5.4, -0.2); wR.rotation.set(0.25, -0.2, -0.48);
    statG.add(ped, torso, wL, wR);
    statG.position.set(vx, vy, vz);
    this.realmGroup.add(statG);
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

  _buildForestsAndBoulders(treeTexPath, landmarks, realmId = 'european') {
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    const primaryTreeMat = this._makeFoliageMat(treeTexPath);
    const realSnowSpruceMat = this._makeFoliageMat('./assets/fantasy/tree_real_snow_spruce.png');
    const realWoodPineMat   = this._makeFoliageMat('./assets/fantasy/tree_real_woodland_pine.png');
    const forestShrubMat    = this._makeFoliageMat('./assets/fantasy/foliage_real_forest_shrub.png');
    const snowShrubMat      = this._makeFoliageMat('./assets/fantasy/foliage_real_snow_shrub.png');
    const oakMat = this._makeFoliageMat('./assets/fantasy/tree_oak_real.png');
    const autumnGoldMat = oakMat.clone(); autumnGoldMat.color.setHex(0xe8a448);
    const autumnRustMat = oakMat.clone(); autumnRustMat.color.setHex(0xd46f38);
    const birchMat = this._makeFoliageMat('./assets/fantasy/tree_birch_real.png');
    const willowMat = this._makeFoliageMat('./assets/fantasy/tree_willow_real.png');
    const reedMat = this._makeFoliageMat('./assets/fantasy/shore_reeds_real.png');

    let placed = 0;
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const addCrossTree = (x, y, z, w, h, mat, ySink = 1.75, withUnderstory = false, snowyUnderstory = false) => {
      // v19.5: 4-card crossed star canopy (45 deg) + subtle organic trunk lean + photographic forest floor understory!
      const rFoot = Math.min(2.8, w * 0.22);
      const minY = Math.min(
        y,
        getTerrainHeight(x + rFoot, z), getTerrainHeight(x - rFoot, z),
        getTerrainHeight(x, z + rFoot), getTerrainHeight(x, z - rFoot)
      );
      const grp = new THREE.Group();
      for (let k = 0; k < 4; k++) {
        const m = new THREE.Mesh(planeGeo, mat);
        m.scale.set(w, h, 1);
        m.rotation.y = (k * Math.PI) / 4;
        m.position.y = h * 0.46;
        grp.add(m);
      }
      // Deeper shaded woodland canopy footprint shadow
      const sh = new THREE.Mesh(shadowGeo, this.matTreeShadow);
      sh.scale.set(w * 0.96, 1, w * 0.96);
      sh.position.y = ySink + 0.08;
      grp.add(sh);
      // Nestle photographic bracken ferns / snow-dusted juniper understory right around the base
      if (withUnderstory) {
        const uMat = snowyUnderstory ? snowShrubMat : forestShrubMat;
        const uCount = 1 + (rand() < 0.55 ? 1 : 0);
        for (let u = 0; u < uCount; u++) {
          const uAng = rand() * Math.PI * 2;
          const uRad = w * (0.18 + rand() * 0.24);
          const uw = 3.2 + rand() * 2.8;
          const uh = 2.1 + rand() * 1.9;
          for (let p = 0; p < 2; p++) {
            const um = new THREE.Mesh(planeGeo, uMat);
            um.scale.set(uw, uh, 1);
            um.rotation.y = uAng + p * (Math.PI * 0.5);
            um.position.set(Math.cos(uAng) * uRad, ySink + uh * 0.34, Math.sin(uAng) * uRad);
            grp.add(um);
          }
        }
      }
      grp.position.set(x, minY - ySink, z);
      grp.rotation.y = rand() * Math.PI;
      grp.rotation.x = (rand() - 0.5) * 0.055;
      grp.rotation.z = (rand() - 0.5) * 0.055;
      this.realmGroup.add(grp);
      this.treePositions.push({ x, z, r: Math.max(3.6, w * 0.44), burning: false });
    };

    // v20.1 Biome-Accurate Trees & Real Mountain Timberline:
    // - Thick lush pines/hardwoods down lower (y < 48), thinning to snow-dusted spruce ONLY on upper alpine timberline (y 48..57)
    // - Bare snowy peaks above y > 57 (zero trees on pure snow summits!)
    // - Asia (chinese) mixes green woodland pines, white-bark birch, cherry blossoms & weeping willow (zero lowland snow pines!)
    const pickTreeStyle = (y, rPick) => {
      let mat = primaryTreeMat;
      let aspect = 0.88;
      let h = 12 + rand() * 14;
      const highSnowline = y >= 48;
      let isSnow = (realmId === 'nordic' || highSnowline);
      if (realmId === 'nordic') {
        if (y < 22 && rPick < 0.28) {
          mat = realWoodPineMat; aspect = 0.92; h = 13 + rand() * 14; isSnow = false;
        } else if (rPick < 0.78) {
          mat = realSnowSpruceMat; aspect = 0.90; h = 12 + rand() * 14;
        }
      } else if (highSnowline) {
        // Upper alpine snowline transition ONLY (y = 48..57): shorter hardy snow-dusted spruce
        mat = realSnowSpruceMat; aspect = 0.86; h = 9.5 + rand() * 9.5;
      } else if (realmId === 'european') {
        if (y >= WATER_LEVEL + 20 && rPick < 0.62) {
          mat = realWoodPineMat; aspect = 0.92; h = 14 + rand() * 14;
        } else if (y < WATER_LEVEL + 18 && rPick < 0.14) {
          mat = autumnGoldMat; aspect = 1.12; h = 13 + rand() * 10;
        } else if (y < WATER_LEVEL + 18 && rPick < 0.24) {
          mat = autumnRustMat; aspect = 1.08; h = 12 + rand() * 9;
        } else if (y < WATER_LEVEL + 20 && rPick < 0.48) {
          mat = oakMat; aspect = 1.08; h = 14 + rand() * 11;
        } else if (y < WATER_LEVEL + 26 && rPick < 0.70) {
          mat = birchMat; aspect = 0.78; h = 13 + rand() * 10;
        } else {
          mat = realWoodPineMat; aspect = 0.92; h = 13 + rand() * 13;
        }
      } else if (realmId === 'chinese') {
        // Diverse Asian mountain woodland: green pines, birch, cherry blossom & weeping willow
        if (y >= WATER_LEVEL + 18 && rPick < 0.44) {
          mat = realWoodPineMat; aspect = 0.90; h = 13 + rand() * 13;
        } else if (rPick < 0.24) {
          mat = birchMat; aspect = 0.80; h = 12 + rand() * 10;
        } else if (rPick < 0.46) {
          mat = willowMat; aspect = 1.02; h = 11 + rand() * 9;
        } else if (rPick < 0.72) {
          mat = primaryTreeMat; aspect = 0.96; h = 12 + rand() * 10;
        } else {
          mat = realWoodPineMat; aspect = 0.90; h = 13 + rand() * 12;
        }
      } else if (realmId === 'aztec') {
        if (y >= WATER_LEVEL + 22 && rPick < 0.40) {
          mat = realWoodPineMat; aspect = 0.90; h = 13 + rand() * 12;
        } else if (rPick < 0.26) {
          mat = oakMat; aspect = 1.06; h = 13 + rand() * 10;
        } else if (rPick < 0.42) {
          mat = willowMat; aspect = 1.02; h = 11 + rand() * 9;
        }
      }
      return { mat, aspect, h, isSnow };
    };

    const isValidTreeSpot = (x, z) => {
      const y = getTerrainHeight(x, z);
      // Real mountain timberline: lush forest on lower/mid slopes, pure bare snow peaks above y > 57!
      if (y < WATER_LEVEL + 3.4 || y > 57) return null;
      // Natural alpine thinning between y=46 and y=57 so mountain peaks transition smoothly to bare snow
      if (y > 46 && rand() < (y - 46) / 13.0) return null;
      const sxSlope = Math.abs(getTerrainHeight(x + 3.5, z) - getTerrainHeight(x - 3.5, z)) / 7.0;
      const szSlope = Math.abs(getTerrainHeight(x, z + 3.5) - getTerrainHeight(x, z - 3.5)) / 7.0;
      if (Math.max(sxSlope, szSlope) > 0.40) return null;
      for (const lm of landmarks) {
        if (Math.hypot(x - lm.x, z - lm.z) < 62) return null;
      }
      return y;
    };

    // 1A. v20.1 Thick Clustered Natural Forest Groves (64 dense woodland stands with shaded floors, ferns & discoverable forest caches!)
    this.forestGroves = [];
    let grovesBuilt = 0;
    for (let gTries = 0; gTries < 680 && grovesBuilt < 64 && placed < 820; gTries++) {
      const gx = (rand() - 0.5) * 1360;
      const gz = (rand() - 0.5) * 1360;
      const gy = isValidTreeSpot(gx, gz);
      if (gy === null || gy > 44) continue;
      grovesBuilt++;
      const groveRadius = 26 + rand() * 30;
      const treesInGrove = 11 + Math.floor(rand() * 9);
      this.forestGroves.push({ x: gx, z: gz, y: gy, r: groveRadius });
      for (let t = 0; t < treesInGrove && placed < 820; t++) {
        const ang = rand() * Math.PI * 2;
        const rad = (0.18 + Math.sqrt(rand()) * 0.82) * groveRadius; // Leave a small natural clearing in the heart of each grove!
        const tx = gx + Math.cos(ang) * rad;
        const tz = gz + Math.sin(ang) * rad;
        const ty = isValidTreeSpot(tx, tz);
        if (ty === null) continue;
        const { mat, aspect, h, isSnow } = pickTreeStyle(ty, rand());
        const edgeScale = 0.80 + 0.36 * (1.0 - rad / groveRadius);
        const fh = h * edgeScale;
        addCrossTree(tx, ty, tz, fh * aspect, fh, mat, 1.75, t % 2 === 0, isSnow);
        placed++;
      }
    }

    // 1B. Natural Woodland Fringe & Lower-Slope Mountain Pine Belt (thick pines lower down, thinning toward snowline!)
    for (let tries = 0; tries < 2000 && placed < 1050; tries++) {
      const x = (rand() - 0.5) * 1440;
      const z = (rand() - 0.5) * 1440;
      const y = isValidTreeSpot(x, z);
      if (y === null) continue;
      const { mat, aspect, h, isSnow } = pickTreeStyle(y, rand());
      addCrossTree(x, y, z, h * aspect, h, mat, 1.75, rand() < 0.48, isSnow);
      placed++;
    }

    // 1C. v20.1 Discoverable Forest Treasures, Woodland Shrines & Ranger Campfires tucked inside the thick groves!
    const chestWoodMat = new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('carved_oak'), roughness: 0.72, metalness: 0.06 });
    const chestGoldMat = new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('hammered_gold'), roughness: 0.30, metalness: 0.84 });
    const campStoneMat = this.matStone;
    const campLogMat = new THREE.MeshStandardMaterial({ map: this._makeInteriorTex('dark_timber'), roughness: 0.86, metalness: 0.04 });
    const cacheCount = Math.min(12, this.forestGroves.length);
    for (let ci = 0; ci < cacheCount; ci++) {
      const gr = this.forestGroves[ci * Math.max(1, Math.floor(this.forestGroves.length / cacheCount))] || this.forestGroves[ci];
      if (!gr) continue;
      const cx = gr.x, cz = gr.z;
      const cy = Math.max(WATER_LEVEL + 0.5, getTerrainHeight(cx, cz));
      const cacheGrp = new THREE.Group();
      cacheGrp.position.set(cx, cy, cz);

      // Mossy stone shrine plinth + carved gold-bound treasure chest
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.2, 0.55, 12), campStoneMat);
      plinth.position.y = 0.25; plinth.receiveShadow = true; plinth.castShadow = true;
      const chest = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.85, 0.95), chestWoodMat);
      chest.position.set(0, 0.94, 0); chest.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.16, 1.02), chestGoldMat);
      trim.position.set(0, 1.02, 0);
      cacheGrp.add(plinth, chest, trim);

      // Warm woodland ranger campfire beside the treasure cache (real volumetric fire!)
      if (ci % 2 === 0) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.18, 8, 14), campStoneMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(2.6, 0.14, 1.4);
        const logA = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.15, 8), campLogMat);
        logA.rotation.z = Math.PI / 2; logA.rotation.y = 0.5; logA.position.set(2.6, 0.18, 1.4);
        const logB = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.15, 8), campLogMat);
        logB.rotation.z = Math.PI / 2; logB.rotation.y = -0.6; logB.position.set(2.6, 0.24, 1.4);
        const campFlame = this._createRealisticFlameCluster(1.15, 1.42, true);
        campFlame.position.set(2.6, 0.14, 1.4);
        cacheGrp.add(ring, logA, logB, campFlame);
      }
      this.realmGroup.add(cacheGrp);

      // Register collectible glowing Woodland Relic above the chest (+85 Gold!)
      const relicMesh = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.relicTextures[ci % this.relicTextures.length],
        transparent: true,
        depthWrite: false,
      }));
      relicMesh.position.set(cx, cy + 2.55, cz);
      relicMesh.scale.set(2.1, 2.1, 1);
      this.realmGroup.add(relicMesh);
      this.relics.push({
        mesh: relicMesh,
        baseY: cy + 2.55,
        phase: ci * 0.9,
        gold: 85,
        pickupRadius: 5.5,
        collected: false,
        isRing: false,
      });
    }

    // 2. Natural Shoreline Ecosystem: Weeping Willows, Cattail Reeds & Wet Shore Boulders right along the water's edge!
    let shoreWillows = 0;
    let shoreReeds = 0;
    let shoreRocks = 0;
    const shoreRockGeo = new THREE.DodecahedronGeometry(1, 1);
    for (let tries = 0; tries < 2400 && (shoreWillows < 55 || shoreReeds < 130 || shoreRocks < 85); tries++) {
      const x = (rand() - 0.5) * 1100;
      const z = (rand() - 0.5) * 1100;
      const y = getTerrainHeight(x, z);
      // Right on the shore bank (WATER_LEVEL - 0.25 to WATER_LEVEL + 3.8)
      if (y >= WATER_LEVEL + 1.0 && y <= WATER_LEVEL + 4.2 && shoreWillows < 55) {
        const h = 11 + rand() * 8;
        addCrossTree(x, y, z, h * 1.04, h, willowMat, 0.9);
        shoreWillows++;
      } else if (y >= WATER_LEVEL - 0.35 && y <= WATER_LEVEL + 1.45 && shoreReeds < 130) {
        const h = 2.6 + rand() * 2.2;
        const w = h * 0.95;
        const rGrp = new THREE.Group();
        for (let k = 0; k < 2; k++) {
          const rm = new THREE.Mesh(planeGeo, reedMat);
          rm.scale.set(w, h, 1);
          rm.rotation.y = (k * Math.PI) / 2 + rand() * 0.5;
          rm.position.y = h * 0.45;
          rGrp.add(rm);
        }
        rGrp.position.set(x, Math.min(y, getTerrainHeight(x + 0.8, z), getTerrainHeight(x - 0.8, z)) - 0.35, z);
        this.realmGroup.add(rGrp);
        shoreReeds++;
      } else if (y >= WATER_LEVEL - 0.4 && y <= WATER_LEVEL + 2.2 && shoreRocks < 85) {
        const rk = new THREE.Mesh(shoreRockGeo, this.matBoulder);
        const s = 1.1 + rand() * 2.4;
        rk.scale.set(s * 1.35, s * 0.62, s * 1.1);
        rk.position.set(x, y + s * 0.15, z);
        rk.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.4);
        this.realmGroup.add(rk);
        shoreRocks++;
      }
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


  // v19.0 Volumetric God Rays pouring between Castle Towers & Valley Peaks
  _buildVolumetricGodRays(realmId, landmarks) {
    this.godRays = [];
    const rayCol = realmId === 'nordic' ? 0xcce8ff : realmId === 'chinese' ? 0xffe6b0 : 0xffd28a;
    const rayMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(rayCol) },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float edgeX = sin(vUv.x * 3.14159265);
          float fadeY = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
          float shimmer = 0.80 + 0.20 * sin(uTime * 0.9 + vUv.x * 6.0);
          float alpha = pow(edgeX, 1.8) * fadeY * 0.14 * shimmer;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const rayGeo = new THREE.PlaneGeometry(36, 155);
    const spots = [
      [0, -310], [-28, -295], [26, -320], // Citadel castle towers
      [175, 185], [205, 205],             // Highland village
      [-110, -80], [95, -140], [-45, 70], // Valley & lake sunbeams
    ];
    for (let i = 0; i < spots.length; i++) {
      const [rx, rz] = spots[i];
      const ry = Math.max(WATER_LEVEL + 6, getTerrainHeight(rx, rz));
      const grp = new THREE.Group();
      grp.position.set(rx, ry + 58, rz);
      grp.rotation.z = -0.34;
      grp.rotation.x = 0.16;
      const m1 = new THREE.Mesh(rayGeo, rayMat);
      const m2 = new THREE.Mesh(rayGeo, rayMat);
      m2.rotation.y = Math.PI * 0.5;
      grp.add(m1, m2);
      this.realmGroup.add(grp);
      this.godRays.push({ grp, mat: rayMat, baseRotY: i * 0.7 });
    }
  }

  // v19.0 Drifting Low-Altitude Valley Height Fog Blankets
  _buildValleyHeightFog(realmId, def) {
    const fogTint = new THREE.Color(def.fogColor || 0xc2def4).lerp(new THREE.Color(0xffdfc0), 0.28);
    const mistMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uColor: { value: fogTint } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.15, r) * 0.16;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });
    const mistGeo = new THREE.PlaneGeometry(340, 340);
    mistGeo.rotateX(-Math.PI / 2);
    const basins = [
      [0, -110, WATER_LEVEL + 4.5],
      [-140, -210, WATER_LEVEL + 6.5],
      [130, -190, WATER_LEVEL + 6.0],
      [40, 90, WATER_LEVEL + 4.2],
      [-120, 120, WATER_LEVEL + 5.5],
    ];
    for (const [bx, bz, by] of basins) {
      const m = new THREE.Mesh(mistGeo, mistMat);
      m.position.set(bx, by, bz);
      this.realmGroup.add(m);
    }
  }


  // v19.1 Tactful Medieval Moonskai Labs Coats of Arms & Aged Parchment Wall Posters
  _buildMoonskaiHeraldry(realmId, def) {
    const crestMap = this._loadTex('./assets/textures/crest_moonskai_labs.jpg', 1, 1, true);
    const crestNrm = this._loadTex('./assets/textures/crest_moonskai_labs_nrm.jpg', 1, 1, false);
    const crestMat = new THREE.MeshStandardMaterial({
      map: crestMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughness: 0.48,
      metalness: 0.36,
      emissive: new THREE.Color(0x3a2410),
      emissiveMap: crestMap,
      emissiveIntensity: 0.24,
    });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.42, metalness: 0.88 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a43e, roughness: 0.26, metalness: 0.90 });

    const mountCrest = (x, y, z, w, h, rotY, onPost = false) => {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.rotation.y = rotY;
      // Forged iron shield frame + brass corner rivets
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, h + 0.26, 0.14), ironMat);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), crestMat);
      face.position.z = 0.085;
      grp.add(frame, face);
      for (const [rx, ry] of [[-w*0.48, h*0.48], [w*0.48, h*0.48], [-w*0.48, -h*0.48], [w*0.48, -h*0.48]]) {
        const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), brassMat);
        rivet.position.set(rx, ry, 0.09);
        grp.add(rivet);
      }
      if (onPost) {
        const postH = 6.2;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, postH, 8), ironMat);
        post.position.set(0, -postH * 0.5, -0.10);
        const cross = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.14, 0.14), ironMat);
        cross.position.set(0, h * 0.5 + 0.18, -0.04);
        grp.add(post, cross);
      }
      this.realmGroup.add(grp);
    };

    // 1. Highland Citadel Castle Royal Coat of Arms flanking the castle approach & gatehouse
    const cY = Math.max(WATER_LEVEL + 2, getTerrainHeight(0, -280));
    mountCrest(-12, cY + 5.8, -280, 3.2, 4.2, 0.18, true);
    mountCrest( 12, cY + 5.8, -280, 3.2, 4.2, -0.18, true);

    // 2. Emberhearth Village Courtyard — Aged Parchment Wall Poster & Heraldic Standard
    const vY = Math.max(WATER_LEVEL + 2, getTerrainHeight(185, 195));
    mountCrest(174, vY + 4.4, 186, 2.4, 3.2, 0.45, true);
    mountCrest(198, vY + 4.4, 202, 2.4, 3.2, -0.65, true);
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

  // v19.2: Exact 3D Walkable Structure Surface Height (land & crawl on pyramids, castles, pagodas, stave halls & roofs!)
  getWalkableSurfaceHeight(x, z, curY = 999, maxStepUp = 14.0) {
    let bestY = getTerrainHeight(x, z);
    if (!this._surfRay) {
      this._surfRay = new THREE.Raycaster();
      this._surfOrigin = new THREE.Vector3();
      this._surfDown = new THREE.Vector3(0, -1, 0);
    }
    const roots = this.climbableRoots;
    if (roots && roots.length > 0) {
      const candidates = [];
      for (let i = 0; i < roots.length; i++) {
        const cr = roots[i];
        const dx = x - cr.x, dz = z - cr.z;
        if (dx * dx + dz * dz <= cr.r * cr.r) {
          candidates.push(cr.obj);
        }
      }
      if (candidates.length > 0) {
        const startY = Math.min(280, Math.max(bestY + 90, curY + maxStepUp));
        this._surfOrigin.set(x, startY, z);
        this._surfRay.set(this._surfOrigin, this._surfDown);
        this._surfRay.far = startY - bestY + 4;
        const hits = this._surfRay.intersectObjects(candidates, true);
        for (let i = 0; i < hits.length; i++) {
          const hy = hits[i].point.y;
          if (hy > bestY && hy <= curY + maxStepUp) {
            bestY = hy;
            break; // hits are sorted nearest-to-origin (highest Y) first
          }
        }
      }
    }
    return bestY;
  }

  // Convert the actual architectural solids to local footprints once per static group.
  // The actor is a circle, so an exposed corner has a rounded clearance boundary.
  _resolveArchitecture(group, pos, radius) {
    if (!this._footprints) this._footprints = new WeakMap();
    let pieces = this._footprints.get(group);
    if (!pieces) {
      pieces = group.children.filter(o => {
        const g = o.geometry;
        return g && (g.type === 'BoxGeometry' || g.type === 'CylinderGeometry') &&
          !o.rotation.x && !o.rotation.z && o.visible !== false;
      });
      this._footprints.set(group, pieces);
    }
    const angle = group.rotation.y, c = Math.cos(angle), s = Math.sin(angle);
    const scale = group.scale.x, r = radius / scale;
    const dx = pos.x - group.position.x, dz = pos.z - group.position.z;
    let x = (dx*c-dz*s)/scale, z = (dx*s+dz*c)/scale;
    const feet = (pos.y-group.position.y)/scale;
    const head = feet + (radius <= 1 ? 1.8 : 4.4)/scale;
    for (const o of pieces) {
      const g = o.geometry.parameters, h = g.height*o.scale.y;
      const bottom = o.position.y-h/2;
      if (head <= bottom || feet >= bottom+h-.05/scale) continue;
      const a = Math.cos(o.rotation.y), b = Math.sin(o.rotation.y);
      const u = (x-o.position.x)*a-(z-o.position.z)*b;
      const v = (x-o.position.x)*b+(z-o.position.z)*a;
      let du=u, dv=v, clearance=r;
      if (o.geometry.type === 'CylinderGeometry') {
        const t = Math.max(0,Math.min(1,(feet-bottom)/h));
        clearance += (g.radiusBottom+(g.radiusTop-g.radiusBottom)*t)*o.scale.x;
      } else {
        const w=g.width*o.scale.x/2, d=g.depth*o.scale.z/2;
        du-=Math.max(-w,Math.min(w,u));dv-=Math.max(-d,Math.min(d,v));
        if (!du && !dv) {
          if(w-Math.abs(u)<d-Math.abs(v))du=(u<0?-1:1)*(w-Math.abs(u)+r);
          else dv=(v<0?-1:1)*(d-Math.abs(v)+r);
          x+=a*du+b*dv;z+=a*dv-b*du;continue;
        }
      }
      const distance=Math.hypot(du,dv);
      if(distance>=clearance)continue;
      const push=clearance-distance;
      if(distance<1e-8){x+=push;continue;}
      x+=(a*du+b*dv)*push/distance;z+=(a*dv-b*du)*push/distance;
    }
    pos.x=group.position.x+scale*(x*c+z*s);
    pos.z=group.position.z+scale*(z*c-x*s);
  }

  resolveGroundCollision(pos, radius = 0.8, checkHeight = false, allowClimb = false) {
    const terrY = getTerrainHeight(pos.x, pos.z);
    for (const c of this.colliders) {
      if(c.walls){this._resolveLandmark(c.walls,pos,radius);continue;}
      if (c.architecture) {
        if(Math.abs(pos.x-c.x)<40+radius && Math.abs(pos.z-c.z)<40+radius)
          this._resolveArchitecture(c.architecture,pos,radius);
        continue;
      }
      // Allow dragon/rider to perch and crawl freely on top of pyramids, castles, pagodas & roofs!
      if (c.maxY !== undefined && pos.y >= c.maxY - 3.2) continue;
      if (allowClimb && pos.y > terrY + 2.4) continue;
      if (checkHeight && c.maxY !== undefined && pos.y > c.maxY + radius * 0.5) continue;
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const minD = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (minD - d) / d;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
    // Also collide solidly with intact destructible castle walls, towers & village buildings (until breached!)
    for (const d of this.destructibles) {
      if (d.destroyed && d.kind !== 'painted_structure') continue;
      if (d.architecture) {
        if(Math.abs(pos.x-d.pos.x)<Math.max(20,d.radius??0)+radius && Math.abs(pos.z-d.pos.z)<Math.max(20,d.radius??0)+radius)
          this._resolveArchitecture(d.mesh,pos,radius);
        continue;
      }
      const topY = d.roofY || (d.pos.y + 8.0);
      // v19.5: Allow dragon/rider to land and crawl smoothly on top of castle walls, keeps, pyramids & pagodas!
      if (pos.y >= topY - 3.2) continue;
      if (allowClimb && pos.y > terrY + 2.4) continue;
      if (checkHeight && pos.y > topY + radius * 0.6) continue;
      const dx = pos.x - d.pos.x;
      const dz = pos.z - d.pos.z;
      const minD = Math.max(3.5, d.radius * 0.72) + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 0.0001) {
        const dist = Math.sqrt(d2);
        const push = (minD - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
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

    const wallMat = this.matStone.clone();
    wallMat.color = new THREE.Color(wallPalette.stone).lerp(new THREE.Color(0xffffff), 0.55);
    const trimMat = this.matStone.clone();
    trimMat.color = new THREE.Color(wallPalette.trim).lerp(new THREE.Color(0xcccccc), 0.35);
    const woodMat = this.matTimber.clone();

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

        const wallPiece=(x,y,width,height)=>{
          const piece=new THREE.Mesh(new THREE.BoxGeometry(width,height,3.4),wallMat.clone());
          piece.position.set(x,y,0);piece.castShadow=true;piece.receiveShadow=true;
          segGrp.add(piece);
        };
        if (i%2===0) {
          wallPiece(-5.125,4.75,6.25,9.5);
          wallPiece(5.125,4.75,6.25,9.5);
          wallPiece(0,7.25,4,4.5);
        } else wallPiece(0,4.75,16.5,9.5);

        // v11.6: Real photorealistic carved-stone arched doors & candlelit leaded-glass windows on fortress walls & towers!
        if (!this._archWinMat) {
          const wTex = this._loadTex('./assets/textures/arch_medieval_window.jpg', 1, 1, true);
          this._archWinMat = new THREE.MeshStandardMaterial({ map: wTex, emissiveMap: wTex, emissive: new THREE.Color(0xffa834), emissiveIntensity: 1.35, roughness: 0.50 });
          const dTex = this._loadTex('./assets/textures/arch_medieval_door.jpg', 1, 1, true);
          this._archDoorMat = new THREE.MeshStandardMaterial({ map: dTex, roughness: 0.82, metalness: 0.12 });
        }
        // Add real glowing leaded-glass windows on both sides of each wall segment
        for (const wxOff of [-4.6, 4.6]) {
          for (const side of [-1, 1]) {
            const win = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.2), this._archWinMat);
            win.position.set(wxOff, 5.4, side * 1.74);
            if (side < 0) win.rotation.y = Math.PI;
            segGrp.add(win);
          }
        }
        // Open timber gate leaves sit against the wall outside the clear passage.
        if (i%2===0) for (const side of [-1,1]) {
          const door=new THREE.Mesh(new THREE.PlaneGeometry(1.8,4.8),this._archDoorMat);
          door.position.set(side*2.94,2.4,1.76);
          segGrp.add(door);
        }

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
          for (let wi = 0; wi < 4; wi++) {
            const wa = (wi / 4) * Math.PI * 2;
            const tw = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.8), this._archWinMat);
            tw.position.set(8.2 + Math.cos(wa) * 3.68, 10.2, Math.sin(wa) * 3.68);
            tw.rotation.y = -wa + Math.PI / 2;
            segGrp.add(tw);
          }
          segGrp.add(tower, roof);
        } else {
          const beam = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.7, 1.2), woodMat);
          beam.position.set(0, 7.2, 2.1);
          segGrp.add(beam);
        }

        this.realmGroup.add(segGrp);
        this.destructibles.push({
          mesh: segGrp, architecture: true,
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
        // Photorealistic oak arched door & glowing candlelit stone windows on every cottage
        const hDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.8), this._archDoorMat);
        hDoor.position.set(0, 1.45, 3.04);
        const hWinL = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.85), this._archWinMat);
        hWinL.position.set(-2.15, 3.1, 3.04);
        const hWinR = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.85), this._archWinMat);
        hWinR.position.set(2.15, 3.1, 3.04);
        const hWinSide = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.85), this._archWinMat);
        hWinSide.position.set(3.64, 3.1, 0);
        hWinSide.rotation.y = Math.PI / 2;
        const hBannerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), trimMat);
        hBannerPole.position.set(0, 9.6, 0);
        const hPennant = new THREE.Mesh(
          new THREE.PlaneGeometry(1.8, 0.85),
          new THREE.MeshStandardMaterial({ color: realmId === 'chinese' ? 0xd9a74a : 0xa81c22, roughness: 0.65, side: THREE.DoubleSide })
        );
        hPennant.position.set(0.9, 10.6, 0);
        hut.add(body, roof, hDoor, hWinL, hWinR, hWinSide, hBannerPole, hPennant);
        this.realmGroup.add(hut);

        this.destructibles.push({
          mesh: hut, architecture: true,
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

  _spawnShockwaveFlash(pos, radius = 12, colorHex = 0xff6a18) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 2.2, 32),
      new THREE.MeshBasicMaterial({
        color: colorHex, transparent: true, opacity: 0.92, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, Math.max(WATER_LEVEL + 0.35, pos.y + 0.5), pos.z);

    const flashLight = new THREE.PointLight(colorHex, 18, radius * 4.5, 1.5);
    flashLight.position.set(pos.x, pos.y + 3.2, pos.z);

    const grp = new THREE.Group();
    grp.add(ring, flashLight);
    this.realmGroup.add(grp);
    this.shockwaves.push({ grp, ring, light: flashLight, age: 0, maxAge: 0.65, maxScale: radius * 0.95 });
  }

  _buildBreachedCastleWall(d) {
    // v11.0 BREACHED CASTLE WALL / WATCHTOWER: Real jagged smoking hole blown right through the masonry!
    const ruin = new THREE.Group();
    ruin.position.set(d.mesh.position.x, d.groundY, d.mesh.position.z);
    ruin.rotation.y = d.mesh.rotation.y;

    const stoneMat = this._charredStoneMat;
    const rawStoneMat = this.matStone;

    if (d.kind === 'tower') {
      // Shattered watchtower stump with blown-out jagged side hole & blackened core
      const lowerStump = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.1, 4.8, 8, 1, false, 0, Math.PI * 1.35), rawStoneMat);
      lowerStump.position.set(8.2, 2.4, 0);
      lowerStump.rotation.y = 0.6;
      lowerStump.castShadow = true;
      lowerStump.receiveShadow = true;
      ruin.add(lowerStump);

      const charredInside = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.6, 3.2, 8), stoneMat);
      charredInside.position.set(8.2, 1.6, 0);
      ruin.add(charredInside);
    }

    // Left & Right jagged broken wall piers leaving a dramatic 7.5m gaping breach hole in the center!
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(4.4, 7.6, 3.4), rawStoneMat);
      pier.position.set(side * 6.1, 3.8, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      ruin.add(pier);

      // Charred jagged stone teeth jutting into the blown-open breach hole
      for (let t = 0; t < 4; t++) {
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(1.4 + (t % 2) * 0.7, 1.65, 3.1), stoneMat);
        tooth.position.set(side * (3.75 - (t % 2) * 0.55), 1.2 + t * 1.75, (t % 2 - 0.5) * 0.35);
        tooth.rotation.z = side * (0.18 + t * 0.08);
        ruin.add(tooth);
      }
    }

    // Low blackened rubble sill at the base of the breach hole
    const sill = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.35, 3.8), stoneMat);
    sill.position.set(0, 0.65, 0);
    ruin.add(sill);

    // Tumbled boulders spilling out both sides of the castle breach
    for (let b = 0; b < 9; b++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 + (b % 3) * 0.48, 0), b % 2 === 0 ? stoneMat : rawStoneMat);
      rock.position.set((b - 4) * 1.15, 0.55 + (b % 2) * 0.35, (b % 2 === 0 ? 1 : -1) * (2.2 + (b % 3) * 1.3));
      rock.scale.set(1.25, 0.75, 1.1);
      rock.rotation.set(b, b * 0.7, 0);
      ruin.add(rock);
    }

    this.realmGroup.add(ruin);
  }

  _buildCharredBuildingRuin(d) {
    // v11.0 EXPLODED BUILDING: Charred hollowed-out smoking ruin shell with collapsed rafters
    const ruin = new THREE.Group();
    ruin.position.set(d.mesh.position.x, d.groundY, d.mesh.position.z);
    ruin.rotation.y = d.mesh.rotation.y;

    const timber = this._charredTimberMat;
    const stone = this._charredStoneMat;

    // 4 jagged half-standing charred corner walls
    const walls = [
      { x: -3.2, z: 0, w: 0.7, h: 2.8, d: 5.6 },
      { x:  3.2, z: 0, w: 0.7, h: 2.1, d: 4.8 },
      { x:  0, z: -2.7, w: 6.4, h: 3.1, d: 0.7 },
      { x: -1.4, z: 2.7, w: 3.2, h: 1.8, d: 0.7 },
    ];
    for (const wl of walls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(wl.w, wl.h, wl.d), stone);
      m.position.set(wl.x, wl.h * 0.5, wl.z);
      m.castShadow = true;
      m.receiveShadow = true;
      ruin.add(m);
    }

    // Collapsed charred roof beams angled into the smoking interior
    for (let r = 0; r < 4; r++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.35, 0.42), timber);
      beam.position.set((r - 1.5) * 1.2, 1.65, (r % 2 === 0 ? -0.6 : 0.7));
      beam.rotation.set(0.32 * (r % 2 === 0 ? 1 : -1), 0.25 * r, 0.42 * (r % 2 === 0 ? -1 : 1));
      ruin.add(beam);
    }

    // Glowing molten ember bed inside the hollowed-out building
    const embers = new THREE.Mesh(
      new THREE.DodecahedronGeometry(2.3, 0),
      new THREE.MeshBasicMaterial({ color: 0xff3b06 })
    );
    embers.scale.set(1.3, 0.28, 1.1);
    embers.position.set(0, 0.35, 0);
    ruin.add(embers);

    this.realmGroup.add(ruin);
  }

  _spawnFirePatch(pos, scale = 1.0, duration = 16.0) {
    if (this.firePatches.length > 52) {
      const old = this.firePatches.shift();
      this.realmGroup.remove(old.grp);
    }
    const gy = Math.max(WATER_LEVEL + 0.08, getTerrainHeight(pos.x, pos.z) + 0.08);
    const grp = new THREE.Group();
    grp.position.set(pos.x, gy, pos.z);

    // 1. Charred scorch crater & pulsing magma ember ring
    const scorch = new THREE.Mesh(
      this._scorchGeo,
      new THREE.MeshBasicMaterial({ color: 0x110a07, transparent: true, opacity: 0.88, depthWrite: false })
    );
    scorch.scale.setScalar(4.1 * scale);
    scorch.position.y = 0.06;
    grp.add(scorch);

    const emberRing = new THREE.Mesh(
      this._scorchGeo,
      new THREE.MeshBasicMaterial({ color: 0xff4206, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    emberRing.scale.setScalar(2.4 * scale);
    emberRing.position.y = 0.12;
    grp.add(emberRing);

    // 2. Multi-layered photorealistic procedural flame-tongue cards (crossed & staggered)
    const flames = [];
    for (let i = 0; i < 6; i++) {
      const fMat = new THREE.MeshBasicMaterial({
        map: this.realisticFlameTex,
        color: i < 2 ? 0xfff0c0 : (i < 4 ? 0xff9828 : 0xff4a0a),
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const f = new THREE.Mesh(this._firePlaneGeo, fMat);
      const offA = (i / 6) * Math.PI * 2;
      const dist = i === 0 ? 0 : (0.55 + (i % 2) * 0.65) * scale;
      f.position.set(Math.cos(offA) * dist, 0.05, Math.sin(offA) * dist);
      f.rotation.y = offA + (i % 2) * 0.8;
      const baseH = (1.15 + (i % 3) * 0.32) * scale;
      f.scale.set(1.15 * scale, baseH, 1.15 * scale);
      f.userData.baseH = baseH;
      grp.add(f);
      flames.push(f);
    }

    // 3. Billowing dark volumetric smoke plumes (3 rising staggered sprites)
    const smokes = [];
    for (let s = 0; s < 3; s++) {
      const sm = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.realisticSmokeTex,
        color: 0x241e1b,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      }));
      sm.position.set((s - 1) * 0.7 * scale, (3.2 + s * 2.1) * scale, (s % 2 - 0.5) * 0.6 * scale);
      sm.scale.setScalar((3.4 + s * 1.4) * scale);
      grp.add(sm);
      smokes.push(sm);
    }

    // 4. Rising glowing sparks/embers
    const embers = [];
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc844, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.92 });
    for (let e = 0; e < 5; e++) {
      const sp = new THREE.Mesh(this._emberGeo, sparkMat);
      sp.position.set((Math.random() - 0.5) * 2.4 * scale, Math.random() * 4 * scale, (Math.random() - 0.5) * 2.4 * scale);
      grp.add(sp);
      embers.push({ mesh: sp, seed: Math.random() * 10 });
    }

    // 5. Dynamic flickering firelight (cap active lights to 8 for rock-solid 60fps!)
    let fireLight = null;
    const activeLights = this.firePatches.filter((p) => p.fireLight).length;
    if (activeLights < 8) {
      fireLight = new THREE.PointLight(0xff6418, 9.5 * scale, 28 * scale, 1.6);
      fireLight.position.set(0, 2.8 * scale, 0);
      grp.add(fireLight);
    }

    this.realmGroup.add(grp);
    this.firePatches.push({
      grp,
      pos: new THREE.Vector3(pos.x, gy, pos.z),
      radius: 4.6 * scale,
      flames,
      smokes,
      embers,
      fireLight,
      emberRing,
      scale,
      life: duration,
      phase: Math.random() * 10,
    });
  }

  _spawnFlamingDebris(origin, blastDir, colorHex, count = 20) {
    const stoneMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.88 });
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xff5a08 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xffc42e });
    for (let i = 0; i < count; i++) {
      if (this.debris.length > 165) {
        const old = this.debris.shift();
        this.realmGroup.remove(old.mesh);
      }
      const mat = i % 3 === 0 ? fireMat : (i % 5 === 0 ? emberMat : stoneMat);
      const chunk = new THREE.Mesh(this._debrisGeo, mat);
      const s = 0.55 + Math.random() * 1.45;
      chunk.scale.set(s * 1.25, s * 0.85, s);
      chunk.position.set(
        origin.x + (Math.random() - 0.5) * 6.8,
        origin.y + Math.random() * 5.2,
        origin.z + (Math.random() - 0.5) * 6.8
      );
      const vx = (Math.random() - 0.5) * 38 + (blastDir ? blastDir.x * 22 : 0);
      const vy = 12 + Math.random() * 26;
      const vz = (Math.random() - 0.5) * 38 + (blastDir ? blastDir.z * 22 : 0);
      this.realmGroup.add(chunk);
      this.debris.push({
        mesh: chunk,
        vel: new THREE.Vector3(vx, vy, vz),
        rot: new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10),
        life: 3.6 + Math.random() * 2.6,
      });
    }
  }

  checkStructureHit(fbPos, radius = 4.5) {
    for (const d of this.destructibles) {
      if (d.destroyed && d.kind !== 'painted_structure') continue;
      const horiz = Math.hypot(fbPos.x - d.pos.x, fbPos.z - d.pos.z);
      const topY = d.roofY ? d.roofY + 6.0 : d.pos.y + d.radius;
      const botY = (d.groundY ?? d.pos.y - 6) - 2.0;
      if (horiz < d.radius + radius * 0.65 && fbPos.y >= botY && fbPos.y <= topY) {
        return d;
      }
    }
    return null;
  }

  handleFireballImpact(pos, radius, dmg, isNova = false, onDestroy = null) {
    this._spawnFirePatch(pos, isNova ? 2.25 : 1.35, isNova ? 22.0 : 15.0);
    if (isNova) this._spawnShockwaveFlash(pos, 18, 0xff7a1a);

    // Forest fire spread: ignite nearby pine/realm trees within blast radius!
    let treesLit = 0;
    for (const tr of this.treePositions) {
      if (tr.burning || treesLit >= (isNova ? 4 : 2)) continue;
      if (Math.hypot(tr.x - pos.x, tr.z - pos.z) < radius * 1.45) {
        tr.burning = true;
        treesLit++;
        this._spawnFirePatch(new THREE.Vector3(tr.x, tr.y, tr.z), 1.65, 22.0);
      }
    }

    let hitAny = false;
    for (const d of this.destructibles) {
      if (d.destroyed && d.kind !== 'painted_structure') continue;
      const horiz = Math.hypot(pos.x - d.pos.x, pos.z - d.pos.z);
      const reach = d.radius + radius * (isNova ? 1.6 : 1.25);
      const vertOk = pos.y >= (d.groundY ?? d.pos.y - 8) - 4 && pos.y <= (d.roofY ? d.roofY + 12 : d.pos.y + d.radius + 10);
      if (horiz < reach && vertOk) {
        hitAny = true;
        d.hp -= isNova ? dmg * 1.7 : dmg;
        d.burning = true;
        d.burnTimer = Math.max(d.burnTimer, 24.0);
        const blastDir = d.pos.clone().sub(pos).normalize();

        // v11.2 Rooftop & Castle Tower Ignition + Charred Burn Holes!
        const roofPt = new THREE.Vector3(
          d.pos.x + (Math.random() - 0.5) * Math.min(8, (d.width || 10) * 0.35),
          d.roofY || (d.pos.y + 4.5),
          d.pos.z + (Math.random() - 0.5) * Math.min(8, (d.width || 10) * 0.35)
        );
        this._spawnFirePatch(roofPt, isNova ? 2.15 : 1.65, 26.0);
        if (d.kind === 'painted_structure' || d.kind === 'tower' || d.kind === 'wall') {
          if ((d.burnHoles || 0) < 5) {
            d.burnHoles = (d.burnHoles || 0) + 1;
            const holePos = new THREE.Vector3(
              THREE.MathUtils.lerp(d.pos.x, pos.x, 0.42),
              THREE.MathUtils.clamp(pos.y, (d.groundY || 0) + 3.0, d.roofY || (d.pos.y + 6.0)),
              THREE.MathUtils.lerp(d.pos.z, pos.z, 0.42)
            );
            this._stampBurnHole(holePos, isNova ? 8.2 : 5.8, d.rotY || 0);
          }
        }

        // Visibly scorch damaged structure materials
        d.mesh.traverse?.((o) => {
          if (o.isMesh && o.material && o.material.color) {
            o.material.color.lerp(new THREE.Color(0x3a2318), d.kind === 'painted_structure' ? 0.18 : 0.35);
          }
        });

        if (d.hp <= 0 && !d.destroyed) {
          d.destroyed = true;
          this._spawnShockwaveFlash(roofPt, d.kind === 'building' ? 14 : 18, 0xff5a12);
          this._spawnFlamingDebris(roofPt, blastDir, d.colorHex, isNova ? 30 : 24);
          this._spawnFirePatch(new THREE.Vector3(d.pos.x + 2.8, d.roofY || d.groundY, d.pos.z - 2.2), 2.0, 28.0);
          this._spawnFirePatch(new THREE.Vector3(d.pos.x - 2.6, (d.roofY || d.groundY) - 2.0, d.pos.z + 2.0), 1.8, 26.0);

          if (d.kind === 'painted_structure') {
            // Keep the scorched silhouette standing with giant blazing roof breach holes!
            this._stampBurnHole(roofPt, 9.5, d.rotY || 0);
          } else {
            d.mesh.visible = false;
            if (d.kind === 'building') {
              this._buildCharredBuildingRuin(d);
            } else {
              this._buildBreachedCastleWall(d);
            }
          }

          if (onDestroy) onDestroy(d);
        } else {
          this._spawnFlamingDebris(pos, blastDir, d.colorHex, 9);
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
    if (this._grassWindUniform) this._grassWindUniform.value = time;
    if (this.godRays && this.godRays.length) {
      this.godRays[0].mat.uniforms.uTime.value = time;
    }
    for (const c of this.clouds) {
      c.grp.position.x += c.speed * dt;
      if (c.grp.position.x > 2250) c.grp.position.x = -2250;
    }
    for (const bn of this.banners) {
      bn.cloth.rotation.x = 0.08 + Math.sin(time * 3.2 + bn.phase) * 0.14;
    }
    if (this.animatedFlames && this.animatedFlames.length) {
      for (let i = 0; i < this.animatedFlames.length; i++) {
        const af = this.animatedFlames[i];
        const t = time * af.speed + af.phase;
        const sy = 0.88 + Math.sin(t * 2.1) * 0.14 + Math.cos(t * 3.7) * 0.08;
        const sx = 0.94 + Math.cos(t * 2.6) * 0.08;
        af.group.scale.set(sx, sy, sx);
        af.group.rotation.y = af.baseRotY + Math.sin(t * 0.85) * 0.14;
      }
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
        this.realmGroup.remove(db.mesh);
        this.debris.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      const t = Math.min(1, sw.age / sw.maxAge);
      sw.ring.scale.setScalar(1 + t * sw.maxScale);
      sw.ring.material.opacity = (1 - t) * 0.9;
      sw.light.intensity = (1 - t) * (1 - t) * 20;
      if (sw.age >= sw.maxAge) {
        this.realmGroup.remove(sw.grp);
        this.shockwaves.splice(i, 1);
      }
    }

    for (let i = this.firePatches.length - 1; i >= 0; i--) {
      const fp = this.firePatches[i];
      fp.life -= dt;
      const fade = Math.min(1, fp.life / 2.6);
      for (let k = 0; k < fp.flames.length; k++) {
        const fl = fp.flames[k];
        const flick = 0.78 + Math.sin(time * 18 + fp.phase + k * 1.9) * 0.28 + Math.cos(time * 27 + k) * 0.12;
        fl.scale.y = fl.userData.baseH * flick * fade;
        fl.rotation.z = Math.sin(time * 8 + fp.phase + k) * 0.14;
        fl.material.opacity = 0.92 * fade;
      }
      for (let s = 0; s < fp.smokes.length; s++) {
        const sm = fp.smokes[s];
        const cyc = ((time * 0.34 + fp.phase * 0.2 + s * 0.33) % 1.0);
        sm.position.y = (2.6 + cyc * 9.5) * fp.scale;
        sm.position.x = Math.sin(time * 1.2 + s + fp.phase) * (0.9 + cyc * 2.2) * fp.scale;
        sm.scale.setScalar((2.6 + cyc * 5.2) * fp.scale * fade);
        sm.material.opacity = (1 - cyc) * 0.62 * fade;
      }
      for (let e = 0; e < fp.embers.length; e++) {
        const em = fp.embers[e];
        const ec = ((time * 0.85 + em.seed) % 1.0);
        em.mesh.position.y = (0.6 + ec * 7.8) * fp.scale;
        em.mesh.position.x = Math.sin(time * 4.5 + em.seed) * 1.6 * fp.scale;
        em.mesh.position.z = Math.cos(time * 4.0 + em.seed) * 1.6 * fp.scale;
        em.mesh.scale.setScalar((1 - ec * 0.6) * fade);
      }
      if (fp.fireLight) {
        fp.fireLight.intensity = (7.5 + Math.sin(time * 24 + fp.phase) * 3.2) * fp.scale * fade;
      }
      fp.emberRing.material.opacity = (0.58 + Math.sin(time * 14 + fp.phase) * 0.26) * fade;
      if (fp.life <= 0) {
        this.realmGroup.remove(fp.grp);
        this.firePatches.splice(i, 1);
      }
    }
  }
}
