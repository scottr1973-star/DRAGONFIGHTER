// DRAGON FIGHTER v10.0 — Realm-Pure Streaming Open World, Close-Quarters Combat & PWA Edition
// - Fixed Right Joystick in BOTH 1st-Person (free-look & foot turn) and 3rd-Person
// - Strict 1-theme-per-world architecture (ZERO cross-pollination) with memory-saving Realm Border Transition Scene
// - Dynamic ROLL <-> JUMP button (Roll in flight, Jump on foot/crawl)
// - Photorealistic Realm Warrior NPCs, 90-second (1.5 min) persistent battles, gruesome close-up blood/splatter VFX
// - Photorealistic Melee Weapons + Discoverable Realm-Matched Bows & 3D Arrows
// - 7 actively soaring sky dragons + 2 perched dragons per realm
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import { DragonAudio } from '../audio/DragonAudio.js';
import { createPhotoGradePass } from '../graphics/photoGradePass.js';
import { FireballVfxManager } from '../graphics/fireballFx.js';
import { VolumetricExplosionManager } from '../graphics/explosionFx.js';
import { DRAGON_SPECIES, DRAGON_ACCESSORIES, getSpeciesById, getAccessoryById } from './DragonCatalog.js';
import { OpenWorldBuilder, getTerrainHeight, WATER_LEVEL, REALM_WORLD_DEFS } from './OpenWorldBuilder.js?v=10.2';
import { DragonActorFactory, animateOpenWorldDragon, WildDragonManager } from './DragonActors.js?v=10.2';
import { CombatSystem } from './CombatSystem.js?v=10.2';

// Register PWA Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// DOM Elements
const canvas = document.getElementById('game');
const mmCanvas = document.getElementById('minimap');
const mmCtx = mmCanvas.getContext('2d');
const mountNameEl = document.getElementById('mountName');
const modeBadgeEl = document.getElementById('modeBadge');
const goldValEl = document.getElementById('goldVal');
const locInfoEl = document.getElementById('locInfo');
const interactPrompt = document.getElementById('interactPrompt');
const toastEl = document.getElementById('toast');
const touchControls = document.getElementById('touchControls');
const marketModal = document.getElementById('marketModal');
const marketGrid = document.getElementById('marketGrid');
const mkGoldEl = document.getElementById('mkGold');
const tabDragons = document.getElementById('tabDragons');
const tabAccessories = document.getElementById('tabAccessories');
const welcomeOverlay = document.getElementById('welcomeOverlay');
const btnCam = document.getElementById('btnCam');
const realmChips = Array.from(document.querySelectorAll('#realmBar .r-chip'));
const weaponHandWrap = document.getElementById('weaponHandWrap');
const weaponHandImg = document.getElementById('weaponHandImg');
const weaponHudPill = document.getElementById('weaponHudPill');
const battleBanner = document.getElementById('battleBanner');
const bloodFlash = document.getElementById('bloodFlash');
const footCrosshair = document.getElementById('footCrosshair');
const realmTransition = document.getElementById('realmTransition');
const rtTitle = document.getElementById('rtTitle');
const rtSub = document.getElementById('rtSub');

// Three.js Renderer + Post-Processing
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.12, 5500);
scene.add(camera);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.30, 0.58, 0.82);
composer.addPass(bloomPass);
const photoGradePass = createPhotoGradePass(window.innerWidth, window.innerHeight);
photoGradePass.uniforms.uVignette.value = 0.10;
photoGradePass.uniforms.uContrast.value = 1.08;
photoGradePass.uniforms.uSaturation.value = 1.16;
composer.addPass(photoGradePass);

const audio = new DragonAudio();
const texLoader = new THREE.TextureLoader();
const gltfLoader = new GLTFLoader();

const world = new OpenWorldBuilder(scene, texLoader, gltfLoader, renderer);
const actorFactory = new DragonActorFactory(gltfLoader, texLoader);
const wildManager = new WildDragonManager(scene, actorFactory);

const fireballVfx = new FireballVfxManager(scene);
const explosions = new VolumetricExplosionManager(scene, null);

// Persistent Profile
const SAVE_KEY = 'dragon_fighter_openworld_v8';
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    gold: 600,
    ownedDragons: ['crimson_highland'],
    activeDragonId: 'crimson_highland',
    ownedAccessories: [],
    equippedAccessories: [],
  };
}
const profile = loadSave();
function saveProfile() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(profile)); } catch {}
}

// Game State
const state = {
  started: false,
  transitioning: false,
  marketOpen: false,
  marketTab: 'dragons',
  touchVisible: false,
  firstPerson: false,
  realmId: 'european',
  mode: 'FLY', // 'FLY' | 'CRAWL' | 'FOOT'
  camYaw: 0,
  camPitch: 0.20,
  fpLookYaw: 0,   // 1st-person free-look offset while riding dragon!
  fpLookPitch: 0,
  dragonPos: new THREE.Vector3(185, 36, 230),
  dragonYaw: Math.PI,
  dragonPitch: 0,
  dragonRoll: 0,
  dragonSpeed: 0,
  rollTimer: 0,
  rollDuration: 0.65,
  rollDir: 1,
  riderPos: new THREE.Vector3(185, 14, 210),
  riderYaw: Math.PI,
  riderVelY: 0,
  riderGrounded: true,
  riderWalkPhase: 0,
  breathing: false,
  fireballs: [],
  fireCd: 0,
  novaCd: 0,
  keys: Object.create(null),
  stickMove: { x: 0, y: 0 },
  stickLook: { x: 0, y: 0 },
  touchBoost: false,
  touchFireL: false,
  touchFireR: false,
  draggingLook: false,
  lastMouseX: 0,
  lastMouseY: 0,
  currentInteract: null,
  portalCooldown: 0,
};

let activeDragonRig = null;
const walkableRider = actorFactory.createWalkableRider();

