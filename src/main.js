/**
 * DRAGON FIGHTER v1 — Photorealistic Aerial Dragon Combat
 * Powered by lean Moonskai Game Engine v1.3 runtime (zero editor UI).
 * Features 4 mythological dragon cultures & realms (European, Chinese, Nordic, Aztec),
 * True First-Person Dragon-Back Rider View + 3rd-Person Articulated Dragon toggle,
 * custom photorealistic pixel-grade ShaderPass, blazing key sun lens flare,
 * volumetric fireball/smoke explosions, and dead-center HOTAS steering.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import { REALMS } from './skins/realmRegistry.js';
import { SpaceAudio } from './audio/SpaceAudio.js';
import { loadPbrMat, buildHeroDragon } from './world/dragonFactory.js';
import { buildDragonRiderRig } from './world/dragonRiderRig.js';
import { ENEMY_SPECS, buildFantasyEnemy, buildInfernoOrb } from './world/fantasyEnemies.js';
import {
  updateWingRig,
  updateTentacleRig,
  updateSpineRig,
  updateJawRig,
  updateTurretAim
} from './world/bioRig.js';
import { TacticalHud } from './ui/tacticalHud.js';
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

/* ===== DOM, Audio & HUD ===== */
const canvas = document.getElementById('game');
const startOverlay = document.getElementById('startOverlay');
const pauseOverlay = document.getElementById('pauseOverlay');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const titleHeading = document.getElementById('titleHeading');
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
const btnTilt = document.getElementById('btnTilt');
const btnLaser = document.getElementById('btnLaser');
const btnMissile = document.getElementById('btnMissile');
const btnRoll = document.getElementById('btnRoll');
const joypad = document.getElementById('joypad');
const stick = document.getElementById('stick');

const audio = new SpaceAudio();
const hud = new TacticalHud();

/* ===== Renderer & Photorealistic Post-Processing ===== */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.15, 1600);
scene.add(camera);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.68,
  0.42,
  0.56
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

const texLoader = new THREE.TextureLoader();

/* ===== Dramatic Atmospheric Lighting ===== */
const hemiLight = new THREE.HemisphereLight(0xffd2a0, 0x3a1208, 1.55);
const sunLight = new THREE.DirectionalLight(0xffb35c, 2.5);
sunLight.position.set(42, 72, 48);
const headLight = new THREE.PointLight(0xffdca8, 3.0, 165);
const rimLight = new THREE.PointLight(0xff5a22, 2.2, 145);
rimLight.position.set(-24, 18, -32);
scene.add(hemiLight, sunLight, headLight, rimLight);

/* ===== Shared Enemy PBR Materials ===== */
const enemyMaterials = {
  scaleMat: loadPbrMat(texLoader, 'tex_dragon_scales', { rx: 1, ry: 1, roughness: 0.32, metalness: 0.48, envMapIntensity: 1.5 }),
  bioMat: loadPbrMat(texLoader, 'tex_bio_carapace', { rx: 1, ry: 1, roughness: 0.24, metalness: 0.35, emissive: 0x1a8866, emissiveIntensity: 0.55, envMapIntensity: 1.45 }),
  ironMat: loadPbrMat(texLoader, 'tex_riveted_steel', { rx: 1, ry: 1, roughness: 0.34, metalness: 0.86, envMapIntensity: 1.55 })
};

/* ===== World & Camera State ===== */
let currentRealm = REALMS.european;
let rosterMode = 'mixed';
let firstPerson = true;

let skySphere = null;
let floorTiles = [];
let canyonWalls = [];
let emberPoints = null;
let heroDragon = null;
let riderRig = null;
let heroScaleMat = null;

function syncCameraMode() {
  if (riderRig) riderRig.root.visible = firstPerson;
  if (heroDragon) heroDragon.visible = !firstPerson;
  if (btnCam) {
    btnCam.innerHTML = firstPerson ? '<i></i>1ST' : '<i></i>3RD';
    btnCam.classList.toggle('on', firstPerson);
  }
}

