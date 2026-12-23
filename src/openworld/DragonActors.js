// Dragon Fighter v8.4 — Photorealistic PBR Dragon GLB Loader, Scale Normal/ORM Maps, 3D Accessories, Flight/Crawl Rigging, Rider Avatar & Wild Dragons
import * as THREE from 'three';
import { DRAGON_SPECIES, getSpeciesById } from './DragonCatalog.js';
import { getTerrainHeight, WATER_LEVEL } from './OpenWorldBuilder.js?v=9.0';

const SPECIES_SCALE_PBR = {
  crimson_highland:   'tex_crimson_scales',
  imperial_jade:      'tex_chinese_scales',
  frostspire_drake:   'tex_nordic_scales',
  solar_quetzal:      'tex_aztec_feathers',
  obsidian_ashwing:   'tex_dragon_scales',
  aurelian_sovereign: 'tex_nordic_scales',
};

export class DragonActorFactory {
  constructor(gltfLoader, texLoader = null) {
    this.gltfLoader = gltfLoader;
    this.texLoader = texLoader || new THREE.TextureLoader();
    this.cache = new Map();
    this.pbrCache = new Map();

    this.matGold = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.22, metalness: 0.90 });
    this.matSteel = new THREE.MeshStandardMaterial({ color: 0xa6b2c0, roughness: 0.26, metalness: 0.88 });
    this.matCrimson = new THREE.MeshStandardMaterial({ color: 0xb81e14, roughness: 0.52, metalness: 0.16, side: THREE.DoubleSide });
    this.matEmberGem = new THREE.MeshStandardMaterial({
      color: 0xff9a2e, emissive: 0xff5a12, emissiveIntensity: 1.5, roughness: 0.14, metalness: 0.2,
    });
  }

  _getScaleMaps(speciesId) {
    const base = SPECIES_SCALE_PBR[speciesId] || 'tex_dragon_scales';
    if (this.pbrCache.has(base)) return this.pbrCache.get(base);
    const load = (suf, isColor) => {
      const t = this.texLoader.load(`./assets/textures/${base}${suf}`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(2.2, 2.2);
      t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 8;
      return t;
    };
    const maps = {
      albedo: load('_albedo.jpg', true),
      normal: load('_normal.jpg', false),
      orm:    load('_orm.jpg', false),
    };
    this.pbrCache.set(base, maps);
    return maps;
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
    const pbr = this._getScaleMaps(speciesId);

    // Upgrade every mesh with crisp PBR scale normal/ORM detail & luminous sunlit speculars
    clone.traverse((o) => {
      if (o.isMesh && o.material) {
        const m = o.material.clone();
        if (m.map) {
          m.map.colorSpace = THREE.SRGBColorSpace;
          m.map.anisotropy = 8;
        } else {
          m.map = pbr.albedo;
        }
        if (!m.normalMap) {
          m.normalMap = pbr.normal;
          m.normalScale = new THREE.Vector2(1.15, 1.15);
        } else {
          m.normalScale = new THREE.Vector2(1.25, 1.25);
        }
        if (!m.roughnessMap) {
          m.roughnessMap = pbr.orm;
          m.aoMap = pbr.orm;
          m.roughness = Math.min(m.roughness ?? 0.48, 0.52);
          m.metalness = Math.max(m.metalness ?? 0.22, 0.26);
        }
        m.color.multiply(new THREE.Color(spec.tint));
        if (spec.emissive) {
          m.emissive = new THREE.Color(spec.emissive);
          m.emissiveIntensity = (spec.emissiveIntensity || 0.2) * 0.85;
        }
        m.envMapIntensity = 1.75;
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

    // Dynamic firebreath mouth glow light (illuminates snout & ground when breathing fire!)
    const breathLight = new THREE.PointLight(spec.breathColor || 0xff6a1a, 0, 26, 1.6);
    breathLight.position.set(0, 0.65, -2.8);
    modelWrap.add(breathLight);

    const rig = {
      root,
      modelWrap,
      spec,
      breathLight,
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
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x45505e, roughness: 0.30, metalness: 0.82 });
    const cloakMat = new THREE.MeshStandardMaterial({ color: 0x991e16, roughness: 0.70, side: THREE.DoubleSide });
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

    if (set.has('royal_saddle')) {
      const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.26, 0.96), this.matCrimson);
      saddle.position.set(0, 0.52, -0.15);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 18), this.matGold);
      trim.rotation.x = Math.PI / 2;
      trim.position.set(0, 0.62, -0.15);
      rig.accessoryGroup.add(saddle, trim);
    }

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

    if (set.has('ember_crown')) {
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 16), this.matGold);
      crown.rotation.x = Math.PI / 2;
      crown.position.set(0, 0.98, -2.05);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), this.matEmberGem);
      gem.position.set(0, 1.12, -2.28);
      rig.accessoryGroup.add(crown, gem);
    }

    if (set.has('tail_banner')) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.65), this.matCrimson);
      banner.rotation.x = Math.PI / 2;
      banner.position.set(0, 0.22, 2.75);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 14), this.matGold);
      ring.position.set(0, 0.22, 1.92);
      rig.accessoryGroup.add(banner, ring);
    }

    if (set.has('phoenix_amulet')) {
      const plate = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), this.matGold);
      plate.scale.set(1.0, 0.85, 0.55);
      plate.position.set(0, 0.08, -1.25);
      const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), this.matEmberGem);
      heart.position.set(0, 0.08, -1.46);
      rig.accessoryGroup.add(plate, heart);
    }
  }

  createWalkableRider() {
    const root = new THREE.Group();
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x45505e, roughness: 0.30, metalness: 0.82 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x4d3222, roughness: 0.78 });
    const cloakMat = new THREE.MeshStandardMaterial({ color: 0x991e16, roughness: 0.72, side: THREE.DoubleSide });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b898, roughness: 0.65 });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.78, 14), armorMat);
    torso.position.y = 1.24;
    torso.castShadow = true;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 14), this.matGold);
    belt.position.y = 0.90;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skinMat);
    head.position.y = 1.82;
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), armorMat);
    helm.position.y = 1.85;

    const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.15), cloakMat);
    cloak.position.set(0, 1.08, 0.28);
    cloak.rotation.x = 0.14;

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

