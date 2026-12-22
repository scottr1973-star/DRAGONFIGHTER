/**
 * DRAGON FIGHTER v2 — Real Sculpted 3D Dragon GLBs & 4 Cultural Realms
 * Lean Moonskai Game Engine v1.3 runtime (zero editor UI, zero sci-fi HUD).
 * Loads real anatomical GLB dragons (European, Chinese Lung, Norse Frost-Wyrm,
 * South American Quetzal) and real GLB cultural landmarks (Medieval Castles,
 * Chinese Pagodas, Viking Stave Fortresses, Aztec/Inca Step-Pyramids).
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
renderer.toneMappingExposure = 1.14;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.15, 1600);
scene.add(camera);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.58,
  0.42,
  0.58
);
composer.addPass(bloomPass);
const photoGradePass = createPhotoGradePass(window.innerWidth, window.innerHeight);
composer.addPass(photoGradePass);

const explosionLights = new ExplosionLightPool(scene, 4);
const explosionFx = new VolumetricExplosionManager(scene, explosionLights);

let ultraGfx = true;
let envRT = null;
let nebulaField = null;
let warpStreaks = null;
let keyStarFlare = null;

/* ===== Dramatic Cinematic Lighting ===== */
const hemiLight = new THREE.HemisphereLight(0xffe0b8, 0x4a2010, 1.75);
const sunLight = new THREE.DirectionalLight(0xffc67a, 2.8);
sunLight.position.set(48, 80, 52);
const headLight = new THREE.PointLight(0xffe2b4, 3.6, 220);
const rimLight = new THREE.PointLight(0xff6b28, 2.2, 180);
rimLight.position.set(-28, 22, -35);
scene.add(hemiLight, sunLight, headLight, rimLight);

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
          obj.material.envMapIntensity = 1.35;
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
let canyonSegments = [];
let emberPoints = null;
let heroDragonRig = null;
let heroMawFlash = null;
let heroFireRecoil = 0;
let enemyDragonTemplates = [];

function syncCameraMode() {
  if (btnCam) {
    btnCam.textContent = firstPerson ? '1ST' : '3RD';
    btnCam.classList.toggle('on', firstPerson);
  }
}


/* ===== Fantasy Props, Banners & Floating Relic Pickups (v3) ===== */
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
      (Math.random() - 0.5) * 34,
      (Math.random() - 0.5) * 16 + 1,
      -210
    );
  }
  scene.add(group);
  relicPickups.push({ group, ring, spec, baseY: group.position.y, phase: Math.random() * Math.PI * 2 });
}

