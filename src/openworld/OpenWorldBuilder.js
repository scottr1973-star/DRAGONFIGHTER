// Dragon Fighter v8.3 — Photorealistic Sunlit 2.2 km Multi-Biome Open World
// Features: PMREM Skybox IBL, Real Sky-Reflective GLSL Water with Shoreline Foam & Sun Glitter,
// Volumetric-Shaded Cumulus & Cirrus Clouds, Procedural Tudor & Shingled Medieval Architecture,
// Spinning Windmill, Arched Stone River Bridge, Lakeside Dock & Sailboats, Waterfalls & Grounded Forests.
import * as THREE from 'three';
import { createKeyStarFlare } from '../graphics/lensFlare.js';

export const WORLD_SIZE = 2200;
export const WATER_LEVEL = 2.5;

const SUN_DIR_RAW = new THREE.Vector3(280, 340, 210);
const SUN_DIR = SUN_DIR_RAW.clone().normalize();

// Smooth deterministic terrain heightmap covering valleys, lake, castle plateau, villages, cliffs & alpine peaks
export function getTerrainHeight(x, z) {
  const r = Math.hypot(x, z);

  const broad = Math.sin(x * 0.0042) * Math.cos(z * 0.0042) * 28
              + Math.sin(x * 0.009 + 1.2) * Math.sin(z * 0.0085 - 0.6) * 14
              + Math.cos((x + z) * 0.0031) * 18;
  const ridge = Math.abs(Math.sin(x * 0.0065 - z * 0.0045)) * 22;
  const detail = Math.sin(x * 0.032) * Math.cos(z * 0.029) * 2.2;

  let h = 14 + broad * 0.65 + ridge * 0.55 + detail;

  // Dramatic outer mountain ring & sheer coastal cliffs beyond r = 620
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

  // Flat Walkable Landmarks & Village Plazas
  const plateaus = [
    { cx: 185, cz: 195, rad: 82, blend: 55, targetH: 13.0 },
    { cx: 0, cz: -310, rad: 92, blend: 68, targetH: 52.0 },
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
  { id: 'emberhearth', name: 'Emberhearth Village', x: 185, z: 195, hasMarket: true, color: '#ffaa44' },
  { id: 'citadel',     name: 'Highland Citadel Castle', x: 0, z: -310, hasMarket: true, color: '#ffe078' },
  { id: 'jade_cliff',  name: 'Jade Cliff Sanctuary', x: 440, z: -140, hasMarket: true, color: '#44ffaa' },
  { id: 'frosthold',   name: 'Frosthold Outpost', x: -420, z: -280, hasMarket: true, color: '#66ddff' },
  { id: 'sun_mesa',    name: 'Solar Pyramid Mesa', x: -380, z: 310, hasMarket: false, color: '#ffcc33' },
];

// Procedural high-res medieval canvas textures for crisp Tudor plaster, roof shingles & striped awnings
function makeTudorWallTex() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  // Warm sunlit lime plaster base with subtle stucco grain
  g.fillStyle = '#efe5d2';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const v = 215 + Math.floor(Math.random() * 28);
    g.fillStyle = `rgba(${v},${v - 10},${v - 24},0.35)`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  // Dark weathered oak timber framing
  const drawBeam = (x, y, w, h) => {
    const grd = g.createLinearGradient(x, y, x + w, y + h);
    grd.addColorStop(0, '#5a3a22');
    grd.addColorStop(0.5, '#422815');
    grd.addColorStop(1, '#311d0f');
    g.fillStyle = grd;
    g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(20,10,5,0.45)';
    g.lineWidth = 2;
    g.strokeRect(x, y, w, h);
  };
  drawBeam(0, 0, 512, 26);
  drawBeam(0, 240, 512, 26);
  drawBeam(0, 486, 512, 26);
  drawBeam(0, 0, 26, 512);
  drawBeam(243, 0, 26, 512);
  drawBeam(486, 0, 26, 512);
  // Diagonal oak corner braces
  g.strokeStyle = '#472c18';
  g.lineWidth = 18;
  g.beginPath();
  g.moveTo(22, 250); g.lineTo(135, 22);
  g.moveTo(490, 250); g.lineTo(377, 22);
  g.moveTo(22, 490); g.lineTo(125, 262);
  g.moveTo(490, 490); g.lineTo(387, 262);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeShingleTex(baseHex, darkHex, hiHex) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = darkHex;
  g.fillRect(0, 0, 512, 512);
  const rows = 12, cols = 10;
  const rw = 512 / cols, rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (rw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * rw + off;
      const y = r * rh;
      g.fillStyle = (r + col) % 3 === 0 ? hiHex : baseHex;
      g.beginPath();
      g.roundRect(x + 2, y + 2, rw - 4, rh - 3, [2, 2, 10, 10]);
      g.fill();
      g.strokeStyle = darkHex;
      g.lineWidth = 2.5;
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeStripedAwningTex(colorA, colorB) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 === 0 ? colorA : colorB;
    g.fillRect(i * sw, 0, sw, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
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

    this.colliders = [];
    this.marketZones = [];
    this.relics = [];
    this.clouds = [];
    this.waterMeshes = [];
    this.waterfallUniforms = [];
    this.flickerLights = [];
    this.villagers = [];
    this.boats = [];
    this.banners = [];
    this.smokeWisps = [];
    this.windmillBlades = null;
    this.skyMesh = null;
    this.skyTex = null;
    this.sunFlare = null;

    this._initMaterials();
    this._buildSkyAndLighting();
    this._buildTerrain();
    this._buildWater();
    this._buildWaterfalls();
    this._buildClouds();
    this._buildVillagesAndCastles();
    this._buildLakesideDockAndBoats();
    this._buildWindmill();
    this._buildStoneBridge();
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
      color: 0xeae5dc,
      roughness: 0.74, metalness: 0.08,
    });
    this.matTimber = new THREE.MeshStandardMaterial({
      map: this._loadTex('./assets/textures/tex_norse_stave_albedo.jpg', 2, 2),
      normalMap: this._loadTex('./assets/textures/tex_norse_stave_normal.jpg', 2, 2, false),
      color: 0xd9c2a8,
      roughness: 0.72, metalness: 0.06,
    });
    this.matTudor = new THREE.MeshStandardMaterial({
      map: makeTudorWallTex(),
      roughness: 0.80, metalness: 0.04,
    });
    this.matRoofRed = new THREE.MeshStandardMaterial({
      map: makeShingleTex('#a6422b', '#521d12', '#bf563b'),
      roughness: 0.72, metalness: 0.06,
    });
    this.matRoofSlate = new THREE.MeshStandardMaterial({
      map: makeShingleTex('#4a5f75', '#25313e', '#5e768f'),
      roughness: 0.66, metalness: 0.14,
    });
    this.matRoofJade = new THREE.MeshStandardMaterial({
      map: makeShingleTex('#278266', '#124234', '#349e7e'),
      roughness: 0.52, metalness: 0.18,
    });
    this.matGold = new THREE.MeshStandardMaterial({
      color: 0xffd25a, roughness: 0.22, metalness: 0.86,
      emissive: 0x805208, emissiveIntensity: 0.35,
    });
    this.matWarmGlow = new THREE.MeshStandardMaterial({
      color: 0xffe4a0, emissive: 0xffb238, emissiveIntensity: 1.4, roughness: 0.3,
    });
    this.matAwningA = new THREE.MeshStandardMaterial({
      map: makeStripedAwningTex('#b8281c', '#f5ead6'), roughness: 0.74,
    });
    this.matAwningB = new THREE.MeshStandardMaterial({
      map: makeStripedAwningTex('#1f5c8a', '#f5ead6'), roughness: 0.74,
    });
    this.matSail = new THREE.MeshStandardMaterial({
      color: 0xf7efe0, roughness: 0.82, side: THREE.DoubleSide,
    });
    this.matBoulder = new THREE.MeshStandardMaterial({
      map: this._loadTex('./assets/textures/tex_mossy_cliff_albedo.jpg', 2, 2),
      normalMap: this._loadTex('./assets/textures/tex_mossy_cliff_normal.jpg', 2, 2, false),
      color: 0xd0cec6, roughness: 0.85, metalness: 0.05,
    });
    this.matCobble = new THREE.MeshStandardMaterial({
      map: this._loadTex('./assets/textures/tex_fortress_stone_albedo.jpg', 8, 8),
      normalMap: this._loadTex('./assets/textures/tex_fortress_stone_normal.jpg', 8, 8, false),
      color: 0xded9cf, roughness: 0.78, metalness: 0.06,
    });
    this.matGrassDetail = this._loadTex('./assets/textures/tex_highland_valley_albedo.jpg', 48, 48);
    this.matGrassNormal = this._loadTex('./assets/textures/tex_highland_valley_normal.jpg', 48, 48, false);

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
      map: tex, transparent: true, alphaTest: 0.35,
      roughness: 0.72, metalness: 0.02, side: THREE.DoubleSide,
    });
  }

  _buildSkyAndLighting() {
    // Load 2K equirectangular skybox and build PMREM IBL environment map for bright, realistic PBR reflections!
    this.skyTex = this.texLoader.load('./assets/textures/sky_dragon_realm.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.mapping = THREE.EquirectangularReflectionMapping;
      if (this.renderer) {
        try {
          const pmrem = new THREE.PMREMGenerator(this.renderer);
          pmrem.compileEquirectangularShader();
          const envRT = pmrem.fromEquirectangular(tex);
          this.scene.environment = envRT.texture;
          pmrem.dispose();
        } catch {}
      }
    });
    this.skyTex.colorSpace = THREE.SRGBColorSpace;

    // Bright sky dome (slightly lifted brightness so horizon glows like real sunny daylight)
    this.skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1550, 40, 26),
      new THREE.MeshBasicMaterial({ map: this.skyTex, color: 0xffffff, side: THREE.BackSide, fog: false })
    );
    this.scene.add(this.skyMesh);

    // Clear sunlit alpine horizon aerial perspective (never gloomy or muddy)
    this.scene.fog = new THREE.FogExp2(0xbad9f2, 0.00036);

    // Bright natural sky-to-meadow hemisphere bounce
    const hemi = new THREE.HemisphereLight(0xf0f8ff, 0x7c9264, 1.85);
    this.scene.add(hemi);

    // Warm golden sunlight with crisp shadows dynamically tracking the player
    const sun = new THREE.DirectionalLight(0xfff6e2, 3.35);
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

    // Cool sky fill / rim light opposite the sun so shadowed cliff & building faces stay luminous!
    const rim = new THREE.DirectionalLight(0xc2e4ff, 1.45);
    rim.position.set(-260, 180, -220);
    this.scene.add(rim);

    // Radiant sunlit star flare in the sky
    try {
      this.sunFlare = createKeyStarFlare(SUN_DIR.clone().multiplyScalar(920), 0xfff5d6, 150);
      this.scene.add(this.sunFlare);
    } catch {}
  }

  _buildTerrain() {
    const segs = 200;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    // Bright sunlit vertex colors (multiplied with valley albedo texture without double-darkening!)
    const cSand   = new THREE.Color(0xf5e5c0);
    const cGrass  = new THREE.Color(0x98c27a);
    const cMeadow = new THREE.Color(0xbce096);
    const cCliff  = new THREE.Color(0xb8b0a4);
    const cSnow   = new THREE.Color(0xffffff);
    const cMesa   = new THREE.Color(0xe0b284);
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
    // Photorealistic Skybox-Reflective Lake & River GLSL Shader with Depth Turquoise, Shoreline Foam & Sun Glitter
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
        uFogColor:     { value: new THREE.Color(0xbad9f2) },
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

          // Analytical shoreline proximity (matches central lake + winding river basin)
          float lakeD = length(wp - vec2(10.0, 80.0)) / 145.0;
          float riverCenterX = -40.0 + sin(wp.y * 0.012) * 75.0;
          float riverD = (wp.y > 110.0 && wp.y < 760.0) ? (abs(wp.x - riverCenterX) / 36.0) : 2.0;
          float shoreFactor = clamp(min(lakeD, riverD), 0.0, 1.2);

          // Deep alpine sapphire in center -> glowing crystal turquoise near shorelines
          vec3 bodyCol = mix(uDeepColor, uShallowColor, smoothstep(0.38, 0.96, shoreFactor));
          bodyCol += uShallowColor * (hC - 0.48) * 0.25;

          // True Schlick Fresnel reflection of the live equirectangular skybox
          vec3 R = reflect(-V, N);
          R.y = abs(R.y) * 0.85 + 0.08;
          vec3 skyRefl = sampleSky(R) * 1.18;
          float fresnel = clamp(0.08 + 0.86 * pow(1.0 - max(dot(N, V), 0.0), 3.4), 0.0, 0.94);

          vec3 col = mix(bodyCol, skyRefl, fresnel);

          // Blazing golden sun-glitter specular sparkles dancing across moving wavelets
          vec3 H = normalize(L + V);
          float specBroad = pow(max(dot(N, H), 0.0), 42.0) * 0.45;
          float specSharp = pow(max(dot(N, H), 0.0), 260.0) * 2.4;
          col += uSunColor * (specBroad + specSharp);

          // Animated lapping shoreline foam + subtle wave-crest foam
          float foamNoise = noise2(wp * 0.22 + vec2(uTime * 0.55, -uTime * 0.45));
          float shoreFoam = smoothstep(0.80, 1.02, shoreFactor + (foamNoise - 0.5) * 0.22);
          float crestFoam = smoothstep(0.76, 0.90, hC) * 0.14;
          col = mix(col, vec3(0.95, 0.98, 1.0), clamp(shoreFoam * 0.65 + crestFoam, 0.0, 0.78));

          // Match scene exponential atmospheric fog
          float dist = length(cameraPosition - vWorldPos);
          float fogF = 1.0 - exp(-pow(dist * 0.00036, 2.0));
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
    // Animated cascading alpine waterfall plunging off the northern cliffside toward the lake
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
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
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

      // Rising mist spray cloud at waterfall base
      const mistMat = new THREE.MeshBasicMaterial({
        color: 0xeef8ff, transparent: true, opacity: 0.42, depthWrite: false,
      });
      for (let m = 0; m < 3; m++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(4.5 + m * 1.4, 10, 8), mistMat);
        puff.position.set(s.x + (m - 1) * 4.2, yBase + 2.2, s.z + 3.5);
        puff.scale.set(1.4, 0.75, 1.2);
        this.group.add(puff);
      }
    }
  }

  _buildClouds() {
    // Volumetric-Shaded Sunlit Cumulus Clouds (golden sunlit tops, cool silver-blue undersides, soft Fresnel edges)
    const cloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: SUN_DIR.clone() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float ndl = dot(N, normalize(uSunDir)) * 0.5 + 0.5;
          float upGrad = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 shadowCol = vec3(0.72, 0.81, 0.92);
          vec3 sunCol    = vec3(1.0, 0.985, 0.95);
          vec3 col = mix(shadowCol, sunCol, smoothstep(0.18, 0.88, ndl * 0.65 + upGrad * 0.45));
          // Silver-lining forward scatter when looking toward the sun
          float silver = pow(max(dot(-V, normalize(uSunDir)), 0.0), 4.0) * 0.16;
          col += vec3(1.0, 0.95, 0.85) * silver;
          // Soft feathery cloud edge falloff
          float edgeSoft = pow(clamp(abs(dot(N, V)), 0.0, 1.0), 0.72);
          gl_FragColor = vec4(col, edgeSoft * 0.78);
        }
      `,
    });

    const puffGeo = new THREE.IcosahedronGeometry(1, 3);
    // Stratum 1: 36 billowing sunlit cumulus formations across the valley
    for (let i = 0; i < 36; i++) {
      const grp = new THREE.Group();
      const puffs = 5 + (i % 4);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        const angle = (p / puffs) * Math.PI * 2;
        const rad = p === 0 ? 0 : 14 + (p % 3) * 10;
        const px = Math.cos(angle) * rad;
        const pz = Math.sin(angle) * rad * 0.68;
        const py = p === 0 ? 7.5 : (p % 2) * 3.5;
        m.position.set(px, py, pz);
        const sx = p === 0 ? 32 : 18 + (p % 3) * 7;
        const sy = p === 0 ? 15 : 8 + (p % 2) * 4;
        const sz = p === 0 ? 24 : 15 + (p % 3) * 5;
        m.scale.set(sx, sy, sz);
        grp.add(m);
      }
      grp.position.set(
        (Math.random() - 0.5) * 1900,
        150 + Math.random() * 75,
        (Math.random() - 0.5) * 1900
      );
      this.group.add(grp);
      this.clouds.push({ grp, speed: 3.0 + Math.random() * 4.0 });
    }

    // Stratum 2: 16 high-altitude wispy sunlit cirrus streaks
    const cirrusMat = new THREE.MeshBasicMaterial({
      color: 0xfffaf2, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide,
    });
    for (let i = 0; i < 16; i++) {
      const grp = new THREE.Group();
      const streak = new THREE.Mesh(new THREE.PlaneGeometry(140 + Math.random() * 90, 22 + Math.random() * 14), cirrusMat);
      streak.rotation.x = Math.PI / 2;
      grp.add(streak);
      grp.position.set((Math.random() - 0.5) * 2000, 265 + Math.random() * 45, (Math.random() - 0.5) * 2000);
      grp.rotation.y = (Math.random() - 0.5) * 0.5;
      this.group.add(grp);
      this.clouds.push({ grp, speed: 5.5 + Math.random() * 3.5 });
    }
  }

  _addCottage(x, z, rotY = 0, roofMat = this.matRoofRed) {
    const y = getTerrainHeight(x, z);
    const grp = new THREE.Group();

    // Deep grounded ashlar stone foundation plinth (zero floating on any hillside!)
    const foundation = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.2, 7.0), this.matStone);
    foundation.position.y = -1.2;
    foundation.castShadow = true; foundation.receiveShadow = true;

    // Half-timbered Tudor main story
    const base = new THREE.Mesh(new THREE.BoxGeometry(7.6, 4.8, 6.4), this.matTudor);
    base.position.y = 2.6;
    base.castShadow = true; base.receiveShadow = true;

    // Overhanging pitched roof (4-sided pyramid + wide timber eaves)
    const eaves = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.32, 7.2), this.matTimber);
    eaves.position.y = 5.0;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.4, 3.9, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 7.0;
    roof.castShadow = true;

    // Stone chimney + gentle rising smoke wisp
    const chim = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.2, 1.1), this.matStone);
    chim.position.set(2.0, 7.4, -1.1);
    chim.castShadow = true;

    const smoke = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xf4f4f6, transparent: true, opacity: 0.34, depthWrite: false })
    );
    smoke.position.set(2.0, 9.6, -1.1);
    grp.add(smoke);
    this.smokeWisps.push({ mesh: smoke, baseY: 9.4, phase: x * 0.1 + z * 0.1 });

    // Heavy oak door + stone doorstep + timber porch lintel
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 0.25), this.matTimber);
    door.position.set(0, 1.5, 3.22);
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 1.0), this.matStone);
    step.position.set(0, 0.22, 3.6);

    // Warm sunlit paned windows with dark timber frames on front & back
    for (const wz of [3.22, -3.22]) {
      for (const wx of [-2.2, 2.2]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.45, 0.18), this.matTimber);
        frame.position.set(wx, 2.9, wz);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.12, 0.24), this.matWarmGlow);
        glass.position.set(wx, 2.9, wz);
        grp.add(frame, glass);
      }
    }

    grp.add(foundation, base, eaves, roof, chim, door, step);
    grp.position.set(x, y - 0.2, z);
    grp.rotation.y = rotY;
    this.group.add(grp);
    this.colliders.push({ x, z, r: 4.8 });
  }

  _addMarketStall(x, z, rotY, awningMat, labelName) {
    const y = getTerrainHeight(x, z);
    const grp = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.0, 3.8), this.matStone);
    plinth.position.y = -1.45;
    grp.add(plinth);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.15, 2.6), this.matTimber);
    counter.position.y = 0.58;
    counter.castShadow = true;
    const postGeo = new THREE.CylinderGeometry(0.12, 0.13, 3.5, 10);
    for (const [px, pz] of [[-2.7, -1.1], [2.7, -1.1], [-2.7, 1.1], [2.7, 1.1]]) {
      const p = new THREE.Mesh(postGeo, this.matTimber);
      p.position.set(px, 1.75, pz);
      grp.add(p);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.24, 3.6), awningMat);
    awning.position.set(0, 3.55, 0);
    awning.rotation.x = 0.18;
    awning.castShadow = true;

    // Wooden supply barrel beside stall
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.42, 1.05, 12), this.matTimber);
    barrel.position.set(3.4, 0.52, 0.6);
    grp.add(barrel);

    // Merchant NPC
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.45, 12), this.matAwningB);
    body.position.set(0, 1.0, -0.7);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), new THREE.MeshStandardMaterial({ color: 0xe8bc9c, roughness: 0.7 }));
    head.position.set(0, 1.95, -0.7);

    // Floating golden dragon-market beacon ring overhead
    const beacon = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.09, 10, 24), this.matGold);
    beacon.position.set(0, 5.1, 0);
    const light = new THREE.PointLight(0xffb854, 7, 20, 1.5);
    light.position.set(0, 3.1, 0.9);
    this.flickerLights.push({ light, base: 7, phase: x });

    grp.add(counter, awning, body, head, beacon, light);
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    this.group.add(grp);

    this.colliders.push({ x, z, r: 2.6 });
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

  _addCastleWallSegment(ax, az, bx, bz, height = 11) {
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const len = Math.hypot(bx - ax, bz - az);
    const ang = Math.atan2(bx - ax, bz - az);
    const my = getTerrainHeight(mx, mz);
    const grp = new THREE.Group();

    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.8, height, len), this.matStone);
    wall.position.y = height / 2 - 1.5;
    wall.castShadow = true; wall.receiveShadow = true;
    grp.add(wall);

    // Stone crenellations (merlons) along top of castle wall
    const merlonCount = Math.max(2, Math.floor(len / 4.2));
    for (let i = 0; i < merlonCount; i++) {
      const tz = -len / 2 + 2.0 + (i / merlonCount) * (len - 2.0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.5, 1.9), this.matStone);
      m.position.set(0, height - 0.8, tz);
      m.castShadow = true;
      grp.add(m);
    }

    grp.position.set(mx, my, mz);
    grp.rotation.y = ang;
    this.group.add(grp);
  }

  _addTower(x, z, r = 4.4, h = 20) {
    const y = getTerrainHeight(x, z);
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 1.08, h + 3, 20), this.matStone);
    body.position.y = h / 2 - 2.0;
    body.castShadow = true; body.receiveShadow = true;

    // Stone parapet ring near top
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.08, r * 1.04, 1.6, 20), this.matStone);
    ring.position.y = h - 0.8;

    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 1.24, 7.2, 20), this.matRoofSlate);
    cap.position.y = h + 3.2;
    cap.castShadow = true;

    // Golden finial spire
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 3.0, 8), this.matGold);
    spire.position.y = h + 7.6;

    grp.add(body, ring, cap, spire);
    grp.position.set(x, y, z);
    this.group.add(grp);
    this.colliders.push({ x, z, r: r + 0.5 });
  }

  _addBanner(x, z, texPath) {
    const y = getTerrainHeight(x, z);
    const grp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 11.5, 8), this.matTimber);
    pole.position.y = 5.4;
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 8), this.matGold);
    cross.rotation.z = Math.PI / 2;
    cross.position.set(0, 10.6, 0);
    const tex = this.texLoader.load(texPath);
    tex.colorSpace = THREE.SRGBColorSpace;
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 4.8, 2, 4),
      new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.7 })
    );
    cloth.position.set(0, 8.1, 0.15);
    grp.add(pole, cross, cloth);
    grp.position.set(x, y - 0.3, z);
    this.group.add(grp);
    this.banners.push({ cloth, phase: x * 0.2 + z * 0.1 });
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
    // 1. EMBERHEARTH VILLAGE
    const vx = 185, vz = 195, vy = getTerrainHeight(vx, vz);
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(37, 39, 0.45, 36), this.matCobble);
    plaza.position.set(vx, vy + 0.06, vz);
    plaza.receiveShadow = true;
    this.group.add(plaza);

    // Central stone well with wooden roofed winch
    const well = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 1.35, 18), this.matStone);
    well.position.set(vx, vy + 0.7, vz);
    const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.8, 4), this.matRoofRed);
    wellRoof.rotation.y = Math.PI / 4;
    wellRoof.position.set(vx, vy + 4.1, vz);
    for (const wx of [-1.7, 1.7]) {
      const wp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.6, 8), this.matTimber);
      wp.position.set(vx + wx, vy + 2.3, vz);
      this.group.add(wp);
    }
    this.group.add(well, wellRoof);
    this.colliders.push({ x: vx, z: vz, r: 2.6 });

    const cottageOffsets = [
      [-26, -22, 0.5], [0, -32, 0.0], [26, -20, -0.5],
      [30, 10, -1.3], [22, 28, -2.4], [-24, 24, 2.4], [-32, 2, 1.4],
    ];
    cottageOffsets.forEach(([ox, oz, rot], i) => {
      this._addCottage(vx + ox, vz + oz, rot, i % 2 === 0 ? this.matRoofRed : this.matRoofSlate);
    });

    this._addMarketStall(vx + 12, vz - 12, -0.6, this.matAwningA, 'Emberhearth Dragon Market');
    this._addMarketStall(vx - 13, vz - 10,  0.5, this.matAwningB, 'Emberhearth Saddle & Armor Forge');
    this._addBanner(vx - 18, vz + 14, './assets/fantasy/banner_european.png');
    this._addBanner(vx + 18, vz + 14, './assets/fantasy/banner_european.png');

    this._addVillager(vx + 6, vz + 6, 0x3b6e4c);
    this._addVillager(vx - 8, vz + 9, 0x7c3428);
    this._addVillager(vx + 14, vz + 4, 0x3a527a);
    this._addVillager(vx - 6, vz - 14, 0x8c6828);

    // 2. HIGHLAND CITADEL CASTLE
    const cx = 0, cz = -310, cy = getTerrainHeight(cx, cz);
    const castleCourt = new THREE.Mesh(new THREE.CylinderGeometry(58, 62, 0.6, 36), this.matCobble);
    castleCourt.position.set(cx, cy + 0.08, cz);
    castleCourt.receiveShadow = true;
    this.group.add(castleCourt);

    const cw = 48;
    this._addTower(cx - cw, cz - cw, 5.4, 25);
    this._addTower(cx + cw, cz - cw, 5.4, 25);
    this._addTower(cx - cw, cz + cw, 5.4, 23);
    this._addTower(cx + cw, cz + cw, 5.4, 23);
    this._addCastleWallSegment(cx - cw, cz - cw, cx + cw, cz - cw, 11.5);
    this._addCastleWallSegment(cx - cw, cz - cw, cx - cw, cz + cw, 11.5);
    this._addCastleWallSegment(cx + cw, cz - cw, cx + cw, cz + cw, 11.5);
    this._addCastleWallSegment(cx - cw, cz + cw, cx - 12, cz + cw, 11.5);
    this._addCastleWallSegment(cx + 12, cz + cw, cx + cw, cz + cw, 11.5);
    this._addTower(cx - 12, cz + cw, 4.0, 18);
    this._addTower(cx + 12, cz + cw, 4.0, 18);
    this._addBanner(cx - 17, cz + cw + 5, './assets/fantasy/banner_european.png');
    this._addBanner(cx + 17, cz + cw + 5, './assets/fantasy/banner_european.png');

    this._placeLandmarkGlb('./assets/models/kit_european_castle.glb', cx, cz - 14, 4.2, 0);
    this._addMarketStall(cx + 22, cz + 14, -1.1, this.matAwningA, 'Royal Citadel Dragon Stable');
    this._addVillager(cx - 14, cz + 16, 0x9c2424);
    this._addVillager(cx + 10, cz + 22, 0x26487a);

    // 3. JADE CLIFF SANCTUARY
    const jx = 440, jz = -140, jy = getTerrainHeight(jx, jz);
    const jPlaza = new THREE.Mesh(new THREE.CylinderGeometry(34, 36, 0.4, 28), this.matCobble);
    jPlaza.position.set(jx, jy + 0.05, jz);
    this.group.add(jPlaza);
    this._placeLandmarkGlb('./assets/models/kit_chinese_pagoda.glb', jx, jz - 16, 4.0, -0.4);
    this._addCottage(jx - 24, jz + 10, 1.1, this.matRoofJade);
    this._addCottage(jx + 22, jz + 12, -1.2, this.matRoofJade);
    this._addMarketStall(jx + 10, jz + 18, -2.5, this.matAwningB, 'Jade Sanctuary Dragon Trader');
    this._addBanner(jx - 14, jz + 18, './assets/fantasy/banner_chinese.png');

    // 4. FROSTHOLD OUTPOST
    const fx = -420, fz = -280, fy = getTerrainHeight(fx, fz);
    const fPlaza = new THREE.Mesh(new THREE.CylinderGeometry(32, 34, 0.4, 28), this.matCobble);
    fPlaza.position.set(fx, fy + 0.05, fz);
    this.group.add(fPlaza);
    this._placeLandmarkGlb('./assets/models/kit_norse_stave.glb', fx, fz - 14, 3.8, 0.5);
    this._addCottage(fx - 22, fz + 12, 0.9, this.matRoofSlate);
    this._addCottage(fx + 22, fz + 10, -0.8, this.matRoofSlate);
    this._addMarketStall(fx - 8, fz + 16, 2.7, this.matAwningA, 'Frosthold Drake Outfitter');
    this._addBanner(fx + 14, fz + 18, './assets/fantasy/banner_nordic.png');

    // 5. SOLAR QUETZAL PYRAMID MESA
    const sx = -380, sz = 310;
    this._placeLandmarkGlb('./assets/models/kit_aztec_pyramid.glb', sx, sz, 4.4, 0.4);
    this._addBanner(sx + 26, sz + 22, './assets/fantasy/banner_aztec.png');
  }

  _buildLakesideDockAndBoats() {
    // Wooden pier jutting into the eastern shore of the sparkling lake
    const dx = 126, dz = 130;
    const dock = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(28, 0.55, 6.4), this.matTimber);
    deck.position.set(-10, WATER_LEVEL + 1.05, 0);
    deck.castShadow = true; deck.receiveShadow = true;
    dock.add(deck);
    for (let i = 0; i < 6; i++) {
      const px = 2 - i * 4.8;
      for (const pz of [-2.7, 2.7]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 6.0, 8), this.matTimber);
        post.position.set(px, WATER_LEVEL - 0.8, pz);
        dock.add(post);
      }
    }
    // Glowing harbor lantern at pier end
    const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.4, 8), this.matTimber);
    lPost.position.set(-22.5, WATER_LEVEL + 2.8, 2.5);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), this.matWarmGlow);
    lantern.position.set(-22.5, WATER_LEVEL + 4.5, 2.5);
    dock.add(lPost, lantern);
    dock.position.set(dx, 0, dz);
    dock.rotation.y = 0.45;
    this.group.add(dock);

    // 2 Medieval Wooden Sailboats bobbing gently on the lake
    const boatSpots = [
      { x: 64, z: 95, rotY: 0.7 },
      { x: -30, z: 62, rotY: -1.1 },
    ];
    for (const bs of boatSpots) {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.3, 8.2), this.matTimber);
      hull.position.y = 0.35;
      hull.castShadow = true;
      const bow = new THREE.Mesh(new THREE.ConeGeometry(2.25, 3.2, 4), this.matTimber);
      bow.rotation.x = Math.PI / 2;
      bow.rotation.z = Math.PI / 4;
      bow.position.set(0, 0.45, 5.5);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 9.2, 8), this.matTimber);
      mast.position.set(0, 4.9, 0.4);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 6.2), this.matSail);
      sail.position.set(0, 5.4, 0.75);
      sail.castShadow = true;
      boat.add(hull, bow, mast, sail);
      boat.position.set(bs.x, WATER_LEVEL + 0.1, bs.z);
      boat.rotation.y = bs.rotY;
      this.group.add(boat);
      this.boats.push({ grp: boat, baseY: WATER_LEVEL + 0.12, phase: bs.x * 0.1 });
    }
  }

  _buildWindmill() {
    // Tall rotating medieval stone & timber windmill on the sunlit hill overlooking Emberhearth
    const wx = 250, wz = 148;
    const wy = getTerrainHeight(wx, wz);
    const grp = new THREE.Group();

    const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 5.4, 18, 16), this.matStone);
    tower.position.y = 7.5;
    tower.castShadow = true; tower.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(4.4, 4.6, 16), this.matRoofRed);
    cap.position.y = 18.6;
    cap.castShadow = true;

    const hub = new THREE.Group();
    hub.position.set(0, 15.2, 3.9);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.6, 10), this.matTimber);
    axle.rotation.x = Math.PI / 2;
    hub.add(axle);

    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 10.5, 0.25), this.matTimber);
      spar.position.y = 5.25;
      const canvas = new THREE.Mesh(new THREE.BoxGeometry(2.1, 8.0, 0.08), this.matSail);
      canvas.position.set(1.15, 5.8, 0.08);
      canvas.castShadow = true;
      arm.add(spar, canvas);
      hub.add(arm);
    }

    grp.add(tower, cap, hub);
    grp.position.set(wx, wy - 0.8, wz);
    grp.rotation.y = -0.6;
    this.group.add(grp);
    this.windmillBlades = hub;
    this.colliders.push({ x: wx, z: wz, r: 5.8 });
  }

  _buildStoneBridge() {
    // Arched stone bridge spanning the winding river south of the lake
    const bz = 290;
    const bx = -40 + Math.sin(bz * 0.012) * 75;
    const grp = new THREE.Group();

    const deck = new THREE.Mesh(new THREE.BoxGeometry(74, 1.8, 10.5), this.matCobble);
    deck.position.y = WATER_LEVEL + 5.8;
    deck.castShadow = true; deck.receiveShadow = true;
    grp.add(deck);

    // Stone parapets on both sides
    for (const pz of [-4.9, 4.9]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(74, 1.5, 0.8), this.matStone);
      rail.position.set(0, WATER_LEVEL + 7.2, pz);
      rail.castShadow = true;
      grp.add(rail);
    }
    // 4 grounded stone piers reaching deep into the riverbed
    for (const px of [-26, -9, 9, 26]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 11.5, 11.4), this.matStone);
      pier.position.set(px, WATER_LEVEL + 0.2, 0);
      pier.castShadow = true;
      grp.add(pier);
    }
    // Bridge lanterns
    for (const px of [-18, 18]) {
      for (const pz of [-4.9, 4.9]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.4, 8), this.matStone);
        post.position.set(px, WATER_LEVEL + 8.8, pz);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 8), this.matWarmGlow);
        orb.position.set(px, WATER_LEVEL + 10.1, pz);
        grp.add(post, orb);
      }
    }

    grp.position.set(bx, 0, bz);
    this.group.add(grp);
  }

  _buildForestsAndBoulders() {
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    let placed = 0;
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let tries = 0; tries < 1050 && placed < 320; tries++) {
      const x = (rand() - 0.5) * 1480;
      const z = (rand() - 0.5) * 1480;
      const y = getTerrainHeight(x, z);
      if (y < WATER_LEVEL + 3.8 || y > 86) continue;
      // Strict slope guard so ZERO trees ever float on steep cliffs
      const sxSlope = Math.abs(getTerrainHeight(x + 3.5, z) - getTerrainHeight(x - 3.5, z)) / 7.0;
      const szSlope = Math.abs(getTerrainHeight(x, z + 3.5) - getTerrainHeight(x, z - 3.5)) / 7.0;
      if (Math.max(sxSlope, szSlope) > 0.38) continue;

      let tooClose = false;
      for (const lm of LANDMARKS) {
        if (Math.hypot(x - lm.x, z - lm.z) < 64) { tooClose = true; break; }
      }
      if (tooClose) continue;

      let mat = this.treeMats.alpine;
      if (x > 220 && z < 80) mat = this.treeMats.cherry;
      else if (x < -180 && z < -60) mat = this.treeMats.snow;
      else if (x < -160 && z > 120) mat = this.treeMats.jungle;

      const h = 11 + rand() * 12;
      const w = h * 0.86;
      const grp = new THREE.Group();
      const m1 = new THREE.Mesh(planeGeo, mat);
      m1.scale.set(w, h, 1);
      m1.position.y = h * 0.48;
      const m2 = new THREE.Mesh(planeGeo, mat);
      m2.scale.set(w, h, 1);
      m2.rotation.y = Math.PI / 2;
      m2.position.y = h * 0.48;
      grp.add(m1, m2);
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
        if (Math.hypot(x - lm.x, z - lm.z) < 62) { tooClose = true; break; }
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
    if (this.sunFlare) {
      this.sunFlare.position.copy(playerPos).addScaledVector(SUN_DIR, 920);
    }
    // Keep crisp sun shadow frustum centered around the player across the entire 2.2 km world!
    if (this.sunLight) {
      this.sunLight.target.position.copy(playerPos);
      this.sunLight.position.copy(playerPos).add(SUN_DIR_RAW);
      this.sunLight.target.updateMatrixWorld();
    }

    for (const wm of this.waterMeshes) {
      if (wm.material && wm.material.uniforms && wm.material.uniforms.uTime) {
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
    if (this.windmillBlades) {
      this.windmillBlades.rotation.z -= dt * 0.65;
    }
    for (const b of this.boats) {
      b.grp.position.y = b.baseY + Math.sin(time * 1.4 + b.phase) * 0.22;
      b.grp.rotation.z = Math.sin(time * 1.1 + b.phase) * 0.055;
      b.grp.rotation.x = Math.cos(time * 0.9 + b.phase) * 0.035;
    }
    for (const bn of this.banners) {
      bn.cloth.rotation.x = 0.08 + Math.sin(time * 3.2 + bn.phase) * 0.14;
    }
    for (const sw of this.smokeWisps) {
      const cyc = (time * 0.45 + sw.phase) % 1.0;
      sw.mesh.position.y = sw.baseY + cyc * 4.2;
      sw.mesh.position.x = 2.0 + Math.sin(time * 1.5 + sw.phase) * 0.55 + cyc * 1.1;
      const sc = 0.6 + cyc * 1.4;
      sw.mesh.scale.setScalar(sc);
      sw.mesh.material.opacity = (1.0 - cyc) * 0.36;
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