// v11.0 FULL-MOTION 3D FIRST-PERSON ARTICULATED ARMORED ARM + FORGED WEAPON + BUCKLER RIG
function createFirstPersonWeaponRig() {
  const root = new THREE.Group();
  root.visible = false;

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd4df, roughness: 0.24, metalness: 0.90 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x3a414c, roughness: 0.38, metalness: 0.82 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.26, metalness: 0.88, emissive: 0x3a2404, emissiveIntensity: 0.25 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x4b2c1a, roughness: 0.84, metalness: 0.05 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1f, roughness: 0.78, metalness: 0.06 });
  const jadeMat = new THREE.MeshStandardMaterial({ color: 0x2ec492, roughness: 0.28, metalness: 0.55, emissive: 0x0b402c, emissiveIntensity: 0.35 });
  const obsidianMat = new THREE.MeshStandardMaterial({ color: 0x181a24, roughness: 0.16, metalness: 0.85 });

  // Soft dedicated rim light on the camera so the forged steel & armor plates gleam naturally
  const fpLight = new THREE.PointLight(0xfff4e0, 1.4, 3.2, 1.5);
  fpLight.position.set(0.15, 0.32, -0.18);
  root.add(fpLight);

  // RIGHT ARM PIVOT (shoulder/elbow origin for explosive 3-phase cleave swing!)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.42, -0.38, -0.46);
  root.add(rightArmPivot);

  // Upper chainmail/cloth sleeve extending back off-camera
  const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.42, 12), darkSteelMat);
  upperArm.rotation.x = Math.PI * 0.44;
  upperArm.position.set(0.06, -0.05, 0.24);
  rightArmPivot.add(upperArm);

  // Sculpted steel elbow couter / pauldron accent
  const elbowGuard = new THREE.Mesh(new THREE.SphereGeometry(0.076, 12, 10), steelMat);
  elbowGuard.scale.set(1.0, 0.85, 1.15);
  elbowGuard.position.set(0.03, -0.04, 0.06);
  rightArmPivot.add(elbowGuard);

  // Forged steel vambrace (forearm armor) with gold wrist trim
  const vambrace = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.066, 0.32, 12), steelMat);
  vambrace.rotation.x = Math.PI * 0.48;
  vambrace.position.set(0.0, 0.0, -0.10);
  rightArmPivot.add(vambrace);

  const wristTrim = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.011, 8, 16), goldMat);
  wristTrim.position.set(0.0, 0.01, -0.23);
  rightArmPivot.add(wristTrim);

  // Articulated armored gauntlet & fingers gripping weapon hilt
  const gauntlet = new THREE.Group();
  gauntlet.position.set(0.0, 0.02, -0.29);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.088, 0.115), darkSteelMat);
  const knucklePlate = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.032, 0.065), steelMat);
  knucklePlate.position.set(0, 0.045, -0.02);
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.075), steelMat);
  thumb.position.set(-0.055, 0.015, -0.015);
  thumb.rotation.y = 0.45;
  gauntlet.add(palm, knucklePlate, thumb);
  rightArmPivot.add(gauntlet);

  // WEAPON MOUNT inside the gauntlet grip
  const weaponHolder = new THREE.Group();
  weaponHolder.position.set(0, 0.02, -0.02);
  gauntlet.add(weaponHolder);

  // 1. European Royal Steel Broadsword
  const swordGrp = new THREE.Group();
  const sGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.24, 10), leatherMat);
  const sPommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), goldMat);
  sPommel.position.y = -0.14;
  const sGuard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.045), goldMat);
  sGuard.position.y = 0.13;
  const sBlade = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.88, 0.016), steelMat);
  sBlade.position.y = 0.58;
  const sFuller = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.66, 0.020), darkSteelMat);
  sFuller.position.y = 0.52;
  const sTip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.16, 4), steelMat);
  sTip.rotation.y = Math.PI / 4;
  sTip.scale.set(1.0, 1.0, 0.35);
  sTip.position.y = 1.10;
  swordGrp.add(sGrip, sPommel, sGuard, sBlade, sFuller, sTip);
  swordGrp.rotation.x = -0.35;
  weaponHolder.add(swordGrp);

  // 2. Nordic Runic Battleaxe
  const axeGrp = new THREE.Group();
  const aShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.96, 10), woodMat);
  aShaft.position.y = 0.36;
  const aHeadL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.024), steelMat);
  aHeadL.position.set(-0.12, 0.72, 0);
  aHeadL.rotation.z = 0.18;
  const aHeadR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.20, 0.024), steelMat);
  aHeadR.position.set(0.10, 0.72, 0);
  aHeadR.rotation.z = -0.18;
  const aCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.14, 10), goldMat);
  aCollar.position.y = 0.72;
  axeGrp.add(aShaft, aHeadL, aHeadR, aCollar);
  axeGrp.rotation.x = -0.32;
  axeGrp.visible = false;
  weaponHolder.add(axeGrp);

  // 3. Chinese Imperial Jade Guandao
  const guandaoGrp = new THREE.Group();
  const gShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.022, 1.05, 10), goldMat);
  gShaft.position.y = 0.38;
  const gBlade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.54, 0.018), jadeMat);
  gBlade.position.set(0.03, 0.95, 0);
  gBlade.rotation.z = -0.12;
  guandaoGrp.add(gShaft, gBlade);
  guandaoGrp.rotation.x = -0.30;
  guandaoGrp.visible = false;
  weaponHolder.add(guandaoGrp);

  // 4. Aztec Obsidian Macuahuitl
  const macuaGrp = new THREE.Group();
  const mCore = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.88, 0.028), woodMat);
  mCore.position.y = 0.44;
  macuaGrp.add(mCore);
  for (let t = 0; t < 5; t++) {
    const tL = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.09, 0.016), obsidianMat);
    tL.position.set(-0.062, 0.24 + t * 0.14, 0);
    const tR = tL.clone();
    tR.position.x = 0.062;
    macuaGrp.add(tL, tR);
  }
  macuaGrp.rotation.x = -0.35;
  macuaGrp.visible = false;
  weaponHolder.add(macuaGrp);

  // 5. 3D Recurve Warbow + Nocked Arrow
  const bowGrp = new THREE.Group();
  const bowArc = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.022, 8, 20, Math.PI * 0.92), woodMat);
  bowArc.rotation.z = -Math.PI * 0.46;
  bowArc.position.set(-0.12, 0.14, -0.12);
  const bowStr = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.84, 6), steelMat);
  bowStr.position.set(-0.12, 0.14, 0.02);
  const nockedArrow = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.68, 8), goldMat);
  nockedArrow.rotation.x = Math.PI / 2;
  nockedArrow.position.set(-0.12, 0.14, -0.22);
  bowGrp.add(bowArc, bowStr, nockedArrow);
  bowGrp.visible = false;
  weaponHolder.add(bowGrp);

  // LEFT ARM + HERALDIC STEEL BUCKLER SHIELD
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.46, -0.44, -0.52);
  const lVambrace = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.062, 0.30, 12), darkSteelMat);
  lVambrace.rotation.x = Math.PI * 0.48;
  lVambrace.position.set(0, 0, -0.06);
  const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.028, 16), steelMat);
  buckler.rotation.x = Math.PI * 0.5;
  buckler.rotation.z = 0.25;
  buckler.position.set(0.06, 0.05, -0.22);
  const bucklerBoss = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), goldMat);
  bucklerBoss.position.set(0.06, 0.05, -0.24);
  leftArmPivot.add(lVambrace, buckler, bucklerBoss);
  root.add(leftArmPivot);

  // 3D GLOWING CRESCENT STEEL SLASH TRAIL
  const slashArc = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.56, 24, 1, -0.4, Math.PI * 0.85),
    new THREE.MeshBasicMaterial({
      color: 0xe8f6ff, transparent: true, opacity: 0.0, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  slashArc.position.set(0.02, -0.04, -0.82);
  slashArc.rotation.z = 0.55;
  root.add(slashArc);

  camera.add(root);
  return {
    root, rightArmPivot, leftArmPivot, slashArc,
    weapons: { european: swordGrp, nordic: axeGrp, chinese: guandaoGrp, aztec: macuaGrp, bow: bowGrp },
    setWeapon(realmId, isBow) {
      Object.values(this.weapons).forEach((w) => { w.visible = false; });
      if (isBow) this.weapons.bow.visible = true;
      else (this.weapons[realmId] || this.weapons.european).visible = true;
    },
  };
}
const fpWeaponRig = createFirstPersonWeaponRig();
walkableRider.root.visible = false;
scene.add(walkableRider.root);

const _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpQuat = new THREE.Quaternion();
const _tmpVec = new THREE.Vector3();
const _tmpCamPos = new THREE.Vector3();
const _tmpLook = new THREE.Vector3();

// Toast Helper
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2900);
}

let bloodFlashTimer = null;
function triggerBloodFlash() {
  if (!bloodFlash) return;
  bloodFlash.classList.add('show');
  if (bloodFlashTimer) clearTimeout(bloodFlashTimer);
  bloodFlashTimer = setTimeout(() => bloodFlash.classList.remove('show'), 260);
}

// Close-Quarters Combat System (Photorealistic NPCs, 90s Battles, Weapons, Bows & Arrows, Gore VFX)
const combat = new CombatSystem(scene, texLoader, audio, {
  showToast,
  addGold: (amt) => {
    profile.gold += amt;
    saveProfile();
    goldValEl.textContent = profile.gold;
  },
  onPlayerDamaged: () => {
    triggerBloodFlash();
    updateWeaponHud();
  },
  onWeaponChanged: () => updateWeaponHud(),
  onBattleStatus: (engagedCount, remainSec) => {
    if (!battleBanner) return;
    if (engagedCount > 0 && remainSec > 0.5) {
      const m = Math.floor(remainSec / 60);
      const s = Math.floor(remainSec % 60).toString().padStart(2, '0');
      battleBanner.textContent = `⚔️ BATTLE ACTIVE • ${engagedCount} ENEM${engagedCount > 1 ? 'IES' : 'Y'} • ${m}:${s}`;
      battleBanner.classList.remove('hidden');
    } else {
      battleBanner.classList.add('hidden');
    }
  },
});

function updateWeaponHud() {
  const ws = combat.getWeaponHudState();
  const onFoot = state.mode === 'FOOT';
  if (weaponHandWrap) {
    // v11.0: Hide legacy flat 2D PNG when 3D articulated armored arm rig is active in 1st-person!
    weaponHandWrap.classList.add('hidden');
  }
  if (fpWeaponRig) {
    fpWeaponRig.setWeapon(state.realmId, ws.equippedSlot === 'bow' && ws.hasBow);
    fpWeaponRig.root.visible = onFoot && state.firstPerson;
  }
  if (footCrosshair) {
    footCrosshair.classList.toggle('hidden', !onFoot);
  }
  if (weaponHudPill) {
    if (onFoot) {
      const wLabel = ws.equippedSlot === 'bow' && ws.hasBow
        ? `🏹 ${ws.bowName} (${ws.arrowsCount})`
        : `⚔️ ${ws.meleeName}`;
      weaponHudPill.textContent = `♥ ${ws.playerHp} • ${wLabel}`;
      weaponHudPill.classList.remove('hidden');
    } else {
      weaponHudPill.classList.add('hidden');
    }
  }
}

function getEffectiveStats() {
  const spec = getSpeciesById(profile.activeDragonId);
  let speedBonus = 0, fireBonus = 0, goldMult = 1.0;
  for (const accId of profile.equippedAccessories) {
    const a = getAccessoryById(accId);
    if (!a) continue;
    speedBonus += a.speedBonus || 0;
    fireBonus += a.fireBonus || 0;
    if (a.id === 'tail_banner') goldMult += 0.25;
  }
  return {
    spec,
    flySpeed: spec.speed + speedBonus,
    crawlSpeed: spec.crawlSpeed + speedBonus * 0.35,
    firePower: spec.firePower + fireBonus,
    goldMult,
  };
}

