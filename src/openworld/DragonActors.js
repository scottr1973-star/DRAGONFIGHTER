// Dragon Fighter v8.0 — Dragon GLB Loader, 3D Accessory Attachments, Flight/Crawl Rigging, Rider Avatar & Wild Dragons
import * as THREE from 'three';
import { DRAGON_SPECIES, getSpeciesById } from './DragonCatalog.js';
import { getTerrainHeight, WATER_LEVEL } from './OpenWorldBuilder.js';

export class DragonActorFactory {
  constructor(gltfLoader) {
    this.gltfLoader = gltfLoader;
    this.cache = new Map();

    this.matGold = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.24, metalness: 0.88 });
    this.matSteel = new THREE.MeshStandardMaterial({ color: 0x9aa6b4, roughness: 0.28, metalness: 0.86 });
    this.matCrimson = new THREE.MeshStandardMaterial({ color: 0xb81e14, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide });
    this.matEmberGem = new THREE.MeshStandardMaterial({
      color: 0xff9a2e, emissive: 0xff5a12, emissiveIntensity: 1.4, roughness: 0.15, metalness: 0.2,
    });
  }

  async loadBaseGlb(url) {
    if (this.cache.has(url)) return this.cache.get(url);
    const p = new Promise((resolve, reject) => {
      this.gltfLoader.load(url, (gltf) => resolve(gltf.scene), undefined, reject);
    });
    this.cache.set(url, p);
    return p;
  }

  async createDragonInstance(speciesId, equippedAccessoryIds = []) {
    const spec = getSpeciesById(speciesId);
    const base = await this.loadBaseGlb(spec.glb);
    const clone = base.clone(true);

    // Clone materials so each dragon species gets its own tint/emissive sheen
    clone.traverse((o) => {
      if (o.isMesh && o.material) {
        const m = o.material.clone();
        if (m.map) {
          m.map.colorSpace = THREE.SRGBColorSpace;
          m.map.anisotropy = 8;
        }
        m.color.multiply(new THREE.Color(spec.tint));
        if (spec.emissive) {
          m.emissive = new THREE.Color(spec.emissive);
          m.emissiveIntensity = spec.emissiveIntensity || 0.2;
        }
        m.envMapIntensity = 1.4;
        o.material = m;
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });

    const root = new THREE.Group();
    const modelWrap = new THREE.Group();
    modelWrap.add(clone);
    modelWrap.scale.setScalar(spec.scale * 1.45);
    root.add(modelWrap);

    const rig = {
      root,
      modelWrap,
      spec,
      head: clone.getObjectByName('Head'),
      jaw: clone.getObjectByName('LowerJaw'),
      wingL: clone.getObjectByName('WingL'),
      wingR: clone.getObjectByName('WingR'),
      tails: [
        clone.getObjectByName('Tail_0'),
        clone.getObjectByName('Tail_1'),
        clone.getObjectByName('Tail_2'),
        clone.getObjectByName('Tail_3'),
      ].filter(Boolean),
      accessoryGroup: new THREE.Group(),
      riderSeatMesh: null,
    };

    // Visible mounted rider silhouette on the saddle (hidden when player dismounts!)
    const seatRider = this._buildMountedRiderSilhouette();
    seatRider.position.set(0, 0.72, -0.15);
    modelWrap.add(seatRider);
    rig.riderSeatMesh = seatRider;

    modelWrap.add(rig.accessoryGroup);
    this.applyAccessories(rig, equippedAccessoryIds);
    return rig;
  }

  _buildMountedRiderSilhouette() {
    const g = new THREE.Group();
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.35, metalness: 0.78 });
    const cloakMat = new THREE.MeshStandardMaterial({ color: 0x8e1e18, roughness: 0.72, side: THREE.DoubleSide });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.56, 12), armorMat);
    torso.position.y = 0.28;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), armorMat);
    head.position.y = 0.68;
    const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.78), cloakMat);
    cloak.position.set(0, 0.24, 0.26);
    cloak.rotation.x = 0.42;
    g.add(torso, head, cloak);
    return g;
  }

  applyAccessories(rig, equippedIds = []) {
    if (!rig || !rig.accessoryGroup) return;
    while (rig.accessoryGroup.children.length > 0) {
      rig.accessoryGroup.remove(rig.accessoryGroup.children.pop());
    }
    const set = new Set(equippedIds);

    // 1. Royal War Saddle
    if (set.has('royal_saddle')) {
      const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.26, 0.96), this.matCrimson);
      saddle.position.set(0, 0.52, -0.15);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 18), this.matGold);
      trim.rotation.x = Math.PI / 2;
      trim.position.set(0, 0.62, -0.15);
      rig.accessoryGroup.add(saddle, trim);
    }

    // 2. Dragonsteel Wing-Guards
    if (set.has('wing_guards')) {
      for (const sx of [-1, 1]) {
        const plate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.28), this.matSteel);
        plate.position.set(sx * 0.95, 0.36, -0.2);
        plate.rotation.z = sx * 0.14;
        const crest = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 8), this.matGold);
        crest.rotation.z = -sx * Math.PI / 2;
        crest.position.set(sx * 1.55, 0.42, -0.2);
        rig.accessoryGroup.add(plate, crest);
      }
    }

    // 3. Runic Ember Crown (mounted near head)
    if (set.has('ember_crown')) {
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 16), this.matGold);
      crown.rotation.x = Math.PI / 2;
      crown.position.set(0, 0.98, -2.05);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), this.matEmberGem);
      gem.position.set(0, 1.12, -2.28);
      rig.accessoryGroup.add(crown, gem);
    }

    // 4. Royal Tail Pennant
    if (set.has('tail_banner')) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.65), this.matCrimson);
      banner.rotation.x = Math.PI / 2;
      banner.position.set(0, 0.22, 2.75);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 14), this.matGold);
      ring.position.set(0, 0.22, 1.92);
      rig.accessoryGroup.add(banner, ring);
    }

    // 5. Phoenix Heart Crest
    if (set.has('phoenix_amulet')) {
      const plate = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), this.matGold);
      plate.scale.set(1.0, 0.85, 0.55);
      plate.position.set(0, 0.08, -1.25);
      const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), this.matEmberGem);
      heart.position.set(0, 0.08, -1.46);
      rig.accessoryGroup.add(plate, heart);
    }
  }

  // Articulated 3D On-Foot Dragon Rider Character
  createWalkableRider() {
    const root = new THREE.Group();
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.34, metalness: 0.78 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x4d3222, roughness: 0.78 });
    const cloakMat = new THREE.MeshStandardMaterial({ color: 0x991e16, roughness: 0.72, side: THREE.DoubleSide });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b898, roughness: 0.65 });

    // Torso & Chestplate
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.78, 14), armorMat);
    torso.position.y = 1.24;
    torso.castShadow = true;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 14), this.matGold);
    belt.position.y = 0.90;

    // Head & Knight Hood/Crest
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skinMat);
    head.position.y = 1.82;
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), armorMat);
    helm.position.y = 1.85;

    // Flowing Cloak
    const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.15), cloakMat);
    cloak.position.set(0, 1.08, 0.28);
    cloak.rotation.x = 0.14;

    // Articulated Arms & Legs
    const legGeo = new THREE.CylinderGeometry(0.11, 0.095, 0.86, 10);
    const armGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.68, 10);

    const legL = new THREE.Group(); legL.position.set(-0.14, 0.86, 0);
    const legLM = new THREE.Mesh(legGeo, leatherMat); legLM.position.y = -0.43; legL.add(legLM);
    const legR = new THREE.Group(); legR.position.set( 0.14, 0.86, 0);
    const legRM = new THREE.Mesh(legGeo, leatherMat); legRM.position.y = -0.43; legR.add(legRM);

    const armL = new THREE.Group(); armL.position.set(-0.34, 1.54, 0);
    const armLM = new THREE.Mesh(armGeo, armorMat); armLM.position.y = -0.32; armL.add(armLM);
    const armR = new THREE.Group(); armR.position.set( 0.34, 1.54, 0);
    const armRM = new THREE.Mesh(armGeo, armorMat); armRM.position.y = -0.32; armR.add(armRM);

    root.add(torso, belt, head, helm, cloak, legL, legR, armL, armR);
    return { root, legL, legR, armL, armR, cloak };
  }
}