async function buildWorld(realm) {
  const genId = ++worldGenId;
  currentRealm = realm;
  if (titleHeading) titleHeading.textContent = realm.title;
  document.documentElement.style.setProperty('--accent', realm.accentCss);

  scene.fog = new THREE.Fog(realm.fogColor, realm.fogNear, realm.fogFar);
  hemiLight.color.setHex(realm.hemiTop);
  hemiLight.groundColor.setHex(realm.hemiBottom);
  sunLight.color.setHex(realm.sunColor);
  bloomPass.strength = realm.bloomStrength;

  if (envRT) envRT.dispose();
  envRT = buildProceduralEnvMap(renderer, { ...realm, laserColor: realm.breathColor });
  scene.environment = ultraGfx ? envRT.texture : null;

  // Dedicated Cultural Skybox
  if (skySphere) scene.remove(skySphere);
  const skyTex = texLoader.load(realm.skyTexture);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skySphere = new THREE.Mesh(
    new THREE.SphereGeometry(950, 32, 22),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  scene.add(skySphere);

  // Scrolling Gorge Floor
  for (const t of floorTiles) scene.remove(t);
  floorTiles = [];
  const floorMat = loadPbrMat(texLoader, realm.floorTexture, {
    rx: 6, ry: 10, roughness: 0.42, metalness: 0.35,
    emissive: realm.floorEmissive, emissiveIntensity: realm.floorEmissiveIntensity
  });
  const tileGeo = new THREE.PlaneGeometry(180, 200);
  for (let i = 0; i < 4; i++) {
    const tile = new THREE.Mesh(tileGeo, floorMat);
    tile.rotation.x = -Math.PI / 2;
    tile.position.set(0, -18, -i * 200 + 40);
    scene.add(tile);
    floorTiles.push(tile);
  }

  // Load real GLB Dragon + GLB Cultural Landmark Kit + Enemy Dragon GLBs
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
    heroMawFlash.position.set(0, -0.05, -1.35);
    heroDragonRig.head.add(heroMawFlash);
  }
  scene.add(heroDragonRig.root);

  // Towering Canyon Cliffs + Real GLB Cultural Landmarks (Castles / Pagodas / Viking Stave / Step-Pyramids)
  for (const seg of canyonSegments) scene.remove(seg);
  canyonSegments = [];
  swayingBanners = [];
  const bannerMat = new THREE.MeshBasicMaterial({
    map: loadFantasyTex(realm.bannerTexture || './assets/fantasy/banner_european.png'),
    transparent: true,
    alphaTest: 0.15,
    side: THREE.DoubleSide
  });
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
  const bannerGeo = new THREE.PlaneGeometry(7.2, 13.5);
  const gargoyleGeo = new THREE.PlaneGeometry(8.5, 8.5);
  const towerGeo = new THREE.PlaneGeometry(24, 34);
  const wallMat = loadPbrMat(texLoader, realm.wallTexture, {
    rx: 2, ry: 2, roughness: 0.62, metalness: 0.16,
    emissive: realm.wallEmissive, emissiveIntensity: realm.wallEmissiveIntensity
  });
  const archMat = loadPbrMat(texLoader, realm.archTexture, {
    rx: 3, ry: 1, roughness: 0.54, metalness: 0.22,
    emissive: realm.wallEmissive, emissiveIntensity: realm.wallEmissiveIntensity * 0.7
  });
  const cliffGeo = new THREE.BoxGeometry(22, 72, 64);
  const bridgeGeo = new THREE.BoxGeometry(108, 4.2, 7.5);

  for (let i = 0; i < 12; i++) {
    const segGroup = new THREE.Group();
    segGroup.position.set(0, 0, -i * 68);

    for (const sx of [-1, 1]) {
      const cliff = new THREE.Mesh(cliffGeo, wallMat);
      cliff.position.set(sx * 56, 8, 0);
      segGroup.add(cliff);

      // Place real sculpted GLB Cultural Landmark (Castle Keep / Pagoda / Stave Hall / Step-Pyramid) perched on cliff!
      if ((i + (sx > 0 ? 1 : 0)) % 2 === 0) {
        const lm = landmarkSrc.clone(true);
        lm.position.set(sx * 44, -2, -6);
        lm.rotation.y = sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        lm.scale.setScalar(1.15);
        segGroup.add(lm);
      }
    }

    // Scenic Overhead Stone Viaduct / Bridge Arch every 3rd segment + Heraldry Banners & Perched Gargoyles
    if (i % 3 === 1) {
      const bridge = new THREE.Mesh(bridgeGeo, archMat);
      bridge.position.set(0, 36, 0);
      segGroup.add(bridge);

      for (const bx of [-24, 0, 24]) {
        const banner = new THREE.Mesh(bannerGeo, bannerMat);
        banner.position.set(bx, 27.2, 4.1);
        segGroup.add(banner);
        swayingBanners.push({ mesh: banner, phase: i * 1.1 + bx * 0.15 });
      }
      for (const gx of [-32, 32]) {
        const garg = new THREE.Mesh(gargoyleGeo, gargoyleMat);
        garg.position.set(gx, 41.2, 3.8);
        segGroup.add(garg);
      }
    }

    // Cliffside Heraldry Banners & European Watchtower Silhouettes
    if (i % 2 === 0) {
      for (const sx of [-1, 1]) {
        const cliffBanner = new THREE.Mesh(bannerGeo, bannerMat);
        cliffBanner.position.set(sx * 44.5, 16, 12);
        cliffBanner.rotation.y = sx > 0 ? -Math.PI * 0.45 : Math.PI * 0.45;
        segGroup.add(cliffBanner);
        swayingBanners.push({ mesh: cliffBanner, phase: i * 0.9 + sx });

        if (castleTowerMat && i % 4 === 0) {
          const tower = new THREE.Mesh(towerGeo, castleTowerMat);
          tower.position.set(sx * 52, 46, -12);
          tower.rotation.y = sx > 0 ? -Math.PI * 0.22 : Math.PI * 0.22;
          segGroup.add(tower);
        }
      }
    }

    scene.add(segGroup);
    canyonSegments.push(segGroup);
  }

  // Atmospheric Clouds, Wind Streaks & Blazing Sun Lens Flare
  const fxSkin = { ...realm, laserColor: realm.breathColor };
  if (nebulaField) scene.remove(nebulaField.group);
  nebulaField = createVolumetricNebulaField(fxSkin, 26);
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
      pos[i * 3] = (Math.random() - 0.5) * 320;
      pos[i * 3 + 1] = (Math.random() - 0.3) * 160;
      pos[i * 3 + 2] = -Math.random() * 480 + 20;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    emberPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: realm.breathColor, size: 1.05, transparent: true, opacity: 0.78 })
    );
    scene.add(emberPoints);
  } else {
    emberPoints.material.color.setHex(realm.breathColor);
  }

  syncCameraMode();
}