function syncFirstPersonVisibility() {
  if (activeDragonRig && activeDragonRig.riderSeatMesh) {
    activeDragonRig.riderSeatMesh.visible = (state.mode !== 'FOOT') && !state.firstPerson;
  }
  walkableRider.root.visible = (state.mode === 'FOOT') && !state.firstPerson;
  if (fpWeaponRig) fpWeaponRig.root.visible = (state.mode === 'FOOT') && state.firstPerson;
}

async function mountDragonSpecies(speciesId) {
  const prevPos = activeDragonRig ? activeDragonRig.root.position.clone() : state.dragonPos.clone();
  const prevYaw = state.dragonYaw;
  if (activeDragonRig) scene.remove(activeDragonRig.root);
  profile.activeDragonId = speciesId;
  saveProfile();
  activeDragonRig = await actorFactory.createDragonInstance(speciesId, profile.equippedAccessories);
  activeDragonRig.root.position.copy(prevPos);
  activeDragonRig.root.rotation.y = prevYaw;
  syncFirstPersonVisibility();
  scene.add(activeDragonRig.root);
  mountNameEl.textContent = getSpeciesById(speciesId).name;
}

// Initialize starter realm encounters & soaring sky dragons
mountDragonSpecies(profile.activeDragonId);
wildManager.spawnWildDragons('european');
combat.spawnRealmEncounters('european', REALM_WORLD_DEFS.european.landmarks);

// --- CINEMATIC MEMORY-SAVING REALM TRANSITION SCENE ---
function transitionToRealm(realmId) {
  if (state.transitioning || realmId === state.realmId) return;
  const targetDef = REALM_WORLD_DEFS[realmId] || REALM_WORLD_DEFS.european;
  state.transitioning = true;
  state.portalCooldown = 4.0;

  if (rtTitle) rtTitle.textContent = targetDef.title.toUpperCase();
  if (rtSub) rtSub.textContent = `Loading ${targetDef.subtitle}…`;
  realmTransition?.classList.remove('hidden');
  requestAnimationFrame(() => realmTransition?.classList.add('active'));

  setTimeout(() => {
    // Unload previous world (frees RAM/VRAM!) and build theme-pure destination world
    const def = world.loadRealmWorld(realmId);
    state.realmId = def.id;
    realmChips.forEach((chip) => chip.classList.toggle('active', chip.dataset.realm === def.id));

    // Respawn player cleanly above the new realm's valley settlement
    state.dragonPos.set(185, 38, 235);
    state.dragonYaw = Math.PI;
    state.dragonPitch = 0;
    state.dragonRoll = 0;
    state.fpLookYaw = 0;
    state.fpLookPitch = 0;
    if (state.mode === 'FOOT') {
      const gy = Math.max(WATER_LEVEL + 0.5, getTerrainHeight(185, 225));
      state.riderPos.set(185, gy, 225);
      state.dragonPos.set(192, gy + 1.3, 222);
    }

    // Stream realm-pure wild sky dragons & warrior NPCs + bow/arrows
    wildManager.spawnWildDragons(def.id);
    combat.spawnRealmEncounters(def.id, def.landmarks);
    updateWeaponHud();

    setTimeout(() => {
      realmTransition?.classList.remove('active');
      setTimeout(() => {
        realmTransition?.classList.add('hidden');
        state.transitioning = false;
        showToast(`Arrived in ${def.title}`);
      }, 360);
    }, 450);
  }, 380);
}

// --- 1ST-PERSON / 3RD-PERSON CAMERA TOGGLE ---
function toggleCameraView() {
  state.firstPerson = !state.firstPerson;
  state.fpLookYaw = 0;
  state.fpLookPitch = 0;
  syncFirstPersonVisibility();
  if (btnCam) {
    btnCam.textContent = state.firstPerson ? '1ST POV' : '3RD CAM';
    btnCam.classList.toggle('on', state.firstPerson);
  }
  showToast(state.firstPerson ? '1st-Person POV (Right Stick looks around!)' : '3rd-Person Chase Camera');
}

// --- DYNAMIC ROLL (IN FLIGHT) / JUMP (ON FOOT OR CRAWL) ---
function triggerRollOrJump() {
  if (state.mode === 'FOOT') {
    if (state.riderGrounded) {
      state.riderVelY = 9.2;
      state.riderGrounded = false;
      audio.play('flap', 0.35, 1.55);
    }
    return;
  }
  if (state.mode === 'CRAWL') {
    toggleLandOrTakeoff();
    return;
  }
  // FLY mode -> 360° Wing Barrel Roll!
  if (state.rollTimer > 0) return;
  const moveR = (state.keys['KeyD'] ? 1 : 0) - (state.keys['KeyA'] ? 1 : 0) + state.stickMove.x;
  state.rollDir = moveR < -0.1 ? 1 : -1;
  state.rollTimer = state.rollDuration;
  state.dragonSpeed += 18;
  audio.play('flap', 0.68, 1.18);
  showToast('Wing Barrel Roll!');
}

// --- VOLUMETRIC DRAGONFIRE & INFERNO NOVA ---
function spawnDragonFireball(kind = 'breath') {
  if (!activeDragonRig) return;
  const { spec, firePower } = getEffectiveStats();
  const isNova = kind === 'nova';
  const yaw = state.dragonYaw + (state.firstPerson ? state.fpLookYaw : 0);
  const pitch = state.dragonPitch + (state.firstPerson ? state.fpLookPitch : 0);
  const fwd = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).normalize();
  const start = state.dragonPos.clone().addScaledVector(fwd, isNova ? 5.5 : 4.8);
  start.y += 0.9;

  const mesh = fireballVfx.createFireball(isNova ? 'nova' : 'breath', state.realmId, spec.breathColor);
  mesh.position.copy(start);
  mesh.scale.setScalar((isNova ? 1.55 : 0.92) * Math.sqrt(firePower));
  mesh.lookAt(start.clone().add(fwd));
  scene.add(mesh);

  state.fireballs.push({
    mesh,
    kind,
    colorHex: spec.breathColor,
    vel: fwd.multiplyScalar((isNova ? 96 : 84) + state.dragonSpeed),
    life: isNova ? 2.6 : 1.55,
    scale: isNova ? 2.1 : 1.05,
  });

  if (isNova) audio.play('nova', 0.62, 1.0);
}

function triggerNovaOrSwitchWeapon() {
  if (state.mode === 'FOOT') {
    combat.toggleWeapon();
    return;
  }
  if (state.novaCd > 0) return;
  state.novaCd = 0.75;
  spawnDragonFireball('nova');
  showToast('Inferno Nova Unleashed!');
}

function triggerOnFootAttack() {
  if (state.mode !== 'FOOT') return;
  const aimDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  combat.triggerAttack(state.riderPos, aimDir);
}

// --- MODE TRANSITIONS: FLY <-> CRAWL <-> ON FOOT ---
function toggleLandOrTakeoff() {
  if (state.mode === 'FOOT') {
    showToast('Mount your dragon first [F] to fly or crawl.');
    return;
  }
  const groundY = Math.max(WATER_LEVEL + 0.8, getTerrainHeight(state.dragonPos.x, state.dragonPos.z));
  if (state.mode === 'FLY') {
    state.dragonPos.y = groundY + 1.4;
    state.mode = 'CRAWL';
    state.dragonPitch = 0;
    state.dragonRoll = 0;
    state.rollTimer = 0;
    audio.play('flap', 0.45, 0.75);
    showToast('Landed — Dragon Crawl Mode (Press F to Dismount on Foot)');
  } else if (state.mode === 'CRAWL') {
    state.mode = 'FLY';
    state.dragonPos.y = Math.max(state.dragonPos.y + 4.5, groundY + 6.0);
    state.dragonSpeed = 26;
    audio.play('roar', 0.48, 1.0);
    audio.play('flap', 0.55, 1.05);
    showToast('Airborne — Free Open-World Flight');
  }
  syncFirstPersonVisibility();
  updateHudLabels();
}

