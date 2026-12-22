/**
 * DRAGON FIGHTER v4 — Realism & Moonskai Game Machine v1.16 Showcase
 * Built with the Moonskai Game Machine (lean runtime, zero editor UI, zero sci-fi HUD).
 *
 * v4 Upgrades:
 * - Organic displaced 3D canyon cliffs, rolling valley/fjord floor, and sculpted stone arch viaducts (zero blocky walls).
 * - Expanded dragon flight envelope (wide left/right ±42, deep gorge dive to -13.5, high climb to +34 OVER every bridge!).
 * - Instant mid-flight Realm Switcher (top bar + Pause menu + keys 1–4) without backing out of the app.
 * - Bright sunlit European Highlands daylight, real glacial Frostspire cliffs, sculpted dragon heads & branching imperial antlers.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import { REALMS } from './skins/realmRegistry.js';
import { DragonAudio } from './audio/DragonAudio.js';
import { loadPbrMat } from './world/dragonFactory.js';
import { buildProceduralEnvMap, createVolumetricNebulaField, createWarpStreaks, ExplosionLightPool } from './graphics/ultraEffects.js';
import { VolumetricExplosionManager } from './graphics/explosionFx.js';
import { FireballVfxManager } from './graphics/fireballFx.js';
import { createFlowingRiver } from './graphics/waterShader.js';
import { createRealmFoliageKit } from './graphics/realmFoliage.js';
import { createKeyStarFlare } from './graphics/lensFlare.js';
import { createPhotoGradePass } from './graphics/photoGradePass.js';

/* ===== Error Display ===== */
window.addEventListener('error', (e) => {
  const box = document.getElementById('err');
  if (!box) return;
  box.style.display = 'block';
  box.textContent = (e.error && e.error.stack) ? e.error.stack : (e.message || 'Runtime error');
});

/* ===== DOM ===== */
const canvas = document.getElementById('game');
const startOverlay = document.getElementById('startOverlay');
const pauseOverlay = document.getElementById('pauseOverlay');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const titleHeading = document.getElementById('titleHeading');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const comboEl = document.getElementById('combo');
const hpFillEl = document.getElementById('hpFill');
const fireFillEl = document.getElementById('fireFill');
const gemEls = [document.getElementById('gem0'), document.getElementById('gem1'), document.getElementById('gem2')];
const bossBarWrap = document.getElementById('bossBarWrap');
const bossNameEl = document.getElementById('bossName');
const bossHpFill = document.getElementById('bossHpFill');
const warningBanner = document.getElementById('warningBanner');
const damageFlash = document.getElementById('damageFlash');
const killToast = document.getElementById('killToast');
const finalScoreEl = document.getElementById('finalScore');
const finalBestEl = document.getElementById('finalBest');

const btnStart = document.getElementById('btnStart');
const btnResume = document.getElementById('btnResume');
const btnRestart = document.getElementById('btnRestart');
const btnRetry = document.getElementById('btnRetry');
const btnRealm = document.getElementById('btnRealm');
const realmBar = document.getElementById('realmBar');
const btnCam = document.getElementById('btnCam');
const btnGfx = document.getElementById('btnGfx');
const btnPause = document.getElementById('btnPause');
const btnFull = document.getElementById('btnFull');
const btnLaser = document.getElementById('btnLaser');
const btnMissile = document.getElementById('btnMissile');
const btnRoll = document.getElementById('btnRoll');
const joypad = document.getElementById('joypad');
const stick = document.getElementById('stick');

const audio = new DragonAudio();
const gltfLoader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

/* ===== Renderer & Photorealistic Post-Processing ===== */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.15, 1650);
scene.add(camera);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.38,
  0.42,
  0.64
);
composer.addPass(bloomPass);
const photoGradePass = createPhotoGradePass(window.innerWidth, window.innerHeight);
composer.addPass(photoGradePass);

const explosionLights = new ExplosionLightPool(scene, 4);
const explosionFx = new VolumetricExplosionManager(scene, explosionLights);
const fireballFx = new FireballVfxManager(scene);

let ultraGfx = true;
let envRT = null;
let nebulaField = null;
let warpStreaks = null;
let keyStarFlare = null;

/* ===== Dramatic Natural Daylight & Cinematic Lighting ===== */
const hemiLight = new THREE.HemisphereLight(0xeaf4ff, 0x5c704a, 1.65);
const sunLight = new THREE.DirectionalLight(0xfff5dc, 3.1);
sunLight.position.set(55, 95, 48);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 15;
sunLight.shadow.camera.far = 260;
sunLight.shadow.camera.left = -75;
sunLight.shadow.camera.right = 75;
sunLight.shadow.camera.top = 75;
sunLight.shadow.camera.bottom = -75;
sunLight.shadow.bias = -0.0008;
const headLight = new THREE.PointLight(0xffe8c8, 3.0, 240);
const rimLight = new THREE.DirectionalLight(0xc2e6ff, 1.85);
rimLight.position.set(-48, 46, -65);
scene.add(hemiLight, sunLight, headLight, rimLight);

/* ===== Organic Displaced 3D Terrain & Sculpted Stone Viaduct Builders ===== */
// Seamless periodic-Z rolling gorge/valley/fjord floor (zero flat plane look)
function buildOrganicFloorGeometry(width = 230, length = 200, segX = 36, segZ = 28) {
  const geo = new THREE.PlaneGeometry(width, length, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const twoPiOverL = (Math.PI * 2) / length;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ax = Math.abs(x);
    // Carved central river/valley channel + gently rising organic foothills toward the cliffs
    const bankRise = Math.pow(Math.max(0, (ax - 18) / 85), 1.85) * 18.0;
    const zAng = z * twoPiOverL;
    const ridge1 = Math.sin(x * 0.065 + zAng * 2.0) * Math.cos(zAng * 1.0 - x * 0.04) * 2.4;
    const ridge2 = Math.sin(x * 0.16 - zAng * 3.0) * 0.95;
    const ridge3 = Math.cos(x * 0.31 + zAng * 5.0) * 0.38;
    const channelDip = -Math.exp(-(x * x) / 360) * 2.6;
    const yVal = bankRise + channelDip + ridge1 + ridge2 + ridge3;
    pos.setY(i, yVal);
  }
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = Math.abs(pos.getX(i));
    const yVal = pos.getY(i);
    // Damp shadowed riverbank near channel center, sunlit bright slopes rising toward cliffs
    const bankAO = THREE.MathUtils.clamp(0.58 + (x / 72) * 0.42 + (yVal / 26) * 0.14, 0.50, 1.08);
    colors[i * 3 + 0] = bankAO;
    colors[i * 3 + 1] = bankAO * 1.01;
    colors[i * 3 + 2] = bankAO * 0.99;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// Seamless periodic-Z sculpted 3D canyon cliff face with strata ledges & craggy ridges
function buildOrganicCliffGeometry(segLen = 68, height = 96, depth = 38, segY = 22, segZ = 24, sideSign = 1) {
  // Build a sculpted thick cliff face facing inward toward the canyon (-sideSign X)
  const geo = new THREE.PlaneGeometry(segLen, height, segZ, segY);
  // PlaneGeometry lies in XY (x = along Z length, y = height). Rotate so face points inward.
  if (sideSign > 0) {
    geo.rotateY(-Math.PI / 2); // Right cliff: normal points -X
  } else {
    geo.rotateY(Math.PI / 2);  // Left cliff: normal points +X
  }
  const pos = geo.attributes.position;
  const twoPiOverL = (Math.PI * 2) / segLen;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i); // -height/2 .. +height/2
    const z = pos.getZ(i); // -segLen/2 .. +segLen/2
    const zAng = z * twoPiOverL;
    const yNorm = (y + height * 0.5) / height; // 0 bottom .. 1 top

    // Natural terraced canyon slope: wider footing at bottom, craggy overhangs, tapering mountain crest at top
    const footing = Math.pow(1 - yNorm, 2.1) * 11.5;
    const crestRecede = Math.pow(Math.max(0, yNorm - 0.72) / 0.28, 1.6) * 14.0;
    // Multi-octave rock strata + vertical buttress ribs (strictly periodic in Z!)
    const buttress = Math.sin(zAng * 2.0 + sideSign * 1.1) * 4.2 + Math.cos(zAng * 3.0 - y * 0.06) * 2.8;
    const strata = Math.sin(y * 0.24 + Math.sin(zAng * 2.0) * 1.2) * 1.9;
    const crag = Math.sin(zAng * 5.0 + y * 0.19) * 1.15 + Math.cos(zAng * 7.0 - y * 0.31) * 0.65;

    // Push inward toward canyon center (-sideSign) for protrusion, or outward (+sideSign) for recess
    const inwardOffset = footing - crestRecede + buttress + strata + crag;
    pos.setX(i, pos.getX(i) - sideSign * inwardOffset);

    // Organic jagged mountain ridgeline along top edge
    if (yNorm > 0.88) {
      const peakLift = (Math.sin(zAng * 2.0 + sideSign) * 6.5 + Math.cos(zAng * 4.0) * 3.2) * ((yNorm - 0.88) / 0.12);
      pos.setY(i, y + peakLift);
    }
  }
  const cColors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const yNorm = THREE.MathUtils.clamp((y + height * 0.5) / height, 0, 1);
    // Rich gorge-bottom AO, sedimentary rock strata banding, and bright sunlit mountain peaks
    const strataShade = 0.92 + 0.10 * Math.sin(y * 0.34 + Math.sin(z * 0.08) * 1.4);
    const vertAO = (0.56 + yNorm * 0.54) * strataShade;
    cColors[i * 3 + 0] = Math.min(1.12, vertAO);
    cColors[i * 3 + 1] = Math.min(1.12, vertAO);
    cColors[i * 3 + 2] = Math.min(1.12, vertAO * 1.02);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cColors, 3));
  geo.computeVertexNormals();
  return geo;
}

