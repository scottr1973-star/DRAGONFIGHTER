// DRAGON FIGHTER v8.0 — Open World Realm Controller (Free Flight, Land & Crawl, On-Foot Rider, Wild Taming, Dragon & Accessory Market)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import { DragonAudio } from '../audio/DragonAudio.js';
import { createPhotoGradePass } from '../graphics/photoGradePass.js';
import { DRAGON_SPECIES, DRAGON_ACCESSORIES, getSpeciesById, getAccessoryById } from './DragonCatalog.js';
import { OpenWorldBuilder, getTerrainHeight, WATER_LEVEL, LANDMARKS } from './OpenWorldBuilder.js?v=8.4';
import { DragonActorFactory, animateOpenWorldDragon, WildDragonManager } from './DragonActors.js?v=8.4';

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

// Three.js Renderer + Feature-Film Post-Processing
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.25, 2200);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.24, 0.55, 0.86);
composer.addPass(bloomPass);
const photoGradePass = createPhotoGradePass(window.innerWidth, window.innerHeight);
photoGradePass.uniforms.uVignette.value = 0.08;
photoGradePass.uniforms.uContrast.value = 1.04;
photoGradePass.uniforms.uSaturation.value = 1.14;
composer.addPass(photoGradePass);

const audio = new DragonAudio();
const texLoader = new THREE.TextureLoader();
const gltfLoader = new GLTFLoader();

const world = new OpenWorldBuilder(scene, texLoader, gltfLoader, renderer);
const actorFactory = new DragonActorFactory(gltfLoader, texLoader);
const wildManager = new WildDragonManager(scene, actorFactory);

// Persistent Player Profile (saved locally in browser)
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
  marketOpen: false,
  marketTab: 'dragons',
  touchVisible: false,
  mode: 'FLY', // 'FLY' | 'CRAWL' | 'FOOT'
  camYaw: 0,
  camPitch: 0.22,
  dragonPos: new THREE.Vector3(185, 36, 230),
  dragonYaw: Math.PI,
  dragonPitch: 0,
  dragonRoll: 0,
  dragonSpeed: 0,
  riderPos: new THREE.Vector3(185, 14, 210),
  riderYaw: Math.PI,
  riderVelY: 0,
  riderGrounded: true,
  riderWalkPhase: 0,
  breathing: false,
  fireballs: [],
  fireCd: 0,
  keys: Object.create(null),
  stickMove: { x: 0, y: 0 },
  stickLook: { x: 0, y: 0 },
  touchUp: false,
  touchDown: false,
  touchBoost: false,
  touchFireL: false,
  touchFireR: false,
  draggingLook: false,
  lastMouseX: 0,
  lastMouseY: 0,
  currentInteract: null,
};

let activeDragonRig = null;
const walkableRider = actorFactory.createWalkableRider();
walkableRider.root.visible = false;
scene.add(walkableRider.root);

// Toast Helper
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
}