function toggleDismountOrMount() {
  if (state.mode === 'FLY') {
    const groundY = Math.max(WATER_LEVEL + 0.8, getTerrainHeight(state.dragonPos.x, state.dragonPos.z));
    if (state.dragonPos.y - groundY < 24) {
      state.dragonPos.y = groundY + 1.3;
      state.mode = 'CRAWL';
    state.firstPerson = false;
    if (btnCam) { btnCam.textContent = '3RD CAM'; btnCam.classList.remove('on'); }
      state.rollTimer = 0;
    } else {
      showToast('Press [L] to Land before dismounting your dragon!');
      return;
    }
  }

  if (state.mode === 'CRAWL') {
    state.mode = 'FOOT';
    state.firstPerson = true;
    if (btnCam) { btnCam.textContent = '1ST POV'; btnCam.classList.add('on'); }
    const side = new THREE.Vector3(Math.cos(state.dragonYaw), 0, -Math.sin(state.dragonYaw));
    state.riderPos.copy(state.dragonPos).addScaledVector(side, 4.6);
    state.riderPos.y = Math.max(WATER_LEVEL + 0.3, getTerrainHeight(state.riderPos.x, state.riderPos.z));
    state.riderYaw = state.dragonYaw;
    state.camYaw = state.dragonYaw;
    state.camPitch = 0.08;
    walkableRider.root.position.copy(state.riderPos);
    syncFirstPersonVisibility();
    showToast(`On Foot with ${combat.theme.meleeName}! Strike with Q/Click/⚔️, Jump with Space/JUMP.`);
  } else if (state.mode === 'FOOT') {
    const distOwn = state.riderPos.distanceTo(state.dragonPos);
    const nearWild = wildManager.findNearestWild(state.riderPos, 14);
    if (nearWild && distOwn > 11) {
      tameAndRideWild(nearWild);
      return;
    }
    if (distOwn < 14) {
      state.mode = 'CRAWL';
      syncFirstPersonVisibility();
      audio.play('roar', 0.36, 1.08);
      showToast(`Mounted ${getSpeciesById(profile.activeDragonId).name} — Press [L] to Takeoff!`);
    } else {
      showToast('Walk closer to your dragon or press [C] to Call Dragon!');
    }
  }
  updateHudLabels();
  updateWeaponHud();
}

function callDragonToRider() {
  if (state.mode !== 'FOOT') {
    showToast('You are already riding your dragon!');
    return;
  }
  const ahead = new THREE.Vector3(-Math.sin(state.riderYaw), 0, -Math.cos(state.riderYaw));
  const landX = state.riderPos.x + ahead.x * 7.5;
  const landZ = state.riderPos.z + ahead.z * 7.5;
  const landY = Math.max(WATER_LEVEL + 1.0, getTerrainHeight(landX, landZ));
  state.dragonPos.set(landX, landY + 1.3, landZ);
  state.dragonYaw = state.riderYaw + Math.PI;
  if (activeDragonRig) {
    activeDragonRig.root.position.copy(state.dragonPos);
    activeDragonRig.root.rotation.set(0, state.dragonYaw, 0);
  }
  audio.play('roar', 0.52, 0.96);
  audio.play('flap', 0.5, 0.9);
  showToast(`${getSpeciesById(profile.activeDragonId).name} swooped down beside you!`);
}

async function tameAndRideWild(wild) {
  if (!profile.ownedDragons.includes(wild.speciesId)) {
    profile.ownedDragons.push(wild.speciesId);
    saveProfile();
    showToast(`Tamed Wild ${wild.spec.name}! Added to your Stable & Mounted!`);
  } else {
    showToast(`Switched mount to ${wild.spec.name}!`);
  }
  state.dragonPos.copy(wild.rig.root.position);
  const gy = Math.max(WATER_LEVEL + 1.2, getTerrainHeight(state.dragonPos.x, state.dragonPos.z));
  state.mode = (state.dragonPos.y - gy > 10) ? 'FLY' : 'CRAWL';
  await mountDragonSpecies(wild.speciesId);
  syncFirstPersonVisibility();
  audio.play('roar', 0.55, 1.04);
  updateHudLabels();
  updateWeaponHud();
}

// --- DRAGON MARKET & STABLE UI ---
function openMarket(open) {
  state.marketOpen = open;
  marketModal.classList.toggle('hidden', !open);
  if (open) renderMarket();
}

function renderMarket() {
  mkGoldEl.textContent = profile.gold;
  goldValEl.textContent = profile.gold;
  tabDragons.classList.toggle('active', state.marketTab === 'dragons');
  tabAccessories.classList.toggle('active', state.marketTab === 'accessories');
  marketGrid.innerHTML = '';

  if (state.marketTab === 'dragons') {
    for (const sp of DRAGON_SPECIES) {
      const owned = profile.ownedDragons.includes(sp.id);
      const isActive = profile.activeDragonId === sp.id;
      const card = document.createElement('div');
      card.className = `mk-item${isActive ? ' active-item' : ''}`;
      card.innerHTML = `
        <div>
          <h3>${sp.name}</h3>
          <div class="mk-sub">${sp.title} • ${sp.biome}</div>
          <p class="mk-desc">${sp.desc}</p>
          <div class="mk-stats">Speed: ${sp.speed} • Flame: ${Math.round(sp.firePower * 100)}% • Stamina: ${sp.stamina}</div>
        </div>
        <div class="mk-actions"></div>
      `;
      const actions = card.querySelector('.mk-actions');
      if (isActive) {
        const b = document.createElement('button');
        b.className = 'mk-btn ride'; b.textContent = 'ACTIVE MOUNT'; b.disabled = true;
        actions.appendChild(b);
      } else if (owned) {
        const rideBtn = document.createElement('button');
        rideBtn.className = 'mk-btn ride'; rideBtn.textContent = 'RIDE DRAGON';
        rideBtn.onclick = async () => {
          await mountDragonSpecies(sp.id);
          audio.play('roar', 0.45, 1.05);
          showToast(`Now riding ${sp.name}!`);
          renderMarket();
        };
        actions.appendChild(rideBtn);
        if (profile.ownedDragons.length > 1) {
          const sellBtn = document.createElement('button');
          sellBtn.className = 'mk-btn sell'; sellBtn.textContent = `SELL +${sp.sellValue}g`;
          sellBtn.onclick = () => {
            profile.ownedDragons = profile.ownedDragons.filter((id) => id !== sp.id);
            profile.gold += sp.sellValue;
            saveProfile();
            audio.play('relic', 0.5, 1.0);
            showToast(`Sold ${sp.name} for ${sp.sellValue} Gold!`);
            renderMarket();
          };
          actions.appendChild(sellBtn);
        }
      } else {
        const buyBtn = document.createElement('button');
        buyBtn.className = 'mk-btn buy'; buyBtn.textContent = `BUY • ${sp.price} GOLD`;
        buyBtn.onclick = async () => {
          if (profile.gold < sp.price) { showToast(`Need ${sp.price - profile.gold} more Gold!`); return; }
          profile.gold -= sp.price;
          profile.ownedDragons.push(sp.id);
          await mountDragonSpecies(sp.id);
          audio.play('relic', 0.6, 1.1);
          showToast(`Purchased & Mounted ${sp.name}!`);
          renderMarket();
        };
        actions.appendChild(buyBtn);
      }
      marketGrid.appendChild(card);
    }
  } else {
    for (const acc of DRAGON_ACCESSORIES) {
      const owned = profile.ownedAccessories.includes(acc.id);
      const equipped = profile.equippedAccessories.includes(acc.id);
      const card = document.createElement('div');
      card.className = `mk-item${equipped ? ' active-item' : ''}`;
      card.innerHTML = `
        <div>
          <h3>${acc.name}</h3>
          <div class="mk-sub">Slot: ${acc.slot.toUpperCase()}</div>
          <p class="mk-desc">${acc.desc}</p>
        </div>
        <div class="mk-actions"></div>
      `;
      const actions = card.querySelector('.mk-actions');
      if (owned) {
        const eqBtn = document.createElement('button');
        eqBtn.className = 'mk-btn ride';
        eqBtn.textContent = equipped ? 'UNEQUIP' : 'EQUIP ON DRAGON';
        eqBtn.onclick = () => {
          profile.equippedAccessories = equipped
            ? profile.equippedAccessories.filter((id) => id !== acc.id)
            : [...profile.equippedAccessories, acc.id];
          saveProfile();
          actorFactory.applyAccessories(activeDragonRig, profile.equippedAccessories);
          showToast(equipped ? `Unequipped ${acc.name}` : `Equipped ${acc.name}!`);
          renderMarket();
        };
        actions.appendChild(eqBtn);
      } else {
        const buyBtn = document.createElement('button');
        buyBtn.className = 'mk-btn buy'; buyBtn.textContent = `BUY • ${acc.price} GOLD`;
        buyBtn.onclick = () => {
          if (profile.gold < acc.price) { showToast(`Need ${acc.price - profile.gold} more Gold!`); return; }
          profile.gold -= acc.price;
          profile.ownedAccessories.push(acc.id);
          profile.equippedAccessories.push(acc.id);
          saveProfile();
          actorFactory.applyAccessories(activeDragonRig, profile.equippedAccessories);
          audio.play('relic', 0.55, 1.15);
          showToast(`Bought & Equipped ${acc.name}!`);
          renderMarket();
        };
        actions.appendChild(buyBtn);
      }
      marketGrid.appendChild(card);
    }
  }
}

