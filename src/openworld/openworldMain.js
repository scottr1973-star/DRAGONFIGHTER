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
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { DragonAudio } from '../audio/DragonAudio.js';
import { createPhotoGradePass } from '../graphics/photoGradePass.js';
import { FireballVfxManager } from '../graphics/fireballFx.js';
import { VolumetricExplosionManager } from '../graphics/explosionFx.js';
import { DRAGON_SPECIES, DRAGON_ACCESSORIES, getSpeciesById, getAccessoryById } from './DragonCatalog.js';
import { OpenWorldBuilder, getTerrainHeight, WATER_LEVEL, REALM_WORLD_DEFS } from './OpenWorldBuilder.js?v=20.1';
import { DragonActorFactory, animateOpenWorldDragon, WildDragonManager } from './DragonActors.js?v=20.1';
import { CombatSystem } from './CombatSystem.js?v=20.1';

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
const pauseModal = document.getElementById('pauseModal');
const btnPause = document.getElementById('btnPause');
const btnResumeGame = document.getElementById('btnResumeGame');
const btnSwapWeapon = document.getElementById('btnSwapWeapon');
const btnExitInterior = document.getElementById('btnExitInterior');
const psHpEl = document.getElementById('psHp');
const psGoldEl = document.getElementById('psGold');
const psArrowsEl = document.getElementById('psArrows');
const psWeaponEl = document.getElementById('psWeapon');

// Three.js Renderer + Post-Processing
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.15, 5500);
scene.add(camera);

// v19.6: Bypass UnrealBloomPass (prevents Adreno/Mali mobile GPU NaN half-float black-rectangle screen wipeouts!)
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new OutputPass());
const photoGradePass = createPhotoGradePass(window.innerWidth, window.innerHeight);
photoGradePass.uniforms.uVignette.value = 0.10;
photoGradePass.uniforms.uContrast.value = 1.10;
photoGradePass.uniforms.uSaturation.value = 1.18;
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
  paused: false,
  bowDrawing: false,
  bowDraw: 0,
  bowReleaseRecoil: 0,
  inInterior: false,
  interiorBldg: null,
  interiorMeta: null,
  exteriorReturn: null,
};

let activeDragonRig = null;
const walkableRider = actorFactory.createWalkableRider();