buildWorld(REALMS.european);

/* ===== Game State ===== */
const MAX_HP = 100;
const MAX_NOVAS = 3;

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

const playerPos = new THREE.Vector3(0, 0, 0);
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

/* ===== Spawn Real Sculpted GLB Rival Dragons Flying Straight At You! ===== */
function spawnRivalDragon(isBoss = false) {
  if (!enemyDragonTemplates.length) return;
  const tpl = enemyDragonTemplates[(Math.random() * enemyDragonTemplates.length) | 0];
  const clone = tpl.clone(true);
  // Rotate 180 deg around Y so the rival dragon's head & jaws face STRAIGHT AT YOU!
  clone.rotation.y = Math.PI;
  const scale = isBoss ? 3.5 : (1.65 + Math.random() * 0.45);
  clone.scale.setScalar(scale);

  const spreadX = isBoss ? 12 : 24;
  const spreadY = isBoss ? 5 : 9;
  clone.position.set(
    (Math.random() - 0.5) * spreadX * 2,
    (Math.random() - 0.45) * spreadY * 2 + 2,
    isBoss ? -165 : -135 - Math.random() * 40
  );

  // Bright hit-flash aura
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
    swayAmpX: isBoss ? 15 : 7 + Math.random() * 8,
    swayAmpY: isBoss ? 4.5 : 2.8 + Math.random() * 3.5,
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

/* ===== Dragonfire Breath & Homing Inferno Nova ===== */
const flameGeo = new THREE.SphereGeometry(0.45, 10, 8);
flameGeo.scale(0.9, 0.9, 3.6);
const novaGeo = new THREE.IcosahedronGeometry(0.75, 1);

function findBestTarget() {
  let bestT = null, bestMetric = Infinity;
  for (const e of enemies) {
    if (e.dead || e.group.position.z > -4 || e.group.position.z < -200) continue;
    const d = Math.hypot(e.group.position.x - playerPos.x, e.group.position.y - playerPos.y) * 2.8 + Math.abs(e.group.position.z) * 0.45;
    if (d < bestMetric) { bestMetric = d; bestT = e; }
  }
  return bestT;
}

function fireBreath() {
  if (fireCooldown > 0 || fireEnergy < 6) return;
  fireCooldown = fireSurgeTimer > 0 ? 0.08 : 0.13;
  fireEnergy = fireSurgeTimer > 0 ? Math.min(100, fireEnergy) : Math.max(0, fireEnergy - 5);
  heroFireRecoil = 1.0;
  audio.play('breath', 0.42, 0.90 + Math.random() * 0.20);

  const origin = new THREE.Vector3(playerPos.x, playerPos.y - 0.15, playerPos.z - 3.6);
  const locked = findBestTarget();
  let vel = new THREE.Vector3(0, 0, -205);
  if (locked) {
    const dir = new THREE.Vector3().subVectors(locked.group.position, origin);
    if (Math.hypot(dir.x, dir.y) < 18) vel = dir.normalize().multiplyScalar(210);
  }
  const bolt = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: currentRealm.breathColor }));
  bolt.position.copy(origin);
  scene.add(bolt);
  playerShots.push({ mesh: bolt, vel, dmg: 1.5, homing: false, target: null, life: 1.5 });
}

function fireNova() {
  if (novas <= 0) return;
  novas -= 1;
  heroFireRecoil = 1.25;
  audio.play('nova', 0.60, 0.94 + Math.random() * 0.10);
  const target = findBestTarget();
  const orb = new THREE.Mesh(novaGeo, new THREE.MeshBasicMaterial({ color: 0xfff0aa }));
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 10, 8),
    new THREE.MeshBasicMaterial({ color: currentRealm.breathColor, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending })
  );
  orb.add(halo);
  orb.position.set(playerPos.x, playerPos.y - 0.1, playerPos.z - 3.8);
  scene.add(orb);
  playerShots.push({ mesh: orb, vel: new THREE.Vector3(0, 0, -135), dmg: 7, homing: true, target, life: 2.8 });
}

function triggerWingRoll() {
  if (rollCooldown > 0) return;
  rollTimer = 0.65;
  rollCooldown = 2.4;
  rollDir = (joyInput.active ? joyInput.x : aimInput.x) >= 0 ? -1 : 1;
  audio.play('flap', 0.52, 0.92 + Math.random() * 0.16);
}