function updateHudLabels() {
  const onFoot = state.mode === 'FOOT';
  modeBadgeEl.textContent = state.mode === 'FLY' ? 'SOARING' : (state.mode === 'CRAWL' ? 'GROUND CRAWL' : 'ON FOOT');
  goldValEl.textContent = profile.gold;

  const disBtn = document.getElementById('tDismount');
  if (disBtn) disBtn.innerHTML = onFoot ? '<span class="ico">🐉</span>MOUNT' : '<span class="ico">🚶</span>DISMOUNT';

  const landBtn = document.getElementById('tLand');
  if (landBtn) landBtn.innerHTML = state.mode === 'FLY' ? '<span class="ico">⤓</span>LAND' : '<span class="ico">⤒</span>TAKEOFF';

  // Dynamic ROLL <-> JUMP button!
  const rollBtn = document.getElementById('tRoll');
  if (rollBtn) {
    rollBtn.innerHTML = onFoot
      ? '<span class="ico">⬆</span>JUMP'
      : (state.mode === 'CRAWL' ? '<span class="ico">⬆</span>LEAP' : '<span class="ico">↻</span>ROLL');
  }

  // Dynamic FLAME <-> STRIKE & NOVA <-> BOW/WEAPON buttons!
  const fireL = document.getElementById('tFireL');
  const fireR = document.getElementById('tFireR');
  const novaBtn = document.getElementById('tNova');
  const fireLbl = onFoot ? '<span class="ico">⚔️</span>STRIKE' : '<span class="ico">🔥</span>FLAME';
  if (fireL) fireL.innerHTML = fireLbl;
  if (fireR) fireR.innerHTML = fireLbl;
  if (novaBtn) novaBtn.innerHTML = onFoot ? '<span class="ico">🏹</span>WEAPON' : '<span class="ico">☄️</span>NOVA';

  updateWeaponHud();
}

function triggerContextualInteract() {
  if (!state.currentInteract) return;
  const ci = state.currentInteract;
  if (ci.type === 'market') openMarket(true);
  else if (ci.type === 'wild') tameAndRideWild(ci.wild);
  else if (ci.type === 'mount_own') toggleDismountOrMount();
  else if (ci.type === 'portal') transitionToRealm(ci.targetRealm);
}

// --- MINIMAP (shows Landmarks, Realm Portals, Sky Dragons, Warriors & Bow Pickup!) ---
function drawMinimap(playerPos, yaw) {
  const ctx = mmCtx;
  const W = mmCanvas.width, H = mmCanvas.height;
  const cx = W / 2, cy = H / 2;
  const scale = 0.085;

  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(242,193,78,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 48, 0, Math.PI * 2); ctx.stroke();

  const toMap = (wx, wz) => {
    const dx = (wx - playerPos.x) * scale;
    const dz = (wz - playerPos.z) * scale;
    const r = Math.hypot(dx, dz);
    const maxR = 52;
    const cl = r > maxR ? maxR / r : 1;
    return [cx + dx * cl, cy + dz * cl];
  };

  for (const lm of world.realmDef.landmarks) {
    const [lx, ly] = toMap(lm.x, lm.z);
    ctx.fillStyle = lm.color;
    ctx.beginPath(); ctx.arc(lx, ly, 4.2, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of world.portals) {
    const [px, py] = toMap(p.x, p.z);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(px, py, 4.2, 0, Math.PI * 2); ctx.stroke();
  }
  for (const pk of combat.pickups) {
    if (pk.collected) continue;
    const [bx, by] = toMap(pk.pos.x, pk.pos.z);
    ctx.fillStyle = pk.type === 'bow' ? '#ffe04a' : '#54f5a8';
    ctx.beginPath(); ctx.arc(bx, by, pk.type === 'bow' ? 3.5 : 2.2, 0, Math.PI * 2); ctx.fill();
  }
  for (const en of combat.enemies) {
    if (!en.alive) continue;
    const [ex, ey] = toMap(en.pos.x, en.pos.z);
    ctx.fillStyle = '#ff3838';
    ctx.beginPath(); ctx.arc(ex, ey, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  for (const w of wildManager.wilds) {
    if (!w.alive) continue;
    const [wx, wy] = toMap(w.rig.root.position.x, w.rig.root.position.z);
    ctx.fillStyle = w.faction === 'ally' ? '#38ff8c' : (w.faction === 'foe' ? '#ff2e4d' : '#4ef2ff');
    ctx.beginPath(); ctx.arc(wx, wy, w.faction === 'wild' ? 2.6 : 3.2, 0, Math.PI * 2); ctx.fill();
  }
  if (state.mode === 'FOOT') {
    const [dx, dy] = toMap(state.dragonPos.x, state.dragonPos.z);
    ctx.fillStyle = '#ff8c24';
    ctx.beginPath(); ctx.arc(dx, dy, 4.0, 0, Math.PI * 2); ctx.fill();
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-yaw);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -6); ctx.lineTo(-4.5, 4.5); ctx.lineTo(4.5, 4.5);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// --- TOUCH & DESKTOP INPUT BINDINGS ---
function setTouchVisible(vis) {
  state.touchVisible = vis;
  touchControls.classList.toggle('hidden', !vis);
  document.body.classList.toggle('touch-on', vis);
  document.getElementById('btnTouch').classList.toggle('on', vis);
}
if ('ontouchstart' in window || navigator.maxTouchPoints > 0) setTouchVisible(true);

function bindJoystick(zoneId, knobId, outObj) {
  const zone = document.getElementById(zoneId);
  const knob = document.getElementById(knobId);
  if (!zone || !knob) return;
  let activeId = null, cx = 0, cy = 0;
  const maxR = 38;
  const upd = (x, y) => {
    const dx = x - cx, dy = y - cy;
    const d = Math.hypot(dx, dy);
    const cl = d > maxR ? maxR / d : 1;
    knob.style.transform = `translate3d(${dx * cl}px, ${dy * cl}px, 0)`;
    outObj.x = Math.abs((dx * cl) / maxR) < 0.08 ? 0 : (dx * cl) / maxR;
    outObj.y = Math.abs((dy * cl) / maxR) < 0.08 ? 0 : (dy * cl) / maxR;
  };
  const rst = () => { activeId = null; knob.style.transform = ''; outObj.x = 0; outObj.y = 0; };
  zone.addEventListener('pointerdown', (e) => {
    e.preventDefault(); zone.setPointerCapture(e.pointerId); activeId = e.pointerId;
    const r = zone.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    upd(e.clientX, e.clientY);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === activeId) { e.preventDefault(); upd(e.clientX, e.clientY); } });
  zone.addEventListener('pointerup', (e) => { if (e.pointerId === activeId) rst(); });
  zone.addEventListener('pointercancel', (e) => { if (e.pointerId === activeId) rst(); });
}
bindJoystick('stickMove', 'knobMove', state.stickMove);
bindJoystick('stickLook', 'knobLook', state.stickLook);

function bindHold(id, prop, onDownExtra = null) {
  const el = document.getElementById(id);
  if (!el) return;
  let pid = null;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); el.setPointerCapture(e.pointerId); pid = e.pointerId;
    el.classList.add('active'); state[prop] = true;
    if (onDownExtra) onDownExtra();
  });
  const end = (e) => { if (e.pointerId !== pid) return; pid = null; el.classList.remove('active'); state[prop] = false; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
bindHold('tBoost', 'touchBoost');
bindHold('tFireL', 'touchFireL', () => { if (state.mode === 'FOOT') triggerOnFootAttack(); });
bindHold('tFireR', 'touchFireR', () => { if (state.mode === 'FOOT') triggerOnFootAttack(); });

document.getElementById('tLand')?.addEventListener('pointerdown', (e) => { e.preventDefault(); toggleLandOrTakeoff(); });
document.getElementById('tDismount')?.addEventListener('pointerdown', (e) => { e.preventDefault(); toggleDismountOrMount(); });
document.getElementById('tUse')?.addEventListener('pointerdown', (e) => { e.preventDefault(); triggerContextualInteract(); });
document.getElementById('tRoll')?.addEventListener('pointerdown', (e) => { e.preventDefault(); triggerRollOrJump(); });
document.getElementById('tNova')?.addEventListener('pointerdown', (e) => { e.preventDefault(); triggerNovaOrSwitchWeapon(); });

btnCam?.addEventListener('click', toggleCameraView);
realmChips.forEach((chip) => {
  chip.addEventListener('click', () => transitionToRealm(chip.dataset.realm));
});

document.getElementById('btnMarket').addEventListener('click', () => openMarket(!state.marketOpen));
document.getElementById('btnCloseMarket').addEventListener('click', () => openMarket(false));
document.getElementById('btnCall').addEventListener('click', callDragonToRider);
document.getElementById('btnTouch').addEventListener('click', () => setTouchVisible(!state.touchVisible));
document.getElementById('btnFull').addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
});
tabDragons.addEventListener('click', () => { state.marketTab = 'dragons'; renderMarket(); });
tabAccessories.addEventListener('click', () => { state.marketTab = 'accessories'; renderMarket(); });
interactPrompt.addEventListener('click', triggerContextualInteract);

function startOpenWorld() {
  if (state.started) return;
  welcomeOverlay.classList.add('hidden');
  state.started = true;
  try {
    audio.start();
    audio.play('roar', 0.5, 1.0);
  } catch (err) {
    console.warn('Audio init warning:', err);
  }
  updateHudLabels();
}
document.getElementById('btnEnterWorld')?.addEventListener('click', startOpenWorld);
document.getElementById('splashHeroImg')?.addEventListener('click', startOpenWorld);