function getEffectiveStats() {
  const spec = getSpeciesById(profile.activeDragonId);
  let speedBonus = 0;
  let fireBonus = 0;
  let goldMult = 1.0;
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

async function mountDragonSpecies(speciesId) {
  const prevPos = activeDragonRig ? activeDragonRig.root.position.clone() : state.dragonPos.clone();
  const prevYaw = state.dragonYaw;
  if (activeDragonRig) {
    scene.remove(activeDragonRig.root);
  }
  profile.activeDragonId = speciesId;
  saveProfile();
  activeDragonRig = await actorFactory.createDragonInstance(speciesId, profile.equippedAccessories);
  activeDragonRig.root.position.copy(prevPos);
  activeDragonRig.root.rotation.y = prevYaw;
  if (activeDragonRig.riderSeatMesh) {
    activeDragonRig.riderSeatMesh.visible = (state.mode !== 'FOOT');
  }
  scene.add(activeDragonRig.root);
  mountNameEl.textContent = getSpeciesById(speciesId).name;
}

// Initialize starter dragon & wild dragons
mountDragonSpecies(profile.activeDragonId);
wildManager.spawnWildDragons();

// --- DRAGONFIRE BREATH PROJECTILES ---
const fbGeo = new THREE.SphereGeometry(0.75, 12, 10);
function spawnDragonFireball() {
  if (!activeDragonRig) return;
  const { spec, firePower } = getEffectiveStats();
  const fwd = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(state.dragonPitch, state.dragonYaw, 0, 'YXZ')).normalize();
  const start = state.dragonPos.clone().addScaledVector(fwd, 4.2);
  start.y += 0.7;

  const mat = new THREE.MeshBasicMaterial({
    color: spec.breathColor, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const mesh = new THREE.Mesh(fbGeo, mat);
  mesh.position.copy(start);
  mesh.scale.setScalar(0.85 * Math.sqrt(firePower));
  scene.add(mesh);

  state.fireballs.push({
    mesh,
    vel: fwd.multiplyScalar(78 + state.dragonSpeed),
    life: 1.35,
  });
}

// --- MODE TRANSITIONS: FLY <-> CRAWL <-> ON FOOT ---
function toggleLandOrTakeoff() {
  if (state.mode === 'FOOT') {
    showToast('Mount your dragon first [F] to fly or crawl.');
    return;
  }
  const groundY = Math.max(WATER_LEVEL + 0.8, getTerrainHeight(state.dragonPos.x, state.dragonPos.z));
  if (state.mode === 'FLY') {
    if (state.dragonPos.y - groundY > 42) {
      // Glide swiftly down toward ground landing height
      state.dragonPos.y = groundY + 1.4;
    } else {
      state.dragonPos.y = groundY + 1.4;
    }
    state.mode = 'CRAWL';
    state.dragonPitch = 0;
    state.dragonRoll = 0;
    audio.play('flap', 0.45, 0.75);
    showToast('Landed — Dragon Ground Crawl Mode (Press F to Dismount on Foot)');
  } else if (state.mode === 'CRAWL') {
    state.mode = 'FLY';
    state.dragonPos.y = Math.max(state.dragonPos.y + 4.5, groundY + 6.0);
    state.dragonSpeed = 24;
    audio.play('roar', 0.48, 1.0);
    audio.play('flap', 0.55, 1.05);
    showToast('Airborne — Free Open-World Flight');
  }
  updateHudLabels();
}

function toggleDismountOrMount() {
  if (state.mode === 'FLY') {
    // Auto-land cleanly if near ground, otherwise instruct to land
    const groundY = Math.max(WATER_LEVEL + 0.8, getTerrainHeight(state.dragonPos.x, state.dragonPos.z));
    if (state.dragonPos.y - groundY < 24) {
      state.dragonPos.y = groundY + 1.3;
      state.mode = 'CRAWL';
    } else {
      showToast('Press [L] to Land before dismounting your dragon!');
      return;
    }
  }

  if (state.mode === 'CRAWL') {
    // Dismount onto foot right beside the parked dragon
    state.mode = 'FOOT';
    const side = new THREE.Vector3(Math.cos(state.dragonYaw), 0, -Math.sin(state.dragonYaw));
    state.riderPos.copy(state.dragonPos).addScaledVector(side, 4.6);
    state.riderPos.y = Math.max(WATER_LEVEL + 0.3, getTerrainHeight(state.riderPos.x, state.riderPos.z));
    state.riderYaw = state.dragonYaw;
    walkableRider.root.position.copy(state.riderPos);
    walkableRider.root.visible = true;
    if (activeDragonRig && activeDragonRig.riderSeatMesh) activeDragonRig.riderSeatMesh.visible = false;
    showToast('Dismounted — Exploring on Foot! Walk to villages, castles, or wild dragons.');
  } else if (state.mode === 'FOOT') {
    // Check if near parked dragon OR near a wild dragon!
    const distOwn = state.riderPos.distanceTo(state.dragonPos);
    const nearWild = wildManager.findNearestWild(state.riderPos, 14);
    if (nearWild && distOwn > 11) {
      tameAndRideWild(nearWild);
      return;
    }
    if (distOwn < 14) {
      state.mode = 'CRAWL';
      walkableRider.root.visible = false;
      if (activeDragonRig && activeDragonRig.riderSeatMesh) activeDragonRig.riderSeatMesh.visible = true;
      audio.play('roar', 0.36, 1.08);
      showToast(`Mounted ${getSpeciesById(profile.activeDragonId).name} — Press [L] to Takeoff!`);
    } else {
      showToast('Walk closer to your dragon or press [C] to Call Dragon!');
    }
  }
  updateHudLabels();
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
  walkableRider.root.visible = false;
  await mountDragonSpecies(wild.speciesId);
  audio.play('roar', 0.55, 1.04);
  updateHudLabels();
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
          if (profile.gold < sp.price) {
            showToast(`Need ${sp.price - profile.gold} more Gold! Collect relics or sell a dragon.`);
            return;
          }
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
          if (equipped) {
            profile.equippedAccessories = profile.equippedAccessories.filter((id) => id !== acc.id);
          } else {
            profile.equippedAccessories.push(acc.id);
          }
          saveProfile();
          actorFactory.applyAccessories(activeDragonRig, profile.equippedAccessories);
          showToast(equipped ? `Unequipped ${acc.name}` : `Equipped ${acc.name}!`);
          renderMarket();
        };
        actions.appendChild(eqBtn);

        const sellBtn = document.createElement('button');
        sellBtn.className = 'mk-btn sell';
        sellBtn.textContent = `SELL +${acc.sellValue}g`;
        sellBtn.onclick = () => {
          profile.ownedAccessories = profile.ownedAccessories.filter((id) => id !== acc.id);
          profile.equippedAccessories = profile.equippedAccessories.filter((id) => id !== acc.id);
          profile.gold += acc.sellValue;
          saveProfile();
          actorFactory.applyAccessories(activeDragonRig, profile.equippedAccessories);
          audio.play('relic', 0.45, 0.95);
          showToast(`Sold ${acc.name} for ${acc.sellValue} Gold!`);
          renderMarket();
        };
        actions.appendChild(sellBtn);
      } else {
        const buyBtn = document.createElement('button');
        buyBtn.className = 'mk-btn buy';
        buyBtn.textContent = `BUY • ${acc.price} GOLD`;
        buyBtn.onclick = () => {
          if (profile.gold < acc.price) {
            showToast(`Need ${acc.price - profile.gold} more Gold!`);
            return;
          }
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
  modeBadgeEl.textContent = state.mode === 'FLY' ? 'SOARING' : (state.mode === 'CRAWL' ? 'GROUND CRAWL' : 'ON FOOT');
  goldValEl.textContent = profile.gold;
  const disBtn = document.getElementById('tDismount');
  if (disBtn) disBtn.innerHTML = state.mode === 'FOOT' ? '<span class="ico">🐉</span>MOUNT' : '<span class="ico">🚶</span>DISMOUNT';
  const landBtn = document.getElementById('tLand');
  if (landBtn) landBtn.innerHTML = state.mode === 'FLY' ? '<span class="ico">⤓</span>LAND' : '<span class="ico">⤒</span>TAKEOFF';
}

function triggerContextualInteract() {
  if (!state.currentInteract) return;
  const ci = state.currentInteract;
  if (ci.type === 'market') openMarket(true);
  else if (ci.type === 'wild') tameAndRideWild(ci.wild);
  else if (ci.type === 'mount_own') toggleDismountOrMount();
}

// --- MINIMAP ---
function drawMinimap(playerPos, yaw) {
  const ctx = mmCtx;
  const W = mmCanvas.width, H = mmCanvas.height;
  const cx = W / 2, cy = H / 2;
  const scale = 0.085; // ~650m radar radius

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

  // Landmarks (Villages & Castles)
  for (const lm of LANDMARKS) {
    const [lx, ly] = toMap(lm.x, lm.z);
    ctx.fillStyle = lm.color;
    ctx.beginPath(); ctx.arc(lx, ly, 4.2, 0, Math.PI * 2); ctx.fill();
  }

  // Wild Dragons (cyan/emerald dots)
  for (const w of wildManager.wilds) {
    const [wx, wy] = toMap(w.rig.root.position.x, w.rig.root.position.z);
    ctx.fillStyle = '#4ef2ff';
    ctx.beginPath(); ctx.arc(wx, wy, 3.0, 0, Math.PI * 2); ctx.fill();
  }

  // Parked Player Dragon when on foot
  if (state.mode === 'FOOT') {
    const [dx, dy] = toMap(state.dragonPos.x, state.dragonPos.z);
    ctx.fillStyle = '#ff6a24';
    ctx.beginPath(); ctx.arc(dx, dy, 4.0, 0, Math.PI * 2); ctx.fill();
  }

  // Player directional arrow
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

function bindHold(id, prop) {
  const el = document.getElementById(id);
  if (!el) return;
  let pid = null;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); pid = e.pointerId; el.classList.add('active'); state[prop] = true; });
  const end = (e) => { if (e.pointerId !== pid) return; pid = null; el.classList.remove('active'); state[prop] = false; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
bindHold('tBoost', 'touchBoost');
bindHold('tFireL', 'touchFireL');
bindHold('tFireR', 'touchFireR');

document.getElementById('tLand').addEventListener('pointerdown', (e) => { e.preventDefault(); toggleLandOrTakeoff(); });
document.getElementById('tDismount').addEventListener('pointerdown', (e) => { e.preventDefault(); toggleDismountOrMount(); });
document.getElementById('tUse').addEventListener('pointerdown', (e) => { e.preventDefault(); triggerContextualInteract(); });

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

document.getElementById('btnEnterWorld').addEventListener('click', () => {
  welcomeOverlay.classList.add('hidden');
  state.started = true;
  try {
    audio.start();
    audio.play('roar', 0.5, 1.0);
  } catch (err) {
    console.warn('Audio init warning:', err);
  }
  updateHudLabels();
});

// Keyboard & Mouse Look
window.addEventListener('keydown', (e) => {
  state.keys[e.code] = true;
  if (!state.started) return;
  if (e.code === 'KeyB') { openMarket(!state.marketOpen); return; }
  if (state.marketOpen) {
    if (e.code === 'Escape') openMarket(false);
    return;
  }
  if (e.code === 'KeyL') toggleLandOrTakeoff();
  if (e.code === 'KeyF') toggleDismountOrMount();
  if (e.code === 'KeyC') callDragonToRider();
  if (e.code === 'KeyE') triggerContextualInteract();
});
window.addEventListener('keyup', (e) => { state.keys[e.code] = false; });

canvas.addEventListener('mousedown', (e) => {
  if (!state.started || state.marketOpen) return;
  if (e.button === 0) {
    state.draggingLook = true;
    state.lastMouseX = e.clientX;
    state.lastMouseY = e.clientY;
  } else if (e.button === 2) {
    state.breathing = true;
  }
});
window.addEventListener('mousemove', (e) => {
  if (!state.draggingLook) return;
  const dx = e.clientX - state.lastMouseX;
  const dy = e.clientY - state.lastMouseY;
  state.lastMouseX = e.clientX;
  state.lastMouseY = e.clientY;
  state.camYaw -= dx * 0.0055;
  state.camPitch = Math.max(-0.55, Math.min(0.85, state.camPitch + dy * 0.0045));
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

  if (state.started && !state.marketOpen) {
    const { flySpeed, crawlSpeed, goldMult } = getEffectiveStats();

    // Look Stick / Arrow Keys
    const lookX = state.stickLook.x + (state.keys['ArrowRight'] ? 1 : 0) - (state.keys['ArrowLeft'] ? 1 : 0);
    const lookY = state.stickLook.y + (state.keys['ArrowDown'] ? 1 : 0) - (state.keys['ArrowUp'] ? 1 : 0);
    state.camYaw -= lookX * 2.1 * dt;
    state.camPitch = Math.max(-0.5, Math.min(0.85, state.camPitch + lookY * 1.4 * dt));

    const moveF = (state.keys['KeyW'] ? 1 : 0) - (state.keys['KeyS'] ? 1 : 0) - state.stickMove.y;
    const moveR = (state.keys['KeyD'] ? 1 : 0) - (state.keys['KeyA'] ? 1 : 0) + state.stickMove.x;
    const boost = Boolean(state.keys['ShiftLeft'] || state.keys['ShiftRight'] || state.touchBoost);

    // 1. DRAGON FLIGHT MODE
    if (state.mode === 'FLY') {
      state.dragonYaw -= moveR * 1.65 * dt;
      // Gently align camera behind dragon when turning
      if (!state.draggingLook && Math.abs(lookX) < 0.05) {
        const diff = Math.atan2(Math.sin(state.dragonYaw - state.camYaw), Math.cos(state.dragonYaw - state.camYaw));
        state.camYaw += diff * Math.min(1, dt * 3.0);
      }

      // Intuitive joystick flight: Left Stick Up/Down (or W/S / Space/X) climbs & dives directly!
      const climb = THREE.MathUtils.clamp(
        -state.stickMove.y
        + (state.keys['KeyW'] || state.keys['Space'] ? 1 : 0)
        - (state.keys['KeyS'] || state.keys['KeyX'] || state.keys['ControlLeft'] ? 1 : 0),
        -1, 1
      );
      const targetSpeed = flySpeed * (boost ? 1.52 : (climb < -0.25 ? 1.15 : 0.92));
      state.dragonSpeed += (targetSpeed - state.dragonSpeed) * Math.min(1, dt * 3.2);

      const targetPitch = climb * 0.48;
      state.dragonPitch += (targetPitch - state.dragonPitch) * Math.min(1, dt * 5.0);
      const targetRoll = -moveR * 0.52;
      state.dragonRoll += (targetRoll - state.dragonRoll) * Math.min(1, dt * 5.2);

      const fwd = new THREE.Vector3(-Math.sin(state.dragonYaw), Math.sin(state.dragonPitch), -Math.cos(state.dragonYaw)).normalize();
      state.dragonPos.addScaledVector(fwd, state.dragonSpeed * dt);
      state.dragonPos.y += climb * 16 * dt;

      // Clamp world boundaries & auto-transition to ground crawl if descending gently onto terrain!
      state.dragonPos.x = THREE.MathUtils.clamp(state.dragonPos.x, -940, 940);
      state.dragonPos.z = THREE.MathUtils.clamp(state.dragonPos.z, -940, 940);
      const groundY = Math.max(WATER_LEVEL + 1.0, getTerrainHeight(state.dragonPos.x, state.dragonPos.z));
      if (state.dragonPos.y < groundY + 1.6) {
        state.dragonPos.y = groundY + 1.4;
        if (climb < 0) {
          state.mode = 'CRAWL';
          state.dragonPitch = 0;
          state.dragonRoll = 0;
          updateHudLabels();
          showToast('Touched Down — Dragon Crawl Mode');
        }
      }
      state.dragonPos.y = Math.min(260, state.dragonPos.y);

      if (activeDragonRig) {
        activeDragonRig.root.position.copy(state.dragonPos);
        activeDragonRig.root.rotation.order = 'YXZ';
        activeDragonRig.root.rotation.set(state.dragonPitch, state.dragonYaw, state.dragonRoll);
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
      state.dragonPos.x = THREE.MathUtils.clamp(state.dragonPos.x, -940, 940);
      state.dragonPos.z = THREE.MathUtils.clamp(state.dragonPos.z, -940, 940);
      world.resolveGroundCollision(state.dragonPos, 2.2);

      const groundY = Math.max(WATER_LEVEL + 0.6, getTerrainHeight(state.dragonPos.x, state.dragonPos.z));
      state.dragonPos.y = groundY + 1.3;

      // Press Space while crawling to leap into the sky!
      if (state.keys['Space'] || state.touchUp) {
        toggleLandOrTakeoff();
      }

      if (activeDragonRig) {
        activeDragonRig.root.position.copy(state.dragonPos);
        activeDragonRig.root.rotation.order = 'YXZ';
        activeDragonRig.root.rotation.set(0, state.dragonYaw, 0);
      }
    }
    // 3. RIDER ON FOOT EXPLORATION MODE
    else if (state.mode === 'FOOT') {
      const len = Math.hypot(moveF, moveR);
      const nF = len > 1 ? moveF / len : moveF;
      const nR = len > 1 ? moveR / len : moveR;
      const walkSpd = boost ? 13.5 : 7.8;

      const sinY = Math.sin(state.camYaw);
      const cosY = Math.cos(state.camYaw);
      const vx = (-sinY * nF + cosY * nR) * walkSpd;
      const vz = (-cosY * nF - sinY * nR) * walkSpd;

      state.riderPos.x = THREE.MathUtils.clamp(state.riderPos.x + vx * dt, -940, 940);
      state.riderPos.z = THREE.MathUtils.clamp(state.riderPos.z + vz * dt, -940, 940);
      world.resolveGroundCollision(state.riderPos, 0.7);

      if ((state.keys['Space'] || state.touchUp) && state.riderGrounded) {
        state.riderVelY = 8.4;
        state.riderGrounded = false;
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
    }

    // Dragonfire Breath (available in FLY and CRAWL modes)
    const wantFlame = state.mode !== 'FOOT' && Boolean(state.keys['KeyQ'] || state.breathing || state.touchFireL || state.touchFireR);
    audio.setBreathActive(wantFlame, 0.45);
    if (state.fireCd > 0) state.fireCd -= dt;
    if (wantFlame && state.fireCd <= 0) {
      state.fireCd = 0.085;
      spawnDragonFireball();
    }

    // Animate Player Dragon Rig
    if (activeDragonRig) {
      const rigMode = state.mode === 'FOOT' ? 'IDLE' : state.mode;
      const speedNorm = Math.min(1, state.dragonSpeed / Math.max(1, flySpeed));
      animateOpenWorldDragon(activeDragonRig, time, rigMode, speedNorm, wantFlame ? 1 : 0, state.dragonRoll);
    }

    // Update Fireballs
    for (let i = state.fireballs.length - 1; i >= 0; i--) {
      const fb = state.fireballs[i];
      fb.life -= dt;
      fb.mesh.position.addScaledVector(fb.vel, dt);
      fb.mesh.scale.addScalar(dt * 1.4);
      fb.mesh.material.opacity = Math.max(0, fb.life / 1.35);
      if (fb.life <= 0) {
        scene.remove(fb.mesh);
        fb.mesh.material.dispose();
        state.fireballs.splice(i, 1);
      }
    }

    // Collect Golden Relics & Sky Rings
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

    // Contextual Interact Prompts (Market Stall, Wild Dragon Taming, Own Dragon Mounting)
    let prompt = null;
    for (const mz of world.marketZones) {
      if (Math.hypot(activePos.x - mz.x, activePos.z - mz.z) < mz.r + (state.mode === 'FOOT' ? 2 : 6)) {
        prompt = { type: 'market', text: `[E] / TAP — OPEN ${mz.name.toUpperCase()}` };
        break;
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
    let nearestLm = LANDMARKS[0];
    let nearestD = Infinity;
    for (const lm of LANDMARKS) {
      const d = Math.hypot(activePos.x - lm.x, activePos.z - lm.z);
      if (d < nearestD) { nearestD = d; nearestLm = lm; }
    }
    const gy = Math.max(WATER_LEVEL, getTerrainHeight(activePos.x, activePos.z));
    const alt = Math.max(0, Math.round(activePos.y - gy));
    locInfoEl.textContent = `${nearestLm.name} (${Math.round(nearestD)}m) • Alt ${alt}m`;
  }

  // Smooth Cinematic 3rd-Person Chase Camera
  const camDist = state.mode === 'FOOT' ? 6.8 : (state.mode === 'CRAWL' ? 14.5 : 19.5);
  const camLift = state.mode === 'FOOT' ? 2.6 : (state.mode === 'CRAWL' ? 4.8 : 5.8);
  const targetLook = activePos.clone().add(new THREE.Vector3(0, state.mode === 'FOOT' ? 1.5 : 2.2, 0));
  const desiredCam = new THREE.Vector3(
    targetLook.x + Math.sin(state.camYaw) * Math.cos(state.camPitch) * camDist,
    targetLook.y + camLift + Math.sin(state.camPitch) * camDist,
    targetLook.z + Math.cos(state.camYaw) * Math.cos(state.camPitch) * camDist
  );
  const camGround = Math.max(WATER_LEVEL + 1.2, getTerrainHeight(desiredCam.x, desiredCam.z) + 1.4);
  if (desiredCam.y < camGround) desiredCam.y = camGround;
  camera.position.lerp(desiredCam, Math.min(1, dt * 8.5));
  camera.lookAt(targetLook);

  try {
    world.update(dt, time, activePos);
    wildManager.update(dt, time);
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