// Real sculpted 3D Stone Arch Viaduct Bridge (curved semicircular arches + battlements + piers)
// Positioned at y = 20 so dragons can fly UNDER the huge arches (y < 16) OR soar OVER the bridge deck (y > 24)!
function buildSculptedViaduct(archMat) {
  const group = new THREE.Group();
  const halfSpan = 66;
  const deckTop = 2.6;
  const archBase = -9.5;

  // Build bridge elevation profile with 3 graceful semicircular arches cut through
  const shape = new THREE.Shape();
  shape.moveTo(-halfSpan, archBase);
  shape.lineTo(halfSpan, archBase);
  shape.lineTo(halfSpan, deckTop);
  shape.lineTo(-halfSpan, deckTop);
  shape.closePath();

  const archSpecs = [
    { cx: -34, r: 12.5 },
    { cx: 0,   r: 15.5 },
    { cx: 34,  r: 12.5 }
  ];
  for (const a of archSpecs) {
    const hole = new THREE.Path();
    hole.moveTo(a.cx - a.r, archBase - 0.5);
    hole.lineTo(a.cx + a.r, archBase - 0.5);
    hole.lineTo(a.cx + a.r, -3.5);
    hole.absarc(a.cx, -3.5, a.r, 0, Math.PI, false);
    hole.closePath();
    shape.holes.push(hole);
  }

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 7.2,
    bevelEnabled: true,
    bevelThickness: 0.45,
    bevelSize: 0.35,
    bevelSegments: 2,
    curveSegments: 18
  });
  extrudeGeo.translate(0, 0, -3.6);
  // Normalize UVs so stonework tiles cleanly
  const uv = extrudeGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * 0.06, uv.getY(i) * 0.08);
  }
  const body = new THREE.Mesh(extrudeGeo, archMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Raised stone parapet curbs & crenellated battlements along both edges of the viaduct deck
  const parapetGeo = new THREE.BoxGeometry(halfSpan * 2, 1.15, 0.9);
  for (const pz of [-3.4, 3.4]) {
    const parapet = new THREE.Mesh(parapetGeo, archMat);
    parapet.position.set(0, deckTop + 0.55, pz);
    group.add(parapet);
  }
  const merlonGeo = new THREE.BoxGeometry(2.4, 1.0, 1.0);
  for (let mx = -48; mx <= 48; mx += 6.0) {
    for (const pz of [-3.4, 3.4]) {
      const m = new THREE.Mesh(merlonGeo, archMat);
      m.position.set(mx, deckTop + 1.45, pz);
      group.add(m);
    }
  }

  // Tapered vertical stone piers anchoring the bridge down into the gorge
  const pierGeo = new THREE.CylinderGeometry(2.6, 4.2, 34, 8);
  for (const px of [-49, -18.5, 18.5, 49]) {
    const pier = new THREE.Mesh(pierGeo, archMat);
    pier.position.set(px, archBase - 16, 0);
    group.add(pier);
  }

  return group;
}

/* ===== GLB Asset Cache ===== */
const glbCache = new Map();
function loadGlb(url) {
  if (glbCache.has(url)) return glbCache.get(url);
  const p = new Promise((resolve, reject) => {
    gltfLoader.load(url, (gltf) => {
      gltf.scene.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          if (obj.material.map) {
            obj.material.map.anisotropy = 8;
            obj.material.map.colorSpace = THREE.SRGBColorSpace;
          }
          obj.material.envMapIntensity = 1.45;
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      resolve(gltf.scene);
    }, undefined, reject);
  });
  glbCache.set(url, p);
  return p;
}

function bindDragonNodes(root) {
  return {
    root,
    head: root.getObjectByName('Head'),
    jaw: root.getObjectByName('LowerJaw'),
    wingL: root.getObjectByName('WingL'),
    wingR: root.getObjectByName('WingR'),
    tails: [
      root.getObjectByName('Tail_0'),
      root.getObjectByName('Tail_1'),
      root.getObjectByName('Tail_2'),
      root.getObjectByName('Tail_3'),
    ].filter(Boolean)
  };
}

function animateDragonRig(rig, time, flapFreq = 5.2, flapAmp = 0.44, jawOpen = 0, bankZ = 0) {
  if (!rig) return;
  const flap = Math.sin(time * flapFreq) * flapAmp;
  if (rig.wingL) rig.wingL.rotation.z = flap - bankZ * 0.25;
  if (rig.wingR) rig.wingR.rotation.z = -flap - bankZ * 0.25;
  if (rig.jaw) rig.jaw.rotation.x = 0.08 + jawOpen * 0.48 + Math.sin(time * 2.5) * 0.04;
  if (rig.head) {
    rig.head.rotation.x = Math.sin(time * 2.2) * 0.05 - jawOpen * 0.12;
    rig.head.rotation.z = -bankZ * 0.35;
  }
  for (let i = 0; i < rig.tails.length; i++) {
    rig.tails[i].rotation.y = Math.sin(time * 4.0 - i * 0.7) * 0.22;
    rig.tails[i].rotation.x = Math.cos(time * 3.0 - i * 0.6) * 0.1;
  }
}

/* ===== World & Dragon State ===== */
let currentRealm = REALMS.european;
let firstPerson = true;
let worldGenId = 0;

let skySphere = null;
let floorTiles = [];
let riverMesh = null;
let foliageKit = null;
let canyonSegments = [];
let emberPoints = null;
let heroDragonRig = null;
let heroMawFlash = null;
let heroFireRecoil = 0;
let enemyDragonTemplates = [];