// Keyboard & Mouse Look
window.addEventListener('keydown', (e) => {
  state.keys[e.code] = true;
  if (!state.started || state.transitioning) return;
  if (e.code === 'KeyB') { openMarket(!state.marketOpen); return; }
  if (state.marketOpen) {
    if (e.code === 'Escape') openMarket(false);
    return;
  }
  if (e.code === 'KeyL') toggleLandOrTakeoff();
  if (e.code === 'KeyF') toggleDismountOrMount();
  if (e.code === 'KeyC') callDragonToRider();
  if (e.code === 'KeyE') triggerContextualInteract();
  if (e.code === 'KeyV') toggleCameraView();
  if (e.code === 'KeyR') triggerRollOrJump();
  if (e.code === 'KeyM' || e.code === 'KeyG' || e.code === 'Tab') { e.preventDefault(); triggerNovaOrSwitchWeapon(); }
  if (e.code === 'KeyQ' && state.mode === 'FOOT') triggerOnFootAttack();
  if (e.code === 'Digit1') transitionToRealm('european');
  if (e.code === 'Digit2') transitionToRealm('chinese');
  if (e.code === 'Digit3') transitionToRealm('nordic');
  if (e.code === 'Digit4') transitionToRealm('aztec');
});
window.addEventListener('keyup', (e) => { state.keys[e.code] = false; });

canvas.addEventListener('mousedown', (e) => {
  if (!state.started || state.marketOpen || state.transitioning) return;
  if (e.button === 0) {
    state.draggingLook = true;
    state.lastMouseX = e.clientX;
    state.lastMouseY = e.clientY;
  } else if (e.button === 2) {
    if (state.mode === 'FOOT') triggerOnFootAttack();
    else state.breathing = true;
  }
});
window.addEventListener('mousemove', (e) => {
  if (!state.draggingLook) return;
  const dx = e.clientX - state.lastMouseX;
  const dy = e.clientY - state.lastMouseY;
  state.lastMouseX = e.clientX;
  state.lastMouseY = e.clientY;
  if (state.firstPerson && state.mode !== 'FOOT') {
    state.fpLookYaw = THREE.MathUtils.clamp(state.fpLookYaw - dx * 0.0055, -1.85, 1.85);
    state.fpLookPitch = THREE.MathUtils.clamp(state.fpLookPitch - dy * 0.0045, -0.75, 0.75);
  } else {
    state.camYaw -= dx * 0.0055;
    state.camPitch = Math.max(-0.55, Math.min(0.85, state.camPitch + dy * 0.0045));
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) state.draggingLook = false;
  if (e.button === 2) state.breathing = false;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  photoGradePass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
});