// Animate a dragon rig cleanly across FLY, CRAWL, and IDLE_GROUND modes!
export function animateOpenWorldDragon(rig, time, mode, moveSpeedNorm = 0, jawOpen = 0, bankZ = 0) {
  if (!rig) return;
  if (mode === 'FLY') {
    const freq = 4.6 + moveSpeedNorm * 2.4;
    const amp = 0.42 + moveSpeedNorm * 0.14;
    const flap = Math.sin(time * freq) * amp;
    if (rig.wingL) { rig.wingL.rotation.z = flap - bankZ * 0.22; rig.wingL.rotation.y = 0; }
    if (rig.wingR) { rig.wingR.rotation.z = -flap - bankZ * 0.22; rig.wingR.rotation.y = 0; }
    rig.modelWrap.position.y = Math.sin(time * freq - 0.8) * 0.22;
    rig.modelWrap.rotation.z = 0;
  } else if (mode === 'CRAWL') {
    // Fold wings neatly against flanks & add weighty quadruped crawl gait!
    const gait = time * (5.8 + moveSpeedNorm * 3.5);
    const stride = moveSpeedNorm > 0.05 ? 1 : 0;
    if (rig.wingL) {
      rig.wingL.rotation.z = 0.55 + Math.sin(gait) * 0.06 * stride;
      rig.wingL.rotation.y = -0.58;
    }
    if (rig.wingR) {
      rig.wingR.rotation.z = -0.55 - Math.sin(gait) * 0.06 * stride;
      rig.wingR.rotation.y = 0.58;
    }
    rig.modelWrap.position.y = 0.25 + Math.abs(Math.sin(gait)) * 0.16 * stride;
    rig.modelWrap.rotation.z = Math.sin(gait) * 0.08 * stride;
  } else {
    // Parked / resting on ground while rider explores on foot
    if (rig.wingL) { rig.wingL.rotation.z = 0.62 + Math.sin(time * 1.4) * 0.04; rig.wingL.rotation.y = -0.68; }
    if (rig.wingR) { rig.wingR.rotation.z = -0.62 - Math.sin(time * 1.4) * 0.04; rig.wingR.rotation.y = 0.68; }
    rig.modelWrap.position.y = 0.15 + Math.sin(time * 1.6) * 0.05;
    rig.modelWrap.rotation.z = 0;
  }

  if (rig.jaw) rig.jaw.rotation.x = 0.08 + jawOpen * 0.48 + Math.sin(time * 2.2) * 0.04;
  if (rig.head) {
    rig.head.rotation.x = Math.sin(time * 1.9) * 0.05 - jawOpen * 0.10;
    rig.head.rotation.y = Math.sin(time * 1.2) * (mode === 'IDLE' ? 0.18 : 0.06);
  }
  for (let i = 0; i < rig.tails.length; i++) {
    const seg = rig.tails[i];
    const lag = i * 0.55;
    seg.rotation.y = Math.sin(time * (mode === 'FLY' ? 4.4 : 2.6) - lag) * (0.14 + i * 0.05);
  }
}