export function animateOpenWorldDragon(rig, time, mode, moveSpeedNorm = 0, jawOpen = 0, bankZ = 0) {
  if (!rig) return;
  if (rig.breathLight) {
    rig.breathLight.intensity = jawOpen > 0.05 ? (18 + Math.sin(time * 28) * 5) * jawOpen : 0;
  }
  if (mode === 'FLY') {
    const freq = 4.6 + moveSpeedNorm * 2.4;
    const amp = 0.44 + moveSpeedNorm * 0.15;
    const flap = Math.sin(time * freq) * amp;
    if (rig.wingL) { rig.wingL.rotation.z = flap - bankZ * 0.22; rig.wingL.rotation.y = Math.cos(time * freq) * 0.08; }
    if (rig.wingR) { rig.wingR.rotation.z = -flap - bankZ * 0.22; rig.wingR.rotation.y = -Math.cos(time * freq) * 0.08; }
    rig.modelWrap.position.y = Math.sin(time * freq - 0.8) * 0.24;
    rig.modelWrap.rotation.z = 0;
  } else if (mode === 'CRAWL') {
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
      { speciesId: 'imperial_jade',      x: 245,  z: 145,  perched: true,  radius: 45 },
      { speciesId: 'aurelian_sovereign', x: 35,   z: -245, perched: true,  radius: 50 },
    ];

    for (let i = 0; i < spawns.length; i++) {
      const sp = spawns[i];
      try {
        const rig = await this.factory.createDragonInstance(sp.speciesId, []);
        if (rig.riderSeatMesh) rig.riderSeatMesh.visible = false;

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
      } catch (err) {
        console.warn('Wild dragon spawn skipped:', sp.speciesId, err);
      }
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