const enemyBoltGeo = new THREE.SphereGeometry(0.55, 10, 8);
function spawnEnemyFireball(origin, targetPos, colorHex, speed = 74, dmg = 14) {
  const mesh = new THREE.Mesh(enemyBoltGeo, new THREE.MeshBasicMaterial({ color: colorHex }));
  mesh.position.copy(origin);
  const dir = new THREE.Vector3().subVectors(targetPos, origin).normalize();
  scene.add(mesh);
  enemyShots.push({ mesh, vel: dir.multiplyScalar(speed), dmg, life: 4.0 });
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
  for (const s of playerShots) scene.remove(s.mesh);
  for (const s of enemyShots) scene.remove(s.mesh);
  explosionFx.clear();
  for (const r of relicPickups) scene.remove(r.group);
  relicPickups = []; relicSpawnTimer = 5.0; fireSurgeTimer = 0;
  enemies = []; playerShots = []; enemyShots = [];
  activeBoss = null;

  elapsed = 0; score = 0; combo = 1; comboTimer = 0;
  hp = MAX_HP; fireEnergy = 100; novas = MAX_NOVAS; novaRecharge = 0;
  rollTimer = 0; rollCooldown = 0;
  spawnTimer = 0.2; bossCooldown = 28;
  gameOver = false; paused = false;
  playerPos.set(0, 0, 0);
  aimInput.x = 0; aimInput.y = 0;
  joyInput.x = 0; joyInput.y = 0; joyInput.active = false;
  controlMode = 'neutral';
  if (pauseOverlay) pauseOverlay.style.display = 'none';
  if (gameOverOverlay) gameOverOverlay.style.display = 'none';
  // Immediately spawn 2 rival dragons right ahead so the sky is alive on frame 1!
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

/* ===== Controls Binding ===== */
btnStart?.addEventListener('click', launchGame);
btnResume?.addEventListener('click', () => { paused = false; pauseOverlay.style.display = 'none'; });
btnRestart?.addEventListener('click', () => resetRun());
btnRetry?.addEventListener('click', () => resetRun());
btnCam?.addEventListener('click', () => { firstPerson = !firstPerson; syncCameraMode(); });

function toggleUltraGfx() {
  ultraGfx = !ultraGfx;
  if (btnGfx) { btnGfx.textContent = ultraGfx ? 'ULTRA' : 'HIGH'; btnGfx.classList.toggle('on', ultraGfx); }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ultraGfx ? 2 : 1.25));
  scene.environment = ultraGfx && envRT ? envRT.texture : null;
  photoGradePass.enabled = ultraGfx;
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