function buildWorld(realm) {
  currentRealm = realm;
  if (titleHeading) titleHeading.textContent = realm.title;
  document.documentElement.style.setProperty('--accent', realm.accentCss);

  scene.fog = new THREE.Fog(realm.fogColor, realm.fogNear, realm.fogFar);
  hemiLight.color.setHex(realm.hemiTop);
  hemiLight.groundColor.setHex(realm.hemiBottom);
  sunLight.color.setHex(realm.sunColor);
  bloomPass.strength = realm.bloomStrength;

  // Procedural HDR Environment Reflections
  if (envRT) envRT.dispose();
  envRT = buildProceduralEnvMap(renderer, { ...realm, laserColor: realm.breathColor });
  scene.environment = ultraGfx ? envRT.texture : null;

  // Panoramic Skybox Dome
  if (skySphere) scene.remove(skySphere);
  const skyTex = texLoader.load(realm.skyTexture);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skySphere = new THREE.Mesh(
    new THREE.SphereGeometry(950, 32, 22),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  scene.add(skySphere);

  // Scrolling Canyon Gorge Floor (Lava River / Frozen Abyss / Stone Valley)
  for (const t of floorTiles) scene.remove(t);
  floorTiles = [];
  const floorMat = loadPbrMat(texLoader, realm.floorTexture, {
    rx: 6, ry: 10, roughness: 0.38, metalness: 0.45,
    emissive: realm.floorEmissive, emissiveIntensity: realm.floorEmissiveIntensity
  });
  const tileGeo = new THREE.PlaneGeometry(140, 180);
  for (let i = 0; i < 4; i++) {
    const tile = new THREE.Mesh(tileGeo, floorMat);
    tile.rotation.x = -Math.PI / 2;
    tile.position.set(0, -14.5, -i * 180 + 40);
    scene.add(tile);
    floorTiles.push(tile);
  }

  // Towering Cultural Canyon Cliffs, Fortress Battlements, Pagoda Sky-Gates, or Ice Spires
  for (const w of canyonWalls) scene.remove(w);
  canyonWalls = [];
  const wallMat = loadPbrMat(texLoader, realm.wallTexture, {
    rx: 2, ry: 2, roughness: 0.56, metalness: 0.25,
    emissive: realm.wallEmissive, emissiveIntensity: realm.wallEmissiveIntensity
  });
  const archMat = loadPbrMat(texLoader, realm.archTexture, {
    rx: 3, ry: 1, roughness: 0.48, metalness: 0.32,
    emissive: realm.wallEmissive, emissiveIntensity: realm.wallEmissiveIntensity * 0.8
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: realm.accentGlow });
  const wallGeo = new THREE.BoxGeometry(12, 58, 46);
  const archGeo = new THREE.BoxGeometry(94, 3.6, 5.2);

  for (let i = 0; i < 14; i++) {
    const segGroup = new THREE.Group();
    segGroup.position.set(0, 0, -i * 52);

    for (const sx of [-1, 1]) {
      const cliff = new THREE.Mesh(wallGeo, wallMat);
      cliff.position.set(sx * 46, 10, 0);
      segGroup.add(cliff);

      // Carved stone/basalt buttress pillar
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(5.2, 48, 4.4), archMat);
      pillar.position.set(sx * 39.2, 9, -16);
      segGroup.add(pillar);

      // Brazier / Lantern / Crystal Beacon on cliff edge
      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), glowMat);
      beacon.position.set(sx * 38.4, 8 + (i % 3) * 5, 0);
      segGroup.add(beacon);

      // Distant jagged mountain peaks / stone monoliths for deep parallax
      if (i % 2 === 1) {
        const peak = new THREE.Mesh(new THREE.ConeGeometry(16 + (i % 3) * 5, 68 + (i % 4) * 14, 5), wallMat);
        peak.position.set(sx * (76 + (i % 4) * 14), 14, -10);
        segGroup.add(peak);
      }
    }

    // Cultural Overhead Arch every other segment
    if (i % 2 === 0) {
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.position.set(0, 34, 0);
      segGroup.add(arch);

      if (realm.archStyle === 'pagoda') {
        // Swept upturned Imperial Chinese pagoda eave tips
        for (const sx of [-1, 1]) {
          const eave = new THREE.Mesh(new THREE.BoxGeometry(16, 1.4, 6.2), archMat);
          eave.position.set(sx * 46, 36.2, 0);
          eave.rotation.z = sx * 0.28;
          segGroup.add(eave);
        }
      } else if (realm.archStyle === 'battlement') {
        // European castle crenelations along bridge top
        for (let b = -32; b <= 32; b += 8) {
          const merlon = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 5.2), archMat);
          merlon.position.set(b, 37.0, 0);
          segGroup.add(merlon);
        }
      }

      const trim = new THREE.Mesh(new THREE.BoxGeometry(72, 0.55, 1.0), glowMat);
      trim.position.set(0, 32.0, 0);
      segGroup.add(trim);
    }

    scene.add(segGroup);
    canyonWalls.push(segGroup);
  }

  // Atmospheric Mist/Ember Clouds + Wind-Shear Streaks + Blazing Sun Lens Flare
  const fxSkin = { ...realm, laserColor: realm.breathColor };
  if (nebulaField) scene.remove(nebulaField.group);
  nebulaField = createVolumetricNebulaField(fxSkin, 32);
  scene.add(nebulaField.group);

  if (warpStreaks) scene.remove(warpStreaks.lines);
  warpStreaks = createWarpStreaks(fxSkin, 190);
  scene.add(warpStreaks.lines);

  if (keyStarFlare) scene.remove(keyStarFlare.group);
  keyStarFlare = createKeyStarFlare(fxSkin);
  scene.add(keyStarFlare.group);

  // Drifting Ash / Embers / Frost Motes
  if (!emberPoints) {
    const count = 850;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 320;
      pos[i * 3 + 1] = (Math.random() - 0.35) * 170;
      pos[i * 3 + 2] = -Math.random() * 500 + 20;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    emberPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: realm.accentGlow, size: 1.15, transparent: true, opacity: 0.85 })
    );
    scene.add(emberPoints);
  } else {
    emberPoints.material.color.setHex(realm.accentGlow);
  }

  // Culture-Specific Hero Dragon (3RD person) + True First-Person Dragon-Back Rider Rig
  if (heroDragon) scene.remove(heroDragon);
  if (riderRig) camera.remove(riderRig.root);
  heroScaleMat = loadPbrMat(texLoader, realm.scaleTexture, {
    rx: 2, ry: 2,
    color: realm.scaleTint,
    roughness: 0.34,
    metalness: 0.45,
    envMapIntensity: 1.45
  });
  heroDragon = buildHeroDragon(heroScaleMat, realm);
  heroDragon.position.set(0, 0, 0);
  scene.add(heroDragon);

  riderRig = buildDragonRiderRig(heroScaleMat, realm);
  camera.add(riderRig.root);
  syncCameraMode();
}