// Wild Dragons roaming / perched across the open world that the player can discover, tame & ride!
export class WildDragonManager {
  constructor(scene, factory) {
    this.scene = scene;
    this.factory = factory;
    this.wilds = [];
  }

  async spawnWildDragons() {
    const spawns = [
      { speciesId: 'imperial_jade',      x: 340,  z: -60,  perched: true,  radius: 55 },
      { speciesId: 'frostspire_drake',   x: -330, z: -210, perched: true,  radius: 65 },
      { speciesId: 'solar_quetzal',      x: -290, z: 245,  perched: true,  radius: 60 },
      { speciesId: 'obsidian_ashwing',   x: -110, z: -420, perched: false, radius: 95 },
      { speciesId: 'imperial_jade',      x: 245,  z: 145,  perched: true,  radius: 45 }, // Right near starter valley so players can test riding another dragon right away!
      { speciesId: 'aurelian_sovereign', x: 35,   z: -245, perched: true,  radius: 50 }, // Near Highland Citadel Castle!
    ];

    for (let i = 0; i < spawns.length; i++) {
      const sp = spawns[i];
      const rig = await this.factory.createDragonInstance(sp.speciesId, []);
      if (rig.riderSeatMesh) rig.riderSeatMesh.visible = false; // Wild dragon has no rider!

      const groundY = Math.max(WATER_LEVEL + 2, getTerrainHeight(sp.x, sp.z));
      const y = sp.perched ? groundY + 1.2 : groundY + 38;
      rig.root.position.set(sp.x, y, sp.z);
      this.scene.add(rig.root);

      this.wilds.push({
        id: `wild_${i}`,
        speciesId: sp.speciesId,
        spec: getSpeciesById(sp.speciesId),
        rig,
        homeX: sp.x,
        homeZ: sp.z,
        perched: sp.perched,
        radius: sp.radius,
        phase: i * 1.4,
      });
    }
  }

  findNearestWild(pos, maxDist = 18) {
    let best = null;
    let bestD = maxDist;
    for (const w of this.wilds) {
      const d = pos.distanceTo(w.rig.root.position);
      if (d < bestD) {
        bestD = d;
        best = w;
      }
    }
    return best;
  }

  update(dt, time) {
    for (const w of this.wilds) {
      if (w.perched) {
        const gy = Math.max(WATER_LEVEL + 1.5, getTerrainHeight(w.homeX, w.homeZ));
        w.rig.root.position.set(w.homeX, gy + 1.1, w.homeZ);
        w.rig.root.rotation.y = Math.sin(time * 0.25 + w.phase) * 0.6;
        animateOpenWorldDragon(w.rig, time + w.phase, 'IDLE', 0, 0, 0);
      } else {
        const ang = time * 0.28 + w.phase;
        const nx = w.homeX + Math.cos(ang) * w.radius;
        const nz = w.homeZ + Math.sin(ang) * w.radius;
        const gy = Math.max(WATER_LEVEL + 4, getTerrainHeight(nx, nz));
        const ny = gy + 34 + Math.sin(time * 0.9 + w.phase) * 7;
        w.rig.root.rotation.y = Math.atan2(nx - w.rig.root.position.x, nz - w.rig.root.position.z) + Math.PI;
        w.rig.root.position.set(nx, ny, nz);
        animateOpenWorldDragon(w.rig, time + w.phase, 'FLY', 0.6, 0, 0.25);
      }
    }
  }
}