document.querySelectorAll('#skinRow .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#skinRow .chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    buildWorld(REALMS[btn.dataset.skin] || REALMS.european);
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
  if (e.target && e.target.closest && e.target.closest('button, .overlay, #joypad, #actionCluster, #topBar')) return;
  controlMode = 'mouse';
  aimInput.x = (e.clientX / window.innerWidth) * 2 - 1;
  aimInput.y = -((e.clientY / window.innerHeight) * 2 - 1);
});
window.addEventListener('mousedown', (e) => {
  if (!started || paused || gameOver || e.target.closest('button, .overlay, #joypad, #actionCluster')) return;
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

  const scrollSpeed = started && !paused && !gameOver ? 72 : 30;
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

  if (!started) {
    if (heroDragonRig) {
      heroDragonRig.root.position.set(0, -0.5, -2.5);
      heroDragonRig.root.rotation.set(0, 0, Math.sin(t * 0.8) * 0.14);
      animateDragonRig(heroDragonRig, t, 4.6, 0.42, 0.1, Math.sin(t * 0.8) * 0.2);
    }
    camera.position.set(Math.sin(t * 0.6) * 2.2, 2.2 + Math.cos(t * 0.9) * 0.5, 4.5);
    camera.lookAt(0, 0.2, -32);
    composer.render();
    return;
  }

  if (paused || gameOver) {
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

  // Dead-center HOTAS steering
  let ix = joyInput.active ? joyInput.x : (controlMode === 'mouse' ? aimInput.x : 0);
  let iy = joyInput.active ? joyInput.y : (controlMode === 'mouse' ? aimInput.y : 0);
  if (keys.has('KeyA') || keys.has('ArrowLeft')) { ix = -1; controlMode = 'keys'; }
  if (keys.has('KeyD') || keys.has('ArrowRight')) { ix = 1; controlMode = 'keys'; }
  if (keys.has('KeyW') || keys.has('ArrowUp')) { iy = 1; controlMode = 'keys'; }
  if (keys.has('KeyS') || keys.has('ArrowDown')) { iy = -1; controlMode = 'keys'; }

  const targetX = THREE.MathUtils.clamp(ix * 28, -28, 28);
  const targetY = THREE.MathUtils.clamp(iy * 12.5, -9.5, 14.0);
  playerPos.x = THREE.MathUtils.lerp(playerPos.x, targetX, Math.min(1, dt * 10.0));
  playerPos.y = THREE.MathUtils.lerp(playerPos.y, targetY, Math.min(1, dt * 10.0));

  const bankZ = THREE.MathUtils.clamp((playerPos.x - targetX) * 0.08, -0.68, 0.68);
  const pitchX = THREE.MathUtils.clamp((targetY - playerPos.y) * 0.055, -0.36, 0.36);
  const rollAngle = rollTimer > 0 ? rollDir * (1 - rollTimer / 0.65) * Math.PI * 2 : 0;

  headLight.position.set(playerPos.x, playerPos.y + 4, playerPos.z - 28);

  let sx = 0, sy = 0;
  if (shakeTime > 0) {
    shakeTime -= dt;
    sx = (Math.random() - 0.5) * shakeMag;
    sy = (Math.random() - 0.5) * shakeMag;
  }

  const targetFov = rollTimer > 0 ? 78 : 66;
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
    // True Dragon-Back Rider View: sit right on the dragon's shoulders looking over its sculpted neck, horns & sweeping wings!
    camera.position.set(playerPos.x + sx, playerPos.y + 1.55 + sy, playerPos.z + 1.35);
    camera.rotation.set(pitchX * 0.32 - 0.04, 0, bankZ * 0.28 + rollAngle);
  } else {
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, playerPos.x * 0.72, dt * 6) + sx;
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, playerPos.y * 0.68 + 3.4, dt * 6) + sy;
    camera.position.z = 11.2;
    camera.lookAt(playerPos.x * 0.35, playerPos.y * 0.35, -45);
  }

  if (firingBreath) fireBreath();

  // Sway overhead heraldry banners in canyon wind
  for (const b of swayingBanners) {
    b.mesh.rotation.x = Math.sin(elapsed * 2.8 + b.phase) * 0.12;
  }

  // Mid-air Fantasy Relic pickups (Vitality Chalice, Mana Crystal, Inferno Signet)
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
    if (r.group.position.distanceTo(playerPos) < 5.2) {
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
      if (pos.z < -58) pos.z += e.speed * 1.4 * dt;
      else pos.z = -58 + Math.sin(e.age * 0.7) * 10;
      const prevX = pos.x;
      pos.x = Math.sin(e.age * e.swayFreq) * e.swayAmpX;
      pos.y = 2.0 + Math.sin(e.age * e.swayFreq * 1.5) * e.swayAmpY;
      e.group.rotation.z = THREE.MathUtils.clamp((prevX - pos.x) * 0.35, -0.45, 0.45);
    } else {
      pos.z += e.speed * dt;
      const prevX = pos.x;
      pos.x = THREE.MathUtils.clamp(e.anchorX + Math.sin(e.age * e.swayFreq) * e.swayAmpX, -25, 25);
      pos.y = THREE.MathUtils.clamp(e.anchorY + Math.cos(e.age * e.swayFreq * 1.2) * e.swayAmpY, -7, 13);
      e.group.rotation.z = THREE.MathUtils.clamp((prevX - pos.x) * 0.42, -0.7, 0.7);
    }

    animateDragonRig(e.rig, e.age, e.isBoss ? 3.4 : 5.4, 0.46, e.jawOpen, e.group.rotation.z);

    if (e.hitFlash > 0) {
      e.hitFlash = Math.max(0, e.hitFlash - dt * 9.0);
      e.hitShell.material.opacity = e.hitFlash * 0.55;
    }

    if (pos.z > -150 && pos.z < -16) {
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
      const desired = new THREE.Vector3().subVectors(s.target.group.position, s.mesh.position).normalize().multiplyScalar(148);
      s.vel.lerp(desired, Math.min(1, dt * 8.5));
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
    if (hit || s.life <= 0) { scene.remove(s.mesh); playerShots.splice(i, 1); }
  }

  // Enemy Fireballs
  for (let i = enemyShots.length - 1; i >= 0; i--) {
    const s = enemyShots[i];
    s.life -= dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    if (s.mesh.position.distanceTo(playerPos) < 1.8) {
      damagePlayer(s.dmg);
      scene.remove(s.mesh);
      enemyShots.splice(i, 1);
      continue;
    }
    if (s.life <= 0 || s.mesh.position.z > 18) { scene.remove(s.mesh); enemyShots.splice(i, 1); }
  }

  explosionFx.update(dt);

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
