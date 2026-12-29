// Dragon Fighter v10.0 — Close-Quarters Combat, Realm-Pure Warrior NPCs,
// Discoverable Realm-Matched Bows & Arrows, 90-Second Persistent Battles & Gruesome Blood/Gore VFX
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const REALM_NPC_GLBS = {
  european: [
    { url: './assets/npcs/npc_european_knight.glb', role: 'melee', label: 'Highland Knight' },
    { url: './assets/npcs/npc_european_archer.glb', role: 'ranged', label: 'Highland Ranger' },
  ],
  chinese: [
    { url: './assets/npcs/npc_chinese_halberdier.glb', role: 'melee', label: 'Jade Halberdier' },
    { url: './assets/npcs/npc_chinese_archer.glb', role: 'ranged', label: 'Jade Sky Scout' },
  ],
  nordic: [
    { url: './assets/npcs/npc_nordic_raider.glb', role: 'melee', label: 'Frostspire Raider' },
    { url: './assets/npcs/npc_nordic_hunter.glb', role: 'ranged', label: 'Frostspire Hunter' },
  ],
  aztec: [
    { url: './assets/npcs/npc_aztec_jaguar.glb', role: 'melee', label: 'Jaguar Warrior' },
  ],
};

function cloneSkinnedGLB(source) {
  const sourceLookup = new Map();
  const cloneLookup = new Map();
  const clone = source.clone(true);

  const parallelTraverse = (a, b, cb) => {
    cb(a, b);
    for (let i = 0; i < a.children.length; i++) {
      if (b.children[i]) parallelTraverse(a.children[i], b.children[i], cb);
    }
  };
  parallelTraverse(source, clone, (srcNode, clnNode) => {
    sourceLookup.set(clnNode, srcNode);
    cloneLookup.set(srcNode, clnNode);
  });

  clone.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const srcMesh = sourceLookup.get(node);
    const srcBones = srcMesh.skeleton.bones;
    const clnBones = srcBones.map((b) => cloneLookup.get(b));
    node.bind(new THREE.Skeleton(clnBones, srcMesh.skeleton.boneInverses), node.bindMatrix);
  });
  return clone;
}
import { getTerrainHeight, WATER_LEVEL } from './OpenWorldBuilder.js?v=10.2';

export const REALM_COMBAT_THEMES = {
  european: {
    enemyName: 'Highland Raider Knight',
    enemyTex: './assets/combat/npc_european_knight.png',
    meleeName: 'Royal Steel Longsword',
    meleeTex: './assets/combat/wpn_european_sword.png',
    meleeDmg: 34,
    meleeRange: 4.4,
    bowName: 'Highland Yew Longbow',
    arrowName: 'Steel-Tipped Bodkin Arrows',
    arrowShaftColor: 0x6b4423,
    arrowTipColor: 0xd8e0e8,
    arrowFletchColor: 0xc92a2a,
    bowTint: 0xffffff,
  },
  chinese: {
    enemyName: 'Jade Dynasty Halberdier',
    enemyTex: './assets/combat/npc_chinese_guandao.png',
    meleeName: 'Imperial Jade Greatsword',
    meleeTex: './assets/combat/wpn_chinese_blade.png',
    meleeDmg: 36,
    meleeRange: 4.7,
    bowName: 'Imperial Jade Recurve Bow',
    arrowName: 'Gilded Jade-Fletched Arrows',
    arrowShaftColor: 0x3b2a1a,
    arrowTipColor: 0xffe066,
    arrowFletchColor: 0x20b284,
    bowTint: 0xb8ffe0,
  },
  nordic: {
    enemyName: 'Frostspire Viking Berserker',
    enemyTex: './assets/combat/npc_nordic_viking.png',
    meleeName: 'Norse Bearded Battleaxe',
    meleeTex: './assets/combat/wpn_nordic_axe.png',
    meleeDmg: 40,
    meleeRange: 4.3,
    bowName: 'Frost-Ash Viking Warbow',
    arrowName: 'Rune-Forged Iron Arrows',
    arrowShaftColor: 0x8a7968,
    arrowTipColor: 0xb8d8ff,
    arrowFletchColor: 0xe6f2ff,
    bowTint: 0xcce8ff,
  },
  aztec: {
    enemyName: 'Quetzal Jaguar Warrior',
    enemyTex: './assets/combat/npc_aztec_jaguar.png',
    meleeName: 'Obsidian Sun War-Mace',
    meleeTex: './assets/combat/wpn_aztec_club.png',
    meleeDmg: 38,
    meleeRange: 4.2,
    bowName: 'Quetzal Feathered Sun Bow',
    arrowName: 'Obsidian-Tipped Quetzal Arrows',
    arrowShaftColor: 0x8c5628,
    arrowTipColor: 0x1a1820,
    arrowFletchColor: 0x28c76f,
    bowTint: 0xffe4a0,
  },
};