buildWorld(REALMS.european);

/* ===== Game State ===== */
const MAX_HP = 100;
const MAX_SHIELD = 100;
const MAX_MISSILES = 3;

let started = false;
let paused = false;
let gameOver = false;
let elapsed = 0;
let score = 0;
let best = Number(localStorage.getItem('df_v1_best') || 0);
let combo = 1;
let comboTimer = 0;
let hp = MAX_HP;
let shield = MAX_SHIELD;
let shieldDelay = 0;

let missiles = MAX_MISSILES;
let missileRecharge = 0;
let laserCooldown = 0;
let rollTimer = 0;
let rollCooldown = 0;
let rollDir = 1;
let shakeTime = 0;
let shakeMag = 0;

const playerPos = new THREE.Vector3(0, 0, 0);
const aimInput = { x: 0, y: 0 };
const joyInput = { x: 0, y: 0, active: false };
const tiltInput = { enabled: false, x: 0, y: 0 };
let controlMode = 'neutral';
let lastTouchMs = 0;
const keys = new Set();
let firingLaser = false;

let enemies = [];
let playerShots = [];
let enemyShots = [];
let spawnTimer = 1.0;
let bossCooldown = 26;
let bossIndex = 0;
let activeBoss = null;
let lockedTarget = null;

function getPhaseInfo(tSec) {
  if (tSec < 180) return { idx: 1, name: 'REALM 1 • WYVERN PATROL', rate: 1.38, maxEnemies: 7 };
  if (tSec < 360) return { idx: 2, name: 'REALM 2 • STORM SKYWAY', rate: 1.1, maxEnemies: 10 };
  if (tSec < 540) return { idx: 3, name: 'REALM 3 • IRON ARMADA SIEGE', rate: 0.88, maxEnemies: 13 };
  return { idx: 4, name: 'REALM 4 • ELDER SWARM', rate: 0.74, maxEnemies: 16 };
}

function spawnExplosion(pos, colorHex, scale = 1.0, isBossKill = false) {
  if (isBossKill) explosionFx.spawnBossCascade(pos, colorHex, ultraGfx);
  else explosionFx.spawn(pos, colorHex, scale, ultraGfx);
}

/* ===== Enemy Spawner ===== */
function pickEnemyType() {
  if (rosterMode === 'armada') {
    const pool = ['skiff', 'skiff', 'galleon', 'firebomb'];
    return pool[(Math.random() * pool.length) | 0];
  }
  if (rosterMode === 'beasts') {
    const pool = ['wyvern', 'griffin', 'gargoyle', 'serpent'];
    return pool[(Math.random() * pool.length) | 0];
  }
  const pool = ['wyvern', 'griffin', 'gargoyle', 'serpent', 'skiff', 'galleon', 'firebomb'];
  return pool[(Math.random() * pool.length) | 0];
}