// --- MAIN 60FPS OPEN WORLD LOOP ---
let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = now * 0.001;

  const activePos = state.mode === 'FOOT' ? state.riderPos : state.dragonPos;
  let rollExtra = 0;

  if (state.portalCooldown > 0) state.portalCooldown = Math.max(0, state.portalCooldown - dt);

  if (state.started && !state.marketOpen && !state.transitioning) {
    const { flySpeed, crawlSpeed, goldMult } = getEffectiveStats();

    // FIXED RIGHT JOYSTICK: Works smoothly in BOTH 1st-Person & 3rd-Person!
    const lookX = state.stickLook.x + (state.keys['ArrowRight'] ? 1 : 0) - (state.keys['ArrowLeft'] ? 1 : 0);
    const lookY = state.stickLook.y + (state.keys['ArrowDown'] ? 1 : 0) - (state.keys['ArrowUp'] ? 1 : 0);

    if (state.firstPerson && state.mode !== 'FOOT') {
      // 1st-Person Dragon-Rider: Right Stick freely looks around + turns dragon smoothly!
      if (Math.abs(lookX) > 0.04 || Math.abs(lookY) > 0.04) {
        state.fpLookYaw = THREE.MathUtils.clamp(state.fpLookYaw - lookX * 2.35 * dt, -1.85, 1.85);
        state.fpLookPitch = THREE.MathUtils.clamp(state.fpLookPitch - lookY * 1.65 * dt, -0.75, 0.75);
        // Gentle yaw assist when looking far left/right
        if (Math.abs(state.fpLookYaw) > 0.65) {
          state.dragonYaw -= lookX * 0.85 * dt;
        }
      } else if (!state.draggingLook) {
        // Gently ease head back forward when stick released
        state.fpLookYaw *= Math.max(0, 1 - dt * 2.2);
        state.fpLookPitch *= Math.max(0, 1 - dt * 2.2);
      }
    } else {
      // 3rd-Person OR 1st-Person On Foot: Right Stick rotates camera 360° & looks up/down!
      state.camYaw -= lookX * 2.25 * dt;
      state.camPitch = Math.max(-0.65, Math.min(0.85, state.camPitch + lookY * 1.55 * dt));
    }

    const moveF = (state.keys['KeyW'] ? 1 : 0) - (state.keys['KeyS'] ? 1 : 0) - state.stickMove.y;
    const moveR = (state.keys['KeyD'] ? 1 : 0) - (state.keys['KeyA'] ? 1 : 0) + state.stickMove.x;
    const boost = Boolean(state.keys['ShiftLeft'] || state.keys['ShiftRight'] || state.touchBoost);

    // Barrel Roll timer
    if (state.rollTimer > 0) {
      state.rollTimer = Math.max(0, state.rollTimer - dt);
      const t = 1 - state.rollTimer / state.rollDuration;
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      rollExtra = ease * Math.PI * 2 * state.rollDir;
    }

    // 1. DRAGON FLIGHT MODE
    if (state.mode === 'FLY') {
      state.dragonYaw -= moveR * 1.65 * dt;
      if (!state.draggingLook && Math.abs(lookX) < 0.05) {
        const diff = Math.atan2(Math.sin(state.dragonYaw - state.camYaw), Math.cos(state.dragonYaw - state.camYaw));
        state.camYaw += diff * Math.min(1, dt * 3.2);
      }

      const climb = THREE.MathUtils.clamp(
        -state.stickMove.y
        + (state.keys['KeyW'] || state.keys['Space'] ? 1 : 0)
        - (state.keys['KeyS'] || state.keys['KeyX'] || state.keys['ControlLeft'] ? 1 : 0),
        -1, 1
      );
      const targetSpeed = flySpeed * (boost ? 1.78 : (climb < -0.25 ? 1.20 : 0.98));
      state.dragonSpeed += (targetSpeed - state.dragonSpeed) * Math.min(1, dt * 3.2);

      const targetPitch = climb * 0.48;
      state.dragonPitch += (targetPitch - state.dragonPitch) * Math.min(1, dt * 5.0);
      const targetRoll = -moveR * 0.54;
      state.dragonRoll += (targetRoll - state.dragonRoll) * Math.min(1, dt * 5.2);

      const fwd = new THREE.Vector3(-Math.sin(state.dragonYaw), Math.sin(state.dragonPitch), -Math.cos(state.dragonYaw)).normalize();
      state.dragonPos.addScaledVector(fwd, state.dragonSpeed * dt);
      state.dragonPos.y += climb * 16 * dt;

      state.dragonPos.x = THREE.MathUtils.clamp(state.dragonPos.x, -2100, 2100);
      state.dragonPos.z = THREE.MathUtils.clamp(state.dragonPos.z, -2100, 2100);
      const groundY = Math.max(WATER_LEVEL + 1.0, getTerrainHeight(state.dragonPos.x, state.dragonPos.z));
      if (state.dragonPos.y < groundY + 1.6) {
        state.dragonPos.y = groundY + 1.4;
        if (climb < 0) {
          state.mode = 'CRAWL';
          state.dragonPitch = 0;
          state.dragonRoll = 0;
          state.rollTimer = 0;
          syncFirstPersonVisibility();
          updateHudLabels();
          showToast('Touched Down — Dragon Crawl Mode');
        }
      }
      state.dragonPos.y = Math.min(385, state.dragonPos.y);

      if (activeDragonRig) {
        activeDragonRig.root.position.copy(state.dragonPos);
        activeDragonRig.root.rotation.order = 'YXZ';
        activeDragonRig.root.rotation.set(state.dragonPitch, state.dragonYaw, state.dragonRoll + rollExtra);
      }
    }
    // 2. DRAGON GROUND CRAWL MODE
    else if (state.mode === 'CRAWL') {
      state.dragonYaw -= moveR * 2.1 * dt;
      if (!state.draggingLook && Math.abs(lookX) < 0.05) {
        const diff = Math.atan2(Math.sin(state.dragonYaw - state.camYaw), Math.cos(state.dragonYaw - state.camYaw));
        state.camYaw += diff * Math.min(1, dt * 3.5);
      }

      const spd = crawlSpeed * (boost ? 1.55 : 1.0);
      state.dragonSpeed = Math.abs(moveF) * spd;
      state.dragonPos.x += -Math.sin(state.dragonYaw) * moveF * spd * dt;
      state.dragonPos.z += -Math.cos(state.dragonYaw) * moveF * spd * dt;
      state.dragonPos.x = THREE.MathUtils.clamp(state.dragonPos.x, -2100, 2100);
      state.dragonPos.z = THREE.MathUtils.clamp(state.dragonPos.z, -2100, 2100);
      world.resolveGroundCollision(state.dragonPos, 2.2);

      const groundY = Math.max(WATER_LEVEL + 0.6, getTerrainHeight(state.dragonPos.x, state.dragonPos.z));
      state.dragonPos.y = groundY + 1.3;

      if (state.keys['Space']) toggleLandOrTakeoff();

      if (activeDragonRig) {
        activeDragonRig.root.position.copy(state.dragonPos);
        activeDragonRig.root.rotation.order = 'YXZ';
        activeDragonRig.root.rotation.set(0, state.dragonYaw, 0);
      }
    }
    // 3. RIDER ON FOOT EXPLORATION & CLOSE-QUARTERS COMBAT MODE
    else if (state.mode === 'FOOT') {
      const len = Math.hypot(moveF, moveR);
      const nF = len > 1 ? moveF / len : moveF;
      const nR = len > 1 ? moveR / len : moveR;
      const walkSpd = boost ? 13.5 : 8.2;

      const sinY = Math.sin(state.camYaw);
      const cosY = Math.cos(state.camYaw);
      const vx = (-sinY * nF + cosY * nR) * walkSpd;
      const vz = (-cosY * nF - sinY * nR) * walkSpd;

      state.riderPos.x = THREE.MathUtils.clamp(state.riderPos.x + vx * dt, -2100, 2100);
      state.riderPos.z = THREE.MathUtils.clamp(state.riderPos.z + vz * dt, -2100, 2100);
      world.resolveGroundCollision(state.riderPos, 0.7);

      if (state.keys['Space'] && state.riderGrounded) {
        state.riderVelY = 9.2;
        state.riderGrounded = false;
        audio.play('flap', 0.35, 1.55);
      }
      state.riderVelY -= 21 * dt;
      state.riderPos.y += state.riderVelY * dt;
      const gy = Math.max(WATER_LEVEL + 0.15, getTerrainHeight(state.riderPos.x, state.riderPos.z));
      if (state.riderPos.y <= gy) {
        state.riderPos.y = gy;
        state.riderVelY = 0;
        state.riderGrounded = true;
      }

      if (len > 0.08) {
        state.riderYaw = Math.atan2(-vx, -vz);
        state.riderWalkPhase += dt * (boost ? 13 : 8.5);
      }
      const swing = len > 0.08 ? Math.sin(state.riderWalkPhase) * 0.62 : 0;
      walkableRider.legL.rotation.x = swing;
      walkableRider.legR.rotation.x = -swing;
      walkableRider.armL.rotation.x = -swing * 0.7;
      walkableRider.armR.rotation.x = swing * 0.7;
      walkableRider.cloak.rotation.x = 0.14 + (len > 0.08 ? (boost ? 0.45 : 0.25) : 0) + Math.sin(time * 4) * 0.04;
      walkableRider.root.position.copy(state.riderPos);
      walkableRider.root.rotation.y = state.riderYaw + Math.PI;

      // v11.0 Full-Motion 3-Phase 3D Articulated Armored Arm Cleave + Buckler Counter + Slash Trail
      if (fpWeaponRig && fpWeaponRig.root.visible) {
        const walkBobX = len > 0.08 ? Math.cos(state.riderWalkPhase) * 0.022 : Math.sin(time * 1.4) * 0.006;
        const walkBobY = len > 0.08 ? Math.abs(Math.sin(state.riderWalkPhase)) * 0.028 : Math.sin(time * 2.2) * 0.008;
        const s = combat.swingAnim; // 1.0 -> 0.0

        let rx = 0, ry = 0, rz = 0, px = 0, py = 0, pz = 0;
        let slashOpacity = 0;
        if (s > 0.72) {
          // Phase 1: Anticipation Wind-Up (arm raises high & cocks back to upper-right)
          const t = (1.0 - s) / 0.28;
          const e = t * t;
          px = 0.14 * e; py = 0.22 * e; pz = 0.10 * e;
          rx = 0.72 * e; ry = -0.45 * e; rz = -0.58 * e;
        } else if (s > 0.34) {
          // Phase 2: Explosive 135° Diagonal Cleave across center screen!
          const t = (0.72 - s) / 0.38;
          const e = 1 - Math.pow(1 - t, 3);
          px = 0.14 - 0.66 * e;
          py = 0.22 - 0.42 * e;
          pz = 0.10 - 0.34 * Math.sin(t * Math.PI);
          rx = 0.72 - 1.92 * e;
          ry = -0.45 + 1.38 * e;
          rz = -0.58 + 1.65 * e;
          slashOpacity = Math.sin(t * Math.PI) * 0.85;
          fpWeaponRig.slashArc.rotation.z = 0.95 - e * 1.35;
        } else if (s > 0) {
          // Phase 3: Weighty Follow-Through & Spring Recovery to Guard Stance
          const t = s / 0.34;
          const e = t * t;
          px = -0.52 * e; py = -0.20 * e; pz = 0.0;
          rx = -1.20 * e; ry = 0.93 * e; rz = 1.07 * e;
        }

        fpWeaponRig.rightArmPivot.position.set(0.42 + walkBobX + px, -0.38 - walkBobY + py, -0.46 + pz);
        fpWeaponRig.rightArmPivot.rotation.set(rx, ry, rz);

        // Left armored buckler braces forward during strike!
        const brace = s > 0 ? Math.sin(s * Math.PI) : 0;
        fpWeaponRig.leftArmPivot.position.set(-0.46 - walkBobX * 0.7 + brace * 0.12, -0.44 - walkBobY * 0.7 + brace * 0.08, -0.52 - brace * 0.12);
        fpWeaponRig.leftArmPivot.rotation.set(brace * 0.25, brace * 0.32, -brace * 0.18);

        fpWeaponRig.slashArc.material.opacity = slashOpacity;
      }

      // Repeat melee/bow attack if holding touch strike button
      if ((state.touchFireL || state.touchFireR) && combat.attackCd <= 0) {
        triggerOnFootAttack();
      }
    }

    // Dragonfire Breath (in FLY and CRAWL modes)
    const wantFlame = state.mode !== 'FOOT' && Boolean(state.keys['KeyQ'] || state.breathing || state.touchFireL || state.touchFireR);
    audio.setBreathActive(wantFlame, 0.45);
    if (state.fireCd > 0) state.fireCd -= dt;
    if (state.novaCd > 0) state.novaCd -= dt;
    if (wantFlame && state.fireCd <= 0) {
      state.fireCd = 0.14;
      spawnDragonFireball('breath');
    }

    if (activeDragonRig) {
      const rigMode = state.mode === 'FOOT' ? 'IDLE' : state.mode;
      const speedNorm = Math.min(1, state.dragonSpeed / Math.max(1, flySpeed));
      animateOpenWorldDragon(activeDragonRig, time, rigMode, speedNorm, wantFlame ? 1 : 0, state.dragonRoll + rollExtra);
    }

    // Update Volumetric Fireballs + Impact Explosions + Enemy Scorch Damage
    for (let i = state.fireballs.length - 1; i >= 0; i--) {
      const fb = state.fireballs[i];
      fb.life -= dt;
      fb.mesh.position.addScaledVector(fb.vel, dt);
      const groundH = Math.max(WATER_LEVEL, getTerrainHeight(fb.mesh.position.x, fb.mesh.position.z));
      const onFoeDragonDown = (foe) => {
        try {
          explosions.spawn(foe.rig.root.position.clone(), 0xff4518, 2.2, true);
          audio.play('explosion', 0.72, 0.82);
        } catch {}
        profile.gold += 150;
        saveProfile();
        updateHudLabels();
        showToast(`☠️ ${foe.riderTitle} defeated in aerial combat! +150 Gold`);
      };
      const isNova = fb.kind === 'nova';
      const hitStruct = world.checkStructureHit(fb.mesh.position, isNova ? 7.5 : 4.2);
      const hitEnemy = combat.checkFireballHits(fb.mesh.position, isNova ? 11.5 : 6.8, isNova ? 78 : 36, isNova)
        || wildManager.checkProjectileHit(fb.mesh.position, isNova ? 10.5 : 6.0, isNova ? 95 : 50, onFoeDragonDown);
      const hitGround = fb.mesh.position.y <= groundH + 0.8;
      if (hitGround || hitEnemy || hitStruct || fb.life <= 0) {
        if (hitGround || hitEnemy || hitStruct || isNova) {
          // Blow through castle walls, ignite buildings & leave roaring ground fire!
          world.handleFireballImpact(
            fb.mesh.position,
            isNova ? 13.0 : 7.5,
            isNova ? 135 : 46,
            isNova,
            (dest) => {
              profile.gold += 50;
              saveProfile();
              updateHudLabels();
              combat.camShake = Math.max(combat.camShake, isNova ? 1.15 : 0.72);
              showToast(`💥 ${dest.label} blown apart! +50 Gold`);
            }
          );
          // Ignite any nearby warriors caught in the blast wave!
          combat.checkFireballHits(fb.mesh.position, isNova ? 13.5 : 8.0, isNova ? 42 : 18, isNova);
          try {
            explosions.spawn(fb.mesh.position.clone(), fb.colorHex, isNova ? fb.scale * 1.45 : fb.scale * 1.15, true);
            audio.play('explosion', isNova ? 0.68 : 0.38, isNova ? 0.82 : 1.08);
          } catch {}
        }
        fireballVfx.release(fb.mesh);
        scene.remove(fb.mesh);
        state.fireballs.splice(i, 1);
      }
    }

    // Check Realm Border Portal Gates -> automatic smooth Transition Scene!
    if (state.portalCooldown <= 0) {
      for (const p of world.portals) {
        if (Math.hypot(activePos.x - p.x, activePos.z - p.z) < 20) {
          transitionToRealm(p.targetRealm);
          break;
        }
      }
    }

    // Collect Relics & Sky Rings
    for (const r of world.relics) {
      if (!r.collected && activePos.distanceTo(r.mesh.position) < r.pickupRadius) {
        r.collected = true;
        r.mesh.visible = false;
        const reward = Math.round(r.gold * goldMult);
        profile.gold += reward;
        saveProfile();
        audio.play('relic', 0.65, 1.05);
        showToast(`+${reward} Gold collected! (${r.isRing ? 'Sky Ring' : 'Dragon Relic'})`);
        updateHudLabels();
      }
    }

    // Contextual Interact Prompts
    let prompt = null;
    for (const mz of world.marketZones) {
      if (Math.hypot(activePos.x - mz.x, activePos.z - mz.z) < mz.r + (state.mode === 'FOOT' ? 2 : 6)) {
        prompt = { type: 'market', text: `[E] / TAP — OPEN ${mz.name.toUpperCase()}` };
        break;
      }
    }
    if (!prompt) {
      for (const p of world.portals) {
        if (Math.hypot(activePos.x - p.x, activePos.z - p.z) < 42) {
          prompt = { type: 'portal', targetRealm: p.targetRealm, text: `[E] / FLY THROUGH — ${p.name.toUpperCase()}` };
          break;
        }
      }
    }
    if (!prompt) {
      const nearWild = wildManager.findNearestWild(activePos, state.mode === 'FOOT' ? 14 : 22);
      if (nearWild) {
        prompt = { type: 'wild', wild: nearWild, text: `[E] / TAP — TAME & RIDE WILD ${nearWild.spec.name.toUpperCase()}` };
      }
    }
    if (!prompt && state.mode === 'FOOT' && state.riderPos.distanceTo(state.dragonPos) < 12) {
      prompt = { type: 'mount_own', text: `[F] / TAP — MOUNT ${getSpeciesById(profile.activeDragonId).name.toUpperCase()}` };
    }
    state.currentInteract = prompt;
    if (prompt) {
      interactPrompt.textContent = prompt.text;
      interactPrompt.classList.remove('hidden');
    } else {
      interactPrompt.classList.add('hidden');
    }

    // Nearest Landmark & Altitude Display
    let nearestLm = world.realmDef.landmarks[0];
    let nearestD = Infinity;
    for (const lm of world.realmDef.landmarks) {
      const d = Math.hypot(activePos.x - lm.x, activePos.z - lm.z);
      if (d < nearestD) { nearestD = d; nearestLm = lm; }
    }
    const gy = Math.max(WATER_LEVEL, getTerrainHeight(activePos.x, activePos.z));
    const alt = Math.max(0, Math.round(activePos.y - gy));
    locInfoEl.textContent = `${world.realmDef.title} • ${nearestLm.name} (${Math.round(nearestD)}m) • Alt ${alt}m`;
  }

  // --- CAMERA: 1ST-PERSON (WITH RIGHT-STICK FREE-LOOK!) OR 3RD-PERSON CHASE ---
  const shakeX = combat.camShake > 0 ? (Math.random() - 0.5) * combat.camShake : 0;
  const shakeY = combat.camShake > 0 ? (Math.random() - 0.5) * combat.camShake : 0;

  if (state.firstPerson) {
    if (state.mode === 'FOOT') {
      camera.position.set(state.riderPos.x + shakeX, state.riderPos.y + 1.78 + shakeY, state.riderPos.z);
      _tmpEuler.set(-state.camPitch * 0.82, state.camYaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(_tmpEuler);
    } else {
      // 1st-Person Dragon Saddle POV + Right Joystick Free-Look!
      _tmpEuler.set(state.dragonPitch, state.dragonYaw, state.dragonRoll + rollExtra, 'YXZ');
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpVec.set(0, 2.35, -1.55).applyQuaternion(_tmpQuat);
      _tmpCamPos.copy(state.dragonPos).add(_tmpVec);
      camera.position.set(_tmpCamPos.x + shakeX, _tmpCamPos.y + shakeY, _tmpCamPos.z);
      // Apply rider's right-stick free-look rotation on top of dragon orientation!
      const lookQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(state.fpLookPitch, state.fpLookYaw, 0, 'YXZ'));
      camera.quaternion.copy(_tmpQuat).multiply(lookQ);
    }
  } else {
    const camDist = state.mode === 'FOOT' ? 6.8 : (state.mode === 'CRAWL' ? 14.5 : 19.5);
    const camLift = state.mode === 'FOOT' ? 2.6 : (state.mode === 'CRAWL' ? 4.8 : 5.8);
    _tmpLook.copy(activePos).add(_tmpVec.set(0, state.mode === 'FOOT' ? 1.5 : 2.2, 0));
    _tmpCamPos.set(
      _tmpLook.x + Math.sin(state.camYaw) * Math.cos(state.camPitch) * camDist,
      _tmpLook.y + camLift + Math.sin(state.camPitch) * camDist,
      _tmpLook.z + Math.cos(state.camYaw) * Math.cos(state.camPitch) * camDist
    );
    const camGround = Math.max(WATER_LEVEL + 1.2, getTerrainHeight(_tmpCamPos.x, _tmpCamPos.z) + 1.4);
    if (_tmpCamPos.y < camGround) _tmpCamPos.y = camGround;
    camera.position.lerp(_tmpCamPos, Math.min(1, dt * 8.5));
    camera.position.x += shakeX;
    camera.position.y += shakeY;
    camera.lookAt(_tmpLook);
  }

  try {
    fireballVfx.update(dt, time, true);
    explosions.update(dt);
    world.update(dt, time, activePos);
    wildManager.update(
      dt, time, activePos,
      (dmg, hitPos) => {
        try {
          explosions.spawn(hitPos.clone(), 0xff2a1a, 1.15, true);
          audio.play('hit', 0.65, 0.85);
        } catch {}
        combat.playerHp = Math.max(0, combat.playerHp - dmg);
        combat.camShake = Math.max(combat.camShake, 0.65);
        if (bloodFlash) {
          bloodFlash.classList.add('hit');
          setTimeout(() => bloodFlash.classList.remove('hit'), 180);
        }
        if (combat.playerHp <= 0) {
          combat.playerHp = combat.playerMaxHp;
          showToast('🔥 Dragonfire knockback — recovered! Fight back with Q / NOVA!');
        }
        updateWeaponHud();
      },
      (foe) => {
        try {
          explosions.spawn(foe.rig.root.position.clone(), 0xff4518, 2.2, true);
          audio.play('explosion', 0.72, 0.82);
        } catch {}
        profile.gold += 150;
        saveProfile();
        updateHudLabels();
        showToast(`☠️ Allied Dragon Rider helped down ${foe.riderTitle}! +150 Gold`);
      }
    );
    const skyBattle = wildManager.getActiveFoeBattleStatus();
    if (battleBanner && skyBattle.engagedCount > 0 && battleBanner.classList.contains('hidden')) {
      const mins = Math.floor(skyBattle.maxTimer / 60);
      const secs = Math.floor(skyBattle.maxTimer % 60).toString().padStart(2, '0');
      battleBanner.textContent = `🐉 SKY BATTLE • ${skyBattle.engagedCount} Hostile Dragon Rider${skyBattle.engagedCount > 1 ? 's' : ''} • ${mins}:${secs}`;
      battleBanner.classList.remove('hidden');
    }
    combat.checkGroundFireIgnition((pt) => world.isPointInFire(pt));
    combat.update(dt, time, activePos, state.mode === 'FOOT', camera);
    drawMinimap(activePos, state.mode === 'FOOT' ? state.camYaw : state.dragonYaw);
  } catch (err) {
    console.warn('World update error:', err);
  }
  try {
    photoGradePass.uniforms.uTime.value = time;
    composer.render();
  } catch (err) {
    renderer.render(scene, camera);
  }
}

requestAnimationFrame(animate);
