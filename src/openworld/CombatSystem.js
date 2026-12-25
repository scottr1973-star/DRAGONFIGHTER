// Dragon Fighter v10.0 — Close-Quarters Combat, Realm-Pure Warrior NPCs,
// Discoverable Realm-Matched Bows & Arrows, 90-Second Persistent Battles & Gruesome Blood/Gore VFX
import * as THREE from 'three';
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
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  // Irregular organic crimson blood pool with radial droplets
  const blobs = [
    [64, 64, 34, 0.90], [46, 54, 20, 0.85], [82, 70, 22, 0.82],
    [58, 84, 16, 0.78], [76, 44, 15, 0.75], [32, 74, 9, 0.70],
    [98, 56, 8, 0.65],  [66, 30, 7, 0.65],  [40, 36, 6, 0.60],
  ];
  for (const [x, y, r, a] of blobs) {
    const grd = g.createRadialGradient(x, y, r * 0.15, x, y, r);
    grd.addColorStop(0.0, `rgba(115, 4, 8, ${a})`);
    grd.addColorStop(0.65, `rgba(148, 10, 14, ${a * 0.88})`);
    grd.addColorStop(1.0, 'rgba(90, 0, 4, 0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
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
    this.bloodDropGeo = new THREE.SphereGeometry(0.11, 6, 5);
    this.bloodMatBright = new THREE.MeshBasicMaterial({ color: 0xcc0a12 });
    this.bloodMatDark = new THREE.MeshBasicMaterial({ color: 0x6e0308 });
    this.decalGeo = new THREE.PlaneGeometry(1, 1);
    this.decalGeo.rotateX(-Math.PI / 2);

    this.playerHp = 100;
    this.playerMaxHp = 100;
    this.hasBow = false;
    this.arrowsCount = 0;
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

  spawnRealmEncounters(realmId, landmarkCenters) {
    this.clearRealm();
    this.realmId = realmId;
    this.theme = REALM_COMBAT_THEMES[realmId] || REALM_COMBAT_THEMES.european;

    const enemyTex = this._loadTex(this.theme.enemyTex);
    const bowTex = this._loadTex('./assets/combat/wpn_longbow.png');
    const quiverTex = this._loadTex('./assets/combat/wpn_quiver_arrows.png');

    // Spawn 10 photorealistic Realm Warrior NPCs in patrols around outposts & wilderness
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

    // Photorealistic Warrior Sprite (crisp, upright, faces camera with dynamic melee lunge & hit-flash)
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.15,
      color: 0xffffff,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.35, 3.15, 1);
    sprite.position.y = 1.56;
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
    this.enemies.push({
      id: idx,
      grp,
      sprite,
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
      hitFlash: 0,
      deathTimer: 0,
    });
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
  spawnBloodSpray(origin, impactDir, count = 24, spawnPool = true) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.bloodDropGeo, i % 3 === 0 ? this.bloodMatDark : this.bloodMatBright);
      m.position.copy(origin);
      m.position.y += (Math.random() - 0.35) * 0.85;
      const sc = 0.55 + Math.random() * 1.45;
      m.scale.setScalar(sc);
      this.group.add(m);

      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 9.5 + (impactDir ? impactDir.x * 6.5 : 0),
        2.5 + Math.random() * 6.8,
        (Math.random() - 0.5) * 9.5 + (impactDir ? impactDir.z * 6.5 : 0)
      );
      this.bloodParticles.push({ mesh: m, vel, life: 0.65 + Math.random() * 0.55 });
    }

    if (spawnPool) {
      const gy = Math.max(WATER_LEVEL + 0.06, getTerrainHeight(origin.x, origin.z)) + 0.07;
      const pool = new THREE.Mesh(
        this.decalGeo,
        new THREE.MeshBasicMaterial({
          map: this.bloodTex,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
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

  // Trigger player melee slash or realm-matched bow shot!
  triggerAttack(playerPos, aimDir) {
    if (this.attackCd > 0) return false;

    if (this.equippedSlot === 'bow' && this.hasBow) {
      if (this.arrowsCount <= 0) {
        this.cb.showToast?.(`Out of ${this.theme.arrowName}! Switching to ${this.theme.meleeName}.`);
        this.equippedSlot = 'melee';
        this.cb.onWeaponChanged?.(this.getWeaponHudState());
        return false;
      }
      this.arrowsCount--;
      this.attackCd = 0.42;
      this.swingAnim = 1.0;
      this._fireArrow(playerPos, aimDir);
      this.audio.play('flap', 0.45, 1.85);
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

  _fireArrow(playerPos, aimDir) {
    const grp = new THREE.Group();
    const dir = aimDir.clone().normalize();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 1.35, 6),
      new THREE.MeshStandardMaterial({ color: this.theme.arrowShaftColor, roughness: 0.7 })
    );
    shaft.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.068, 0.26, 4),
      new THREE.MeshStandardMaterial({ color: this.theme.arrowTipColor, metalness: 0.75, roughness: 0.25 })
    );
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -0.76;
    const fletch = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.02, 0.28),
      new THREE.MeshBasicMaterial({ color: this.theme.arrowFletchColor })
    );
    fletch.position.z = 0.56;
    grp.add(shaft, tip, fletch);

    const start = playerPos.clone().add(new THREE.Vector3(0, 1.55, 0)).addScaledVector(dir, 1.1);
    grp.position.copy(start);
    grp.lookAt(start.clone().add(dir));
    this.group.add(grp);

    this.arrows.push({
      grp,
      vel: dir.multiplyScalar(68),
      life: 2.8,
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

  update(dt, time, playerPos, isOnFoot, camera) {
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
            this.damageEnemy(en, 48, ar.vel.clone().normalize(), false);
            this.audio.play('hit', 0.68, 1.15);
            hit = true;
            break;
          }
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
        en.sprite.scale.y = Math.max(0.55, en.sprite.scale.y - dt * 5.2);
        en.sprite.position.y = Math.max(0.32, en.sprite.position.y - dt * 2.8);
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

      if (en.hitFlash > 0) {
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
        en.sprite.scale.set(2.55, 2.82, 1);
        if (en.stateTimer <= 0) {
          en.sprite.rotation.z = 0;
          en.state = en.engaged ? 'CHASE' : 'PATROL';
        }
      } else if (en.engaged && isOnFoot) {
        if (en.state === 'WINDUP') {
          en.stateTimer -= dt;
          // Dramatic telegraph wind-up: warrior rears back before cleaving
          en.sprite.scale.set(2.62, 3.32, 1);
          en.sprite.rotation.z = -0.22;
          en.sprite.position.y = 1.66;
          if (en.stateTimer <= 0) {
            // Execute explosive forward melee strike lunge!
            en.state = 'STRIKE';
            en.stateTimer = 0.28;
            en.attackCd = 1.35 + Math.random() * 0.45;
            const lnx = dx / Math.max(0.01, dist);
            const lnz = dz / Math.max(0.01, dist);
            en.pos.x += lnx * 1.15;
            en.pos.z += lnz * 1.15;
            if (dist < 4.4) {
              this.playerHp = Math.max(0, this.playerHp - 12);
              this.camShake = 0.38;
              this.audio.play('hit', 0.68, 0.78);
              this.spawnBloodSpray(playerPos.clone().add(new THREE.Vector3(0, 1.3, 0)), null, 16, false);
              this.cb.onPlayerDamaged?.(this.playerHp, this.playerMaxHp);
              if (this.playerHp <= 0) {
                this.playerHp = this.playerMaxHp;
                this.cb.showToast?.('You rallied back up with full vigor! Keep fighting!');
              }
            }
          }
        } else if (en.state === 'STRIKE') {
          en.stateTimer -= dt;
          en.sprite.scale.set(2.75, 3.05, 1);
          en.sprite.rotation.z = 0.26;
          en.sprite.position.y = 1.48;
          if (en.stateTimer <= 0) {
            en.sprite.rotation.z = 0;
            en.state = 'CHASE';
          }
        } else {
          // Living athletic pursuit: running stride bounce, shoulder sway & combat strafe
          en.sprite.scale.set(2.35, 3.15, 1);
          if (dist > 3.1) {
            const nx = dx / Math.max(0.01, dist);
            const nz = dz / Math.max(0.01, dist);
            const spd = 6.5;
            const strafe = dist < 9 ? Math.sin(time * 2.2 + en.id) * 0.45 * en.strafeDir : 0;
            en.pos.x += (nx - nz * strafe) * spd * dt;
            en.pos.z += (nz + nx * strafe) * spd * dt;
            en.stridePhase += dt * 12;
            en.sprite.position.y = 1.56 + Math.abs(Math.sin(en.stridePhase)) * 0.22;
            en.sprite.rotation.z = Math.sin(en.stridePhase) * 0.09;
          } else if (en.attackCd <= 0) {
            en.state = 'WINDUP';
            en.stateTimer = 0.42;
          }
        }
      } else {
        // Guard patrol around home anchor
        en.sprite.scale.set(2.35, 3.15, 1);
        const a = time * 0.35 + en.id * 1.4;
        const tx = en.homeX + Math.cos(a) * 10;
        const tz = en.homeZ + Math.sin(a) * 10;
        const pdx = tx - en.pos.x;
        const pdz = tz - en.pos.z;
        const pd = Math.hypot(pdx, pdz);
        if (pd > 0.4) {
          en.pos.x += (pdx / pd) * 2.6 * dt;
          en.pos.z += (pdz / pd) * 2.6 * dt;
          en.stridePhase += dt * 6;
        }
      }

      en.pos.y = Math.max(WATER_LEVEL + 0.2, getTerrainHeight(en.pos.x, en.pos.z));
      en.grp.position.copy(en.pos);
      en.sprite.position.y = 1.56 + Math.abs(Math.sin(en.stridePhase)) * 0.14;
    }

    this.activeBattleTimer = maxRemain;
    this.cb.onBattleStatus?.(aliveEngaged, maxRemain);

    // 4. Update Gruesome Blood Spray Particles
    for (let i = this.bloodParticles.length - 1; i >= 0; i--) {
      const bp = this.bloodParticles[i];
      bp.life -= dt;
      bp.vel.y -= 20 * dt;
      bp.mesh.position.addScaledVector(bp.vel, dt);
      const gy = Math.max(WATER_LEVEL, getTerrainHeight(bp.mesh.position.x, bp.mesh.position.z));
      if (bp.mesh.position.y < gy + 0.05) {
        bp.mesh.position.y = gy + 0.05;
        bp.vel.set(0, 0, 0);
      }
      if (bp.life <= 0) {
        this.group.remove(bp.mesh);
        this.bloodParticles.splice(i, 1);
      }
    }
  }
}