function spawnEnemy(type, customPos = null) {
  const spec = ENEMY_SPECS[type];
  if (!spec) return null;
  const built = buildFantasyEnemy(type, enemyMaterials, currentRealm);
  const g = built.group;

  if (customPos) {
    g.position.copy(customPos);
  } else {
    const spreadX = spec.isBoss ? 14 : 22;
    const spreadY = spec.isBoss ? 5.5 : 8.5;
    g.position.set(
      (Math.random() - 0.5) * spreadX * 2,
      (Math.random() - 0.45) * spreadY * 2,
      spec.isBoss ? -215 : -185 - Math.random() * 48
    );
  }

  scene.add(g);
  const enemy = {
    type, spec, group: g, rig: built.rig, chargeCore: built.chargeCore,
    engines: built.engines, strobes: built.strobes || [], bioNodes: built.bioNodes || [],
    hitShell: built.hitShell || null, hitFlash: 0,
    hp: spec.hp, maxHp: spec.hp, dead: false, age: Math.random() * 10,
    anchorX: g.position.x, anchorY: g.position.y,
    swayAmpX: spec.isBoss ? 15 : 6 + Math.random() * 8,
    swayAmpY: spec.isBoss ? 5.2 : 2.5 + Math.random() * 4,
    swayFreq: spec.isBoss ? 0.65 : 1.05 + Math.random() * 0.9,
    fireTimer: 1.0 + Math.random() * spec.fireRate,
    chargeTime: 0
  };
  enemies.push(enemy);

  if (spec.isBoss) {
    activeBoss = enemy;
    hud.showWarning(`WARNING // ${spec.name} INBOUND`);
  }
  return enemy;
}

/* ===== Dragonfire Breath & Homing Inferno Nova ===== */
const flameGeo = new THREE.SphereGeometry(0.32, 10, 8);
flameGeo.scale(0.85, 0.85, 3.8);

function fireBreath() {
  if (laserCooldown > 0) return;
  laserCooldown = 0.13;
  audio.play('laser', 0.34, 0.72 + Math.random() * 0.16);
  if (riderRig && firstPerson) riderRig.triggerFire();

  const mat = new THREE.MeshBasicMaterial({ color: currentRealm.breathColor });
  const offsets = firstPerson ? [-0.28, 0.28] : [-0.4, 0.4];
  const offsetY = firstPerson ? -0.58 : 0.12;
  for (const sx of offsets) {
    const bolt = new THREE.Mesh(flameGeo, mat);
    bolt.position.set(playerPos.x + sx, playerPos.y + offsetY, playerPos.z - 2.6);
    scene.add(bolt);
    playerShots.push({
      mesh: bolt,
      vel: (() => {
        const baseVel = new THREE.Vector3(-sx * 0.9, -offsetY * 0.85, -205);
        if (lockedTarget && !lockedTarget.dead && lockedTarget.group.position.z < -8) {
          const aimDir = new THREE.Vector3().subVectors(
            lockedTarget.group.position,
            new THREE.Vector3(playerPos.x + sx, playerPos.y + offsetY, playerPos.z - 2.6)
          );
          if (Math.hypot(aimDir.x, aimDir.y) < 16) return aimDir.normalize().multiplyScalar(210);
        }
        return baseVel;
      })(),
      dmg: 1,
      homing: false,
      target: null,
      life: 1.55
    });
  }
}

function fireInfernoNova() {
  if (missiles <= 0) return;
  missiles -= 1;
  audio.play('missile', 0.5, 0.88);
  if (riderRig && firstPerson) riderRig.triggerFire();

  const target = lockedTarget && !lockedTarget.dead ? lockedTarget : findBestTarget();
  const m = buildInfernoOrb(heroScaleMat, currentRealm);
  m.position.set(playerPos.x, playerPos.y - 0.55, playerPos.z - 2.4);
  scene.add(m);
  playerShots.push({
    mesh: m,
    vel: new THREE.Vector3(0, 0, -128),
    dmg: 6,
    homing: true,
    target,
    life: 2.9
  });
}

function triggerWingRoll() {
  if (rollCooldown > 0) return;
  rollTimer = 0.65;
  rollCooldown = 2.6;
  rollDir = (joyInput.active ? joyInput.x : aimInput.x) >= 0 ? -1 : 1;
  audio.play('laser', 0.25, 1.45);
}

/* ===== Enemy Firing & Damage ===== */
const enemyBoltGeo = new THREE.SphereGeometry(0.42, 10, 8);

function spawnEnemyShot(origin, targetPos, colorHex, speed = 74, dmg = 14) {
  const mesh = new THREE.Mesh(enemyBoltGeo, new THREE.MeshBasicMaterial({ color: colorHex }));
  mesh.position.copy(origin);
  const dir = new THREE.Vector3().subVectors(targetPos, origin).normalize();
  scene.add(mesh);
  enemyShots.push({ mesh, vel: dir.multiplyScalar(speed), dmg, life: 4.0 });
}