// v11.1 PHOTOREALISTIC FULL-MOTION 3D CAMERA-SPACE ARMORED SWORD ARM + SHIELD ARM RIG
// Combines true photography-grade transparent PNG armor/weapon cutouts with full 3D 3-phase cleave & brace motion!
function createFirstPersonWeaponRig() {
  const root = new THREE.Group();
  root.visible = false;

  const loadCutout = (path) => {
    const tex = texLoader.load(path);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.08,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  };

  // Dedicated camera-space warm fill light so the 3D bow wood, leather, gold & steel arrow gleam realistically
  const fpLight = new THREE.PointLight(0xfff1d6, 2.4, 4.5);
  fpLight.position.set(0.25, 0.35, -0.15);
  root.add(fpLight);

  // RIGHT ARM PIVOT (Melee Weapons)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.36, -0.48, -0.58);
  rightArmPivot.renderOrder = 30;
  root.add(rightArmPivot);

  const makeWeaponCard = (path, w, h, ox, oy, rotZ = 0, order = 31) => {
    const mat = loadCutout(path);
    mat.depthTest = false;
    mat.depthWrite = false;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(ox, oy, 0);
    m.rotation.z = rotZ;
    m.renderOrder = order;
    return m;
  };

  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x3b332e, roughness: 0.62, metalness: 0.45, depthTest: false, depthWrite: false,
  });
  const upperArmSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.95, 12), sleeveMat);
  upperArmSleeve.position.set(0.24, -0.52, 0.04);
  upperArmSleeve.rotation.set(0.25, 0, -0.34);
  upperArmSleeve.renderOrder = 29;
  rightArmPivot.add(upperArmSleeve);

  const swordCard   = makeWeaponCard('./assets/combat/fp_arm_sword_real.png',         1.16, 1.16, 0.02, 0.08, 0.03);
  const axeCard     = makeWeaponCard('./assets/combat/fp_arm_nordic_axe_real.png',    1.16, 1.16, 0.02, 0.08, 0.03);
  const guandaoCard = makeWeaponCard('./assets/combat/fp_arm_chinese_blade_real.png', 1.16, 1.16, 0.02, 0.08, 0.03);
  const macuaCard   = makeWeaponCard('./assets/combat/fp_arm_aztec_club_real.png',    1.16, 1.16, 0.02, 0.08, 0.03);
  axeCard.visible = guandaoCard.visible = macuaCard.visible = false;
  rightArmPivot.add(swordCard, axeCard, guandaoCard, macuaCard);

  // v19.6: REALISTIC 1ST-PERSON LAMINATED RECURVE WAR BOW + FEATHERED BROADHEAD ARROWS + ARTICULATED ARCHER ARMS!
  function makeArcheryTextures() {
    // 1. Rich Walnut & Yew Laminated Bow Wood Grain
    const cWood = document.createElement('canvas'); cWood.width = 256; cWood.height = 256;
    const gW = cWood.getContext('2d');
    const gradW = gW.createLinearGradient(0, 0, 256, 0);
    gradW.addColorStop(0.0, '#4a2611'); gradW.addColorStop(0.35, '#7a441f');
    gradW.addColorStop(0.65, '#5a2f15'); gradW.addColorStop(1.0, '#3e1e0d');
    gW.fillStyle = gradW; gW.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 64; i++) {
      gW.strokeStyle = i % 2 === 0 ? 'rgba(28,12,4,0.34)' : 'rgba(182,118,58,0.20)';
      gW.lineWidth = 1 + (i % 3);
      gW.beginPath();
      const x0 = (i * 4.2) % 256;
      gW.moveTo(x0, 0);
      gW.bezierCurveTo(x0 + 8, 85, x0 - 8, 170, x0 + 3, 256);
      gW.stroke();
    }
    const woodTex = new THREE.CanvasTexture(cWood);
    woodTex.colorSpace = THREE.SRGBColorSpace;
    woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;

    // 2. Grained Stitched Dark-Brown Archer's Leather (Grip, Bracers & Shooting Glove)
    const cLth = document.createElement('canvas'); cLth.width = 256; cLth.height = 256;
    const gL = cLth.getContext('2d');
    gL.fillStyle = '#3c2112'; gL.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 4) {
      for (let x = 0; x < 256; x += 4) {
        const v = ((x * 37 + y * 91) % 24) - 12;
        gL.fillStyle = `rgb(${62 + v}, ${34 + Math.floor(v * 0.6)}, ${19 + Math.floor(v * 0.4)})`;
        gL.fillRect(x, y, 4, 4);
      }
    }
    // Cross-laced leather wrapping & stitched seams
    gL.strokeStyle = 'rgba(22,10,4,0.65)'; gL.lineWidth = 4;
    for (let y = -128; y < 384; y += 28) {
      gL.beginPath(); gL.moveTo(0, y); gL.lineTo(256, y + 64); gL.stroke();
    }
    gL.strokeStyle = 'rgba(196,158,104,0.62)'; gL.lineWidth = 2; gL.setLineDash([6, 6]);
    gL.beginPath(); gL.moveTo(24, 0); gL.lineTo(24, 256); gL.moveTo(232, 0); gL.lineTo(232, 256); gL.stroke();
    const leatherTex = new THREE.CanvasTexture(cLth);
    leatherTex.colorSpace = THREE.SRGBColorSpace;
    leatherTex.wrapS = leatherTex.wrapT = THREE.RepeatWrapping;

    // 3. Warm Natural Shaded Skin Texture for Archer Forearms & Hands
    const cSkin = document.createElement('canvas'); cSkin.width = 128; cSkin.height = 128;
    const gS = cSkin.getContext('2d');
    const gradS = gS.createLinearGradient(0, 0, 128, 128);
    gradS.addColorStop(0.0, '#d9a480'); gradS.addColorStop(0.5, '#c88d67'); gradS.addColorStop(1.0, '#ae7450');
    gS.fillStyle = gradS; gS.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 400; i++) {
      const px = (i * 53) % 128, py = (i * 89) % 128;
      gS.fillStyle = i % 2 === 0 ? 'rgba(140,78,48,0.10)' : 'rgba(255,215,185,0.08)';
      gS.fillRect(px, py, 2, 2);
    }
    const skinTex = new THREE.CanvasTexture(cSkin);
    skinTex.colorSpace = THREE.SRGBColorSpace;

    // 4. Real Striped Hawk/Eagle Feather Fletching Vane (Alpha-Cutout)
    const cFth = document.createElement('canvas'); cFth.width = 128; cFth.height = 256;
    const gF = cFth.getContext('2d');
    gF.clearRect(0, 0, 128, 256);
    gF.save();
    gF.beginPath();
    gF.moveTo(14, 244);
    gF.quadraticCurveTo(118, 224, 112, 118);
    gF.quadraticCurveTo(106, 26, 18, 10);
    gF.lineTo(14, 244);
    gF.closePath();
    gF.clip();
    const gradF = gF.createLinearGradient(0, 0, 0, 256);
    gradF.addColorStop(0.0, '#f0e4cc'); gradF.addColorStop(0.28, '#b5281c');
    gradF.addColorStop(0.55, '#8c1b14'); gradF.addColorStop(0.82, '#e8dac0'); gradF.addColorStop(1.0, '#3e1810');
    gF.fillStyle = gradF; gF.fillRect(0, 0, 128, 256);
    // Individual diagonal feather barbs
    for (let y = 0; y < 260; y += 5) {
      gF.strokeStyle = y % 10 === 0 ? 'rgba(30,10,6,0.42)' : 'rgba(255,245,228,0.34)';
      gF.lineWidth = 1.6;
      gF.beginPath(); gF.moveTo(14, y); gF.lineTo(124, y - 22); gF.stroke();
    }
    gF.restore();
    const featherTex = new THREE.CanvasTexture(cFth);
    featherTex.colorSpace = THREE.SRGBColorSpace;

    return { woodTex, leatherTex, skinTex, featherTex };
  }

  const archTex = makeArcheryTextures();

  const bowPivot = new THREE.Group();
  bowPivot.position.set(0.02, -0.20, -0.60);
  bowPivot.rotation.set(0.02, 0.08, 0.16);
  bowPivot.visible = false;
  bowPivot.renderOrder = 32;
  root.add(bowPivot);

  const bowWoodMat = new THREE.MeshStandardMaterial({
    map: archTex.woodTex, color: 0xffffff, roughness: 0.42, metalness: 0.08, depthTest: true, depthWrite: true,
  });
  const bowLeatherMat = new THREE.MeshStandardMaterial({
    map: archTex.leatherTex, color: 0xffffff, roughness: 0.76, metalness: 0.06, depthTest: true, depthWrite: true,
  });
  const bowSkinMat = new THREE.MeshStandardMaterial({
    map: archTex.skinTex, color: 0xffffff, roughness: 0.62, metalness: 0.02, depthTest: true, depthWrite: true,
  });
  const bowGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a84e, roughness: 0.28, metalness: 0.86, depthTest: true, depthWrite: true,
  });
  const bowSteelMat = new THREE.MeshStandardMaterial({
    color: 0xdce6f0, roughness: 0.20, metalness: 0.92, depthTest: true, depthWrite: true,
  });
  const bowHornMat = new THREE.MeshStandardMaterial({
    color: 0xe6dcc4, roughness: 0.45, metalness: 0.05, depthTest: true, depthWrite: true,
  });
  const bowStringMat = new THREE.MeshBasicMaterial({
    color: 0xf2e8d2, depthTest: true, depthWrite: true,
  });
  const bowTunicMat = new THREE.MeshStandardMaterial({
    color: 0x2a313a, roughness: 0.88, metalness: 0.04, depthTest: true, depthWrite: true,
  });

  // Sculpted contoured leather-wrapped bow riser + carved arrow shelf
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.022, 0.24, 14), bowLeatherMat);
  riser.scale.set(0.85, 1.0, 1.25);
  riser.renderOrder = 34;
  bowPivot.add(riser);
  for (const gy of [-0.12, 0.12]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.024, 0.026, 14), bowGoldMat);
    band.position.y = gy;
    band.scale.set(0.88, 1.0, 1.25);
    band.renderOrder = 35;
    bowPivot.add(band);
  }
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.016, 0.052), bowLeatherMat);
  shelf.position.set(-0.026, 0.055, -0.006);
  shelf.renderOrder = 35;
  bowPivot.add(shelf);

  // Upper & Lower Sculpted Double-Recurve Flexing Wooden Limbs + Carved Horn Siyah Tips
  const upperLimbPivot = new THREE.Group();
  upperLimbPivot.position.set(0, 0.115, 0);
  bowPivot.add(upperLimbPivot);

  const upperCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.00, 0.00),
    new THREE.Vector3(0, 0.16, -0.035),
    new THREE.Vector3(0, 0.34, 0.045),
    new THREE.Vector3(0, 0.46, 0.125),
    new THREE.Vector3(0, 0.54, 0.095), // Classic recurve siyah forward sweep!
  ]);
  const upperLimb = new THREE.Mesh(new THREE.TubeGeometry(upperCurve, 22, 0.0145, 10, false), bowWoodMat);
  upperLimb.scale.set(0.75, 1.0, 1.25);
  upperLimb.renderOrder = 34;
  const upperWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.04, 10), bowLeatherMat);
  upperWrap.position.set(0, 0.45, 0.12); upperWrap.rotation.x = 0.45; upperWrap.renderOrder = 35;
  const upperNock = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.055, 8), bowHornMat);
  upperNock.position.set(0, 0.555, 0.090); upperNock.rotation.x = -0.35; upperNock.renderOrder = 35;
  upperLimbPivot.add(upperLimb, upperWrap, upperNock);

  const lowerLimbPivot = new THREE.Group();
  lowerLimbPivot.position.set(0, -0.115, 0);
  bowPivot.add(lowerLimbPivot);

  const lowerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.00, 0.00),
    new THREE.Vector3(0, -0.16, -0.035),
    new THREE.Vector3(0, -0.34, 0.045),
    new THREE.Vector3(0, -0.46, 0.125),
    new THREE.Vector3(0, -0.54, 0.095),
  ]);
  const lowerLimb = new THREE.Mesh(new THREE.TubeGeometry(lowerCurve, 22, 0.0145, 10, false), bowWoodMat);
  lowerLimb.scale.set(0.75, 1.0, 1.25);
  lowerLimb.renderOrder = 34;
  const lowerWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.014, 0.04, 10), bowLeatherMat);
  lowerWrap.position.set(0, -0.45, 0.12); lowerWrap.rotation.x = -0.45; lowerWrap.renderOrder = 35;
  const lowerNock = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.055, 8), bowHornMat);
  lowerNock.position.set(0, -0.555, 0.090); lowerNock.rotation.x = Math.PI + 0.35; lowerNock.renderOrder = 35;
  lowerLimbPivot.add(lowerLimb, lowerWrap, lowerNock);

  // Dynamic 2-Segment Taut Linen Bowstring (upper siyah tip -> arrow nock -> lower siyah tip)
  const strSegGeo = new THREE.CylinderGeometry(0.0036, 0.0036, 1.0, 6);
  const strUpper = new THREE.Mesh(strSegGeo, bowStringMat);
  const strLower = new THREE.Mesh(strSegGeo, bowStringMat);
  strUpper.renderOrder = 33;
  strLower.renderOrder = 33;
  bowPivot.add(strUpper, strLower);

  // Realistic Fletched Cedar War Arrow with Forged Broadhead Steel Blades & Barred Hawk Feathers!
  const arrowGroup = new THREE.Group();
  arrowGroup.position.set(-0.028, 0.065, 0.02);
  arrowGroup.renderOrder = 36;
  const arrowShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0072, 0.0068, 0.84, 10),
    bowWoodMat
  );
  arrowShaft.rotation.x = Math.PI / 2;
  arrowShaft.position.z = -0.16;
  arrowShaft.renderOrder = 36;

  // Forged steel broadhead collar + twin razor cutting blades
  const arrowFerrule = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.045, 8), bowSteelMat);
  arrowFerrule.rotation.x = Math.PI / 2;
  arrowFerrule.position.z = -0.57;
  arrowFerrule.renderOrder = 37;

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0.065);
  bladeShape.lineTo(0.024, -0.025);
  bladeShape.lineTo(0.008, -0.045);
  bladeShape.lineTo(0, -0.032);
  bladeShape.lineTo(-0.008, -0.045);
  bladeShape.lineTo(-0.024, -0.025);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 1 });
  bladeGeo.center();
  const arrowBlade1 = new THREE.Mesh(bladeGeo, bowSteelMat);
  arrowBlade1.rotation.x = -Math.PI / 2;
  arrowBlade1.position.z = -0.625;
  arrowBlade1.renderOrder = 37;
  const arrowBlade2 = arrowBlade1.clone();
  arrowBlade2.rotation.z = Math.PI / 2;
  arrowBlade2.renderOrder = 37;

  // Sinew binding & horn nock at arrow tail
  const arrowNock = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0075, 0.028, 8), bowHornMat);
  arrowNock.rotation.x = Math.PI / 2; arrowNock.position.z = 0.255; arrowNock.renderOrder = 37;

  // 3 Angled Real-Striped Feather Fletching Vanes
  const fletchMat = new THREE.MeshStandardMaterial({
    map: archTex.featherTex, transparent: true, alphaTest: 0.30, side: THREE.DoubleSide, roughness: 0.78, depthTest: true, depthWrite: true,
  });
  for (let f = 0; f < 3; f++) {
    const vane = new THREE.Mesh(new THREE.PlaneGeometry(0.048, 0.145), fletchMat);
    const ang = (f * Math.PI * 2) / 3 + 0.3;
    vane.position.set(Math.cos(ang) * 0.024, Math.sin(ang) * 0.024, 0.165);
    vane.rotation.x = Math.PI / 2;
    vane.rotation.y = -ang;
    vane.renderOrder = 37;
    arrowGroup.add(vane);
  }
  arrowGroup.add(arrowShaft, arrowFerrule, arrowBlade1, arrowBlade2, arrowNock);
  bowPivot.add(arrowGroup);

  // LEFT ARCHER ARM: Realistic Sculpted Forearm, Stitched Leather Bracer & Gloved Hand Gripping the Bow!
  const bowLeftArm = new THREE.Group();
  // Palm wrapping around the back-left of the riser
  const lPalm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), bowLeatherMat);
  lPalm.scale.set(0.95, 1.15, 0.82);
  lPalm.position.set(0.012, -0.015, 0.022); lPalm.renderOrder = 36;
  // 4 curled fingers gripping the front of the leather bow handle
  for (let fi = 0; fi < 4; fi++) {
    const fg = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0085, 0.056, 8), bowSkinMat);
    fg.position.set(-0.006, 0.024 - fi * 0.024, -0.016);
    fg.rotation.z = Math.PI * 0.5;
    fg.rotation.y = 0.28;
    fg.renderOrder = 37;
    bowLeftArm.add(fg);
  }
  // Left thumb bracing the side of the grip
  const lThumb = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.058, 8), bowSkinMat);
  lThumb.position.set(-0.024, 0.032, 0.014); lThumb.rotation.set(0.35, 0, 0.72); lThumb.renderOrder = 37;
  // Tapered wrist + skin forearm + strapped stitched leather bracer (armguard) + brass straps + dark tunic sleeve!
  const lWrist = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.035, 0.09, 12), bowSkinMat);
  lWrist.position.set(-0.028, -0.042, 0.068); lWrist.rotation.set(1.06, 0.0, -0.45); lWrist.renderOrder = 35;
  const lBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.24, 12), bowLeatherMat);
  lBracer.position.set(-0.098, -0.125, 0.185); lBracer.rotation.set(1.06, 0.0, -0.45); lBracer.renderOrder = 35;
  for (const sOff of [-0.07, 0.0, 0.07]) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.043 - sOff * 0.04, 0.0045, 6, 14), bowGoldMat);
    strap.position.set(-0.098 + sOff * 0.35, -0.125 + sOff * 0.45, 0.185 - sOff * 0.80);
    strap.rotation.set(1.06 + Math.PI * 0.5, 0.0, -0.45);
    strap.renderOrder = 36;
    bowLeftArm.add(strap);
  }
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.062, 0.28, 12), bowTunicMat);
  lSleeve.position.set(-0.185, -0.235, 0.345); lSleeve.rotation.set(1.02, 0.0, -0.48); lSleeve.renderOrder = 34;
  bowLeftArm.add(lPalm, lThumb, lWrist, lBracer, lSleeve);
  bowPivot.add(bowLeftArm);

  // RIGHT DRAWING ARM: Realistic Sculpted Forearm, Leather Bracer & Hooked Archery Fingers Pulling the Bowstring!
  const bowDrawArm = new THREE.Group();
  const rPalm = new THREE.Mesh(new THREE.SphereGeometry(0.040, 12, 10), bowLeatherMat);
  rPalm.scale.set(0.85, 1.05, 1.18);
  rPalm.position.set(0.032, -0.008, 0.022); rPalm.renderOrder = 38;
  // 3 hooked drawing fingers gripping the bowstring & arrow nock
  for (let fi = 0; fi < 3; fi++) {
    const df = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.052, 8), bowSkinMat);
    df.position.set(0.004, 0.016 - fi * 0.020, -0.010);
    df.rotation.z = Math.PI * 0.5;
    df.rotation.y = -0.32;
    df.renderOrder = 39;
    bowDrawArm.add(df);
  }
  const rThumb = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.011, 0.050, 8), bowSkinMat);
  rThumb.position.set(0.026, 0.028, -0.008); rThumb.rotation.set(0.4, 0, -0.55); rThumb.renderOrder = 39;
  const rWrist = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.036, 0.085, 12), bowSkinMat);
  rWrist.position.set(0.066, -0.024, 0.074); rWrist.rotation.set(1.30, 0.0, 0.42); rWrist.renderOrder = 38;
  const rBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.050, 0.25, 12), bowLeatherMat);
  rBracer.position.set(0.148, -0.072, 0.205); rBracer.rotation.set(1.24, 0.0, 0.46); rBracer.renderOrder = 37;
  const rCuff = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.005, 6, 14), bowGoldMat);
  rCuff.position.set(0.095, -0.040, 0.118); rCuff.rotation.set(1.24 + Math.PI * 0.5, 0.0, 0.46); rCuff.renderOrder = 38;
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.066, 0.30, 12), bowTunicMat);
  rSleeve.position.set(0.255, -0.148, 0.355); rSleeve.rotation.set(1.12, 0.0, 0.54); rSleeve.renderOrder = 36;
  bowDrawArm.add(rPalm, rThumb, rWrist, rBracer, rCuff, rSleeve);
  bowPivot.add(bowDrawArm);

  const _strA = new THREE.Vector3();
  const _strB = new THREE.Vector3();
  const _strMid = new THREE.Vector3();
  const _strDir = new THREE.Vector3();
  const _upAxis = new THREE.Vector3(0, 1, 0);

  function positionStringSegment(mesh, p1, p2) {
    _strMid.copy(p1).add(p2).multiplyScalar(0.5);
    _strDir.copy(p2).sub(p1);
    const len = _strDir.length();
    mesh.position.copy(_strMid);
    mesh.scale.set(1, Math.max(0.001, len), 1);
    if (len > 0.0001) {
      mesh.quaternion.setFromUnitVectors(_upAxis, _strDir.normalize());
    }
  }

  function updateBowDrawPose(draw, recoil, walkBobX, walkBobY, hasArrows) {
    const d = Math.max(0, Math.min(1, draw));
    const flex = d * 0.26 - recoil * 0.09;
    upperLimbPivot.rotation.x = flex;
    lowerLimbPivot.rotation.x = -flex;

    // Upper & lower siyah nock tips in bowPivot local space
    const tipY = 0.65 - d * 0.045;
    const tipZ = 0.095 + d * 0.125;
    const nockY = 0.065;
    const nockZ = 0.095 + d * 0.35 - recoil * 0.06;

    _strA.set(0, tipY, tipZ);
    _strB.set(-0.012, nockY, nockZ);
    positionStringSegment(strUpper, _strA, _strB);

    _strA.set(0, -tipY, tipZ);
    positionStringSegment(strLower, _strA, _strB);

    // Slide nocked feathered broadhead arrow smoothly back with the string
    arrowGroup.visible = hasArrows && recoil < 0.32;
    arrowGroup.position.set(-0.026, nockY, nockZ - 0.25);

    // Right drawing arm physically pulls the bowstring & arrow nock back toward your cheek!
    bowDrawArm.position.set(-0.006 + d * 0.015 + recoil * 0.05, nockY - 0.008 - recoil * 0.02, nockZ + 0.010 + recoil * 0.06);
    bowDrawArm.rotation.set(-0.05 * d + recoil * 0.16, 0.10 - d * 0.10, -0.06 + d * 0.04);

    // Clean FPS archery framing: BOTH left bow arm & right drawing arm clearly visible, aiming straight down the arrow!
    const sway = 1.0 - d * 0.65;
    bowPivot.position.set(
      0.06 - d * 0.045 + walkBobX * sway,
      -0.21 + d * 0.055 - walkBobY * sway + recoil * 0.03,
      -0.64 + d * 0.05 + recoil * 0.04
    );
    bowPivot.rotation.set(
      0.02 - d * 0.015 + recoil * 0.08,
      0.12 - d * 0.05,
      0.20 - d * 0.09
    );
  }
  updateBowDrawPose(0, 0, 0, 0, true);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.visible = false;
  root.add(leftArmPivot);

  camera.add(root);
  return {
    root, rightArmPivot, leftArmPivot, bowPivot,
    weapons: { european: swordCard, nordic: axeCard, chinese: guandaoCard, aztec: macuaCard, bow: bowPivot },
    updateBowDrawPose,
    setWeapon(realmId, isBow) {
      Object.values(this.weapons).forEach((w) => { w.visible = false; });
      rightArmPivot.visible = !isBow;
      bowPivot.visible = isBow;
      upperArmSleeve.visible = !isBow;
      leftArmPivot.visible = false;
      if (!isBow) {
        (this.weapons[realmId] || this.weapons.european).visible = true;
      } else {
        // Tint bow limbs & fletching to match realm!
        const tints = { european: 0xffe4c8, chinese: 0xb8f0dc, nordic: 0xe0e8f0, aztec: 0xffdf9e };
        const fletches = { european: 0xd92b2b, chinese: 0x20b284, nordic: 0xdbeeff, aztec: 0x28c76f };
        bowWoodMat.color.setHex(tints[realmId] || 0x5c361a);
        fletchMat.color.setHex(fletches[realmId] || 0xd92b2b);
      }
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
combat.spawnRealmEncounters('european', REALM_WORLD_DEFS.european.landmarks, world.forestGroves);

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
    combat.spawnRealmEncounters(def.id, def.landmarks, world.forestGroves);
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

function triggerOnFootAttack(drawPower = 0.8) {
  if (state.mode !== 'FOOT') return;
  const aimDir = new THREE.Vector3();
  camera.getWorldDirection(aimDir);
  combat.triggerAttack(state.riderPos, aimDir, drawPower);
}

function startBowDrawOrMelee() {
  if (state.mode !== 'FOOT') return;
  if (combat.equippedSlot === 'bow' && combat.hasBow) {
    if (combat.arrowsCount <= 0) {
      triggerOnFootAttack(0.5);
      return;
    }
    state.bowDrawing = true;
  } else {
    triggerOnFootAttack();
  }
}

function releaseBowDraw() {
  if (!state.bowDrawing) return;
  const power = Math.max(0.28, state.bowDraw);
  state.bowDrawing = false;
  state.bowDraw = 0;
  state.bowReleaseRecoil = 1.0;
  if (state.mode === 'FOOT' && combat.equippedSlot === 'bow') {
    triggerOnFootAttack(power);
  }
}

// --- MODE TRANSITIONS: FLY <-> CRAWL <-> ON FOOT ---
function toggleLandOrTakeoff() {
  if (state.mode === 'FOOT') {
    showToast('Mount your dragon first [F] to fly or crawl.');
    return;
  }
  const groundY = Math.max(WATER_LEVEL + 0.8, world.getWalkableSurfaceHeight(state.dragonPos.x, state.dragonPos.z, state.dragonPos.y, 60));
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
    const groundY = Math.max(WATER_LEVEL + 0.8, world.getWalkableSurfaceHeight(state.dragonPos.x, state.dragonPos.z, state.dragonPos.y, 60));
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
function isGameplayPaused() {
  return !state.started || state.paused || state.marketOpen || state.transitioning;
}

function updatePauseStats() {
  if (!psHpEl) return;
  const hp = Math.round(combat.playerHp ?? 100);
  const maxHp = Math.round(combat.playerMaxHp ?? 100);
  const arrows = combat.arrowsCount ?? 0;
  const theme = combat.theme || {};
  const label = combat.equippedSlot === 'bow' ? (theme.bowName || 'Realm Longbow') : (theme.meleeName || 'Realm Sword');
  psHpEl.textContent = `${hp} / ${maxHp}`;
  psGoldEl.textContent = `${profile.gold}`;
  psArrowsEl.textContent = `${arrows}`;
  psWeaponEl.textContent = label;
}

function setPaused(val) {
  if (!state.started) return;
  state.paused = Boolean(val);
  if (state.paused) {
    state.bowDrawing = false;
    state.bowDraw = 0;
    state.breathing = false;
    state.draggingLook = false;
    updatePauseStats();
  }
  pauseModal?.classList.toggle('hidden', !state.paused);
  if (btnPause) btnPause.textContent = state.paused ? '▶ RESUME' : '⏸ PAUSE';
}

function swapWeaponAction() {
  if (!state.started) return;
  // If on dragon, gently dismount or toggle weapon so the player can always swap!
  if (state.mode !== 'FOOT') {
    combat.toggleWeapon();
    showToast(`Equipped ${combat.getWeaponHudState().label} (Press F to dismount and use!)`);
    updateWeaponHud();
    updatePauseStats();
    return;
  }
  combat.toggleWeapon();
  state.bowDrawing = false;
  state.bowDraw = 0;
  updateWeaponHud();
  updatePauseStats();
}

function enterBuildingInterior(bldg) {
  if (!bldg || state.inInterior) return;
  state.exteriorReturn = {
    x: bldg.doorX,
    y: bldg.doorY,
    z: bldg.doorZ,
    yaw: bldg.rotY,
    wasFirstPerson: state.firstPerson,
  };
  state.interiorBldg = bldg;
  state.interiorMeta = world.buildInteriorChamber(bldg);
  state.inInterior = true;
  combat.camShake = 0;
  state.mode = 'FOOT';
  state.firstPerson = true;
  state.riderPos.copy(state.interiorMeta.spawnPos);
  state.riderVelY = 0;
  state.riderGrounded = true;
  state.camYaw = 0;
  state.camPitch = 0.04;
  state.bowDrawing = false;
  state.bowDraw = 0;
  btnExitInterior?.classList.remove('hidden');
  battleBanner?.classList.add('hidden');
  if (fpWeaponRig) fpWeaponRig.root.visible = true;
  const ambushCount = combat.spawnIndoorAmbush(state.interiorMeta.bounds, bldg.style || 'tavern');
  updateHudLabels();
  showToast(`Entered ${bldg.label} — ${ambushCount} hostile raiders ambushed you inside! Weapons ready!`);
  audio.play('relic', 0.42, 0.92);
}

function exitBuildingInterior() {
  if (!state.inInterior) return;
  combat.clearIndoorEnemies();
  world.clearInteriorChamber();
  state.inInterior = false;
  const ret = state.exteriorReturn;
  if (ret) {
    state.riderPos.set(ret.x, ret.y, ret.z);
    state.camYaw = ret.yaw + Math.PI;
    state.camPitch = 0.06;
    state.firstPerson = ret.wasFirstPerson;
  }
  state.interiorBldg = null;
  state.interiorMeta = null;
  btnExitInterior?.classList.add('hidden');
  if (fpWeaponRig && state.firstPerson && state.mode === 'FOOT') fpWeaponRig.root.visible = true;
  updateHudLabels();
  showToast('Stepped back outside.');
  audio.play('flap', 0.35, 1.15);
}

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
  const fireLbl = onFoot ? (combat.equippedSlot === 'bow' && combat.hasBow ? '<span class="ico">🏹</span>DRAW' : '<span class="ico">⚔️</span>STRIKE') : '<span class="ico">🔥</span>FLAME';
  if (fireL) fireL.innerHTML = fireLbl;
  if (fireR) fireR.innerHTML = fireLbl;
  if (novaBtn) novaBtn.innerHTML = onFoot ? '<span class="ico">🏹</span>WEAPON' : '<span class="ico">☄️</span>NOVA';

  updateWeaponHud();
}

function triggerContextualInteract() {
  if (!state.currentInteract) return;
  const ci = state.currentInteract;
  if (ci.type === 'market') openMarket(true);
  else if (ci.type === 'enter_building') enterBuildingInterior(ci.bldg);
  else if (ci.type === 'exit_building') exitBuildingInterior();
  else if (ci.type === 'interior_supply') setPaused(true);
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

function bindHold(id, prop, onDownExtra = null, onUpExtra = null) {
  const el = document.getElementById(id);
  if (!el) return;
  let pid = null;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); el.setPointerCapture(e.pointerId); pid = e.pointerId;
    el.classList.add('active'); state[prop] = true;
    if (onDownExtra) onDownExtra();
  });
  const end = (e) => {
    if (e.pointerId !== pid) return;
    pid = null; el.classList.remove('active'); state[prop] = false;
    if (onUpExtra) onUpExtra();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
bindHold('tBoost', 'touchBoost');
bindHold('tFireL', 'touchFireL', () => { if (state.mode === 'FOOT') startBowDrawOrMelee(); }, () => { if (state.mode === 'FOOT') releaseBowDraw(); });
bindHold('tFireR', 'touchFireR', () => { if (state.mode === 'FOOT') startBowDrawOrMelee(); }, () => { if (state.mode === 'FOOT') releaseBowDraw(); });

document.getElementById('tLand')?.addEventListener('pointerdown', (e) => { e.preventDefault(); toggleLandOrTakeoff(); });
document.getElementById('tDismount')?.addEventListener('pointerdown', (e) => { e.preventDefault(); toggleDismountOrMount(); });
document.getElementById('tUse')?.addEventListener('pointerdown', (e) => { e.preventDefault(); triggerContextualInteract(); });
document.getElementById('tRoll')?.addEventListener('pointerdown', (e) => { e.preventDefault(); triggerRollOrJump(); });
document.getElementById('tNova')?.addEventListener('pointerdown', (e) => { e.preventDefault(); triggerNovaOrSwitchWeapon(); });

btnCam?.addEventListener('click', toggleCameraView);
realmChips.forEach((chip) => {
  chip.addEventListener('click', () => transitionToRealm(chip.dataset.realm));
});

btnPause?.addEventListener('click', () => setPaused(!state.paused));
btnResumeGame?.addEventListener('click', () => setPaused(false));
btnSwapWeapon?.addEventListener('click', swapWeaponAction);
btnExitInterior?.addEventListener('click', exitBuildingInterior);
document.getElementById('btnBuyPotion')?.addEventListener('click', () => {
  if (combat.playerHp >= combat.playerMaxHp) { showToast('Health is already full!'); return; }
  if (profile.gold < 40) { showToast('Need 40 Gold for a Vitality Potion!'); return; }
  profile.gold -= 40;
  combat.playerHp = combat.playerMaxHp;
  saveProfile(); updateHudLabels(); updatePauseStats();
  audio.play('relic', 0.55, 1.15);
  showToast('❤️ Restored to 100 HP!');
});
document.getElementById('btnBuyArrows')?.addEventListener('click', () => {
  if (profile.gold < 30) { showToast('Need 30 Gold for +20 Arrows!'); return; }
  profile.gold -= 30;
  combat.hasBow = true;
  combat.arrowsCount += 20;
  saveProfile(); updateHudLabels(); updatePauseStats();
  audio.play('relic', 0.55, 1.25);
  showToast('🏹 Restocked +20 Arrows!');
});
document.getElementById('btnPauseSwap')?.addEventListener('click', swapWeaponAction);
document.getElementById('btnPauseMarket')?.addEventListener('click', () => { setPaused(false); openMarket(true); });
document.getElementById('btnMarket').addEventListener('click', () => { if (state.paused) setPaused(false); openMarket(!state.marketOpen); });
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
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.marketOpen) { openMarket(false); return; }
    setPaused(!state.paused);
    return;
  }
  if (e.code === 'KeyB') { if (state.paused) setPaused(false); openMarket(!state.marketOpen); return; }
  if (state.marketOpen || state.paused) return;
  if (e.code === 'KeyL' && !state.inInterior) toggleLandOrTakeoff();
  if (e.code === 'KeyF' && !state.inInterior) toggleDismountOrMount();
  if (e.code === 'KeyC' && !state.inInterior) callDragonToRider();
  if (e.code === 'KeyE') triggerContextualInteract();
  if (e.code === 'KeyV' && !state.inInterior) toggleCameraView();
  if (e.code === 'KeyR' && !state.inInterior) triggerRollOrJump();
  if (e.code === 'KeyG' || e.code === 'KeyX' || e.code === 'Tab') { e.preventDefault(); swapWeaponAction(); }
  if (e.code === 'KeyM') { e.preventDefault(); triggerNovaOrSwitchWeapon(); }
  if (e.code === 'KeyQ' && state.mode === 'FOOT' && !e.repeat) startBowDrawOrMelee();
  if (!state.inInterior) {
    if (e.code === 'Digit1') transitionToRealm('european');
    if (e.code === 'Digit2') transitionToRealm('chinese');
    if (e.code === 'Digit3') transitionToRealm('nordic');
    if (e.code === 'Digit4') transitionToRealm('aztec');
  }
});
window.addEventListener('keyup', (e) => {
  state.keys[e.code] = false;
  if (e.code === 'KeyQ' && state.bowDrawing) releaseBowDraw();
});
window.addEventListener('wheel', (e) => {
  if (isGameplayPaused() || state.mode !== 'FOOT') return;
  if (Math.abs(e.deltaY) > 10) swapWeaponAction();
}, { passive: true });