// Prebuild shared organic terrain geometries once (fast seamless realm hot-swap!)
const organicFloorGeo = buildOrganicFloorGeometry(230, 200, 36, 28);
const organicCliffRightGeo = buildOrganicCliffGeometry(68, 96, 38, 22, 24, 1);
const organicCliffLeftGeo = buildOrganicCliffGeometry(68, 96, 38, 22, 24, -1);

function syncCameraMode() {
  if (btnCam) {
    btnCam.textContent = firstPerson ? '1ST' : '3RD';
    btnCam.classList.toggle('on', firstPerson);
  }
}

function syncRealmButtons(realmId) {
  document.querySelectorAll('#skinRow .chip').forEach((b) => b.classList.toggle('active', b.dataset.skin === realmId));
  document.querySelectorAll('#realmBar .r-chip').forEach((b) => b.classList.toggle('active', b.dataset.realm === realmId));
  document.querySelectorAll('#pauseRealmRow .chip').forEach((b) => b.classList.toggle('active', b.dataset.realm === realmId));
}

/* ===== Fantasy Props, Banners & Floating Relic Pickups ===== */
const fantasyTexCache = new Map();
function loadFantasyTex(url) {
  if (fantasyTexCache.has(url)) return fantasyTexCache.get(url);
  const t = texLoader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  fantasyTexCache.set(url, t);
  return t;
}

const RELIC_TYPES = [
  { id: 'vitality',   name: 'SACRED CHALICE (+28 VITALITY)',     tex: './assets/fantasy/relic_vitality.png',   color: 0xffd166 },
  { id: 'dragonfire', name: 'ARCANE CRYSTAL (DRAGONFIRE SURGE)', tex: './assets/fantasy/relic_dragonfire.png', color: 0x4de8ff },
  { id: 'inferno',    name: 'ENCHANTED SIGNET (+1 INFERNO)',     tex: './assets/fantasy/relic_inferno.png',    color: 0xff6b2b }
];

let swayingBanners = [];
let relicPickups = [];
let relicSpawnTimer = 5.5;
let fireSurgeTimer = 0;