function damagePlayer(amount) {
  if (rollTimer > 0 || gameOver) return;
  shieldDelay = 3.2;
  let rem = amount;
  if (shield > 0) {
    const absorbed = Math.min(shield, rem);
    shield -= absorbed;
    rem -= absorbed;
  }
  if (rem > 0) hp = Math.max(0, hp - rem);
  combo = 1;
  comboTimer = 0;
  shakeTime = 0.28;
  shakeMag = firstPerson ? 0.42 : 0.7;
  hud.flashDamage();
  audio.play('explosion', 0.42, 0.72);

  if (hp <= 0) {
    gameOver = true;
    if (score > best) {
      best = Math.floor(score);
      localStorage.setItem('df_v1_best', String(best));
    }
    if (finalScoreEl) finalScoreEl.textContent = Math.floor(score).toLocaleString();
    if (finalBestEl) finalBestEl.textContent = Math.floor(best).toLocaleString();
    if (gameOverOverlay) gameOverOverlay.style.display = 'grid';
  }
}

function findBestTarget() {
  let bestT = null;
  let bestScore = Infinity;
  for (const e of enemies) {
    if (e.dead || e.group.position.z > -4 || e.group.position.z < -220) continue;
    const dx = e.group.position.x - playerPos.x;
    const dy = e.group.position.y - playerPos.y;
    const dz = Math.abs(e.group.position.z);
    const metric = Math.hypot(dx, dy) * 3.2 + dz * 0.45 - (e.spec.isBoss ? 25 : 0);
    if (metric < bestScore) { bestScore = metric; bestT = e; }
  }
  return bestT;
}

function resetRun() {
  for (const e of enemies) scene.remove(e.group);
  for (const s of playerShots) scene.remove(s.mesh);
  for (const s of enemyShots) scene.remove(s.mesh);
  explosionFx.clear();
  enemies = []; playerShots = []; enemyShots = [];
  activeBoss = null; lockedTarget = null;

  elapsed = 0; score = 0; combo = 1; comboTimer = 0;
  hp = MAX_HP; shield = MAX_SHIELD; shieldDelay = 0;
  missiles = MAX_MISSILES; missileRecharge = 0;
  rollTimer = 0; rollCooldown = 0;
  spawnTimer = 0.75; bossCooldown = 26;
  gameOver = false; paused = false;
  playerPos.set(0, 0, 0);
  aimInput.x = 0; aimInput.y = 0;
  joyInput.x = 0; joyInput.y = 0; joyInput.active = false;
  controlMode = 'neutral';
  if (pauseOverlay) pauseOverlay.style.display = 'none';
  if (gameOverOverlay) gameOverOverlay.style.display = 'none';
}

function launchGame() {
  audio.start();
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
  if (btnGfx) {
    btnGfx.innerHTML = ultraGfx ? '<i></i>ULTRA' : '<i></i>HIGH';
    btnGfx.classList.toggle('on', ultraGfx);
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ultraGfx ? 2 : 1.25));
  scene.environment = ultraGfx && envRT ? envRT.texture : null;
  photoGradePass.enabled = ultraGfx;
  bloomPass.strength = ultraGfx ? (currentRealm.bloomStrength + 0.06) : (currentRealm.bloomStrength * 0.55);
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
document.querySelectorAll('#rosterRow .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#rosterRow .chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    rosterMode = btn.dataset.roster || 'mixed';
  });
});

btnTilt?.addEventListener('click', async () => {
  if (tiltInput.enabled) {
    tiltInput.enabled = false;
    controlMode = 'neutral';
    btnTilt.innerHTML = '<i></i>TILT';
    btnTilt.classList.remove('on');
    return;
  }
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try { if ((await DeviceOrientationEvent.requestPermission()) !== 'granted') return; } catch { return; }
  }
  tiltInput.enabled = true;
  controlMode = 'tilt';
  btnTilt.innerHTML = '<i></i>TILT';
  btnTilt.classList.add('on');
});
window.addEventListener('deviceorientation', (e) => {
  if (!tiltInput.enabled) return;
  tiltInput.x = THREE.MathUtils.clamp((e.gamma || 0) / 28, -1, 1);
  tiltInput.y = -THREE.MathUtils.clamp(((e.beta || 35) - 35) / 28, -1, 1);
});

window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') {
    lastTouchMs = Date.now();
    aimInput.x = 0; aimInput.y = 0;
    if (controlMode === 'mouse') controlMode = 'neutral';
  }
}, { passive: true });
window.addEventListener('mousemove', (e) => {
  if (!started || paused || joyInput.active || tiltInput.enabled) return;
  if (Date.now() - lastTouchMs < 900) return;
  if (e.target && e.target.closest && e.target.closest('button, .overlay, #joypad, #weaponPod, #hudTopLeft, #cockpitDeck')) return;
  controlMode = 'mouse';
  aimInput.x = (e.clientX / window.innerWidth) * 2 - 1;
  aimInput.y = -((e.clientY / window.innerHeight) * 2 - 1);
});
window.addEventListener('mousedown', (e) => {
  if (!started || paused || gameOver || e.target.closest('button, .overlay, #joypad, #weaponPod')) return;
  if (e.button === 2) fireInfernoNova();
  else firingLaser = true;
});
window.addEventListener('mouseup', () => { firingLaser = false; });
window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space') firingLaser = true;
  if (e.code === 'KeyM') fireInfernoNova();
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
  if (e.code === 'Space') firingLaser = false;
});