canvas.addEventListener('mousedown', (e) => {
  if (isGameplayPaused()) return;
  if (e.button === 0) {
    state.draggingLook = true;
    state.lastMouseX = e.clientX;
    state.lastMouseY = e.clientY;
  } else if (e.button === 2) {
    if (state.mode === 'FOOT') startBowDrawOrMelee();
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
    state.camPitch = Math.max(-1.48, Math.min(1.15, state.camPitch + dy * 0.0048));
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) state.draggingLook = false;
  if (e.button === 2) {
    state.breathing = false;
    if (state.bowDrawing) releaseBowDraw();
  }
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
const waterRipples = [];
const _rippleGeo = new THREE.RingGeometry(0.32, 0.54, 24);
_rippleGeo.rotateX(-Math.PI / 2);
function spawnWaterRipple(x, z, scaleBoost = 1.0) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xdff4ff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(_rippleGeo, mat);
  mesh.position.set(x, WATER_LEVEL + 0.12, z);
  scene.add(mesh);
  waterRipples.push({ mesh, mat, age: 0, maxAge: 1.05, scaleBoost });
}
function updateWaterRipples(dt) {
  for (let i = waterRipples.length - 1; i >= 0; i--) {
    const r = waterRipples[i];
    r.age += dt;
    const p = r.age / r.maxAge;
    if (p >= 1) {
      scene.remove(r.mesh);
      r.mat.dispose();
      waterRipples.splice(i, 1);
    } else {
      const s = (0.7 + p * 3.8) * r.scaleBoost;
      r.mesh.scale.set(s, 1, s);
      r.mat.opacity = 0.68 * (1 - p) * (1 - p);
    }
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = now * 0.001;

  const activePos = state.mode === 'FOOT' ? state.riderPos : state.dragonPos;
  let rollExtra = 0;

  if (state.portalCooldown > 0) state.portalCooldown = Math.max(0, state.portalCooldown - dt);

  if (!isGameplayPaused()) {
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
      state.camPitch = Math.max(-1.48, Math.min(1.15, state.camPitch + lookY * 1.75 * dt));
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
      state.dragonPos.y += climb * 24 * dt;

      state.dragonPos.x = THREE.MathUtils.clamp(state.dragonPos.x, -2100, 2100);
      state.dragonPos.z = THREE.MathUtils.clamp(state.dragonPos.z, -2100, 2100);
      world.resolveGroundCollision(state.dragonPos, 3.2, true, true);
      const groundY = Math.max(WATER_LEVEL + 1.0, world.getWalkableSurfaceHeight(state.dragonPos.x, state.dragonPos.z, state.dragonPos.y, 12));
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
      state.dragonPos.y = Math.min(740, state.dragonPos.y);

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
      const surfY = Math.max(WATER_LEVEL + 0.6, world.getWalkableSurfaceHeight(state.dragonPos.x, state.dragonPos.z, state.dragonPos.y, 5.5));
      state.dragonPos.y += (surfY + 1.3 - state.dragonPos.y) * Math.min(1, dt * 14);
      world.resolveGroundCollision(state.dragonPos, 2.2, true, true);

      // Compute subtle slope pitch so dragon hugs pyramid steps & castle ramps while crawling
      const aheadX = state.dragonPos.x - Math.sin(state.dragonYaw) * 2.4;
      const aheadZ = state.dragonPos.z - Math.cos(state.dragonYaw) * 2.4;
      const aheadY = Math.max(WATER_LEVEL + 0.6, world.getWalkableSurfaceHeight(aheadX, aheadZ, state.dragonPos.y, 5.5));
      const slopePitch = THREE.MathUtils.clamp(Math.atan2(aheadY - surfY, 2.4), -0.48, 0.48);
      state.dragonPitch += (slopePitch - state.dragonPitch) * Math.min(1, dt * 8);

      if (state.keys['Space']) toggleLandOrTakeoff();

      if (activeDragonRig) {
        activeDragonRig.root.position.copy(state.dragonPos);
        activeDragonRig.root.rotation.order = 'YXZ';
        activeDragonRig.root.rotation.set(state.dragonPitch, state.dragonYaw, 0);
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

      if (state.inInterior && state.interiorMeta) {
      world.updateInterior(dt);
        const b = state.interiorMeta.bounds;
        state.riderPos.x = THREE.MathUtils.clamp(state.riderPos.x + vx * dt, b.minX, b.maxX);
        state.riderPos.z = THREE.MathUtils.clamp(state.riderPos.z + vz * dt, b.minZ, b.maxZ);
      } else {
        state.riderPos.x = THREE.MathUtils.clamp(state.riderPos.x + vx * dt, -2100, 2100);
        state.riderPos.z = THREE.MathUtils.clamp(state.riderPos.z + vz * dt, -2100, 2100);
        world.resolveGroundCollision(state.riderPos, 0.7, true, true);
      }

      if (state.keys['Space'] && state.riderGrounded) {
        state.riderVelY = 9.2;
        state.riderGrounded = false;
        audio.play('flap', 0.35, 1.55);
      }
      state.riderVelY -= 21 * dt;
      state.riderPos.y += state.riderVelY * dt;
      const gy = (state.inInterior && state.interiorMeta)
        ? state.interiorMeta.bounds.floorY
        : Math.max(WATER_LEVEL + 0.15, world.getWalkableSurfaceHeight(state.riderPos.x, state.riderPos.z, state.riderPos.y + 0.5, 3.2));
      if (state.riderPos.y <= gy) {
        state.riderPos.y = gy;
        state.riderVelY = 0;
        state.riderGrounded = true;
      }

      if (len > 0.08) {
        state.riderYaw = Math.atan2(-vx, -vz);
        state.riderWalkPhase += dt * (boost ? 13 : 8.5);
        if (state.riderGrounded) {
          state._footstepCd = (state._footstepCd || 0) - dt;
          if (state._footstepCd <= 0) {
            const rawGroundY = state.inInterior ? 20 : getTerrainHeight(state.riderPos.x, state.riderPos.z);
            const inWater = !state.inInterior && rawGroundY <= WATER_LEVEL + 0.95;
            const surface = state.inInterior ? 'stone' : ((state.realmId === 'nordic' || rawGroundY > 44) ? 'snow' : 'earth');
            audio.playFootstep(inWater, boost, surface);
            if (inWater) spawnWaterRipple(state.riderPos.x, state.riderPos.z, boost ? 1.35 : 1.0);
            state._footstepCd = boost ? 0.28 : 0.43;
          }
          // v20.0 Real field-recorded pushing-through-brush / pine branch rustle when walking near foliage
          if (!state.inInterior && Array.isArray(world.treePositions) && world.treePositions.length) {
            state._brushCd = (state._brushCd || 0) - dt;
            if (state._brushCd <= 0) {
              const rx = state.riderPos.x;
              const rz = state.riderPos.z;
              let brushed = false;
              for (let i = 0; i < world.treePositions.length; i++) {
                const tr = world.treePositions[i];
                const dx = rx - tr.x;
                const dz = rz - tr.z;
                const thresh = (tr.r || 4.0) + 1.2;
                if (dx * dx + dz * dz < thresh * thresh) {
                  brushed = true;
                  break;
                }
              }
              if (brushed) {
                audio.playBrushRustle(boost);
                state._brushCd = boost ? (0.65 + Math.random() * 0.25) : (0.95 + Math.random() * 0.40);
              }
            }
          }
        }
      } else {
        state._footstepCd = 0.08;
      }
      const swing = len > 0.08 ? Math.sin(state.riderWalkPhase) * 0.62 : 0;
      walkableRider.legL.rotation.x = swing;
      walkableRider.legR.rotation.x = -swing;
      walkableRider.armL.rotation.x = -swing * 0.7;
      walkableRider.armR.rotation.x = combat.swingAnim > 0 ? (-1.9 * Math.sin(combat.swingAnim * Math.PI)) : (swing * 0.7);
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
        } else if (s > 0) {
          // Phase 3: Weighty Follow-Through & Spring Recovery to Guard Stance
          const t = s / 0.34;
          const e = t * t;
          px = -0.52 * e; py = -0.20 * e; pz = 0.0;
          rx = -1.20 * e; ry = 0.93 * e; rz = 1.07 * e;
        }

        if (combat.equippedSlot === 'bow' && combat.hasBow) {
          if (state.bowDrawing) {
            state.bowDraw = Math.min(1.0, state.bowDraw + dt * 1.55);
          } else {
            state.bowDraw = Math.max(0.0, state.bowDraw - dt * 5.0);
          }
          if (state.bowReleaseRecoil > 0) {
            state.bowReleaseRecoil = Math.max(0.0, state.bowReleaseRecoil - dt * 4.5);
          }
          fpWeaponRig.updateBowDrawPose(state.bowDraw, state.bowReleaseRecoil, walkBobX, walkBobY, combat.arrowsCount > 0);
          if (footCrosshair) {
            footCrosshair.classList.toggle('drawing', state.bowDraw > 0.08);
            const cScale = 1.0 - state.bowDraw * 0.36;
            footCrosshair.style.transform = `scale(${cScale.toFixed(3)})`;
          }
        } else {
          state.bowDrawing = false;
          state.bowDraw = 0;
          if (footCrosshair) {
            footCrosshair.classList.remove('drawing');
            footCrosshair.style.transform = '';
          }
          fpWeaponRig.rightArmPivot.position.set(0.36 + walkBobX + px * 0.72, -0.48 - walkBobY + py * 0.55, -0.58 + pz * 0.25);
          fpWeaponRig.rightArmPivot.rotation.set(rx * 0.25, ry * 0.35, rz * 0.65);
        }
      }

      // Repeat melee slash if holding touch strike button (bow uses hold-to-draw, release-to-fire!)
      if ((state.touchFireL || state.touchFireR) && combat.equippedSlot !== 'bow' && combat.attackCd <= 0) {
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
    if (state.inInterior && state.interiorMeta) {
      if (state.riderPos.distanceTo(state.interiorMeta.exitPos) < 3.4) {
        prompt = { type: 'exit_building', text: `[E] / TAP — EXIT ${state.interiorBldg.label.toUpperCase()}` };
      } else if (state.riderPos.distanceTo(state.interiorMeta.supplyPos) < 3.6) {
        prompt = { type: 'interior_supply', text: '[E] / TAP — OPEN SAFE SUPPLIES & RESTOCK' };
      }
    }
    if (!prompt && !state.inInterior) for (const mz of world.marketZones) {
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
    if (!prompt && !state.inInterior && state.mode === 'FOOT' && Array.isArray(world.enterableBuildings)) {
      for (const eb of world.enterableBuildings) {
        const dDoor = Math.hypot(activePos.x - eb.doorX, activePos.z - eb.doorZ);
        const dCenter = Math.hypot(activePos.x - eb.x, activePos.z - eb.z);
        if (dDoor < 7.5 || dCenter < eb.radius + 3.2) {
          prompt = { type: 'enter_building', bldg: eb, text: `[E] / TAP — ENTER ${eb.label.toUpperCase()}` };
          break;
        }
      }
    }
    if (!prompt && !state.inInterior) {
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
    locInfoEl.textContent = state.inInterior && state.interiorBldg
      ? `${state.interiorBldg.label} (Safe Interior Sanctuary)`
      : `${world.realmDef.title} • ${nearestLm.name} (${Math.round(nearestD)}m) • Alt ${alt}m`;
  }

  const targetFov = (state.mode === 'FOOT' && combat.equippedSlot === 'bow' && state.bowDraw > 0.02)
    ? (66 - state.bowDraw * 12)
    : 66;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 10);
    camera.updateProjectionMatrix();
  }

  // --- CAMERA: 1ST-PERSON (WITH RIGHT-STICK FREE-LOOK!) OR 3RD-PERSON CHASE ---
  const shakeX = combat.camShake > 0 ? (Math.random() - 0.5) * combat.camShake : 0;
  const shakeY = combat.camShake > 0 ? (Math.random() - 0.5) * combat.camShake : 0;

  if (state.firstPerson) {
    if (state.mode === 'FOOT') {
      const sx = state.inInterior ? 0 : shakeX;
      const sy = state.inInterior ? 0 : shakeY;
      if (state.inInterior) combat.camShake = 0;
      camera.position.set(state.riderPos.x + sx, state.riderPos.y + 1.78 + sy, state.riderPos.z);
      _tmpEuler.set(-state.camPitch, state.camYaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(_tmpEuler);
    } else {
      // v20.1 Polished 1st-Person Dragon Saddle POV: seated right behind the smooth curved neck & dorsal crest!
      _tmpEuler.set(state.dragonPitch, state.dragonYaw, state.dragonRoll + rollExtra, 'YXZ');
      _tmpQuat.setFromEuler(_tmpEuler);
      const fpBreathBob = Math.sin(time * (state.mode === 'FLY' ? 4.6 : 2.1)) * (state.mode === 'FLY' ? 0.10 : 0.03);
      _tmpVec.set(0, 2.46 + fpBreathBob, -1.18).applyQuaternion(_tmpQuat);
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
    if (state.inInterior) {
      world.updateInteriorChamber(time);
      world.updateInterior(dt);
      if (!isGameplayPaused()) {
        combat.update(dt, time, activePos, true, camera, state.interiorMeta?.bounds);
      }
    } else if (!isGameplayPaused()) {
      fireballVfx.update(dt, time, true);
      explosions.update(dt);
      world.update(dt, time, activePos);
      updateWaterRipples(dt);
    const cloudMistEl = document.getElementById('cloudMistOverlay');
    if (cloudMistEl && world.getCloudDensityAt) {
      const cd = world.getCloudDensityAt(camera.position);
      cloudMistEl.style.opacity = (cd * 0.72).toFixed(3);
    }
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
      },
      state.mode === 'FOOT'
    );
    const skyBattle = wildManager.getActiveFoeBattleStatus();
    if (battleBanner && skyBattle.engagedCount > 0 && battleBanner.classList.contains('hidden')) {
      const mins = Math.floor(skyBattle.maxTimer / 60);
      const secs = Math.floor(skyBattle.maxTimer % 60).toString().padStart(2, '0');
      battleBanner.textContent = `🐉 SKY BATTLE • ${skyBattle.engagedCount} Hostile Dragon Rider${skyBattle.engagedCount > 1 ? 's' : ''} • ${mins}:${secs}`;
      battleBanner.classList.remove('hidden');
    }
      combat.checkGroundFireIgnition((pt) => world.isPointInFire(pt));
      combat.update(dt, time, activePos, state.mode === 'FOOT', camera, null, (arrowPos, arrowDmg) =>
        wildManager.checkProjectileHit(arrowPos, 3.2, arrowDmg, (foe) => {
          try {
            explosions.spawn(foe.rig.root.position.clone(), 0xff4518, 2.2, true);
            audio.play('explosion', 0.72, 0.82);
          } catch {}
          profile.gold += 150;
          saveProfile();
          updateHudLabels();
          showToast(`🏹 Shot down ${foe.riderTitle} from the ground! +150 Gold`);
        }, true)
      );
      // v20.1 Always hide legacy flat 2D realBowHud so our true 3D laminated recurve bow & feathered arrow render cleanly!
      const _rbHud = document.getElementById('realBowHud');
      if (_rbHud) _rbHud.style.display = 'none';
      if (fpWeaponRig && fpWeaponRig.root) {
        fpWeaponRig.root.visible = Boolean(state.firstPerson && state.mode === 'FOOT');
      }
    }
    if (!state.inInterior) {
      drawMinimap(activePos, state.mode === 'FOOT' ? state.camYaw : state.dragonYaw);
    }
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

window.__DF_TEST__ = { state, camera, world, combat, toggleDismountOrMount, triggerOnFootAttack, toggleCameraView, swapWeaponAction, setPaused, enterBuildingInterior, exitBuildingInterior, enterWorld: () => document.getElementById('btnEnterWorld')?.click() };