function spawnRelic(posOverride = null) {
  const spec = RELIC_TYPES[(Math.random() * RELIC_TYPES.length) | 0];
  const group = new THREE.Group();
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: loadFantasyTex(spec.tex),
    transparent: true,
    depthWrite: false
  }));
  sprite.scale.set(5.4, 5.4, 1);
  group.add(sprite);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(3.2, 0.14, 8, 24),
    new THREE.MeshBasicMaterial({
      color: spec.color,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  group.add(ring);

  if (posOverride) {
    group.position.copy(posOverride);
  } else {
    group.position.set(
      (Math.random() - 0.5) * 62,
      -8 + Math.random() * 34,
      -210
    );
  }
  scene.add(group);
  relicPickups.push({ group, ring, spec, baseY: group.position.y, phase: Math.random() * Math.PI * 2 });
}

async function buildWorld(realm, isMidFlightSwap = false) {
  const genId = ++worldGenId;
  currentRealm = realm;
  syncRealmButtons(realm.id);
  if (titleHeading) titleHeading.textContent = realm.title;
  document.documentElement.style.setProperty('--accent', realm.accentCss);

  scene.fog = new THREE.Fog(realm.fogColor, realm.fogNear, realm.fogFar);
  hemiLight.color.setHex(realm.hemiTop);
  hemiLight.groundColor.setHex(realm.hemiBottom);
  hemiLight.intensity = realm.hemiIntensity ?? 1.5;
  sunLight.color.setHex(realm.sunColor);
  sunLight.intensity = realm.sunIntensity ?? 2.8;
  renderer.toneMappingExposure = realm.exposure ?? 1.16;
  bloomPass.strength = ultraGfx ? realm.bloomStrength : (realm.bloomStrength * 0.5);

  if (envRT) envRT.dispose();
  envRT = buildProceduralEnvMap(renderer, { ...realm, laserColor: realm.breathColor });
  scene.environment = ultraGfx ? envRT.texture : null;

  // Dedicated Cultural 2K Skybox
  if (skySphere) scene.remove(skySphere);
  const skyTex = texLoader.load(realm.skyTexture);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skySphere = new THREE.Mesh(
    new THREE.SphereGeometry(980, 32, 22),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  scene.add(skySphere);

  // Scrolling Organic 3D Valley / Fjord / Gorge Floor
  for (const t of floorTiles) scene.remove(t);
  floorTiles = [];
  const floorMat = loadPbrMat(texLoader, realm.floorTexture, {
    rx: 8, ry: 10,
    roughness: realm.floorRoughness ?? 0.65,
    metalness: realm.floorMetalness ?? 0.1,
    emissive: realm.floorEmissive,
    emissiveIntensity: realm.floorEmissiveIntensity
  });
  floorMat.vertexColors = true;
  for (let i = 0; i < 4; i++) {
    const tile = new THREE.Mesh(organicFloorGeo, floorMat);
    tile.position.set(0, -19.5, -i * 200 + 40);
    tile.receiveShadow = true;
    scene.add(tile);
    floorTiles.push(tile);
  }

  // Photorealistic Flowing & Skybox-Reflective Canyon River / Glacial Fjord
  if (riverMesh) {
    riverMesh.geometry.dispose();
    riverMesh.material.dispose();
    scene.remove(riverMesh);
  }
  riverMesh = createFlowingRiver(realm, skyTex, sunLight.position);
  scene.add(riverMesh);

  // Load real sculpted GLB Dragon + GLB Cultural Landmark Kit + Enemy Dragon GLBs
  const [heroSrc, landmarkSrc, ...enemySrcs] = await Promise.all([
    loadGlb(realm.dragonGlb),
    loadGlb(realm.landmarkGlb),
    ...realm.enemyGlbs.map((u) => loadGlb(u))
  ]);
  if (genId !== worldGenId) return; // superseded by newer realm click

  enemyDragonTemplates = enemySrcs;

  // Rebuild Hero Dragon from real sculpted GLB
  if (heroDragonRig) scene.remove(heroDragonRig.root);
  const heroClone = heroSrc.clone(true);
  heroDragonRig = bindDragonNodes(heroClone);
  heroMawFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 12, 10),
    new THREE.MeshBasicMaterial({
      color: realm.breathColor,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  if (heroDragonRig.head) {
    heroMawFlash.position.set(0, -0.05, -1.48);
    heroDragonRig.head.add(heroMawFlash);
  }
  scene.add(heroDragonRig.root);

  // Sculpted Organic 3D Canyon Cliffs + Real GLB Cultural Landmarks + Arched Stone Viaducts
  for (const seg of canyonSegments) scene.remove(seg);
  canyonSegments = [];
  swayingBanners = [];
  foliageKit = createRealmFoliageKit(realm);
  const gargoyleMat = new THREE.MeshBasicMaterial({
    map: loadFantasyTex(realm.gargoyleTexture || './assets/fantasy/gargoyle_stone.png'),
    transparent: true,
    alphaTest: 0.15,
    side: THREE.DoubleSide
  });
  const castleTowerMat = realm.id === 'european' ? new THREE.MeshBasicMaterial({
    map: loadFantasyTex('./assets/fantasy/castle_watchtower.png'),
    transparent: true,
    alphaTest: 0.15,
    side: THREE.DoubleSide
  }) : null;
  const gargoyleGeo = new THREE.PlaneGeometry(8.0, 8.0);
  const towerGeo = new THREE.PlaneGeometry(24, 34);
  const wallMat = loadPbrMat(texLoader, realm.wallTexture, {
    rx: 3, ry: 3,
    roughness: realm.wallRoughness ?? 0.78,
    metalness: realm.wallMetalness ?? 0.08,
    emissive: realm.wallEmissive,
    emissiveIntensity: realm.wallEmissiveIntensity
  });
  wallMat.vertexColors = true;
  const archMat = loadPbrMat(texLoader, realm.archTexture, {
    rx: 4, ry: 2,
    roughness: 0.62,
    metalness: 0.14,
    emissive: realm.wallEmissive,
    emissiveIntensity: realm.wallEmissiveIntensity * 0.65
  });

  for (let i = 0; i < 12; i++) {
    const segGroup = new THREE.Group();
    segGroup.position.set(0, 0, -i * 68);

    // Wide organic sculpted canyon cliffs (inner face around ±54 so dragon has wide ±42 flight freedom!)
    const cliffR = new THREE.Mesh(organicCliffRightGeo, wallMat);
    cliffR.position.set(66, 22, 0);
    cliffR.receiveShadow = true;
    segGroup.add(cliffR);

    const cliffL = new THREE.Mesh(organicCliffLeftGeo, wallMat);
    cliffL.position.set(-66, 22, 0);
    cliffL.receiveShadow = true;
    segGroup.add(cliffL);

    // Grounded Cinematic Cultural Landmarks:
    // - Aztec Step-Pyramids sit firmly on the valley floor right beside the river (never hanging off cliffs!)
    // - Castles, Pagodas & Stave Halls anchor with deep stone bastions extending into the valley floor.
    for (const sx of [-1, 1]) {
      if ((i + (sx > 0 ? 1 : 0)) % 2 === 0) {
        const lm = landmarkSrc.clone(true);
        if (realm.id === 'aztec') {
          lm.position.set(sx * 43, -18.8, -6);
          lm.rotation.y = sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
          lm.scale.setScalar(1.12);
        } else {
          lm.position.set(sx * 55, -2.5, -6);
          lm.rotation.y = sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
          lm.scale.setScalar(1.22);
        }
        segGroup.add(lm);
      }
    }

    // Iconic Sculpted 3D Stone Arch Viaduct Bridge — spaced cleanly (every 6th segment = 408m apart!)
    // Clean stonework with sculpted glowing fire-braziers on the piers (zero awkward floating bridge banners).
    if (i % 6 === 2) {
      const viaduct = buildSculptedViaduct(archMat);
      viaduct.position.set(0, 20, 0);
      segGroup.add(viaduct);

      const bowlGeo = new THREE.CylinderGeometry(1.15, 0.72, 1.35, 12);
      const brazierSpriteMat = new THREE.SpriteMaterial({
        map: fireballFx.flameTex,
        color: realm.breathColor,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      for (const gx of [-18.5, 18.5]) {
        for (const gz of [-3.4, 3.4]) {
          const bowl = new THREE.Mesh(bowlGeo, archMat);
          bowl.position.set(gx, 24.4, gz);
          segGroup.add(bowl);
          const brazierFlame = new THREE.Sprite(brazierSpriteMat);
          brazierFlame.position.set(gx, 26.4, gz);
          brazierFlame.scale.set(3.2, 4.2, 1);
          segGroup.add(brazierFlame);
          swayingBanners.push({ mesh: brazierFlame, phase: i * 1.3 + gx * 0.2, isFlame: true });
        }
      }
      for (const gx of [-34, 34]) {
        const garg = new THREE.Mesh(gargoyleGeo, gargoyleMat);
        garg.position.set(gx, 26.8, 3.9);
        segGroup.add(garg);
      }
    }

    // Distant Highland Watchtower Silhouettes perched high on European mountain ridges
    if (castleTowerMat && i % 4 === 0) {
      for (const sx of [-1, 1]) {
        const tower = new THREE.Mesh(towerGeo, castleTowerMat);
        tower.position.set(sx * 64, 54, -12);
        tower.rotation.y = sx > 0 ? -Math.PI * 0.22 : Math.PI * 0.22;
        segGroup.add(tower);
      }
    }

    foliageKit.populateSegment(segGroup, i);
    scene.add(segGroup);
    canyonSegments.push(segGroup);
  }

  // Atmospheric Clouds, Wind Streaks & Blazing Sun Lens Flare
  const fxSkin = { ...realm, laserColor: realm.breathColor };
  if (nebulaField) scene.remove(nebulaField.group);
  nebulaField = createVolumetricNebulaField(fxSkin, 24);
  scene.add(nebulaField.group);

  if (warpStreaks) scene.remove(warpStreaks.lines);
  warpStreaks = createWarpStreaks(fxSkin, 140);
  scene.add(warpStreaks.lines);

  if (keyStarFlare) scene.remove(keyStarFlare.group);
  keyStarFlare = createKeyStarFlare(fxSkin);
  scene.add(keyStarFlare.group);

  if (!emberPoints) {
    const count = 650;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 340;
      pos[i * 3 + 1] = (Math.random() - 0.25) * 180;
      pos[i * 3 + 2] = -Math.random() * 480 + 20;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    emberPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: realm.breathColor, size: 1.0, transparent: true, opacity: 0.72 })
    );
    scene.add(emberPoints);
  } else {
    emberPoints.material.color.setHex(realm.breathColor);
  }

  // If switching realms mid-flight, smoothly swap active enemy wave to the new realm's dragons!
  if (isMidFlightSwap && started && !gameOver) {
    for (const e of enemies) scene.remove(e.group);
    for (const s of enemyShots) { fireballFx.release(s.mesh); scene.remove(s.mesh); }
    enemies = [];
    enemyShots = [];
    activeBoss = null;
    spawnTimer = 0.35;
    showWarning(`ENTERING ${realm.subtitle}`);
    audio.play('roar', 0.48, 1.02);
    spawnRivalDragon(false);
    spawnRivalDragon(false);
  }

  syncCameraMode();
}

buildWorld(REALMS.european);

/* ===== Game State ===== */
const MAX_HP = 100;
const MAX_NOVAS = 3;

// Expanded Dragon Flight Envelope: wide left/right (±42), low gorge dive (-13.5), high climb (+34 OVER bridges!)
const FLIGHT_MIN_X = -42.0;
const FLIGHT_MAX_X =  42.0;
const FLIGHT_MIN_Y = -13.5;
const FLIGHT_MAX_Y =  34.0;
const FLIGHT_CENTER_Y = 7.5; // neutral cruise altitude

let started = false;
let paused = false;
let gameOver = false;
let elapsed = 0;
let score = 0;
let best = Number(localStorage.getItem('df_v2_best') || 0);
let combo = 1;
let comboTimer = 0;
let hp = MAX_HP;
let fireEnergy = 100;
let novas = MAX_NOVAS;
let novaRecharge = 0;

let fireCooldown = 0;
let rollTimer = 0;
let rollCooldown = 0;
let rollDir = 1;
let shakeTime = 0;
let shakeMag = 0;
let warningTimer = 0;
let toastTimer = 0;

const playerPos = new THREE.Vector3(0, FLIGHT_CENTER_Y, 0);
const targetPos = new THREE.Vector2(0, FLIGHT_CENTER_Y);
const aimInput = { x: 0, y: 0 };
const joyInput = { x: 0, y: 0, active: false };
let controlMode = 'neutral';
let lastTouchMs = 0;
const keys = new Set();
let firingBreath = false;

let enemies = [];
let playerShots = [];
let enemyShots = [];
let spawnTimer = 0.25;
let bossCooldown = 28;
let activeBoss = null;

function showWarning(text) {
  if (!warningBanner) return;
  warningBanner.textContent = text;
  warningBanner.classList.add('show');
  warningTimer = 2.6;
}
function showKill(text) {
  if (!killToast) return;
  killToast.textContent = text;
  toastTimer = 1.8;
}

/* ===== Spawn Real Sculpted GLB Rival Dragons Across Full Canyon Altitude ===== */
function spawnRivalDragon(isBoss = false) {
  if (!enemyDragonTemplates.length) return;
  const tpl = enemyDragonTemplates[(Math.random() * enemyDragonTemplates.length) | 0];
  const clone = tpl.clone(true);
  clone.rotation.y = Math.PI;
  const scale = isBoss ? 3.5 : (1.65 + Math.random() * 0.45);
  clone.scale.setScalar(scale);

  const spreadX = isBoss ? 18 : 34;
  const minY = isBoss ? 4 : -8;
  const maxY = isBoss ? 22 : 28;
  clone.position.set(
    (Math.random() - 0.5) * spreadX * 2,
    minY + Math.random() * (maxY - minY),
    isBoss ? -175 : -145 - Math.random() * 45
  );

  const hitShell = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  clone.add(hitShell);

  const rig = bindDragonNodes(clone);
  scene.add(clone);

  const enemy = {
    isBoss,
    name: isBoss ? currentRealm.bossName : 'RIVAL WAR DRAGON',
    group: clone,
    rig,
    hitShell,
    hitFlash: 0,
    hp: isBoss ? 36 : 4,
    maxHp: isBoss ? 36 : 4,
    radius: isBoss ? 6.2 : 3.2,
    scoreVal: isBoss ? 2500 : 220,
    speed: isBoss ? 26 : 42 + Math.random() * 14,
    dead: false,
    age: Math.random() * 10,
    anchorX: clone.position.x,
    anchorY: clone.position.y,
    swayAmpX: isBoss ? 22 : 9 + Math.random() * 9,
    swayAmpY: isBoss ? 6.5 : 3.5 + Math.random() * 4.5,
    swayFreq: isBoss ? 0.65 : 1.0 + Math.random() * 0.8,
    fireTimer: 0.9 + Math.random() * 1.4,
    jawOpen: 0
  };
  enemies.push(enemy);

  if (isBoss) {
    activeBoss = enemy;
    audio.play('roar', 0.68, 0.88 + Math.random() * 0.12);
    showWarning(`ELDER DRAGON // ${enemy.name}`);
  }
}

/* ===== Dragonfire Breath (Volumetric Fireball) & Long Realm-Specific Elemental Nova Comet ===== */
function findBestTarget() {
  let bestT = null, bestMetric = Infinity;
  for (const e of enemies) {
    if (e.dead || e.group.position.z > -4 || e.group.position.z < -220) continue;
    const d = Math.hypot(e.group.position.x - playerPos.x, e.group.position.y - playerPos.y) * 2.5 + Math.abs(e.group.position.z) * 0.42;
    if (d < bestMetric) { bestMetric = d; bestT = e; }
  }
  return bestT;
}

function fireBreath() {
  if (fireCooldown > 0 || fireEnergy < 6) return;
  fireCooldown = fireSurgeTimer > 0 ? 0.10 : 0.16;
  fireEnergy = fireSurgeTimer > 0 ? Math.min(100, fireEnergy) : Math.max(0, fireEnergy - 5);
  heroFireRecoil = 1.0;
  // Continuous roaring dragonfire stream handled smoothly by audio.setBreathActive() in animate()

  const origin = new THREE.Vector3(playerPos.x, playerPos.y - 0.15, playerPos.z - 3.6);
  const locked = findBestTarget();
  let vel = new THREE.Vector3(0, 0, -195);
  if (locked) {
    const dir = new THREE.Vector3().subVectors(locked.group.position, origin);
    if (Math.hypot(dir.x, dir.y) < 24) vel = dir.normalize().multiplyScalar(200);
  }
  const bolt = fireballFx.createFireball('breath', currentRealm.id, currentRealm.breathColor);
  bolt.position.copy(origin);
  fireballFx.orientAlongVelocity(bolt, vel);
  fireballFx.spawnMawBurst(origin, vel, currentRealm.id, 4);
  scene.add(bolt);
  playerShots.push({ mesh: bolt, vel, dmg: 1.8, homing: false, target: null, life: 1.65 });
}

function fireNova() {
  if (novas <= 0) return;
  novas -= 1;
  heroFireRecoil = 1.35;
  audio.play('nova', 0.62, 0.92 + Math.random() * 0.10);
  const target = findBestTarget();
  const origin = new THREE.Vector3(playerPos.x, playerPos.y - 0.1, playerPos.z - 4.2);
  const vel = new THREE.Vector3(0, 0, -138);
  const comet = fireballFx.createFireball('nova', currentRealm.id, currentRealm.breathColor);
  comet.position.copy(origin);
  fireballFx.orientAlongVelocity(comet, vel);
  fireballFx.spawnMawBurst(origin, vel, currentRealm.id, 8);
  scene.add(comet);
  playerShots.push({ mesh: comet, vel, dmg: 8, homing: true, target, life: 3.0 });
}

function triggerWingRoll() {
  if (rollCooldown > 0) return;
  rollTimer = 0.65;
  rollCooldown = 2.4;
  rollDir = (joyInput.active ? joyInput.x : aimInput.x) >= 0 ? -1 : 1;
  audio.play('flap', 0.52, 0.92 + Math.random() * 0.16);
}

function spawnEnemyFireball(origin, targetPosVec, colorHex, speed = 74, dmg = 14) {
  const mesh = fireballFx.createFireball('enemy', currentRealm.id, colorHex);
  mesh.position.copy(origin);
  const vel = new THREE.Vector3().subVectors(targetPosVec, origin).normalize().multiplyScalar(speed);
  fireballFx.orientAlongVelocity(mesh, vel);
  scene.add(mesh);
  enemyShots.push({ mesh, vel, dmg, life: 4.0 });
}

function damagePlayer(amount) {
  if (rollTimer > 0 || gameOver) return;
  hp = Math.max(0, hp - amount);
  combo = 1; comboTimer = 0;
  shakeTime = 0.28; shakeMag = 0.5;
  damageFlash?.classList.add('active');
  setTimeout(() => damageFlash?.classList.remove('active'), 160);
  audio.play('hit', 0.56, 0.88 + Math.random() * 0.14);
  if (hp <= 0) {
    gameOver = true;
    if (score > best) { best = Math.floor(score); localStorage.setItem('df_v2_best', String(best)); }
    if (finalScoreEl) finalScoreEl.textContent = Math.floor(score).toLocaleString();
    if (finalBestEl) finalBestEl.textContent = Math.floor(best).toLocaleString();
    if (gameOverOverlay) gameOverOverlay.style.display = 'grid';
  }
}

function resetRun() {
  for (const e of enemies) scene.remove(e.group);
  for (const s of playerShots) { fireballFx.release(s.mesh); scene.remove(s.mesh); }
  for (const s of enemyShots) { fireballFx.release(s.mesh); scene.remove(s.mesh); }
  explosionFx.clear();
  fireballFx.clear();
  for (const r of relicPickups) scene.remove(r.group);
  relicPickups = []; relicSpawnTimer = 5.0; fireSurgeTimer = 0;
  enemies = []; playerShots = []; enemyShots = [];
  activeBoss = null;

  elapsed = 0; score = 0; combo = 1; comboTimer = 0;
  hp = MAX_HP; fireEnergy = 100; novas = MAX_NOVAS; novaRecharge = 0;
  rollTimer = 0; rollCooldown = 0;
  spawnTimer = 0.2; bossCooldown = 28;
  gameOver = false; paused = false;
  playerPos.set(0, FLIGHT_CENTER_Y, 0);
  targetPos.set(0, FLIGHT_CENTER_Y);
  aimInput.x = 0; aimInput.y = 0;
  joyInput.x = 0; joyInput.y = 0; joyInput.active = false;
  controlMode = 'neutral';
  if (pauseOverlay) pauseOverlay.style.display = 'none';
  if (gameOverOverlay) gameOverOverlay.style.display = 'none';
  spawnRivalDragon(false);
  spawnRivalDragon(false);
}

function launchGame() {
  audio.start();
  setTimeout(() => audio.play('roar', 0.55, 1.04), 180);
  started = true;
  if (startOverlay) startOverlay.style.display = 'none';
  resetRun();
}

function selectRealm(realmId, isMidFlight = true) {
  const next = REALMS[realmId];
  if (!next || next.id === currentRealm.id) return;
  buildWorld(next, isMidFlight);
}

/* ===== Controls Binding ===== */
btnStart?.addEventListener('click', launchGame);
btnResume?.addEventListener('click', () => { paused = false; pauseOverlay.style.display = 'none'; });
btnRestart?.addEventListener('click', () => resetRun());
btnRetry?.addEventListener('click', () => resetRun());
btnCam?.addEventListener('click', () => { firstPerson = !firstPerson; syncCameraMode(); });

btnRealm?.addEventListener('click', () => {
  if (!realmBar) return;
  const open = realmBar.classList.toggle('open');
  btnRealm.classList.toggle('on', open);
});

function toggleUltraGfx() {
  ultraGfx = !ultraGfx;
  if (btnGfx) { btnGfx.textContent = ultraGfx ? 'ULTRA' : 'HIGH'; btnGfx.classList.toggle('on', ultraGfx); }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ultraGfx ? 2 : 1.25));
  scene.environment = ultraGfx && envRT ? envRT.texture : null;
  photoGradePass.enabled = ultraGfx;
  renderer.shadowMap.enabled = ultraGfx;
  sunLight.castShadow = ultraGfx;
  bloomPass.strength = ultraGfx ? currentRealm.bloomStrength : (currentRealm.bloomStrength * 0.5);
}
btnGfx?.addEventListener('click', toggleUltraGfx);
btnPause?.addEventListener('click', () => {
  if (!started || gameOver) return;
  paused = !paused;
  pauseOverlay.style.display = paused ? 'grid' : 'none';
});
btnFull?.addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
});