const bindHold = (el, onDown, onUp) => {
  if (!el) return;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); onDown(); });
  el.addEventListener('pointerup', (e) => { e.preventDefault(); onUp?.(); });
  el.addEventListener('pointercancel', () => onUp?.());
};
bindHold(btnLaser, () => { firingLaser = true; }, () => { firingLaser = false; });
bindHold(btnMissile, () => fireInfernoNova());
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

  const scrollSpeed = started && !paused && !gameOver ? 82 : 38;
  for (const tile of floorTiles) {
    tile.position.z += scrollSpeed * dt;
    if (tile.position.z > 140) tile.position.z -= 720;
  }
  for (const seg of canyonWalls) {
    seg.position.z += scrollSpeed * dt;
    if (seg.position.z > 60) seg.position.z -= 14 * 52;
  }
  if (emberPoints) {
    const pos = emberPoints.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let z = pos.getZ(i) + scrollSpeed * 1.45 * dt;
      if (z > 25) z = -500;
      pos.setZ(i, z);
    }
    pos.needsUpdate = true;
  }

  const rollBoost = rollTimer > 0 ? 2.1 : 1.0;
  if (nebulaField) nebulaField.update(dt, scrollSpeed * rollBoost, ultraGfx);
  if (warpStreaks) warpStreaks.update(dt, scrollSpeed, rollBoost);
  if (keyStarFlare) keyStarFlare.update(now * 0.001, ultraGfx);
  photoGradePass.uniforms.uTime.value = now * 0.001;
  photoGradePass.uniforms.uWarpBoost.value = rollTimer > 0 ? (rollTimer / 0.65) : 0.0;
  explosionLights.update(dt);

  if (!started) {
    const t = now * 0.001;
    camera.position.set(Math.sin(t * 0.7) * 2.5, Math.cos(t * 1.1) * 0.8 + 0.6, 0);
    camera.rotation.set(0, 0, -Math.cos(t * 0.7) * 0.08);
    if (riderRig) riderRig.update(dt, -Math.cos(t * 0.7) * 0.4, 0, t);
    composer.render();
    return;
  }

  if (paused || gameOver) {
    composer.render();
    return;
  }

  elapsed += dt;
  hud.tick(dt);

  laserCooldown = Math.max(0, laserCooldown - dt);
  rollCooldown = Math.max(0, rollCooldown - dt);
  if (rollTimer > 0) rollTimer = Math.max(0, rollTimer - dt);

  if (missiles < MAX_MISSILES) {
    missileRecharge += dt;
    if (missileRecharge >= 4.0) { missileRecharge = 0; missiles += 1; }
  }
  if (shieldDelay > 0) shieldDelay -= dt;
  else if (shield < MAX_SHIELD) shield = Math.min(MAX_SHIELD, shield + 12 * dt);

  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) combo = 1;
  }

  let ix = joyInput.active ? joyInput.x : (tiltInput.enabled ? tiltInput.x : (controlMode === 'mouse' ? aimInput.x : 0));
  let iy = joyInput.active ? joyInput.y : (tiltInput.enabled ? tiltInput.y : (controlMode === 'mouse' ? aimInput.y : 0));
  if (keys.has('KeyA') || keys.has('ArrowLeft')) { ix = -1; controlMode = 'keys'; }
  if (keys.has('KeyD') || keys.has('ArrowRight')) { ix = 1; controlMode = 'keys'; }
  if (keys.has('KeyW') || keys.has('ArrowUp')) { iy = 1; controlMode = 'keys'; }
  if (keys.has('KeyS') || keys.has('ArrowDown')) { iy = -1; controlMode = 'keys'; }

  const targetX = THREE.MathUtils.clamp(ix * 31, -31, 31);
  const targetY = THREE.MathUtils.clamp(iy * 13.5, -10.5, 14.5);
  playerPos.x = THREE.MathUtils.lerp(playerPos.x, targetX, Math.min(1, dt * 10.5));
  playerPos.y = THREE.MathUtils.lerp(playerPos.y, targetY, Math.min(1, dt * 10.5));

  const bankZ = THREE.MathUtils.clamp((playerPos.x - targetX) * 0.085, -0.7, 0.7);
  const pitchX = THREE.MathUtils.clamp((targetY - playerPos.y) * 0.06, -0.4, 0.4);
  const rollAngle = rollTimer > 0 ? rollDir * (1 - rollTimer / 0.65) * Math.PI * 2 : 0;

  headLight.position.set(playerPos.x, playerPos.y + 2, playerPos.z - 22);

  let sx = 0, sy = 0;
  if (shakeTime > 0) {
    shakeTime -= dt;
    sx = (Math.random() - 0.5) * shakeMag;
    sy = (Math.random() - 0.5) * shakeMag;
  }

  const targetFov = rollTimer > 0 ? 78 : 68;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 11));
    camera.updateProjectionMatrix();
  }

  if (firstPerson) {
    camera.position.set(playerPos.x + sx, playerPos.y + sy, playerPos.z);
    camera.rotation.set(pitchX * 0.35, 0, bankZ * 0.32 + rollAngle);
    if (riderRig) riderRig.update(dt, bankZ, pitchX, elapsed, shield / MAX_SHIELD, rollTimer);
  } else {
    heroDragon.position.copy(playerPos);
    heroDragon.rotation.set(pitchX, 0, bankZ + rollAngle);
    if (heroDragon.userData.wings) updateWingRig(heroDragon.userData.wings, elapsed, rollTimer > 0 ? 11.0 : 5.4, 0.46, 0);
    if (heroDragon.userData.spine) updateSpineRig(heroDragon.userData.spine, elapsed, 4.2, 0.22, 0.14);
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, playerPos.x * 0.68, dt * 6) + sx;
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, playerPos.y * 0.62 + 3.0, dt * 6) + sy;
    camera.position.z = 11.0;
    camera.lookAt(playerPos.x * 0.35, playerPos.y * 0.3, -45);
  }

  if (firingLaser) fireBreath();

  const phase = getPhaseInfo(elapsed);
  spawnTimer -= dt;
  if (spawnTimer <= 0 && enemies.length < phase.maxEnemies) {
    spawnTimer = phase.rate * (0.75 + Math.random() * 0.5);
    spawnEnemy(pickEnemyType());
  }

  bossCooldown -= dt;
  if (bossCooldown <= 0 && (!activeBoss || activeBoss.dead)) {
    bossCooldown = 36;
    const bossPool = rosterMode === 'armada' ? ['zeppelin'] : (rosterMode === 'beasts' ? ['ignis', 'hydra'] : ['ignis', 'hydra', 'zeppelin']);
    const bossType = bossPool[bossIndex % bossPool.length];
    bossIndex++;
    spawnEnemy(bossType);
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dead) { enemies.splice(i, 1); continue; }
    e.age += dt;
    const pos = e.group.position;

    if (e.type === 'firebomb') {
      const toPlayer = new THREE.Vector3().subVectors(playerPos, pos).normalize();
      pos.addScaledVector(toPlayer, e.spec.speed * dt);
      e.group.lookAt(playerPos);
    } else if (e.spec.isBoss) {
      if (pos.z < -62) pos.z += e.spec.speed * 1.6 * dt;
      else pos.z = -62 + Math.sin(e.age * 0.7) * 10;
      const prevX = pos.x;
      pos.x = Math.sin(e.age * e.swayFreq) * e.swayAmpX;
      pos.y = 1.5 + Math.sin(e.age * e.swayFreq * 1.6) * e.swayAmpY;
      e.group.rotation.z = THREE.MathUtils.clamp((prevX - pos.x) * 0.35, -0.45, 0.45);
    } else {
      pos.z += e.spec.speed * dt;
      const prevX = pos.x;
      pos.x = THREE.MathUtils.clamp(e.anchorX + Math.sin(e.age * e.swayFreq) * e.swayAmpX, -26.5, 26.5);
      pos.y = THREE.MathUtils.clamp(e.anchorY + Math.cos(e.age * e.swayFreq * 1.2) * e.swayAmpY, -8.0, 13.5);
      e.group.rotation.z = THREE.MathUtils.clamp((prevX - pos.x) * 0.42, -0.75, 0.75);
    }

    if (e.rig.wings) updateWingRig(e.rig.wings, e.age, e.type === 'ignis' ? 3.2 : 5.6, 0.44, i);
    if (e.rig.tentacles) updateTentacleRig(e.rig.tentacles, e.age, 4.0, 0.28, e.chargeTime);
    if (e.rig.spine) updateSpineRig(e.rig.spine, e.age, 3.8, 0.26, 0.16);
    if (e.rig.jaws) updateJawRig(e.rig.jaws, e.age, e.chargeTime);
    if (e.rig.turrets) updateTurretAim(e.rig.turrets, playerPos);
    if (e.rig.spinners) for (const sp of e.rig.spinners) sp.rotation.z += dt * 7.5;
    if (e.bioNodes && e.bioNodes.length) {
      for (let bn = 0; bn < e.bioNodes.length; bn++) {
        e.bioNodes[bn].scale.setScalar(0.82 + Math.sin(e.age * 7 - bn * 0.8) * 0.3);
      }
    }
    if (e.hitFlash > 0 && e.hitShell) {
      e.hitFlash = Math.max(0, e.hitFlash - dt * 9.5);
      e.hitShell.material.opacity = e.hitFlash * 0.62;
    }

    if (e.type !== 'firebomb' && pos.z > -155 && pos.z < -18) {
      e.fireTimer -= dt;
      if (e.fireTimer < 0.65 && e.fireTimer > 0) {
        e.chargeTime = 1 - e.fireTimer / 0.65;
        if (e.chargeCore) {
          e.chargeCore.material.opacity = e.chargeTime * 0.92;
          e.chargeCore.scale.setScalar(0.3 + e.chargeTime * 1.4);
        }
      } else if (e.fireTimer <= 0) {
        e.fireTimer = e.spec.fireRate * (0.8 + Math.random() * 0.45);
        e.chargeTime = 0;
        if (e.chargeCore) e.chargeCore.material.opacity = 0;

        const origin = pos.clone().add(new THREE.Vector3(0, 0, 2.2));
        if (e.type === 'zeppelin' || e.type === 'galleon') {
          if (e.type === 'zeppelin') spawnEnemy('firebomb', pos.clone().add(new THREE.Vector3(Math.random() < 0.5 ? -3 : 3, -1, 4)));
          spawnEnemyShot(origin, playerPos, 0xff8822, 76, 14);
        } else if (e.type === 'ignis' || e.type === 'hydra') {
          for (const ox of [-3.4, 0, 3.4]) {
            spawnEnemyShot(origin, playerPos.clone().add(new THREE.Vector3(ox, 0, 0)), currentRealm.enemyBoltColor, 72, 13);
          }
        } else {
          spawnEnemyShot(origin, playerPos, currentRealm.enemyBoltColor, 74, 11);
        }
      }
    }

    if (pos.distanceTo(playerPos) < e.spec.radius + 1.35) {
      damagePlayer(e.type === 'firebomb' ? 22 : 18);
      if (!e.spec.isBoss) {
        spawnExplosion(pos, 0xff6622, 1.15);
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

  for (let i = playerShots.length - 1; i >= 0; i--) {
    const s = playerShots[i];
    s.life -= dt;
    if (s.homing && s.target && !s.target.dead) {
      const desired = new THREE.Vector3().subVectors(s.target.group.position, s.mesh.position).normalize().multiplyScalar(142);
      s.vel.lerp(desired, Math.min(1, dt * 8.5));
      s.mesh.lookAt(s.target.group.position);
    }
    s.mesh.position.addScaledVector(s.vel, dt);

    let hit = false;
    for (let j = enemies.length - 1; j >= 0; j--) {
      const e = enemies[j];
      if (e.dead) continue;
      if (s.mesh.position.distanceTo(e.group.position) < e.spec.radius + (s.homing ? 1.5 : 1.0)) {
        e.hp -= s.dmg;
        hit = true;
        if (e.hp <= 0) {
          e.dead = true;
          const pts = e.spec.score * combo;
          score += pts;
          combo = Math.min(8, combo + 1);
          comboTimer = 4.2;
          hud.flashHit(true);
          hud.pushKill(e.spec.name, pts);
          spawnExplosion(e.group.position, currentRealm.breathColor, e.spec.isBoss ? 2.4 : 1.25, e.spec.isBoss);
          audio.play('explosion', e.spec.isBoss ? 0.65 : 0.42, e.spec.isBoss ? 0.62 : 0.95);
          if (e.spec.isBoss) { shakeTime = 0.45; shakeMag = firstPerson ? 0.65 : 1.1; activeBoss = null; }
          scene.remove(e.group);
          enemies.splice(j, 1);
        } else {
          hud.flashHit(false);
          e.hitFlash = 1.0;
          spawnExplosion(s.mesh.position, currentRealm.breathColor, 0.44);
        }
        break;
      }
    }
    if (hit || s.life <= 0) { scene.remove(s.mesh); playerShots.splice(i, 1); }
  }

  for (let i = enemyShots.length - 1; i >= 0; i--) {
    const s = enemyShots[i];
    s.life -= dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    if (s.mesh.position.distanceTo(playerPos) < 1.55) {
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

  lockedTarget = findBestTarget();
  hud.updateStats({
    score, best, combo, phaseName: phase.name,
    hp, maxHp: MAX_HP, shield, maxShield: MAX_SHIELD,
    rollReadyPct: 1 - rollCooldown / 2.6, missiles, heat: riderRig ? riderRig.heat : 0, rolling: rollTimer > 0
  });
  hud.updateTargetLock(lockedTarget, camera, playerPos, window.innerWidth, window.innerHeight);
  hud.updateBossBar(activeBoss);
  hud.updateRadar(dt, playerPos, enemies, currentRealm.accentCss);

  composer.render();
}

requestAnimationFrame(animate);
