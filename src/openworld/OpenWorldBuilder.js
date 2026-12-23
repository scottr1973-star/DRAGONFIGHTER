// Dragon Fighter v9.0 — 2026 Unified Open World Realm Builder
// Extends the original 2026 Arcade Dragon Fighter assets, 4-realm 2K skies, GLB architectural kits,
// high-res painted fantasy plates, PBR stone viaducts, soft layered atmospheric clouds,
// painted glowing relics, sky-reflective GLSL water, and sun-dappled forests into a 2.2 km Open World.
import * as THREE from 'three';
import { createKeyStarFlare } from '../graphics/lensFlare.js';
import { REALMS } from '../skins/realmRegistry.js';

export const WORLD_SIZE = 2200;
export const WATER_LEVEL = 2.5;

const SUN_DIR_RAW = new THREE.Vector3(280, 340, 210);
const SUN_DIR = SUN_DIR_RAW.clone().normalize();

// Smooth deterministic terrain heightmap covering valleys, lake, citadel plateau, sanctuaries, cliffs & alpine peaks
export function getTerrainHeight(x, z) {
  const r = Math.hypot(x, z);

  const broad = Math.sin(x * 0.0042) * Math.cos(z * 0.0042) * 28
              + Math.sin(x * 0.009 + 1.2) * Math.sin(z * 0.0085 - 0.6) * 14
              + Math.cos((x + z) * 0.0031) * 18;
  const ridge = Math.abs(Math.sin(x * 0.0065 - z * 0.0045)) * 22;
  const detail = Math.sin(x * 0.032) * Math.cos(z * 0.029) * 2.2;

  let h = 14 + broad * 0.65 + ridge * 0.55 + detail;

  // Dramatic outer mountain ring & sheer cliffs beyond r = 620
  if (r > 620) {
    const t = Math.min(1, (r - 620) / 420);
    const peakNoise = 0.65 + 0.35 * Math.sin(Math.atan2(z, x) * 9.0 + r * 0.01);
    h += t * t * 155 * peakNoise;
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

  // Flat Walkable Landmarks & Sanctuary Plazas
  const plateaus = [
    { cx: 185, cz: 195, rad: 82, blend: 55, targetH: 13.0 },
    { cx: 0, cz: -310, rad: 94, blend: 68, targetH: 52.0 },
    { cx: 440, cz: -140, rad: 78, blend: 58, targetH: 46.0 },
    { cx: -420, cz: -280, rad: 74, blend: 56, targetH: 64.0 },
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
  { id: 'emberhearth', name: 'Emberhearth Bastion', x: 185, z: 195, hasMarket: true, color: '#ffaa44' },
  { id: 'citadel',     name: 'Highland Citadel Castle', x: 0, z: -310, hasMarket: true, color: '#ffe078' },
  { id: 'jade_cliff',  name: 'Jade Sky Sanctuary', x: 440, z: -140, hasMarket: true, color: '#44ffaa' },
  { id: 'frosthold',   name: 'Frostspire Outpost', x: -420, z: -280, hasMarket: true, color: '#66ddff' },
  { id: 'sun_mesa',    name: 'Solar Quetzal Pyramid', x: -380, z: 310, hasMarket: false, color: '#ffcc33' },
];

// Soft painterly radial cloud puff texture (matches 2026 ultraEffects mist aesthetic — zero solid sphere blobs)
function makeSoftCloudTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);

  const lobes = [
    [128, 128, 108, 0.42],
    [94, 118, 76, 0.36],
    [164, 124, 72, 0.34],
    [122, 96, 68, 0.32],
    [142, 148, 66, 0.24],
    [80, 144, 54, 0.20],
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
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.currentRealmId = 'european';
    this.colliders = [];
    this.marketZones = [];
    this.relics = [];
    this.clouds = [];
    this.cloudMats = [];
    this.waterMeshes = [];
    this.waterfallUniforms = [];
    this.flickerLights = [];
    this.banners = [];
    this.skyMesh = null;
    this.skyTex = null;
    this.sunFlare = null;
    this.hemiLight = null;
    this.sunLight = null;
    this.rimLight = null;
    this.envRT = null;

    this._initMaterials();
    this._buildSkyAndLighting();
    this._buildTerrain();
    this._buildWater();
    this._buildWaterfalls();
    this._buildClouds();
    this._buildRealmsAndSanctuaries();
    this._buildStoneViaducts();
    this._buildForestsAndBoulders();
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

    this.treeMats = {
      alpine: this._makeFoliageMat('./assets/fantasy/tree_alpine_pine.png'),
      cherry: this._makeFoliageMat('./assets/fantasy/tree_cherry_blossom.png'),
      jungle: this._makeFoliageMat('./assets/fantasy/tree_jungle_canopy.png'),
      snow:   this._makeFoliageMat('./assets/fantasy/tree_nordic_snow_pine.png'),
    };
    this.relicTextures = [
      this._loadSpriteTex('./assets/fantasy/relic_dragonfire.png'),
      this._loadSpriteTex('./assets/fantasy/relic_inferno.png'),
      this._loadSpriteTex('./assets/fantasy/relic_vitality.png'),
    ];
  }

  _loadSpriteTex(path) {
    const tex = this.texLoader.load(path);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  _makeFoliageMat(path) {
    const tex = this._loadSpriteTex(path);
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xfff8ee),
      emissiveIntensity: 0.34,
      transparent: true,
      alphaTest: 0.30,
      roughness: 0.86,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
  }

  _makePaintedPlateMat(path, emissiveBoost = 0.22) {
    const tex = this._loadSpriteTex(path);
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xfff5e4),
      emissiveIntensity: emissiveBoost,
      transparent: true,
      alphaTest: 0.28,
      roughness: 0.72,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
  }

  _buildSkyAndLighting() {
    this.skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1550, 44, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, fog: false })
    );
    this.scene.add(this.skyMesh);

    this.scene.fog = new THREE.FogExp2(0xbcdbf4, 0.00032);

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

    this.applyRealm('european');
  }

  // Hot-swap between the 4 official 2026 Dragon Fighter Realms mid-flight!
  applyRealm(realmId = 'european') {
    const realm = REALMS[realmId] || REALMS.european;
    this.currentRealmId = realm.id;

    const skyPath = realm.skyTexture || './assets/textures/sky_dragon_realm.jpg';
    const nextTex = this.texLoader.load(skyPath, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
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
        if (wm.material?.uniforms?.uSkyMap) {
          wm.material.uniforms.uSkyMap.value = tex;
        }
      }
    });
    nextTex.colorSpace = THREE.SRGBColorSpace;
    this.skyTex = nextTex;
    if (this.skyMesh) {
      this.skyMesh.material.map = nextTex;
      this.skyMesh.material.needsUpdate = true;
    }

    // Keep open world crisp & luminous for every realm
    const fogHex = realm.fogColor ?? 0xbcdbf4;
    if (this.scene.fog) {
      this.scene.fog.color.setHex(fogHex).lerp(new THREE.Color(0xd6e8f8), 0.25);
    }
    if (this.hemiLight) {
      this.hemiLight.color.setHex(realm.hemiTop ?? 0xf4faff);
      this.hemiLight.groundColor.setHex(realm.hemiBottom ?? 0x849c6a);
      this.hemiLight.intensity = Math.max(1.65, (realm.hemiIntensity ?? 1.8) * 1.05);
    }
    if (this.sunLight) {
      this.sunLight.color.setHex(realm.sunColor ?? 0xfff6e2);
      this.sunLight.intensity = Math.max(3.1, realm.sunIntensity ?? 3.4);
    }
    for (const wm of this.waterMeshes) {
      const u = wm.material?.uniforms;
      if (!u) continue;
      if (u.uSkyMap) u.uSkyMap.value = nextTex;
      if (u.uFogColor && this.scene.fog) u.uFogColor.value.copy(this.scene.fog.color);
      if (u.uSunColor) u.uSunColor.value.setHex(realm.sunColor ?? 0xfff4d2);
    }
    const cloudTint = new THREE.Color(0xffffff).lerp(new THREE.Color(realm.sunColor ?? 0xfff6e2), 0.22);
    for (const cm of this.cloudMats) {
      cm.color.copy(cloudTint);
    }
    return realm;
  }

  _buildTerrain() {
    const segs = 200;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cSand   = new THREE.Color(0xf5e5c0);
    const cGrass  = new THREE.Color(0x94c274);
    const cMeadow = new THREE.Color(0xbce094);
    const cCliff  = new THREE.Color(0xbcb4a8);
    const cSnow   = new THREE.Color(0xffffff);
    const cMesa   = new THREE.Color(0xe2b486);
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
      } else if (x < -220 && z > 140 && y < 55) {
        tmpC.copy(cMesa).lerp(cCliff, Math.min(1, slope * 1.0));
      } else if (y > 58 || (x < -280 && z < -150 && y > 46)) {
        const snowT = Math.min(1, Math.max(0, (y - 52) / 22));
        tmpC.copy(cCliff).lerp(cSnow, snowT * (slope < 0.72 ? 1 : 0.4));
      } else if (slope > 0.52) {
        tmpC.copy(cGrass).lerp(cCliff, Math.min(1, (slope - 0.52) * 1.65));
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
    this.group.add(mesh);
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
        uFogColor:     { value: new THREE.Color(0xbcdbf4) },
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
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float waveH(vec2 p, float t) {
          vec2 f1 = p * 0.075 + vec2(t * 0.28, -t * 0.42);
          vec2 f2 = p * 0.19  + vec2(-t * 0.45, t * 0.34);
          vec2 f3 = p * 0.46  + vec2(t * 0.62, -t * 0.78);
          return noise2(f1) * 0.52 + noise2(f2) * 0.31 + noise2(f3) * 0.17;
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
          float specBroad = pow(max(dot(N, H), 0.0), 42.0) * 0.45;
          float specSharp = pow(max(dot(N, H), 0.0), 260.0) * 2.4;
          col += uSunColor * (specBroad + specSharp);

          float foamNoise = noise2(wp * 0.22 + vec2(uTime * 0.55, -uTime * 0.45));
          float shoreFoam = smoothstep(0.80, 1.02, shoreFactor + (foamNoise - 0.5) * 0.22);
          float crestFoam = smoothstep(0.76, 0.90, hC) * 0.14;
          col = mix(col, vec3(0.95, 0.98, 1.0), clamp(shoreFoam * 0.65 + crestFoam, 0.0, 0.78));

          float dist = length(cameraPosition - vWorldPos);
          float fogF = 1.0 - exp(-pow(dist * 0.00032, 2.0));
          col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

          gl_FragColor = vec4(col, 0.92);
        }
      `,
    });

    const water = new THREE.Mesh(geo, mat);
    water.position.set(0, WATER_LEVEL, 240);
    this.group.add(water);
    this.waterMeshes.push(water);
  }

  _buildWaterfalls() {
    const wfVert = /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    const wfFrag = /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        float s1 = noise(vec2(vUv.x * 10.0, vUv.y * 5.0 + uTime * 3.4));
        float s2 = noise(vec2(vUv.x * 22.0, vUv.y * 9.0 + uTime * 5.2));
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float mist = smoothstep(0.0, 0.25, vUv.y);
        float foam = clamp(s1 * 0.65 + s2 * 0.55, 0.0, 1.0);
        vec3 col = mix(vec3(0.55, 0.84, 0.96), vec3(0.96, 0.99, 1.0), smoothstep(0.32, 0.78, foam));
        float alpha = edge * (0.55 + 0.40 * foam) * (0.65 + 0.35 * mist);
        gl_FragColor = vec4(col, alpha);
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
      this.group.add(mesh);

      // Soft feathered waterfall spray sprites (zero sphere blobs!)
      const sprayMat = new THREE.SpriteMaterial({
        map: this.softCloudTex, color: 0xeef9ff, transparent: true, opacity: 0.55, depthWrite: false,
      });
      for (let m = 0; m < 4; m++) {
        const sp = new THREE.Sprite(sprayMat);
        sp.position.set(s.x + (m - 1.5) * 4.5, yBase + 3.2 + (m % 2) * 2.2, s.z + 3.5);
        sp.scale.set(16 + m * 2, 11 + m, 1);
        this.group.add(sp);
      }
    }
  }

  _buildClouds() {
    // 2026 Soft Layered Atmospheric Cloud & Mist Banks (painterly sprites — zero solid geometry blobs!)
    const cloudMatBright = new THREE.SpriteMaterial({
      map: this.softCloudTex, color: 0xfffdf8, transparent: true, opacity: 0.62, depthWrite: false, fog: true,
    });
    const cloudMatSoft = new THREE.SpriteMaterial({
      map: this.softCloudTex, color: 0xdce8f6, transparent: true, opacity: 0.44, depthWrite: false, fog: true,
    });
    this.cloudMats.push(cloudMatBright, cloudMatSoft);

    for (let i = 0; i < 42; i++) {
      const grp = new THREE.Group();
      const puffs = 4 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const sp = new THREE.Sprite(p % 2 === 0 ? cloudMatBright : cloudMatSoft);
        const angle = (p / puffs) * Math.PI * 2 + i * 0.5;
        const rad = p === 0 ? 0 : 22 + (p % 3) * 16;
        sp.position.set(Math.cos(angle) * rad, p === 0 ? 6 : (p % 2 === 0 ? 2 : -4), Math.sin(angle) * rad * 0.6);
        const w = (p === 0 ? 125 : 78 + (p % 3) * 24);
        const h = w * (0.42 + (p % 2) * 0.12);
        sp.scale.set(w, h, 1);
        grp.add(sp);
      }
      grp.position.set(
        (Math.random() - 0.5) * 1950,
        155 + Math.random() * 95,
        (Math.random() - 0.5) * 1950
      );
      this.group.add(grp);
      this.clouds.push({ grp, speed: 2.5 + Math.random() * 3.6 });
    }
  }

  // Place a real 2026 3D GLB architectural landmark from the original Dragon Fighter asset kit
  _placeLandmarkGlb(url, x, z, scale = 1.0, rotY = 0, colliderR = 14) {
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
          if (o.material) {
            o.material.envMapIntensity = 1.15;
          }
        }
      });
      this.group.add(m);
    }, undefined, () => {});
    if (colliderR > 0) this.colliders.push({ x, z, r: colliderR });
  }

  // Place a 2026 high-res painted fantasy architectural plate (castles, watchtowers, gatehouses, gargoyles)
  // Uses a 2-plane crossed silhouette or angled facade with grounded stone plinth so it reads richly from all angles
  _placePaintedStructure(texPath, x, z, width, height, rotY = 0, crossed = false, colliderR = 6) {
    const y = getTerrainHeight(x, z);
    const mat = this._makePaintedPlateMat(texPath, 0.24);
    const grp = new THREE.Group();

    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    p1.position.y = height * 0.48;
    p1.castShadow = false;
    grp.add(p1);

    if (crossed) {
      const p2 = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
      p2.position.y = height * 0.48;
      p2.rotation.y = Math.PI / 2;
      grp.add(p2);
    }

    // Grounded ashlar stone plinth pad so structures sit firmly into the earth
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(width * 0.34, width * 0.40, 2.2, 16),
      this.matStone
    );
    plinth.position.y = -0.7;
    plinth.receiveShadow = true;
    grp.add(plinth);

    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    this.group.add(grp);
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
    this.group.add(grp);
    this.banners.push({ cloth, phase: x * 0.2 + z * 0.1 });
  }

  // Refined PBR Dragon Market Shrine (stone dais + glowing dragonfire emblem + warm lantern)
  _addDragonMarketShrine(x, z, labelName, bannerTex) {
    const y = getTerrainHeight(x, z);
    const grp = new THREE.Group();

    const dais = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.4, 1.4, 24), this.matStone);
    dais.position.y = 0.2;
    dais.receiveShadow = true;
    grp.add(dais);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.16, 10, 32), this.matGold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.95;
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
    this.group.add(grp);

    if (bannerTex) {
      this._addBanner(x - 6.5, z - 2.0, bannerTex);
      this._addBanner(x + 6.5, z - 2.0, bannerTex);
    }

    this.marketZones.push({ x, z, r: 11.5, name: labelName, beacon });
  }

  _buildRealmsAndSanctuaries() {
    // 1. EMBERHEARTH BASTION & ROYAL DRAGON MARKET (Starting Valley Sanctuary)
    const vx = 185, vz = 195, vy = getTerrainHeight(vx, vz);
    const vPlaza = new THREE.Mesh(new THREE.CylinderGeometry(42, 46, 0.5, 40), this.matCobble);
    vPlaza.position.set(vx, vy + 0.06, vz);
    vPlaza.receiveShadow = true;
    this.group.add(vPlaza);

    this._placeLandmarkGlb('./assets/models/kit_european_castle.glb', vx, vz - 26, 3.8, 0.0, 14);
    this._placePaintedStructure('./assets/fantasy/castle_watchtower.png', vx - 30, vz - 12, 18, 30, 0.5, true, 5);
    this._placePaintedStructure('./assets/fantasy/castle_watchtower.png', vx + 30, vz - 12, 18, 30, -0.5, true, 5);
    this._placePaintedStructure('./assets/fantasy/castle_gatehouse.png', vx, vz + 32, 26, 22, 0.0, false, 6);
    this._placePaintedStructure('./assets/fantasy/gargoyle_stone.png', vx - 14, vz + 26, 7.5, 9.5, 0.3, true, 2.5);
    this._placePaintedStructure('./assets/fantasy/gargoyle_stone.png', vx + 14, vz + 26, 7.5, 9.5, -0.3, true, 2.5);
    this._addDragonMarketShrine(vx + 16, vz + 4, 'Emberhearth Dragon Market & Stable', './assets/fantasy/banner_european.png');
    this._addDragonMarketShrine(vx - 16, vz + 4, 'Emberhearth Royal Armor Forge', './assets/fantasy/banner_european.png');

    // 2. HIGHLAND CITADEL CASTLE (Monumental Northern Fortress — Zero Primitive Blocks!)
    const cx = 0, cz = -310, cy = getTerrainHeight(cx, cz);
    const castleCourt = new THREE.Mesh(new THREE.CylinderGeometry(64, 68, 0.6, 40), this.matCobble);
    castleCourt.position.set(cx, cy + 0.08, cz);
    castleCourt.receiveShadow = true;
    this.group.add(castleCourt);

    this._placeLandmarkGlb('./assets/models/kit_european_castle.glb', cx, cz - 14, 6.2, 0.0, 22);
    this._placePaintedStructure('./assets/fantasy/landmark_european_castle.png', cx, cz - 46, 56, 62, 0.0, false, 14);
    this._placePaintedStructure('./assets/fantasy/castle_gatehouse.png', cx, cz + 44, 34, 28, 0.0, false, 8);
    this._placePaintedStructure('./assets/fantasy/castle_watchtower.png', cx - 44, cz - 20, 22, 36, 0.4, true, 6);
    this._placePaintedStructure('./assets/fantasy/castle_watchtower.png', cx + 44, cz - 20, 22, 36, -0.4, true, 6);
    this._placePaintedStructure('./assets/fantasy/castle_watchtower.png', cx - 40, cz + 32, 20, 32, 0.8, true, 6);
    this._placePaintedStructure('./assets/fantasy/castle_watchtower.png', cx + 40, cz + 32, 20, 32, -0.8, true, 6);
    this._placePaintedStructure('./assets/fantasy/gargoyle_arcane.png', cx - 18, cz + 46, 9, 11, 0.2, true, 3);
    this._placePaintedStructure('./assets/fantasy/gargoyle_arcane.png', cx + 18, cz + 46, 9, 11, -0.2, true, 3);
    this._addDragonMarketShrine(cx + 22, cz + 14, 'Royal Citadel Dragon Stable', './assets/fantasy/banner_european.png');

    // 3. JADE SKY SANCTUARY (Eastern Pagoda Cliffs)
    const jx = 440, jz = -140, jy = getTerrainHeight(jx, jz);
    const jPlaza = new THREE.Mesh(new THREE.CylinderGeometry(36, 39, 0.45, 32), this.matCobble);
    jPlaza.position.set(jx, jy + 0.05, jz);
    jPlaza.receiveShadow = true;
    this.group.add(jPlaza);

    this._placeLandmarkGlb('./assets/models/kit_chinese_pagoda.glb', jx, jz - 14, 5.2, -0.4, 16);
    this._placePaintedStructure('./assets/fantasy/landmark_chinese_pagoda.png', jx - 28, jz - 22, 32, 42, 0.6, true, 8);
    this._placePaintedStructure('./assets/fantasy/landmark_chinese_pagoda.png', jx + 28, jz - 18, 28, 36, -0.5, true, 7);
    this._addDragonMarketShrine(jx + 10, jz + 18, 'Jade Sanctuary Dragon Trader', './assets/fantasy/banner_chinese.png');

    // 4. FROSTSPIRE OUTPOST (Northwestern Glacier Ridge)
    const fx = -420, fz = -280, fy = getTerrainHeight(fx, fz);
    const fPlaza = new THREE.Mesh(new THREE.CylinderGeometry(34, 37, 0.45, 32), this.matCobble);
    fPlaza.position.set(fx, fy + 0.05, fz);
    fPlaza.receiveShadow = true;
    this.group.add(fPlaza);

    this._placeLandmarkGlb('./assets/models/kit_norse_stave.glb', fx, fz - 14, 5.0, 0.5, 16);
    this._placePaintedStructure('./assets/fantasy/landmark_norse_stave.png', fx - 26, fz - 16, 30, 38, 0.5, true, 8);
    this._placePaintedStructure('./assets/fantasy/gargoyle_stone.png', fx + 22, fz + 14, 8, 10, -0.4, true, 3);
    this._addDragonMarketShrine(fx - 8, fz + 18, 'Frostspire Drake Outfitter', './assets/fantasy/banner_nordic.png');

    // 5. SOLAR QUETZAL PYRAMID MESA (Southwestern Golden Mesa)
    const sx = -380, sz = 310;
    this._placeLandmarkGlb('./assets/models/kit_aztec_pyramid.glb', sx, sz, 5.6, 0.4, 22);
    this._placePaintedStructure('./assets/fantasy/landmark_aztec_pyramid.png', sx - 36, sz - 26, 40, 38, 0.6, false, 10);
    this._placePaintedStructure('./assets/fantasy/gargoyle_bronze.png', sx + 28, sz + 20, 9.5, 11.5, -0.5, true, 3);
    this._placePaintedStructure('./assets/fantasy/gargoyle_bronze.png', sx - 28, sz + 20, 9.5, 11.5, 0.5, true, 3);
    this._addBanner(sx + 22, sz + 26, './assets/fantasy/banner_aztec.png');
    this._addBanner(sx - 22, sz + 26, './assets/fantasy/banner_aztec.png');
  }

  // Sculpted PBR Stone Viaduct Arches (fly OVER or UNDER them just like Arcade Canyon Mode!)
  _buildStoneViaducts() {
    const bridges = [
      { x: -40 + Math.sin(290 * 0.012) * 75, z: 290, rotY: 0, span: 96, height: 22 },
      { x: 10, z: -16, rotY: 0.25, span: 118, height: 28 },
    ];
    for (const b of bridges) {
      const grp = new THREE.Group();
      const deckY = WATER_LEVEL + b.height;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(b.span, 2.4, 12.0), this.matCobble);
      deck.position.y = deckY;
      deck.castShadow = true; deck.receiveShadow = true;
      grp.add(deck);

      for (const pz of [-5.5, 5.5]) {
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(b.span, 1.8, 1.0), this.matStone);
        parapet.position.set(0, deckY + 1.8, pz);
        parapet.castShadow = true;
        grp.add(parapet);
      }

      const piers = 4;
      for (let i = 0; i < piers; i++) {
        const px = -b.span * 0.38 + (i / (piers - 1)) * (b.span * 0.76);
        const pierH = b.height + 10;
        const pier = new THREE.Mesh(new THREE.BoxGeometry(5.2, pierH, 13.0), this.matStone);
        pier.position.set(px, deckY - pierH * 0.5, 0);
        pier.castShadow = true; pier.receiveShadow = true;
        grp.add(pier);
      }

      grp.position.set(b.x, 0, b.z);
      grp.rotation.y = b.rotY;
      this.group.add(grp);
    }
  }

  _buildForestsAndBoulders() {
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);

    let placed = 0;
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // 340 lush 3-plane 60° star-crossed sun-dappled trees with strict slope guard (zero floating trees!)
    for (let tries = 0; tries < 1150 && placed < 340; tries++) {
      const x = (rand() - 0.5) * 1480;
      const z = (rand() - 0.5) * 1480;
      const y = getTerrainHeight(x, z);
      if (y < WATER_LEVEL + 3.8 || y > 86) continue;
      const sxSlope = Math.abs(getTerrainHeight(x + 3.5, z) - getTerrainHeight(x - 3.5, z)) / 7.0;
      const szSlope = Math.abs(getTerrainHeight(x, z + 3.5) - getTerrainHeight(x, z - 3.5)) / 7.0;
      if (Math.max(sxSlope, szSlope) > 0.36) continue;

      let tooClose = false;
      for (const lm of LANDMARKS) {
        if (Math.hypot(x - lm.x, z - lm.z) < 66) { tooClose = true; break; }
      }
      if (tooClose) continue;

      let mat = this.treeMats.alpine;
      if (x > 220 && z < 80) mat = this.treeMats.cherry;
      else if (x < -180 && z < -60) mat = this.treeMats.snow;
      else if (x < -160 && z > 120) mat = this.treeMats.jungle;

      const h = 12 + rand() * 13;
      const w = h * 0.88;
      const grp = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const m = new THREE.Mesh(planeGeo, mat);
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
      this.group.add(grp);
      placed++;
    }

    // 70 Grounded Mossy Granite Boulders along shorelines & alpine foothills
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    let rocksPlaced = 0;
    for (let tries = 0; tries < 240 && rocksPlaced < 70; tries++) {
      const x = (rand() - 0.5) * 1300;
      const z = (rand() - 0.5) * 1300;
      const y = getTerrainHeight(x, z);
      if (y < WATER_LEVEL + 0.5 || y > 78) continue;
      let tooClose = false;
      for (const lm of LANDMARKS) {
        if (Math.hypot(x - lm.x, z - lm.z) < 64) { tooClose = true; break; }
      }
      if (tooClose) continue;

      const s = 2.0 + rand() * 4.5;
      const rock = new THREE.Mesh(rockGeo, this.matBoulder);
      rock.scale.set(s * (0.9 + rand() * 0.5), s * (0.55 + rand() * 0.4), s * (0.9 + rand() * 0.5));
      rock.position.set(x, y - s * 0.22, z);
      rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      rock.castShadow = true; rock.receiveShadow = true;
      this.group.add(rock);
      rocksPlaced++;
    }
  }

  _buildRelicsAndSkyRings() {
    const relicSpots = [
      [155, 170, 0, 80], [215, 220, 0, 80], [110, 120, 0, 100],
      [0, -275, 0, 120], [32, -335, 0, 120], [-36, -320, 0, 120],
      [420, -110, 0, 140], [470, -165, 0, 140],
      [-405, -255, 0, 150], [-445, -305, 0, 150],
      [-355, 285, 0, 160], [-405, 335, 0, 160],
      [10, 80, 38, 120], [85, -80, 55, 130], [-95, -140, 62, 130],
      [280, 30, 58, 140], [-220, 150, 52, 140], [0, -170, 68, 160],
    ];

    const ringGeo = new THREE.TorusGeometry(6.8, 0.46, 12, 32);

    relicSpots.forEach(([x, z, airOffset, gold], idx) => {
      const groundY = Math.max(WATER_LEVEL + 1, getTerrainHeight(x, z));
      const isRing = airOffset > 10;
      let mesh;
      if (isRing) {
        mesh = new THREE.Mesh(ringGeo, this.matGold);
      } else {
        // Painted 2026 Dragon Relic sprite instead of primitive octahedron
        const tex = this.relicTextures[idx % this.relicTextures.length];
        mesh = new THREE.Sprite(new THREE.SpriteMaterial({
          map: tex, transparent: true, depthWrite: false,
        }));
        mesh.scale.set(3.8, 3.8, 1);
      }
      const y = isRing ? groundY + airOffset : groundY + 2.4;
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      this.relics.push({
        mesh, x, y, z, gold, isRing, collected: false, pickupRadius: isRing ? 10.0 : 4.8,
      });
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

  update(dt, time, playerPos) {
    if (this.skyMesh) this.skyMesh.position.copy(playerPos);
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
      if (wm.material?.uniforms?.uTime) {
        wm.material.uniforms.uTime.value = time;
      }
    }
    for (const wu of this.waterfallUniforms) {
      wu.uTime.value = time;
    }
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
    for (const mz of this.marketZones) {
      mz.beacon.rotation.y += dt * 1.8;
    }
    for (const r of this.relics) {
      if (!r.collected) {
        if (r.isRing) {
          r.mesh.rotation.y += dt * 0.9;
        } else {
          r.mesh.position.y = r.y + Math.sin(time * 3.0 + r.x) * 0.45;
        }
      }
    }
  }
}