// Start-screen Realm Chips
document.querySelectorAll('#skinRow .chip').forEach((btn) => {
  btn.addEventListener('click', () => selectRealm(btn.dataset.skin, false));
});
// Instant Mid-Flight Realm Bar Chips
document.querySelectorAll('#realmBar .r-chip').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    selectRealm(btn.dataset.realm, true);
  });
});
// Pause-menu Realm Chips
document.querySelectorAll('#pauseRealmRow .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectRealm(btn.dataset.realm, true);
    if (paused) {
      paused = false;
      pauseOverlay.style.display = 'none';
    }
  });
});

window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') {
    lastTouchMs = Date.now();
    aimInput.x = 0; aimInput.y = 0;
    if (controlMode === 'mouse') controlMode = 'neutral';
  }
}, { passive: true });
window.addEventListener('mousemove', (e) => {
  if (!started || paused || joyInput.active) return;
  if (Date.now() - lastTouchMs < 900) return;
  if (e.target && e.target.closest && e.target.closest('button, .overlay, #joypad, #actionCluster, #topBar, #realmBar')) return;
  controlMode = 'mouse';
  aimInput.x = (e.clientX / window.innerWidth) * 2 - 1;
  aimInput.y = -((e.clientY / window.innerHeight) * 2 - 1);
});
window.addEventListener('mousedown', (e) => {
  if (!started || paused || gameOver || e.target.closest('button, .overlay, #joypad, #actionCluster, #realmBar')) return;
  if (e.button === 2) fireNova();
  else firingBreath = true;
});
window.addEventListener('mouseup', () => { firingBreath = false; });
window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space') firingBreath = true;
  if (e.code === 'KeyM') fireNova();
  if (e.code === 'KeyV') { firstPerson = !firstPerson; syncCameraMode(); }
  if (e.code === 'KeyG') toggleUltraGfx();
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') triggerWingRoll();
  if (e.code === 'Digit1') selectRealm('european', started);
  if (e.code === 'Digit2') selectRealm('chinese', started);
  if (e.code === 'Digit3') selectRealm('nordic', started);
  if (e.code === 'Digit4') selectRealm('aztec', started);
  if (e.code === 'KeyP' && started && !gameOver) {
    paused = !paused;
    pauseOverlay.style.display = paused ? 'grid' : 'none';
  }
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Space') firingBreath = false;
});