function makeBloodDecalTex() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);

  const cx = S * 0.5, cy = S * 0.5;

  // 1. Irregular jagged arterial splatter body (organic fluid fingers, NOT circles!)
  g.save();
  g.translate(cx, cy);
  g.beginPath();
  const lobes = 44;
  for (let i = 0; i <= lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const spike = Math.pow(0.5 + 0.5 * Math.sin(a * 7.0 + 0.8), 2.4) * 32
                + Math.pow(0.5 + 0.5 * Math.cos(a * 13.0 - 1.1), 3.0) * 24;
    const r = 34 + spike + Math.sin(a * 3.0) * 10;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
  const bodyGrd = g.createRadialGradient(-8, -8, 6, 0, 0, 88);
  bodyGrd.addColorStop(0.0,  'rgba(48, 2, 4, 0.98)');   // Deep glossy clotted core
  bodyGrd.addColorStop(0.45, 'rgba(104, 4, 9, 0.95)');  // Rich arterial crimson
  bodyGrd.addColorStop(0.82, 'rgba(138, 9, 14, 0.86)'); // Thinner wet edge
  bodyGrd.addColorStop(1.0,  'rgba(78, 2, 5, 0.0)');
  g.fillStyle = bodyGrd;
  g.fill();

  // 2. High-velocity directional splatter streaks & tapered tails radiating outward
  const streaks = 22;
  for (let i = 0; i < streaks; i++) {
    const a = (i / streaks) * Math.PI * 2 + Math.sin(i * 4.7) * 0.28;
    const startR = 30 + (i % 5) * 6;
    const len = 32 + ((i * 19) % 58);
    const w0 = 3.5 + (i % 4) * 1.4;
    g.save();
    g.rotate(a);
    g.beginPath();
    g.moveTo(startR, -w0);
    g.quadraticCurveTo(startR + len * 0.55, -w0 * 0.35, startR + len, 0);
    g.quadraticCurveTo(startR + len * 0.55,  w0 * 0.35, startR,  w0);
    g.closePath();
    g.fillStyle = i % 3 === 0 ? 'rgba(72, 3, 6, 0.94)' : 'rgba(126, 7, 11, 0.88)';
    g.fill();

    // Elongated teardrop satellite speck past streak tip
    if (i % 2 === 0) {
      const tipX = startR + len + 6 + (i % 7) * 2.5;
      g.beginPath();
      g.ellipse(tipX, 0, 4.5 + (i % 3) * 1.5, 1.8 + (i % 2) * 0.9, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(112, 5, 9, 0.86)';
      g.fill();
    }
    g.restore();
  }

  // 3. Wet specular liquid sheen highlights (gives 3D pooled fluid depth!)
  const sheen1 = g.createRadialGradient(-14, -16, 2, -10, -12, 26);
  sheen1.addColorStop(0.0, 'rgba(255, 210, 210, 0.42)');
  sheen1.addColorStop(0.4, 'rgba(220, 60, 65, 0.16)');
  sheen1.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  g.fillStyle = sheen1;
  g.beginPath();
  g.ellipse(-10, -12, 24, 14, -0.45, 0, Math.PI * 2);
  g.fill();

  const sheen2 = g.createRadialGradient(16, 12, 1, 16, 12, 14);
  sheen2.addColorStop(0.0, 'rgba(255, 220, 220, 0.32)');
  sheen2.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  g.fillStyle = sheen2;
  g.beginPath();
  g.ellipse(16, 12, 13, 7, 0.3, 0, Math.PI * 2);
  g.fill();
  g.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeContactShadowTex() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  grd.addColorStop(0, 'rgba(0,0,0,0.62)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export class CombatSystem {
  constructor(scene, texLoader, audio, callbacks) {
    this.scene = scene;
    this.texLoader = texLoader;
    this.audio = audio;
    this.cb = callbacks; // { showToast, addGold, onPlayerDamaged, onWeaponChanged, onBattleStatus }

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.realmId = 'european';
    this.theme = REALM_COMBAT_THEMES.european;

    this.enemies = [];
    this.pickups = [];
    this.arrows = [];
    this.bloodParticles = [];
    this.bloodDecals = [];

    this.bloodTex = makeBloodDecalTex();
    this.shadowTex = makeContactShadowTex();
    this.bloodDropGeo = new THREE.SphereGeometry(0.085, 6, 5);
    this.bloodMatBright = new THREE.MeshStandardMaterial({ color: 0x6e0408, roughness: 0.12, metalness: 0.10 });
    this.bloodMatDark = new THREE.MeshStandardMaterial({ color: 0x2e0103, roughness: 0.14, metalness: 0.08 });
    this.bloodMistTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d');
      const rg = g.createRadialGradient(64, 64, 4, 64, 64, 60);
      rg.addColorStop(0, 'rgba(95, 4, 8, 0.72)');
      rg.addColorStop(0.45, 'rgba(65, 2, 5, 0.36)');
      rg.addColorStop(1, 'rgba(40, 0, 2, 0)');
      g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    this.bloodMists = [];
    this.decalGeo = new THREE.PlaneGeometry(1, 1);
    this.decalGeo.rotateX(-Math.PI / 2);

    this.playerHp = 100;
    this.playerMaxHp = 100;
    this.hasBow = true;
    this.arrowsCount = 24;
    this.equippedSlot = 'melee'; // 'melee' | 'bow'
    this.attackCd = 0;
    this.swingAnim = 0; // 0..1 swing arc animation
    this.activeBattleTimer = 0; // 90-second (1.5 minute) battle persistence
    this.camShake = 0;
  }

  _loadTex(path) {
    const t = this.texLoader.load(path);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  clearRealm() {
    while (this.group.children.length > 0) {
      const child = this.group.children[0];
      this.group.remove(child);
      child.traverse?.((o) => {
        if (o.geometry && o.geometry !== this.bloodDropGeo && o.geometry !== this.decalGeo) {
          o.geometry.dispose?.();
        }
        if (o.material && o.material !== this.bloodMatBright && o.material !== this.bloodMatDark) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
          else o.material.dispose?.();
        }
      });
    }
    this.enemies = [];
    this.pickups = [];
    this.arrows = [];
    this.bloodParticles = [];
    this.bloodDecals = [];
    this.activeBattleTimer = 0;
  }

  spawnRealmEncounters(realmId, landmarkCenters, forestGroves = []) {
    this.clearRealm();
    this.realmId = realmId;
    this.theme = REALM_COMBAT_THEMES[realmId] || REALM_COMBAT_THEMES.european;

    const enemyTex = this._loadTex(this.theme.enemyTex);
    const bowTex = this._loadTex('./assets/combat/wpn_longbow.png');
    const quiverTex = this._loadTex('./assets/combat/wpn_quiver_arrows.png');

    // Spawn 10 photorealistic Realm Warrior NPCs in patrols around outposts & citadels
    const spawnOffsets = [
      [26, 22], [-28, 24], [36, -18], [-34, -22], [0, 48],
      [68, 42], [-72, 38], [55, -55], [-58, -60], [18, -78],
    ];
    const base = landmarkCenters[0] || { x: 185, z: 195 };
    const fort = landmarkCenters[1] || { x: 0, z: -290 };

    spawnOffsets.forEach(([ox, oz], idx) => {
      const anchor = idx < 5 ? base : fort;
      const x = anchor.x + ox;
      const z = anchor.z + oz;
      this._spawnWarrior(x, z, enemyTex, idx);
    });

    // v20.1 Spawn 8 Woodland Rangers, Scouts & Forest Patrol NPCs + Hidden Quivers inside the thick forest groves!
    if (Array.isArray(forestGroves) && forestGroves.length > 0) {
      const woodsCount = Math.min(8, forestGroves.length);
      const step = Math.max(1, Math.floor(forestGroves.length / woodsCount));
      for (let wi = 0; wi < woodsCount; wi++) {
        const g = forestGroves[(wi * step) % forestGroves.length];
        if (!g) continue;
        const wx = g.x + Math.cos(wi * 1.9) * 7.5;
        const wz = g.z + Math.sin(wi * 1.9) * 7.5;
        // Prefer odd indices so woodland patrols include ranged forest scouts/archers!
        this._spawnWarrior(wx, wz, enemyTex, 100 + wi * 2 + 1);
        if (wi % 2 === 0) {
          this._spawnPickup('arrows', g.x - 4.2, g.z + 3.8, quiverTex, `${this.theme.arrowName} (+12)`, 0xffffff);
        }
      }
    }

    // Spawn a discoverable Realm-Matched Bow Pickup near the starting road/outpost if not yet found
    const bowSpot = { x: base.x + 14, z: base.z + 36 };
    this._spawnPickup('bow', bowSpot.x, bowSpot.z, bowTex, this.theme.bowName, this.theme.bowTint);

    // Spawn 6 Arrow Quiver Pickups scattered around the world
    const quiverSpots = [
      [base.x - 18, base.z + 32],
      [base.x + 42, base.z + 12],
      [fort.x + 24, fort.z + 38],
      [fort.x - 26, fort.z + 34],
      [base.x * 0.5, base.z * 0.5],
      [-60, 120],
    ];
    for (const [qx, qz] of quiverSpots) {
      this._spawnPickup('arrows', qx, qz, quiverTex, `${this.theme.arrowName} (+12)`, 0xffffff);
    }

    this.cb.onWeaponChanged?.(this.getWeaponHudState());
  }

  _spawnWarrior(x, z, tex, idx) {
    const y = Math.max(WATER_LEVEL + 0.5, getTerrainHeight(x, z));
    const grp = new THREE.Group();

    // v12.0: REAL 3D ARTICULATED ARMORED WARRIOR RIG (independent legs, arms, shield, 3D blade, cape & helmet!)
    const realmPal = {
      european: { armor: 0x7a828c, cloth: 0x8b161c, trim: 0xc9a042, skin: 0xd8b294 },
      chinese:  { armor: 0x8d2922, cloth: 0x1c4a3e, trim: 0xdcb24c, skin: 0xdcb896 },
      nordic:   { armor: 0x525a64, cloth: 0x2a3b4e, trim: 0x9aa4b0, skin: 0xdab89c },
      aztec:    { armor: 0xb88628, cloth: 0x1c5c42, trim: 0xe2b838, skin: 0xb88058 },
    }[this.realmId] || { armor: 0x7a828c, cloth: 0x8b161c, trim: 0xc9a042, skin: 0xd8b294 };

    const mat = new THREE.MeshStandardMaterial({ color: realmPal.armor, roughness: 0.34, metalness: 0.72 });
    const clothMat = new THREE.MeshStandardMaterial({ color: realmPal.cloth, roughness: 0.82, metalness: 0.06, side: THREE.DoubleSide });
    const trimMat = new THREE.MeshStandardMaterial({ color: realmPal.trim, roughness: 0.32, metalness: 0.78 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.22, metalness: 0.88 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.85, metalness: 0.12 });

    const sprite = new THREE.Group();
    const pelvis = new THREE.Group();
    pelvis.position.y = 1.05;
    sprite.add(pelvis);

    // Armored Torso & Pauldrons
    const torso = new THREE.Group();
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.78, 0.38), mat);
    chest.position.y = 0.42; chest.castShadow = true;
    const surcoat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.66, 0.41), clothMat);
    surcoat.position.y = 0.32;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.42), trimMat);
    belt.position.y = 0.06;
    torso.add(chest, surcoat, belt);

    // Sculpted Helmeted Head & Crest
    const head = new THREE.Group();
    head.position.y = 0.92;
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), mat);
    helm.scale.set(0.95, 1.12, 1.0); helm.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.22), bootMat);
    visor.position.set(0, 0.01, 0.15);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.38), clothMat);
    crest.position.set(0, 0.24, -0.04);
    head.add(helm, visor, crest);
    torso.add(head);

    // Flowing Back Cape
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.25), clothMat);
    cape.position.set(0, 0.18, -0.24);
    cape.rotation.x = 0.14;
    torso.add(cape);

    // Left Arm + 3D Shield
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.44, 0.72, 0);
    const lPauldron = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mat);
    const lLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.085, 0.72, 8), mat);
    lLimb.position.y = -0.34; lLimb.castShadow = true;
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.76, 0.56), clothMat);
    shield.position.set(-0.14, -0.42, 0.12); shield.castShadow = true;
    const shieldRim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.58), trimMat);
    shieldRim.position.set(-0.14, -0.42, 0.12);
    leftArm.add(lPauldron, lLimb, shield, shieldRim);
    torso.add(leftArm);

    // Right Arm + 3D Steel Longsword / Weapon
    const rightArm = new THREE.Group();
    rightArm.position.set(0.44, 0.72, 0);
    const rPauldron = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mat);
    const rLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.085, 0.72, 8), mat);
    rLimb.position.y = -0.34; rLimb.castShadow = true;
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.08), trimMat);
    hilt.position.set(0, -0.68, 0.18);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 1.32), steelMat);
    blade.position.set(0, -0.68, 0.86); blade.castShadow = true;
    rightArm.add(rPauldron, rLimb, hilt, blade);
    torso.add(rightArm);

    pelvis.add(torso);

    // Independently Articulated Left & Right Legs
    const makeLeg = (sx) => {
      const leg = new THREE.Group();
      leg.position.set(sx * 0.19, 0, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.105, 0.56, 8), mat);
      thigh.position.y = -0.28; thigh.castShadow = true;
      const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.09, 0.52, 8), bootMat);
      greave.position.y = -0.78; greave.castShadow = true;
      leg.add(thigh, greave);
      return leg;
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    pelvis.add(leftLeg, rightLeg);

    sprite.scale.setScalar(1.18);
    grp.add(sprite);

    // Grounded shadow disc
    const sh = new THREE.Mesh(
      this.decalGeo,
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false })
    );
    sh.scale.set(2.1, 1, 2.1);
    sh.position.y = 0.08;
    grp.add(sh);

    // Compact floating HP bar above warrior
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.16),
      new THREE.MeshBasicMaterial({ color: 0x1a0808, side: THREE.DoubleSide })
    );
    hpBg.position.set(0, 3.35, 0);
    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.64, 0.11),
      new THREE.MeshBasicMaterial({ color: 0xe62e2e, side: THREE.DoubleSide })
    );
    hpFill.position.set(0, 3.35, 0.02);
    grp.add(hpBg, hpFill);

    grp.position.set(x, y, z);
    this.group.add(grp);

    const maxHp = 110 + (idx % 3) * 25;
    const enemyObj = {
      id: idx,
      grp,
      sprite,
      rig: { pelvis, torso, head, leftArm, rightArm, leftLeg, rightLeg, cape },
      mat,
      hpBg,
      hpFill,
      pos: new THREE.Vector3(x, y, z),
      homeX: x,
      homeZ: z,
      hp: maxHp,
      maxHp,
      alive: true,
      engaged: false,
      battleRemain: 0, // 90 seconds (1.5 min) persistence when battle starts!
      state: 'PATROL', // 'PATROL' | 'CHASE' | 'WINDUP' | 'STRIKE' | 'STAGGER' | 'DEAD'
      stateTimer: 0,
      attackCd: 0.6 + (idx % 3) * 0.3,
      stridePhase: Math.random() * 6.28,
      strafeDir: idx % 2 === 0 ? 1 : -1,
      flankAngle: [0, 0.85, -0.85, 1.55, -1.55, 2.25][idx % 6],
      isIndoor: false,
      hitFlash: 0,
      deathTimer: 0,
      glbReady: false,
      mixer: null,
      actions: null,
      activeActionName: null,
      glbMat: null,
    };
    this.enemies.push(enemyObj);
    this._attachRealGlbNpc(enemyObj, idx);
    return enemyObj;
  }

  clearIndoorEnemies() {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      if (en.isIndoor) {
        this.group.remove(en.grp);
        this.enemies.splice(i, 1);
      } else {
        en.grp.visible = en.alive || en.deathTimer < 2.2;
      }
    }
  }

  spawnIndoorAmbush(bounds, bldgStyle = 'tavern') {
    this.clearIndoorEnemies();
    // Hide outdoor enemies while inside a building so they never clip through walls
    for (const en of this.enemies) {
      if (!en.isIndoor) en.grp.visible = false;
    }
    const count = (bldgStyle === 'chapel' || bldgStyle === 'pyramid') ? 2 : 3;
    const spots = [
      [bounds.maxX - 2.2, bounds.minZ + 2.4],
      [bounds.minX + 2.4, bounds.minZ + 3.2],
      [0.4, bounds.minZ + 2.6],
    ];
    for (let i = 0; i < count; i++) {
      const [sx, sz] = spots[i];
      const en = this._spawnWarrior(sx, sz, null, 900 + i);
      en.isIndoor = true;
      en.engaged = true;
      en.battleRemain = 90.0;
      en.hp = 85 + i * 15;
      en.maxHp = en.hp;
      en.pos.set(sx, bounds.floorY || 0, sz);
      en.homeX = sx;
      en.homeZ = sz;
      en.flankAngle = [-1.1, 1.1, 0.0][i % 3];
      en.grp.position.copy(en.pos);
    }
    return count;
  }


  _loadNpcGlb(url) {
    if (!this._glbLoader) this._glbLoader = new GLTFLoader();
    if (!this._glbCache) this._glbCache = new Map();
    if (this._glbCache.has(url)) return this._glbCache.get(url);
    const pr = new Promise((resolve, reject) => {
      this._glbLoader.load(url, resolve, undefined, reject);
    });
    this._glbCache.set(url, pr);
    return pr;
  }

  _playEnemyAnim(en, name, fade = 0.2, loopOnce = false) {
    if (!en.actions) return;
    const next = en.actions[name] || en.actions.Idle;
    if (!next || en.activeActionName === name) return;
    const prev = en.activeActionName ? en.actions[en.activeActionName] : null;
    next.reset();
    next.setLoop(loopOnce ? THREE.LoopOnce : THREE.LoopRepeat, loopOnce ? 1 : Infinity);
    next.clampWhenFinished = loopOnce;
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next) prev.crossFadeTo(next, fade, true);
    en.activeActionName = name;
  }

  _getWeaponGearSpec(role, realmId) {
    if (role === 'ranged') {
      return {
        hand: 'left',
        weaponUrl: './assets/weapons/wpn_elven_longbow.glb',
        shieldUrl: null,
      };
    }
    if (realmId === 'chinese') {
      return {
        hand: 'right',
        weaponUrl: './assets/weapons/wpn_runed_greatsword.glb',
        shieldUrl: './assets/weapons/shd_dragonscale.glb',
      };
    }
    if (realmId === 'nordic') {
      return {
        hand: 'right',
        weaponUrl: './assets/weapons/wpn_dwarven_battleaxe.glb',
        shieldUrl: './assets/weapons/shd_viking_round.glb',
      };
    }
    if (realmId === 'aztec') {
      return {
        hand: 'right',
        weaponUrl: './assets/weapons/wpn_flanged_mace.glb',
        shieldUrl: './assets/weapons/shd_dragonscale.glb',
      };
    }
    return {
      hand: 'right',
      weaponUrl: './assets/weapons/wpn_royal_longsword.glb',
      shieldUrl: './assets/weapons/shd_royal_tower.glb',
    };
  }

  _prepWeaponMesh(scene) {
    const clone = scene.clone(true);
    clone.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        if (o.material) {
          o.material = o.material.clone();
          o.material.envMapIntensity = 1.55;
          o.material.metalness = Math.min(o.material.metalness ?? 0.6, 0.62);
          o.material.roughness = Math.max(0.28, Math.min(o.material.roughness ?? 0.45, 0.48));
          if (o.material.map) {
            o.material.map.colorSpace = THREE.SRGBColorSpace;
            o.material.map.anisotropy = 4;
          }
          if (o.material.emissiveMap) {
            o.material.emissiveMap.colorSpace = THREE.SRGBColorSpace;
            o.material.emissiveIntensity = 1.8;
          }
          o.material.needsUpdate = true;
        }
      }
    });
    return clone;
  }

  _attachNpcGlbGear(rightHand, leftHand, role, realmId, guardFn) {
    const gear = this._getWeaponGearSpec(role, realmId);
    const targetHand = gear.hand === 'left' ? leftHand : rightHand;
    if (gear.weaponUrl && targetHand) {
      this._loadNpcGlb(gear.weaponUrl).then((wGltf) => {
        if (!guardFn()) return;
        const wpn = this._prepWeaponMesh(wGltf.scene);
        if (role === 'ranged') {
          wpn.position.set(-0.02, 0.04, 0.06);
          wpn.rotation.set(0.06, -0.52, 0.08);
          wpn.scale.setScalar(1.06);
        } else {
          // Heroic 40-deg raised combat grip so full forged blade/axe/mace reads clearly from every angle!
          wpn.position.set(0.0, -0.01, 0.04);
          wpn.rotation.set(-0.68, 0.24, -0.18);
          wpn.scale.setScalar(1.12);
        }
        targetHand.add(wpn);
      }).catch(() => {});
    }
    if (gear.shieldUrl && leftHand && role !== 'ranged') {
      this._loadNpcGlb(gear.shieldUrl).then((sGltf) => {
        if (!guardFn()) return;
        const shd = this._prepWeaponMesh(sGltf.scene);
        // Mount 3D sculpted shield on the outer forearm facing forward-left in battle guard
        shd.position.set(0.07, 0.06, 0.14);
        shd.rotation.set(0.0, 0.72, 0.05);
        shd.scale.setScalar(0.94);
        leftHand.add(shd);
      }).catch(() => {});
    }
  }

  _getNpcContactShadowTex() {
    if (this._npcShadowTex) return this._npcShadowTex;
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(0,0,0,0.52)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    this._npcShadowTex = new THREE.CanvasTexture(c);
    return this._npcShadowTex;
  }

  _attachRealGlbNpc(en, idx) {
    const roster = REALM_NPC_GLBS[this.realmId] || REALM_NPC_GLBS.european;
    const spec = roster[idx % roster.length];
    if (!spec) return;
    const targetRealm = this.realmId;
    this._loadNpcGlb(spec.url).then((gltf) => {
      if (this.realmId !== targetRealm || !en.grp.parent) return;
      const model = cloneSkinnedGLB(gltf.scene);
      let skinMat = null;
      let rightHand = null;
      let leftHand = null;
      model.traverse((o) => {
        if (o.isBone && o.name === 'RightHand') rightHand = o;
        if (o.isBone && o.name === 'LeftHand') leftHand = o;
        if (o.isMesh || o.isSkinnedMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          o.frustumCulled = false;
          if (o.material) {
            o.material = o.material.clone();
            o.material.transparent = false;
            o.material.envMapIntensity = 1.25;
            if (o.material.normalScale) o.material.normalScale.set(1.35, 1.35);
            if (o.material.map) {
              o.material.map.colorSpace = THREE.SRGBColorSpace;
              o.material.map.anisotropy = 4;
            }
            o.material.needsUpdate = true;
            if (!skinMat) skinMat = o.material;
          }
        }
      });

      this._attachNpcGlbGear(rightHand, leftHand, spec.role, targetRealm, () => this.realmId === targetRealm && !!en.grp.parent);

      // Soft grounded contact shadow disc so NPCs never look like they float
      const shDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(1.55, 1.55),
        new THREE.MeshBasicMaterial({ map: this._getNpcContactShadowTex(), transparent: true, depthWrite: false })
      );
      shDisc.rotation.x = -Math.PI * 0.5;
      shDisc.position.y = 0.03;

      en.sprite.clear();
      en.sprite.add(shDisc, model);
      en.sprite.scale.setScalar(1.22);
      en.sprite.position.set(0, 0, 0);
      en.sprite.rotation.set(0, en.sprite.rotation.y, 0);

      const mixer = new THREE.AnimationMixer(model);
      const actions = {};
      for (const clip of gltf.animations || []) {
        actions[clip.name] = mixer.clipAction(clip);
      }
      en.mixer = mixer;
      en.actions = actions;
      en.glbMat = skinMat;
      en.glbReady = true;
      en.rig = null;
      en.npcRole = spec.role;
      en.npcLabel = spec.label;
      this._playEnemyAnim(en, 'Idle', 0.0, false);
    }).catch(() => {});
  }

  _spawnPickup(type, x, z, tex, label, tintHex = 0xffffff) {
    const y = Math.max(WATER_LEVEL + 0.6, getTerrainHeight(x, z));
    const grp = new THREE.Group();

    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color: tintHex, transparent: true, depthWrite: false,
    }));
    sp.scale.set(2.3, 2.3, 1);
    sp.position.y = 1.65;
    grp.add(sp);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.08, 8, 24),
      new THREE.MeshBasicMaterial({ color: type === 'bow' ? 0xffd24a : 0x54f5a8 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.25;
    grp.add(ring);

    grp.position.set(x, y, z);
    this.group.add(grp);

    this.pickups.push({
      type,
      label,
      grp,
      sp,
      ring,
      pos: new THREE.Vector3(x, y, z),
      collected: false,
    });
  }

  getWeaponHudState() {
    return {
      equippedSlot: this.equippedSlot,
      meleeName: this.theme.meleeName,
      meleeTex: this.theme.meleeTex,
      bowName: this.theme.bowName,
      bowTex: './assets/combat/wpn_longbow.png',
      hasBow: this.hasBow,
      arrowsCount: this.arrowsCount,
      playerHp: Math.max(0, Math.round(this.playerHp)),
      playerMaxHp: this.playerMaxHp,
      activeBattleTimer: this.activeBattleTimer,
    };
  }

  toggleWeapon() {
    if (!this.hasBow) {
      this.cb.showToast?.(`Explore to find the ${this.theme.bowName} first!`);
      return;
    }
    this.equippedSlot = this.equippedSlot === 'melee' ? 'bow' : 'melee';
    this.cb.showToast?.(
      this.equippedSlot === 'bow'
        ? `Equipped ${this.theme.bowName} (${this.arrowsCount} arrows)`
        : `Equipped ${this.theme.meleeName}`
    );
    this.cb.onWeaponChanged?.(this.getWeaponHudState());
  }

  // Spawn visceral gruesome crimson blood spray & arterial splatter particles + persistent ground blood pool
  spawnBloodSpray(origin, impactDir, count = 28, spawnPool = true) {
    // 1. Fine crimson arterial mist burst at impact point
    const mistMat = new THREE.SpriteMaterial({ map: this.bloodMistTex, transparent: true, opacity: 0.78, depthWrite: false });
    const mist = new THREE.Sprite(mistMat);
    mist.position.copy(origin);
    mist.position.y += 0.15;
    mist.scale.set(0.65, 0.65, 1);
    this.group.add(mist);
    this.bloodMists.push({ sprite: mist, mat: mistMat, age: 0, maxAge: 0.48, vel: impactDir ? impactDir.clone().multiplyScalar(1.8) : new THREE.Vector3(0, 0.4, 0) });

    // 2. High-velocity directional liquid arterial droplets stretched along trajectory
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.bloodDropGeo, i % 2 === 0 ? this.bloodMatDark : this.bloodMatBright);
      m.position.copy(origin);
      m.position.y += (Math.random() - 0.35) * 0.65;
      const r = 0.42 + Math.random() * 1.15;
      m.scale.set(r * 0.55, r * 0.55, r * 1.9);
      this.group.add(m);

      const spread = i < count * 0.45 ? 4.2 : 9.2;
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * spread + (impactDir ? impactDir.x * (5.5 + Math.random() * 5.0) : 0),
        1.8 + Math.random() * 5.6,
        (Math.random() - 0.5) * spread + (impactDir ? impactDir.z * (5.5 + Math.random() * 5.0) : 0)
      );
      this.bloodParticles.push({ mesh: m, vel, baseR: r, grounded: false, life: 0.85 + Math.random() * 0.65 });
    }

    if (spawnPool) {
      const gy = Math.max(WATER_LEVEL + 0.06, getTerrainHeight(origin.x, origin.z)) + 0.07;
      const pool = new THREE.Mesh(
        this.decalGeo,
        new THREE.MeshPhysicalMaterial({
          map: this.bloodTex,
          transparent: true,
          opacity: 0.96,
          roughness: 0.07,
          metalness: 0.14,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      const sz = 1.6 + Math.random() * 1.8;
      pool.scale.set(sz, 1, sz);
      pool.position.set(origin.x + (Math.random() - 0.5) * 0.9, gy, origin.z + (Math.random() - 0.5) * 0.9);
      pool.rotation.y = Math.random() * Math.PI * 2;
      this.group.add(pool);
      this.bloodDecals.push({ mesh: pool, age: 0 });
      if (this.bloodDecals.length > 48) {
        const old = this.bloodDecals.shift();
        this.group.remove(old.mesh);
        old.mesh.material.dispose();
      }
    }
  }

  // Trigger player melee slash or realm-matched bow shot (with realistic drawPower 0.25..1.0)!
  triggerAttack(playerPos, aimDir, drawPower = 0.75) {
    if (this.attackCd > 0) return false;

    if (this.equippedSlot === 'bow' && this.hasBow) {
      if (this.arrowsCount <= 0) {
        this.cb.showToast?.(`Out of ${this.theme.arrowName}! Restock in Pause/Supplies or inside a Tavern.`);
        this.equippedSlot = 'melee';
        this.cb.onWeaponChanged?.(this.getWeaponHudState());
        return false;
      }
      const pwr = Math.max(0.25, Math.min(1.0, drawPower));
      this.arrowsCount--;
      this.attackCd = 0.34;
      this.swingAnim = 1.0;
      this._fireArrow(playerPos, aimDir, pwr);
      this.audio.play('flap', 0.48 + pwr * 0.16, 1.65 + pwr * 0.45);
      this.cb.onWeaponChanged?.(this.getWeaponHudState());
      return true;
    }

    // Close-quarters Melee Strike (Sword / Jade Blade / Battleaxe / Obsidian Mace)
    this.attackCd = 0.38;
    this.swingAnim = 1.0;
    this.audio.play('flap', 0.52, 1.45);

    const range = this.theme.meleeRange;
    let hitAny = false;
    for (const en of this.enemies) {
      if (!en.alive) continue;
      const toE = en.pos.clone().sub(playerPos);
      const dist = Math.hypot(toE.x, toE.z);
      if (dist <= range) {
        const flatAim = new THREE.Vector3(aimDir.x, 0, aimDir.z).normalize();
        const flatTo = new THREE.Vector3(toE.x, 0, toE.z).normalize();
        if (dist < 2.2 || flatAim.dot(flatTo) > 0.25) {
          this.damageEnemy(en, this.theme.meleeDmg, flatAim, true);
          hitAny = true;
        }
      }
    }
    if (hitAny) {
      this.camShake = 0.26;
      this.audio.play('hit', 0.72, 0.92 + Math.random() * 0.2);
    }
    return true;
  }

  _fireArrow(playerPos, aimDir, drawPower = 0.75) {
    const grp = new THREE.Group();
    const dir = aimDir.clone().normalize();
    // v20.1 Proper +Z-forward war arrow (Object3D.lookAt aligns +Z with velocity!)
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.020, 1.32, 8),
      new THREE.MeshStandardMaterial({ color: this.theme.arrowShaftColor, roughness: 0.65 })
    );
    shaft.rotation.x = Math.PI / 2;
    const ferrule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.024, 0.08, 8),
      new THREE.MeshStandardMaterial({ color: this.theme.arrowTipColor, metalness: 0.82, roughness: 0.24 })
    );
    ferrule.rotation.x = Math.PI / 2;
    ferrule.position.z = 0.64;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.058, 0.26, 4),
      new THREE.MeshStandardMaterial({ color: this.theme.arrowTipColor, metalness: 0.85, roughness: 0.20 })
    );
    tip.rotation.x = Math.PI / 2; // Point broadhead forward along +Z!
    tip.position.z = 0.78;

    // 3 radial angled feathered fletching vanes at the arrow tail (-Z)
    const fletchMat = new THREE.MeshStandardMaterial({
      color: this.theme.arrowFletchColor, roughness: 0.72, side: THREE.DoubleSide
    });
    const vaneGeo = new THREE.PlaneGeometry(0.11, 0.28);
    for (let f = 0; f < 3; f++) {
      const ang = (f * Math.PI * 2) / 3;
      const vane = new THREE.Mesh(vaneGeo, fletchMat);
      vane.position.set(Math.cos(ang) * 0.052, Math.sin(ang) * 0.052, -0.52);
      vane.rotation.x = Math.PI / 2;
      vane.rotation.y = -ang;
      grp.add(vane);
    }
    grp.add(shaft, ferrule, tip);

    const start = playerPos.clone().add(new THREE.Vector3(0, 1.62, 0)).addScaledVector(dir, 1.05);
    grp.position.copy(start);
    grp.lookAt(start.clone().add(dir));
    this.group.add(grp);

    const arrowSpeed = 56 + drawPower * 54;
    const arrowDmg = Math.round(30 + drawPower * 48);
    this.arrows.push({
      grp,
      vel: dir.multiplyScalar(arrowSpeed),
      dmg: arrowDmg,
      life: 3.2,
      stuck: false,
    });
  }

  // Damage an enemy warrior (from Melee, Bow Arrow, or Dragonfire!)
  damageEnemy(en, dmg, pushDir, isCloseMelee = false) {
    if (!en.alive) return;
    en.hp -= dmg;
    en.hitFlash = 0.22;
    en.engaged = true;
    // Engage or refresh the 90-second (1.5-minute) battle persistence timer!
    en.battleRemain = Math.max(en.battleRemain, 90.0);
    this.activeBattleTimer = Math.max(this.activeBattleTimer, 90.0);

    const hitPos = en.pos.clone();
    hitPos.y += 1.45;
    this.spawnBloodSpray(hitPos, pushDir, isCloseMelee ? 30 : 20, true);

    // Knockback stagger
    if (pushDir) {
      en.pos.x += pushDir.x * (isCloseMelee ? 1.4 : 0.75);
      en.pos.z += pushDir.z * (isCloseMelee ? 1.4 : 0.75);
    }

    const ratio = Math.max(0, en.hp / en.maxHp);
    en.hpFill.scale.x = Math.max(0.001, ratio);
    en.hpFill.position.x = -(1 - ratio) * 0.82;

    if (en.hp <= 0) {
      en.alive = false;
      en.state = 'DEAD';
      en.deathTimer = 26.0;
      en.hpBg.visible = false;
      en.hpFill.visible = false;
      // Massive gruesome finishing blood burst + large blood pool
      this.spawnBloodSpray(hitPos, pushDir, 44, true);
      this.spawnBloodSpray(en.pos.clone(), null, 18, true);
      this.audio.play('explosion', 0.34, 1.45);

      const goldReward = 75;
      this.cb.addGold?.(goldReward);
      if (this.hasBow) {
        this.arrowsCount += 5;
        this.cb.showToast?.(`Slain ${this.theme.enemyName}! +${goldReward} Gold & +5 Arrows`);
      } else {
        this.cb.showToast?.(`Slain ${this.theme.enemyName}! +${goldReward} Gold`);
      }
      this.cb.onWeaponChanged?.(this.getWeaponHudState());
    } else {
      en.state = 'STAGGER';
      en.stateTimer = 0.28;
    }
  }

  // Attach a roaring multi-layered 3D flame engulfment rig to a burning warrior NPC!
  _attachEnemyFireRig(en) {
    if (en.fireRig) return en.fireRig;
    const grp = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 2.8, 7),
      new THREE.MeshBasicMaterial({ color: 0xfff07a, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    core.position.y = 1.65;
    const mid = new THREE.Mesh(
      new THREE.ConeGeometry(1.05, 3.6, 7),
      new THREE.MeshBasicMaterial({ color: 0xff6600, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    mid.position.y = 1.95;
    const outer = new THREE.Mesh(
      new THREE.ConeGeometry(1.35, 4.1, 7),
      new THREE.MeshBasicMaterial({ color: 0xff1e00, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    outer.position.y = 2.15;
    const smoke = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.95, 0),
      new THREE.MeshBasicMaterial({ color: 0x161210, transparent: true, opacity: 0.58, depthWrite: false })
    );
    smoke.position.y = 4.2;
    grp.add(outer, mid, core, smoke);
    en.grp.add(grp);
    en.fireRig = { grp, core, mid, outer, smoke };
    return en.fireRig;
  }

  // Burst a warrior NPC into roaring flames for 4.5 - 6.5 seconds!
  igniteEnemy(en, duration = 5.2, blastDir = null) {
    en.burnTimer = Math.max(en.burnTimer || 0, duration);
    en.burnTick = 0;
    en.panicAngle = Math.random() * Math.PI * 2;
    const rig = this._attachEnemyFireRig(en);
    rig.grp.visible = true;
    // Fiery ember & blood burst on ignition
    this.spawnBloodSpray(en.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), blastDir, 22, false);
  }

  // Check Dragonfire / Nova blast impacts against ground enemies (burst into flames!)
  checkFireballHits(fbPos, radius = 6.5, dmg = 38, isNova = false) {
    let hit = false;
    for (const en of this.enemies) {
      if (!en.alive) continue;
      if (en.pos.distanceTo(fbPos) < radius) {
        const dir = en.pos.clone().sub(fbPos);
        dir.y = 0;
        if (dir.lengthSq() < 0.001) dir.set(1, 0, 0);
        else dir.normalize();
        // Blast knockback + burst into flames!
        en.pos.addScaledVector(dir, isNova ? 6.5 : 3.6);
        this.igniteEnemy(en, isNova ? 6.5 : 5.2, dir);
        this.damageEnemy(en, dmg, dir, false);
        hit = true;
      }
    }
    return hit;
  }

  checkGroundFireIgnition(isPointInFireFn) {
    if (!isPointInFireFn) return;
    for (const en of this.enemies) {
      if (!en.alive) continue;
      if ((!en.burnTimer || en.burnTimer <= 0.4) && isPointInFireFn(en.pos)) {
        this.igniteEnemy(en, 4.8, null);
      }
    }
  }

  update(dt, time, playerPos, isOnFoot, camera, interiorBounds = null, onArrowSkyCheck = null) {
    if (this.attackCd > 0) this.attackCd = Math.max(0, this.attackCd - dt);
    if (this.swingAnim > 0) this.swingAnim = Math.max(0, this.swingAnim - dt * 2.35);
    if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - dt * 1.4);

    // Passive gentle HP regen when out of battle
    if (this.activeBattleTimer <= 0 && this.playerHp < this.playerMaxHp) {
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + dt * 4.0);
    }

    // 1. Update Bow & Arrow Quiver Pickups
    for (const pk of this.pickups) {
      if (pk.collected) continue;
      pk.sp.position.y = 1.65 + Math.sin(time * 3.2 + pk.pos.x) * 0.25;
      pk.ring.rotation.z += dt * 1.8;
      if (playerPos.distanceTo(pk.pos) < (isOnFoot ? 3.8 : 7.5)) {
        pk.collected = true;
        pk.grp.visible = false;
        this.audio.play('relic', 0.65, 1.15);
        if (pk.type === 'bow') {
          this.hasBow = true;
          this.arrowsCount += 18;
          this.equippedSlot = 'bow';
          this.cb.showToast?.(`Found ${this.theme.bowName} + 18 ${this.theme.arrowName}! Press [G] to switch weapon.`);
        } else {
          this.arrowsCount += 12;
          this.cb.showToast?.(`Collected +12 ${this.theme.arrowName}! (Total: ${this.arrowsCount})`);
        }
        this.cb.onWeaponChanged?.(this.getWeaponHudState());
      }
    }

    // 2. Update Flying 3D Arrows
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const ar = this.arrows[i];
      ar.life -= dt;
      if (!ar.stuck) {
        ar.vel.y -= 16.5 * dt;
        ar.grp.position.addScaledVector(ar.vel, dt);
        ar.grp.lookAt(ar.grp.position.clone().add(ar.vel));

        // Enemy hit check
        let hit = false;
        for (const en of this.enemies) {
          if (!en.alive) continue;
          const dx = ar.grp.position.x - en.pos.x;
          const dz = ar.grp.position.z - en.pos.z;
          const dy = ar.grp.position.y - (en.pos.y + 1.5);
          if (Math.hypot(dx, dz) < 1.35 && Math.abs(dy) < 1.75) {
            this.damageEnemy(en, ar.dmg || 48, ar.vel.clone().normalize(), false);
            this.audio.play('hit', 0.68, 1.15);
            hit = true;
            break;
          }
        }
        if (!hit && onArrowSkyCheck && onArrowSkyCheck(ar.grp.position, ar.dmg || 48)) {
          this.audio.play('hit', 0.68, 1.08);
          hit = true;
        }
        if (hit) {
          this.group.remove(ar.grp);
          this.arrows.splice(i, 1);
          continue;
        }
        const gy = Math.max(WATER_LEVEL, getTerrainHeight(ar.grp.position.x, ar.grp.position.z));
        if (ar.grp.position.y <= gy + 0.1) {
          ar.stuck = true;
          ar.life = Math.min(ar.life, 4.0);
        }
      }
      if (ar.life <= 0) {
        this.group.remove(ar.grp);
        this.arrows.splice(i, 1);
      }
    }

    // 3. Update Photorealistic Warrior NPCs (90-second battle persistence!)
    let maxRemain = 0;
    let aliveEngaged = 0;
    for (const en of this.enemies) {
      if (!en.alive) {
        en.deathTimer -= dt;
        if (en.glbReady && en.mixer) {
          this._playEnemyAnim(en, 'Death', 0.14, true);
          en.mixer.update(dt);
        } else {
          en.sprite.rotation.x = Math.max(-Math.PI * 0.48, en.sprite.rotation.x - dt * 4.8);
          en.sprite.position.y = Math.max(0.08, en.sprite.position.y - dt * 1.4);
        }
        if (en.burnTimer && en.burnTimer > 0) {
          en.burnTimer = Math.max(0, en.burnTimer - dt);
          en.mat.color.setHex(0x281410);
          if (en.fireRig) {
            const f = Math.min(1, en.burnTimer / 1.5);
            en.fireRig.grp.visible = en.burnTimer > 0.05;
            en.fireRig.grp.scale.set(0.85, 0.55 * f, 0.85);
            en.fireRig.mid.rotation.y += dt * 7;
            en.fireRig.smoke.position.y = 2.4 + ((time * 2.2) % 2.4);
          }
        } else {
          en.mat.color.setHex(0x6e2020);
          if (en.fireRig) en.fireRig.grp.visible = false;
        }
        if (en.deathTimer <= 0) {
          en.grp.visible = false;
        }
        continue;
      }

      // EXTREME BURNING STATE: Warrior bursts into flames, panics, flails & burns for several seconds!
      if (en.burnTimer && en.burnTimer > 0) {
        en.burnTimer = Math.max(0, en.burnTimer - dt);
        en.burnTick = (en.burnTick || 0) + dt;
        en.engaged = true;
        en.battleTimer = Math.max(en.battleTimer, 90);

        // Animate roaring engulfed flames + rising smoke
        if (en.fireRig) {
          en.fireRig.grp.visible = true;
          en.fireRig.grp.scale.setScalar(1.0);
          const flick = 0.82 + Math.sin(time * 28 + en.pos.x) * 0.28;
          en.fireRig.core.scale.y = flick;
          en.fireRig.mid.scale.y = 0.9 + Math.cos(time * 24 + en.pos.z) * 0.25;
          en.fireRig.outer.scale.y = 0.88 + Math.sin(time * 19 + en.pos.x * 2) * 0.30;
          en.fireRig.mid.rotation.y += dt * 9.0;
          en.fireRig.outer.rotation.y -= dt * 7.5;
          en.fireRig.smoke.position.y = 3.8 + ((time * 3.0 + en.pos.x) % 2.5);
        }

        // Frantic burning panic sprint & thrashing
        en.panicAngle = (en.panicAngle || 0) + Math.sin(time * 7.5 + en.pos.x) * dt * 4.2;
        en.pos.x += Math.cos(en.panicAngle) * 7.2 * dt;
        en.pos.z += Math.sin(en.panicAngle) * 7.2 * dt;
        en.pos.y = Math.max(WATER_LEVEL + 0.1, getTerrainHeight(en.pos.x, en.pos.z));
        en.grp.position.copy(en.pos);
        en.sprite.rotation.z = Math.sin(time * 26) * 0.22;
        en.mat.color.setHex(Math.sin(time * 30) > 0 ? 0xff7a22 : 0xff3008);

        // Continuous fire DPS every 0.45s
        if (en.burnTick >= 0.45) {
          en.burnTick = 0;
          this.damageEnemy(en, 11, null, false);
          if (!en.alive) {
            en.burnTimer = 3.2; // Keep smoldering on the ground!
            continue;
          }
        }
        if (en.burnTimer <= 0 && en.fireRig) {
          en.fireRig.grp.visible = false;
          en.sprite.rotation.z = 0;
        }
      }

      if (en.glbReady && en.glbMat) {
        if (en.hitFlash > 0) {
          en.hitFlash -= dt;
          en.glbMat.emissive.setHex(0x6e1010);
        } else if (en.burnTimer && en.burnTimer > 0) {
          en.glbMat.emissive.setHex(0x7a2a06);
        } else if (en.state === 'WINDUP') {
          en.glbMat.emissive.setHex(0x3a2408);
        } else {
          en.glbMat.emissive.setHex(0x000000);
        }
      } else if (en.hitFlash > 0) {
        en.hitFlash -= dt;
        en.mat.color.setHex(0xff3a3a);
      } else if (en.state === 'WINDUP') {
        en.mat.color.setHex(0xffc060);
      } else {
        en.mat.color.setHex(0xffffff);
      }

      // Billboard HP bar toward camera
      if (camera) {
        en.hpBg.lookAt(camera.position);
        en.hpFill.lookAt(camera.position);
      }

      const dx = playerPos.x - en.pos.x;
      const dz = playerPos.z - en.pos.z;
      const dist = Math.hypot(dx, dz);

      // Engage if player comes within 26m on foot or attacks them
      if (!en.engaged && isOnFoot && dist < 26) {
        en.engaged = true;
        en.battleRemain = 90.0; // Stay engaged for 1.5 minutes!
        en.state = 'CHASE';
        this.cb.showToast?.(`${this.theme.enemyName} charges into battle!`);
      }

      if (en.engaged) {
        en.battleRemain = Math.max(0, en.battleRemain - dt);
        if (en.battleRemain > 0) {
          maxRemain = Math.max(maxRemain, en.battleRemain);
          aliveEngaged++;
        } else {
          // 90 seconds elapsed — warrior disengages back to patrol
          en.engaged = false;
          en.state = 'PATROL';
        }
      }

      if (en.attackCd > 0) en.attackCd -= dt;

      if (en.state === 'STAGGER') {
        en.stateTimer -= dt;
        // Weighty recoil stagger tilt & crouch on hit
        en.sprite.rotation.z = Math.sin(en.stateTimer * 28) * 0.26;
        if (!en.glbReady) en.sprite.scale.set(2.55, 2.82, 1);
        if (en.stateTimer <= 0) {
          en.sprite.rotation.z = 0;
          en.state = en.engaged ? 'CHASE' : 'PATROL';
        }
      } else if (en.engaged && isOnFoot) {
        if (en.state === 'WINDUP') {
          en.stateTimer -= dt;
          // Dramatic telegraph wind-up: warrior rears back before cleaving
          if (!en.glbReady) { en.sprite.scale.set(2.62, 3.32, 1); en.sprite.rotation.z = -0.22; en.sprite.position.y = 1.66; }
          if (en.stateTimer <= 0) {
            // Execute explosive forward melee strike lunge!
            en.state = 'STRIKE';
            en.stateTimer = 0.28;
            en.attackCd = 1.35 + Math.random() * 0.45;
            const lnx = dx / Math.max(0.01, dist);
            const lnz = dz / Math.max(0.01, dist);
            // v19.6: Clamp strike lunge so enemy warrior never steps inside the 1st-person camera lens!
            const lungeStep = Math.max(0, Math.min(1.0, dist - 2.45));
            en.pos.x += lnx * lungeStep;
            en.pos.z += lnz * lungeStep;
            if (dist < 4.4) {
              this.playerHp = Math.max(0, this.playerHp - 12);
              this.camShake = 0.32;
              this.audio.play('hit', 0.68, 0.78);
              // Spawn hit blood slightly toward enemy (never right inside the camera near-plane!)
              this.spawnBloodSpray(playerPos.clone().add(new THREE.Vector3(-lnx * 0.9, 1.15, -lnz * 0.9)), null, 12, false);
              this.cb.onPlayerDamaged?.(this.playerHp, this.playerMaxHp);
              if (this.playerHp <= 0) {
                this.playerHp = this.playerMaxHp;
                this.cb.showToast?.('You rallied back up with full vigor! Keep fighting!');
              }
            }
          }
        } else if (en.state === 'STRIKE') {
          en.stateTimer -= dt;
          if (!en.glbReady) { en.sprite.scale.set(2.75, 3.05, 1); en.sprite.rotation.z = 0.26; en.sprite.position.y = 1.48; }
          if (en.stateTimer <= 0) {
            en.sprite.rotation.z = 0;
            en.state = 'CHASE';
          }
        } else {
          // v19.9: Varied Tactical Combat Archetypes, Wide Flanking, Circle-Weaving & Backstep Recovery
          en.sprite.scale.setScalar(1.18);
          if (!en.archetype) {
            const types = ['rusher', 'flanker_l', 'flanker_r', 'circler', 'ambusher'];
            en.archetype = types[Math.abs(en.id || 0) % types.length];
            en.speedMul = 0.88 + ((en.id * 37) % 10) * 0.032;
            en.strafeFreq = 1.45 + ((en.id * 19) % 7) * 0.24;
            en.flankSide = (en.archetype === 'flanker_l') ? -1 : ((en.archetype === 'flanker_r') ? 1 : (en.strafeDir || 1));
            en.retargetTimer = 0.8 + Math.random() * 1.8;
          }
          en.retargetTimer -= dt;
          if (en.retargetTimer <= 0) {
            en.retargetTimer = 1.4 + Math.random() * 2.2;
            if (Math.random() < 0.45) en.flankSide *= -1;
            en.speedMul = 0.86 + Math.random() * 0.34;
          }

          const nx = dx / Math.max(0.01, dist);
          const nz = dz / Math.max(0.01, dist);
          const baseAng = Math.atan2(dz, dx);

          // Enemy-to-enemy separation force so warriors spread across multiple approach vectors
          let sepX = 0, sepZ = 0;
          for (const other of this.enemies) {
            if (other === en || !other.alive || (!!other.isIndoor !== !!en.isIndoor)) continue;
            const sdx = en.pos.x - other.pos.x;
            const sdz = en.pos.z - other.pos.z;
            const sDist = Math.hypot(sdx, sdz);
            if (sDist > 0.01 && sDist < 4.2) {
              const push = (4.2 - sDist) / 4.2;
              sepX += (sdx / sDist) * push * 2.1;
              sepZ += (sdz / sDist) * push * 2.1;
            }
          }

          const recovering = en.attackCd > 0.35;
          if (recovering && dist < 5.6) {
            // Active duelist backstep + lateral weave after swinging (never stand nose-to-nose!)
            const backX = -nx * 0.72 + (-nz * en.flankSide) * 0.95 + sepX * 0.6;
            const backZ = -nz * 0.72 + (nx * en.flankSide) * 0.95 + sepZ * 0.6;
            const bLen = Math.hypot(backX, backZ) || 1;
            const bSpd = (en.isIndoor ? 3.2 : 4.2) * (en.speedMul || 1);
            en.moveVx = (backX / bLen) * bSpd;
            en.moveVz = (backZ / bLen) * bSpd;
            en.pos.x += en.moveVx * dt;
            en.pos.z += en.moveVz * dt;
            en.stridePhase += dt * 7.2;
          } else if (dist > 2.95) {
            let flankOffset = 0;
            if (en.archetype === 'flanker_l' || en.archetype === 'flanker_r') {
              const w = Math.min(1.0, Math.max(0.0, (dist - 3.4) / 11.0));
              flankOffset = en.flankSide * 1.18 * w;
            } else if (en.archetype === 'circler') {
              const w = dist < 11.0 ? 0.95 : 0.35;
              flankOffset = en.flankSide * (0.85 + Math.sin(time * en.strafeFreq + en.id) * 0.35) * w;
            } else if (en.archetype === 'ambusher') {
              const w = dist > 8.0 ? 1.45 : 0.32;
              flankOffset = en.flankSide * w;
            } else {
              // rusher weaves slightly right before closing in
              flankOffset = Math.sin(time * 2.4 + en.id * 1.9) * 0.38 * Math.min(1, (dist - 2.9) / 8.0);
            }
            const desiredAng = baseAng + flankOffset;
            let mvx = Math.cos(desiredAng) + sepX;
            let mvz = Math.sin(desiredAng) + sepZ;
            const weave = Math.sin(time * en.strafeFreq + en.id * 2.1) * (dist < 10 ? 0.42 : 0.22) * en.flankSide;
            mvx += -nz * weave;
            mvz += nx * weave;
            const mLen = Math.hypot(mvx, mvz) || 1;
            const baseSpd = en.isIndoor ? 4.3 : (en.archetype === 'ambusher' && dist > 11 ? 3.9 : 6.1);
            const spd = baseSpd * (en.speedMul || 1);
            en.moveVx = (mvx / mLen) * spd;
            en.moveVz = (mvz / mLen) * spd;
            en.pos.x += en.moveVx * dt;
            en.pos.z += en.moveVz * dt;
            const postDx = en.pos.x - playerPos.x;
            const postDz = en.pos.z - playerPos.z;
            const postD = Math.hypot(postDx, postDz);
            if (postD < 2.35 && postD > 0.001) {
              en.pos.x = playerPos.x + (postDx / postD) * 2.35;
              en.pos.z = playerPos.z + (postDz / postD) * 2.35;
            }
            en.stridePhase += dt * (spd * 1.55);
          } else {
            en.moveVx = 0; en.moveVz = 0;
            if (en.attackCd <= 0) {
              en.state = 'WINDUP';
              en.stateTimer = 0.36 + (en.id % 3) * 0.06;
            }
          }
        }
      } else {
        // v19.9: Individualized wander waypoints with natural pause-and-look intervals (no mannequin circles!)
        en.sprite.scale.setScalar(1.18);
        if (en.patrolPause === undefined) {
          en.patrolPause = (en.id % 3) * 0.8;
          en.patrolTx = en.homeX + Math.cos(en.id * 2.1) * 9;
          en.patrolTz = en.homeZ + Math.sin(en.id * 2.1) * 9;
        }
        if (en.patrolPause > 0) {
          en.patrolPause -= dt;
          en.moveVx = 0; en.moveVz = 0;
          // Subtle idle head/body scan while stopped
          en.sprite.rotation.y += Math.sin(time * 0.9 + en.id * 1.7) * 0.25 * dt;
        } else {
          const pdx = en.patrolTx - en.pos.x;
          const pdz = en.patrolTz - en.pos.z;
          const pd = Math.hypot(pdx, pdz);
          if (pd > 0.9) {
            const pSpd = 2.0 + ((en.id * 13) % 5) * 0.22;
            en.moveVx = (pdx / pd) * pSpd;
            en.moveVz = (pdz / pd) * pSpd;
            en.pos.x += en.moveVx * dt;
            en.pos.z += en.moveVz * dt;
            en.stridePhase += dt * (pSpd * 2.05);
          } else {
            const nextA = Math.random() * Math.PI * 2;
            const nextR = 5 + Math.random() * 11;
            en.patrolTx = en.homeX + Math.cos(nextA) * nextR;
            en.patrolTz = en.homeZ + Math.sin(nextA) * nextR;
            en.patrolPause = 1.1 + Math.random() * 2.6;
            en.moveVx = 0; en.moveVz = 0;
          }
        }
      }

      if (interiorBounds && en.isIndoor) {
        en.pos.x = Math.max(interiorBounds.minX + 0.4, Math.min(interiorBounds.maxX - 0.4, en.pos.x));
        en.pos.z = Math.max(interiorBounds.minZ + 0.4, Math.min(interiorBounds.maxZ - 0.4, en.pos.z));
        en.pos.y = interiorBounds.floorY || 0;
      } else if (interiorBounds && !en.isIndoor) {
        en.grp.visible = false;
        continue;
      } else {
        // v20.2: Compensate for coarse terrain triangle interpolation + grass depth so NPC boots & feet NEVER sink underground!
        const hC = getTerrainHeight(en.pos.x, en.pos.z);
        const hCell = (
          getTerrainHeight(en.pos.x + 8, en.pos.z) +
          getTerrainHeight(en.pos.x - 8, en.pos.z) +
          getTerrainHeight(en.pos.x, en.pos.z + 8) +
          getTerrainHeight(en.pos.x, en.pos.z - 8)
        ) * 0.25;
        en.pos.y = Math.max(WATER_LEVEL + 0.14, Math.max(hC, hCell) + 0.22);
      }
      en.grp.position.copy(en.pos);

      // Face player when engaged, or smoothly face actual walking direction during patrol
      let targetYaw = en.sprite.rotation.y;
      if (en.engaged && isOnFoot) {
        targetYaw = Math.atan2(playerPos.x - en.pos.x, playerPos.z - en.pos.z);
      } else if (Math.hypot(en.moveVx || 0, en.moveVz || 0) > 0.2) {
        targetYaw = Math.atan2(en.moveVx, en.moveVz);
      }
      const dYaw = Math.atan2(Math.sin(targetYaw - en.sprite.rotation.y), Math.cos(targetYaw - en.sprite.rotation.y));
      en.sprite.rotation.y += dYaw * Math.min(1, dt * 8.5);

      // Articulated 3D bipedal gait & combat swordplay choreography
      const rig = en.rig;
      const moveSpeed = Math.hypot(en.moveVx || 0, en.moveVz || 0);
      const strideAmp = moveSpeed > 4.0 ? 0.68 : (moveSpeed > 0.5 ? 0.42 : 0.0);
      const sw = Math.sin(en.stridePhase);
      if (en.glbReady && en.mixer) {
        const paceJitter = 0.90 + ((en.id || 0) % 5) * 0.055;
        if (en.state === 'STAGGER') {
          en.mixer.timeScale = 1.12;
          this._playEnemyAnim(en, 'Hit_React', 0.08, false);
        } else if (en.state === 'WINDUP' || en.state === 'STRIKE') {
          en.mixer.timeScale = 1.05 + ((en.id || 0) % 3) * 0.08;
          this._playEnemyAnim(en, 'Attack_Melee', 0.10, false);
        } else if (moveSpeed > 3.8) {
          en.mixer.timeScale = Math.max(0.85, Math.min(1.28, (moveSpeed / 5.8) * paceJitter));
          this._playEnemyAnim(en, 'Run', 0.16, false);
        } else if (moveSpeed > 0.30) {
          en.mixer.timeScale = Math.max(0.75, Math.min(1.20, (moveSpeed / 2.5) * paceJitter));
          this._playEnemyAnim(en, 'Walk', 0.16, false);
        } else {
          en.mixer.timeScale = 0.85 + ((en.id || 0) % 4) * 0.09;
          this._playEnemyAnim(en, 'Idle', 0.22, false);
        }
        en.mixer.update(dt);
      } else if (rig) {
        rig.leftLeg.rotation.x = sw * strideAmp;
        rig.rightLeg.rotation.x = -sw * strideAmp;
        rig.pelvis.position.y = 1.05 + Math.abs(Math.cos(en.stridePhase)) * (strideAmp * 0.08);
        rig.cape.rotation.x = 0.16 + Math.min(0.45, moveSpeed * 0.055) + Math.sin(time * 4 + en.id) * 0.06;

        if (en.state === 'WINDUP') {
          rig.torso.rotation.x = -0.18;
          rig.torso.rotation.y = -0.35;
          rig.rightArm.rotation.x = -2.15;
          rig.leftArm.rotation.x = -0.55;
        } else if (en.state === 'STRIKE') {
          rig.torso.rotation.x = 0.24;
          rig.torso.rotation.y = 0.42;
          rig.rightArm.rotation.x = 1.05;
          rig.leftArm.rotation.x = -0.25;
        } else if (en.state === 'STAGGER') {
          rig.torso.rotation.x = -0.32;
          rig.torso.rotation.y = 0.0;
          rig.rightArm.rotation.x = -0.7;
          rig.leftArm.rotation.x = -0.8;
        } else {
          rig.torso.rotation.x = moveSpeed > 4.0 ? 0.14 : 0.03 + Math.sin(time * 2.2 + en.id) * 0.025;
          rig.torso.rotation.y = -sw * (strideAmp * 0.18);
          rig.rightArm.rotation.x = -0.35 - sw * (strideAmp * 0.65);
          rig.leftArm.rotation.x = -0.42 + sw * (strideAmp * 0.55);
        }
      }
      en.sprite.rotation.x = 0;
      en.sprite.rotation.z = 0;
      en.sprite.position.y = 0;
    }

    this.activeBattleTimer = maxRemain;
    this.cb.onBattleStatus?.(aliveEngaged, maxRemain);

    // 4. Update Velocity-Stretched Liquid Arterial Blood Spray & Aerosol Mist
    for (let i = this.bloodMists.length - 1; i >= 0; i--) {
      const bm = this.bloodMists[i];
      bm.age += dt;
      const p = bm.age / bm.maxAge;
      bm.sprite.position.addScaledVector(bm.vel, dt);
      const s = 0.65 + p * 2.4;
      bm.sprite.scale.set(s, s, 1);
      bm.mat.opacity = Math.max(0, 0.72 * (1 - p));
      if (bm.age >= bm.maxAge) {
        this.group.remove(bm.sprite);
        bm.mat.dispose();
        this.bloodMists.splice(i, 1);
      }
    }
    for (let i = this.bloodParticles.length - 1; i >= 0; i--) {
      const bp = this.bloodParticles[i];
      bp.life -= dt;
      if (!bp.grounded) {
        bp.vel.y -= 22 * dt;
        bp.vel.multiplyScalar(1 - Math.min(0.15, dt * 1.4));
        const nextX = bp.mesh.position.x + bp.vel.x * dt;
        const nextY = bp.mesh.position.y + bp.vel.y * dt;
        const nextZ = bp.mesh.position.z + bp.vel.z * dt;
        const spd = bp.vel.length();
        bp.mesh.lookAt(nextX, nextY, nextZ);
        bp.mesh.scale.set(bp.baseR * 0.45, bp.baseR * 0.45, bp.baseR * (1.2 + Math.min(3.5, spd * 0.24)));
        bp.mesh.position.set(nextX, nextY, nextZ);
        const gy = Math.max(WATER_LEVEL, getTerrainHeight(bp.mesh.position.x, bp.mesh.position.z));
        if (bp.mesh.position.y <= gy + 0.04) {
          bp.mesh.position.y = gy + 0.03;
          bp.vel.set(0, 0, 0);
          bp.grounded = true;
          bp.mesh.rotation.set(0, Math.random() * Math.PI * 2, 0);
          bp.mesh.scale.set(bp.baseR * 1.85, 0.08, bp.baseR * 1.85);
        }
      }
      if (bp.life <= 0) {
        this.group.remove(bp.mesh);
        this.bloodParticles.splice(i, 1);
      }
    }
  }
}