const bindHold = (el, onDown, onUp) => {
  if (!el) return;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); onDown(); });
  el.addEventListener('pointerup', (e) => { e.preventDefault(); onUp?.(); });
  el.addEventListener('pointercancel', () => onUp?.());
};
bindHold(btnLaser, () => { firingBreath = true; }, () => { firingBreath = false; });
bindHold(btnMissile, () => fireNova());
bindHold(btnRoll, () => triggerWingRoll());

let joyPointerId = null;
function updateStick(clientX, clientY) {
  const rect = joypad.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const maxR = rect.width * 0.36;
  let dx = clientX - cx, dy = clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
  joyInput.x = dx / maxR;
  joyInput.y = -dy / maxR;
  stick.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}
joypad?.addEventListener('pointerdown', (e) => {
  e.preventDefault(); joyPointerId = e.pointerId; joyInput.active = true;
  controlMode = 'joy'; aimInput.x = 0; aimInput.y = 0;
  joypad.setPointerCapture(e.pointerId); updateStick(e.clientX, e.clientY);
});
joypad?.addEventListener('pointermove', (e) => { if (e.pointerId === joyPointerId) updateStick(e.clientX, e.clientY); });
const endStick = (e) => {
  if (e.pointerId !== joyPointerId) return;
  joyPointerId = null; joyInput.active = false; joyInput.x = 0; joyInput.y = 0;
  stick.style.transform = 'translate(-50%, -50%)';
};
joypad?.addEventListener('pointerup', endStick);
joypad?.addEventListener('pointercancel', endStick);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  photoGradePass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
});

/* ===== Main 60FPS Flight Loop ===== */
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const t = now * 0.001;

  const scrollSpeed = started && !paused && !gameOver ? 74 : 30;
  for (const tile of floorTiles) {
    tile.position.z += scrollSpeed * dt;
    if (tile.position.z > 160) tile.position.z -= 800;
  }
  for (const seg of canyonSegments) {
    seg.position.z += scrollSpeed * dt;
    if (seg.position.z > 75) seg.position.z -= 12 * 68;
  }
  if (emberPoints) {
    const pos = emberPoints.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let z = pos.getZ(i) + scrollSpeed * 1.35 * dt;
      if (z > 25) z = -460;
      pos.setZ(i, z);
    }
    pos.needsUpdate = true;
  }

  const rollBoost = rollTimer > 0 ? 2.1 : 1.0;
  if (nebulaField) nebulaField.update(dt, scrollSpeed * rollBoost, ultraGfx);
  if (warpStreaks) warpStreaks.update(dt, scrollSpeed, rollBoost);
  if (keyStarFlare) keyStarFlare.update(t, ultraGfx);
  photoGradePass.uniforms.uTime.value = t;
  photoGradePass.uniforms.uWarpBoost.value = rollTimer > 0 ? (rollTimer / 0.65) : 0.0;
  explosionLights.update(dt);
  if (foliageKit) foliageKit.waterfallUniforms.uTime.value = t;

  if (!started) {
    if (heroDragonRig) {
      heroDragonRig.root.position.set(0, 2.5, -2.5);
      heroDragonRig.root.rotation.set(0, 0, Math.sin(t * 0.8) * 0.14);
      animateDragonRig(heroDragonRig, t, 4.6, 0.42, 0.1, Math.sin(t * 0.8) * 0.2);
    }
    camera.position.set(Math.sin(t * 0.6) * 2.4, 5.2 + Math.cos(t * 0.9) * 0.5, 4.8);
    if (riverMesh && riverMesh.userData.waterUniforms) {
      riverMesh.userData.waterUniforms.uTime.value = t;
      riverMesh.userData.waterUniforms.uScroll.value += scrollSpeed * dt;
    }
    camera.lookAt(0, 3.2, -32);
    composer.render();
    return;
  }

  if (paused || gameOver) {
    audio.setBreathActive(false);
    composer.render();
    return;
  }

  elapsed += dt;
  fireCooldown = Math.max(0, fireCooldown - dt);
  rollCooldown = Math.max(0, rollCooldown - dt);
  if (rollTimer > 0) rollTimer = Math.max(0, rollTimer - dt);
  heroFireRecoil = Math.max(0, heroFireRecoil - dt * 5.2);
  fireEnergy = Math.min(100, fireEnergy + (firingBreath ? 12 : 34) * dt);

  if (novas < MAX_NOVAS) {
    novaRecharge += dt;
    if (novaRecharge >= 4.2) { novaRecharge = 0; novas += 1; }
  }
  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) combo = 1;
  }
  if (warningTimer > 0) {
    warningTimer -= dt;
    if (warningTimer <= 0) warningBanner?.classList.remove('show');
  }
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0 && killToast) killToast.textContent = '';
  }

  // Expanded Free-Flight Steering (Soar high OVER bridges, dive low into the gorge, bank wide left/right!)
  let kx = 0, ky = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) ky += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) ky -= 1;

  if (kx !== 0 || ky !== 0) {
    controlMode = 'keys';
    targetPos.x = THREE.MathUtils.clamp(targetPos.x + kx * 58 * dt, FLIGHT_MIN_X, FLIGHT_MAX_X);
    targetPos.y = THREE.MathUtils.clamp(targetPos.y + ky * 38 * dt, FLIGHT_MIN_Y, FLIGHT_MAX_Y);
  } else if (joyInput.active) {
    // Touch Reins: smooth velocity steering so you can climb high over bridges or hold any lane/altitude!
    targetPos.x = THREE.MathUtils.clamp(targetPos.x + joyInput.x * 64 * dt, FLIGHT_MIN_X, FLIGHT_MAX_X);
    targetPos.y = THREE.MathUtils.clamp(targetPos.y + joyInput.y * 42 * dt, FLIGHT_MIN_Y, FLIGHT_MAX_Y);
  } else if (controlMode === 'mouse') {
    targetPos.x = THREE.MathUtils.clamp(aimInput.x * FLIGHT_MAX_X, FLIGHT_MIN_X, FLIGHT_MAX_X);
    const mouseY = aimInput.y >= 0
      ? FLIGHT_CENTER_Y + aimInput.y * (FLIGHT_MAX_Y - FLIGHT_CENTER_Y)
      : FLIGHT_CENTER_Y + aimInput.y * (FLIGHT_CENTER_Y - FLIGHT_MIN_Y);
    targetPos.y = THREE.MathUtils.clamp(mouseY, FLIGHT_MIN_Y, FLIGHT_MAX_Y);
  }

  playerPos.x = THREE.MathUtils.lerp(playerPos.x, targetPos.x, Math.min(1, dt * 10.5));
  playerPos.y = THREE.MathUtils.lerp(playerPos.y, targetPos.y, Math.min(1, dt * 10.5));

  const bankZ = THREE.MathUtils.clamp((playerPos.x - targetPos.x) * 0.085, -0.72, 0.72);
  const pitchX = THREE.MathUtils.clamp((targetPos.y - playerPos.y) * 0.06, -0.42, 0.42);
  const rollAngle = rollTimer > 0 ? rollDir * (1 - rollTimer / 0.65) * Math.PI * 2 : 0;

  if (heroFireRecoil > 0.05) {
    headLight.color.setHex(currentRealm.breathColor);
    headLight.intensity = 3.2 + heroFireRecoil * 5.2;
    headLight.position.set(playerPos.x, playerPos.y + 1.2, playerPos.z - 6.5);
  } else {
    headLight.color.setHex(0xffe8c8);
    headLight.intensity = 2.8;
    headLight.position.set(playerPos.x, playerPos.y + 5, playerPos.z - 28);
  }
  if (riverMesh && riverMesh.userData.waterUniforms) {
    riverMesh.userData.waterUniforms.uTime.value = t;
    riverMesh.userData.waterUniforms.uScroll.value += scrollSpeed * dt;
  }

  let sx = 0, sy = 0;
  if (shakeTime > 0) {
    shakeTime -= dt;
    sx = (Math.random() - 0.5) * shakeMag;
    sy = (Math.random() - 0.5) * shakeMag;
  }

  const targetFov = rollTimer > 0 ? 79 : 68;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 11));
    camera.updateProjectionMatrix();
  }

  // Position & animate REAL sculpted GLB Hero Dragon!
  if (heroDragonRig) {
    heroDragonRig.root.position.copy(playerPos);
    heroDragonRig.root.rotation.set(pitchX, 0, bankZ + rollAngle);
    animateDragonRig(
      heroDragonRig,
      elapsed,
      rollTimer > 0 ? 10.5 : 5.0,
      rollTimer > 0 ? 0.52 : 0.42,
      heroFireRecoil,
      bankZ
    );
    if (heroMawFlash) {
      heroMawFlash.material.opacity = heroFireRecoil * 0.9;
      heroMawFlash.scale.setScalar(0.6 + heroFireRecoil * 1.1);
    }
  }

  if (firstPerson) {
    // True Dragon-Back Rider View: sit right on the dragon's shoulders looking over its sculpted head, horns & sweeping wings!
    camera.position.set(playerPos.x + sx, playerPos.y + 1.55 + sy, playerPos.z + 1.35);
    camera.rotation.set(pitchX * 0.34 - 0.04, 0, bankZ * 0.28 + rollAngle);
  } else {
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, playerPos.x * 0.86, dt * 7.5) + sx;
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, playerPos.y * 0.90 + 3.6, dt * 7.5) + sy;
    camera.position.z = 11.4;
    camera.lookAt(playerPos.x * 0.65, playerPos.y * 0.72, -48);
  }

  const isBreathingNow = firingBreath && fireEnergy >= 6;
  audio.setBreathActive(isBreathingNow, fireSurgeTimer > 0 ? 0.68 : 0.56);
  if (firingBreath) fireBreath();

  // Flicker sculpted viaduct fire-braziers organically in the canyon wind
  for (const b of swayingBanners) {
    if (b.isFlame) {
      const f = 0.85 + Math.sin(elapsed * 14.0 + b.phase) * 0.22 + Math.cos(elapsed * 23.0 + b.phase) * 0.10;
      b.mesh.scale.set(2.9 + f * 0.45, 3.8 + f * 0.95, 1);
    }
  }

  // Mid-air Fantasy Relic pickups
  fireSurgeTimer = Math.max(0, fireSurgeTimer - dt);
  relicSpawnTimer -= dt;
  if (relicSpawnTimer <= 0 && relicPickups.length < 3) {
    relicSpawnTimer = 7.5 + Math.random() * 4.0;
    spawnRelic();
  }
  for (let i = relicPickups.length - 1; i >= 0; i--) {
    const r = relicPickups[i];
    r.group.position.z += 58 * dt;
    r.group.position.y = r.baseY + Math.sin(elapsed * 3.2 + r.phase) * 1.1;
    r.ring.rotation.z += dt * 2.2;
    r.ring.rotation.y += dt * 1.4;
    if (r.group.position.distanceTo(playerPos) < 5.5) {
      if (r.spec.id === 'vitality') hp = Math.min(MAX_HP, hp + 28);
      else if (r.spec.id === 'dragonfire') { fireEnergy = 100; fireSurgeTimer = 4.5; }
      else if (r.spec.id === 'inferno') { novas = Math.min(MAX_NOVAS, novas + 1); score += 350; }
      audio.play('relic', 0.65, 1.0);
      showKill(r.spec.name);
      scene.remove(r.group);
      relicPickups.splice(i, 1);
      continue;
    }
    if (r.group.position.z > 20) {
      scene.remove(r.group);
      relicPickups.splice(i, 1);
    }
  }

  // Keep sky full of swooping rival GLB dragons!
  spawnTimer -= dt;
  if (spawnTimer <= 0 && enemies.length < 9) {
    spawnTimer = 1.25 + Math.random() * 0.6;
    spawnRivalDragon(false);
  }
  bossCooldown -= dt;
  if (bossCooldown <= 0 && (!activeBoss || activeBoss.dead)) {
    bossCooldown = 36;
    spawnRivalDragon(true);
  }

  // Update Rival GLB Dragons
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dead) { enemies.splice(i, 1); continue; }
    e.age += dt;
    const pos = e.group.position;

    if (e.isBoss) {
      if (pos.z < -62) pos.z += e.speed * 1.4 * dt;
      else pos.z = -62 + Math.sin(e.age * 0.7) * 10;
      const prevX = pos.x;
      pos.x = Math.sin(e.age * e.swayFreq) * e.swayAmpX;
      pos.y = 10.0 + Math.sin(e.age * e.swayFreq * 1.5) * e.swayAmpY;
      e.group.rotation.z = THREE.MathUtils.clamp((prevX - pos.x) * 0.35, -0.45, 0.45);
    } else {
      pos.z += e.speed * dt;
      const prevX = pos.x;
      pos.x = THREE.MathUtils.clamp(e.anchorX + Math.sin(e.age * e.swayFreq) * e.swayAmpX, -38, 38);
      pos.y = THREE.MathUtils.clamp(e.anchorY + Math.cos(e.age * e.swayFreq * 1.2) * e.swayAmpY, -10, 30);
      e.group.rotation.z = THREE.MathUtils.clamp((prevX - pos.x) * 0.42, -0.7, 0.7);
    }

    animateDragonRig(e.rig, e.age, e.isBoss ? 3.4 : 5.4, 0.46, e.jawOpen, e.group.rotation.z);

    if (e.hitFlash > 0) {
      e.hitFlash = Math.max(0, e.hitFlash - dt * 9.0);
      e.hitShell.material.opacity = e.hitFlash * 0.55;
    }

    if (pos.z > -160 && pos.z < -16) {
      e.fireTimer -= dt;
      if (e.fireTimer < 0.55 && e.fireTimer > 0) {
        e.jawOpen = 1 - e.fireTimer / 0.55;
      } else if (e.fireTimer <= 0) {
        e.fireTimer = (e.isBoss ? 1.5 : 2.2) + Math.random() * 0.8;
        e.jawOpen = 0;
        const origin = pos.clone().add(new THREE.Vector3(0, 0, 2.5));
        if (e.isBoss) {
          for (const ox of [-3.5, 0, 3.5]) {
            spawnEnemyFireball(origin, playerPos.clone().add(new THREE.Vector3(ox, 0, 0)), currentRealm.enemyBoltColor, 76, 14);
          }
        } else {
          spawnEnemyFireball(origin, playerPos, currentRealm.enemyBoltColor, 74, 11);
        }
      }
    }

    if (pos.distanceTo(playerPos) < e.radius + 1.5) {
      damagePlayer(18);
      if (!e.isBoss) {
        explosionFx.spawn(pos, currentRealm.breathColor, 1.3, ultraGfx);
        scene.remove(e.group);
        e.dead = true;
        enemies.splice(i, 1);
        continue;
      }
    }
    if (pos.z > 18) {
      scene.remove(e.group);
      e.dead = true;
      enemies.splice(i, 1);
    }
  }

  // Player Fireballs & Novas
  for (let i = playerShots.length - 1; i >= 0; i--) {
    const s = playerShots[i];
    s.life -= dt;
    if (s.homing && s.target && !s.target.dead) {
      const desired = new THREE.Vector3().subVectors(s.target.group.position, s.mesh.position).normalize().multiplyScalar(152);
      s.vel.lerp(desired, Math.min(1, dt * 8.5));
      fireballFx.orientAlongVelocity(s.mesh, s.vel);
    }
    s.mesh.position.addScaledVector(s.vel, dt);

    let hit = false;
    for (let j = enemies.length - 1; j >= 0; j--) {
      const e = enemies[j];
      if (e.dead) continue;
      if (s.mesh.position.distanceTo(e.group.position) < e.radius + (s.homing ? 1.8 : 1.2)) {
        e.hp -= s.dmg;
        hit = true;
        if (e.hp <= 0) {
          e.dead = true;
          const pts = e.scoreVal * combo;
          score += pts;
          combo = Math.min(8, combo + 1);
          comboTimer = 4.2;
          showKill(`${e.name} +${pts}`);
          if (e.isBoss) {
            explosionFx.spawnBossCascade(e.group.position, currentRealm.breathColor, ultraGfx);
            spawnRelic(e.group.position.clone());
            shakeTime = 0.45; shakeMag = 0.8; activeBoss = null;
          } else {
            explosionFx.spawn(e.group.position, currentRealm.breathColor, 1.4, ultraGfx);
          }
          audio.play('explosion', e.isBoss ? 0.65 : 0.42, e.isBoss ? 0.6 : 0.95);
          scene.remove(e.group);
          enemies.splice(j, 1);
        } else {
          e.hitFlash = 1.0;
          explosionFx.spawn(s.mesh.position, currentRealm.breathColor, 0.5, ultraGfx);
        }
        break;
      }
    }
    if (hit || s.life <= 0) { fireballFx.release(s.mesh); scene.remove(s.mesh); playerShots.splice(i, 1); }
  }

  // Enemy Fireballs
  for (let i = enemyShots.length - 1; i >= 0; i--) {
    const s = enemyShots[i];
    s.life -= dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    if (s.mesh.position.distanceTo(playerPos) < 1.8) {
      damagePlayer(s.dmg);
      fireballFx.release(s.mesh);
      scene.remove(s.mesh);
      enemyShots.splice(i, 1);
      continue;
    }
    if (s.life <= 0 || s.mesh.position.z > 18) { fireballFx.release(s.mesh); scene.remove(s.mesh); enemyShots.splice(i, 1); }
  }

  explosionFx.update(dt);
  fireballFx.update(dt, t, ultraGfx);

  score += dt * 12;
  if (score > best) best = Math.floor(score);

  // Update Minimal Organic UI
  if (scoreEl) scoreEl.textContent = Math.floor(score).toLocaleString();
  if (bestEl) bestEl.textContent = Math.floor(best).toLocaleString();
  if (comboEl) comboEl.textContent = `x${combo}`;
  if (hpFillEl) hpFillEl.style.width = `${(hp / MAX_HP) * 100}%`;
  if (fireFillEl) fireFillEl.style.width = `${fireEnergy}%`;
  for (let g = 0; g < 3; g++) gemEls[g]?.classList.toggle('on', g < novas);

  if (bossBarWrap) {
    if (activeBoss && !activeBoss.dead) {
      bossBarWrap.style.display = 'block';
      if (bossNameEl) bossNameEl.textContent = activeBoss.name;
      if (bossHpFill) bossHpFill.style.width = `${Math.max(0, (activeBoss.hp / activeBoss.maxHp) * 100)}%`;
    } else {
      bossBarWrap.style.display = 'none';
    }
  }

  composer.render();
}

requestAnimationFrame(animate);
