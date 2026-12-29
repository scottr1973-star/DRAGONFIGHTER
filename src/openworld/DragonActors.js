// Dragon Fighter v8.4 — Photorealistic PBR Dragon GLB Loader, Scale Normal/ORM Maps, 3D Accessories, Flight/Crawl Rigging, Rider Avatar & Wild Dragons
import * as THREE from 'three';
import { DRAGON_SPECIES, getSpeciesById } from './DragonCatalog.js';
import { getTerrainHeight, WATER_LEVEL } from './OpenWorldBuilder.js?v=20.1';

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
        // v20.1 Ensure ultra-smooth curved shading with zero faceted polygon edges
        if (o.geometry) {
          o.geometry = o.geometry.clone();
          o.geometry.computeVertexNormals();
        }
        const m = o.material.clone();
        m.flatShading = false;
        if (m.map) {
          m.map.colorSpace = THREE.SRGBColorSpace;
          m.map.anisotropy = 8;
        } else {
          m.map = pbr.albedo;
        }
        if (!m.normalMap) {
          m.normalMap = pbr.normal;
          m.normalScale = new THREE.Vector2(1.65, 1.65);
        } else {
          m.normalScale = new THREE.Vector2(1.75, 1.75);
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
        m.envMapIntensity = 2.05;
        m.roughness = Math.min(m.roughness ?? 0.42, 0.40);
        // v11.0 FIX: Eliminate 3rd-person belly/chest see-through backface culling from every angle
        m.side = THREE.DoubleSide;
        m.depthWrite = true;
        m.transparent = false;
        m.alphaTest = 0;

        // v17.0 GPU Procedural Dragon Scales, Iridescent Striping & Sunlit Wing Subsurface Glow
        const seedVal = ((speciesId.charCodeAt(0) * 13 + speciesId.length * 37) % 97) * 0.13 + 1.0;
        const emberCol = new THREE.Color(spec.breathColor || 0xff6a1a);
        m.onBeforeCompile = (shader) => {
          shader.uniforms.uScaleSeed = { value: seedVal };
          shader.uniforms.uEmberColor = { value: emberCol };
          shader.uniforms.uSunDir = { value: new THREE.Vector3(0.56, 0.54, 0.62).normalize() };
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>
              varying vec3 vDragObjPos;
              varying vec3 vDragWorldNorm;
              varying vec3 vDragWorldPos;`)
            .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
              vDragObjPos = position;
              vDragWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
              vDragWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`);
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
              uniform float uScaleSeed;
              uniform vec3 uEmberColor;
              uniform vec3 uSunDir;
              varying vec3 vDragObjPos;
              varying vec3 vDragWorldNorm;
              varying vec3 vDragWorldPos;
              float dragScaleCell(vec2 p) {
                vec2 g = vec2(p.x, p.y + mod(floor(p.x), 2.0) * 0.5);
                vec2 f = fract(g) - 0.5;
                float d = max(abs(f.x) * 1.15, abs(f.y) + abs(f.x) * 0.45);
                return smoothstep(0.52, 0.24, d);
              }`)
            .replace('#include <color_fragment>', `#include <color_fragment>
              // Procedural overlapping diamond dragon scales calculated live on GPU
              vec2 scUv = vec2(vDragObjPos.x * 11.0 + vDragObjPos.y * 5.0, vDragObjPos.z * 11.0) + uScaleSeed;
              float scMask = dragScaleCell(scUv);
              float scFine = dragScaleCell(scUv * 2.15 + 0.37);
              float stripe = 0.5 + 0.5 * sin(vDragObjPos.z * 7.5 + sin(vDragObjPos.x * 6.0) * 1.4 + uScaleSeed);
              diffuseColor.rgb *= (0.86 + 0.22 * scMask + 0.08 * scFine);
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.24 + uEmberColor * 0.07, stripe * 0.24 * scMask);
              // v19.0 True Directional Subsurface Scattering (SSS) on Dragon Wing Membranes + Sunlit Fresnel Rim
              vec3 dV = normalize(cameraPosition - vDragWorldPos);
              vec3 dN = normalize(vDragWorldNorm);
              float dRim = pow(1.0 - abs(dot(dN, dV)), 2.5);
              float wingSpan = smoothstep(0.52, 1.95, abs(vDragObjPos.x));
              float wingThin = wingSpan * (0.65 + 0.35 * sin(vDragObjPos.z * 9.0 + vDragObjPos.x * 4.0));
              float backScatter = pow(clamp(dot(-dV, normalize(uSunDir)), 0.0, 1.0), 2.0);
              float wrapSun = clamp(dot(dN, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0);
              vec3 sssTint = mix(vec3(1.0, 0.36, 0.06), uEmberColor, 0.45);
              float sssStrength = wingThin * (0.42 + backScatter * 0.85 + wrapSun * 0.30);
              diffuseColor.rgb += sssTint * (dRim * 0.28 + sssStrength * 0.55);`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
              // Warm backlit wing subsurface scattering glow fed into UnrealBloom
              vec3 sssV = normalize(cameraPosition - vDragWorldPos);
              float sssWing = smoothstep(0.60, 2.0, abs(vDragObjPos.x));
              float sssBack = pow(clamp(dot(-sssV, normalize(uSunDir)), 0.0, 1.0), 2.2);
              totalEmissiveRadiance += mix(vec3(1.0, 0.34, 0.05), uEmberColor, 0.4) * sssWing * (0.28 + sssBack * 0.62);`);
        };
        o.material = m;
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });

    const root = new THREE.Group();
    const modelWrap = new THREE.Group();
    modelWrap.add(clone);

    // v11.0 SOLID ARMORED VENTRAL BELLY & STERNUM CORE
    // Prevents any gap or hollow see-through view when looking at the dragon's front/underbelly in 3rd-person
    const ventralMat = new THREE.MeshStandardMaterial({
      map: pbr.albedo,
      normalMap: pbr.normal,
      normalScale: new THREE.Vector2(1.75, 1.75),
      roughnessMap: pbr.orm,
      aoMap: pbr.orm,
      color: new THREE.Color(spec.tint).multiplyScalar(0.84),
      roughness: 0.46,
      metalness: 0.28,
      envMapIntensity: 1.55,
      side: THREE.DoubleSide,
      depthWrite: true,
    });
    const ventralPlateMat = new THREE.MeshStandardMaterial({
      map: pbr.albedo,
      normalMap: pbr.normal,
      normalScale: new THREE.Vector2(1.35, 1.35),
      color: new THREE.Color(spec.tint).lerp(new THREE.Color(0xd8c3a5), 0.34),
      roughness: 0.42,
      metalness: 0.32,
      envMapIntensity: 1.6,
      side: THREE.DoubleSide,
      depthWrite: true,
    });
    const ventralCore = new THREE.Group();
    // v20.1 Ultra-smooth organically curved torso, neck & dorsal crest (high-subdivision curves, zero blocky polygons!)
    const chestHull = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 24), ventralMat);
    chestHull.scale.set(0.94, 0.74, 1.88);
    chestHull.position.set(0, -0.08, -0.35);
    chestHull.castShadow = true;
    chestHull.receiveShadow = true;
    ventralCore.add(chestHull);

    // Smooth S-curved muscular dragon neck bridging saddle shoulders to skull (looks sleek & seamless in 1st-person POV!)
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.16, -0.32),
      new THREE.Vector3(0, 0.28, -0.92),
      new THREE.Vector3(0, 0.42, -1.52),
      new THREE.Vector3(0, 0.48, -2.02),
    ]);
    const neckMuscle = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 32, 0.33, 24, false), ventralMat);
    neckMuscle.scale.set(0.96, 1.04, 1.0);
    neckMuscle.castShadow = true;
    neckMuscle.receiveShadow = true;
    ventralCore.add(neckMuscle);

    // Sleek overlapping curved ventral belly scutes (smooth ellipsoids instead of flat boxes!)
    for (let s = 0; s < 7; s++) {
      const scute = new THREE.Mesh(new THREE.SphereGeometry(0.38 - s * 0.025, 22, 16), ventralPlateMat);
      scute.scale.set(1.12, 0.26, 0.68);
      scute.position.set(0, -0.36 + s * 0.032, -1.25 + s * 0.34);
      scute.rotation.x = -0.14;
      ventralCore.add(scute);
    }

    // Smooth swept organic curved dorsal horns & neck crest (visible right in front of rider in 1st-person!)
    const spineMat = new THREE.MeshStandardMaterial({
      map: pbr.albedo,
      normalMap: pbr.normal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      color: new THREE.Color(spec.tint).lerp(new THREE.Color(0x2a1f1a), 0.38),
      roughness: 0.30,
      metalness: 0.45,
      envMapIntensity: 1.9,
    });
    for (let sp = 0; sp < 10; sp++) {
      const t = sp / 9;
      const pt = neckCurve.getPoint(Math.max(0.0, 1.0 - t * 1.15));
      const baseZ = sp < 5 ? pt.z : (-0.30 + (sp - 4) * 0.34);
      const baseY = sp < 5 ? (pt.y + 0.28) : (0.44 - (sp - 4) * 0.035);
      const hLen = 0.26 - sp * 0.008;
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, hLen * 0.58, hLen * 0.28),
        new THREE.Vector3(0, hLen * 0.92, hLen * 0.72),
      ]);
      const crestSpike = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 12, 0.042 - sp * 0.002, 12, false), spineMat);
      crestSpike.position.set(0, baseY, baseZ);
      ventralCore.add(crestSpike);
    }
    // Sweeping curved crown horns framing the dragon's head in 1st-person view
    for (const hx of [-1, 1]) {
      const hCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(hx * 0.16, 0.62, -1.96),
        new THREE.Vector3(hx * 0.30, 0.78, -1.62),
        new THREE.Vector3(hx * 0.42, 0.88, -1.24),
      ]);
      const crownHorn = new THREE.Mesh(new THREE.TubeGeometry(hCurve, 16, 0.048, 14, false), spineMat);
      ventralCore.add(crownHorn);
    }
    const eyeMat = new THREE.MeshBasicMaterial({ color: spec.breathColor || 0xffaa22 });
    for (const ex of [-0.17, 0.17]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), eyeMat);
      eye.position.set(ex, 0.56, -2.08);
      ventralCore.add(eye);
    }
    modelWrap.add(ventralCore);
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

    // v16.0 Seamless Wing-Root Shoulder Blending (eliminates 1st-person gap between wing base & body!)
    try {
      let shoulderMat = null;
      modelWrap.traverse((o) => {
        if (!shoulderMat && (o.isMesh || o.isSkinnedMesh) && o.material && !Array.isArray(o.material) && o.material.map) {
          shoulderMat = o.material;
        }
      });
      if (!shoulderMat) {
        shoulderMat = new THREE.MeshStandardMaterial({ color: (species && species.primaryHex) || 0x5c1816, roughness: 0.55, metalness: 0.18 });
      }
      for (const side of [-1, 1]) {
        const wingNode = side < 0 ? rig.wingL : rig.wingR;
        if (wingNode) {
          wingNode.position.x *= 0.74;
          const wingBicep = new THREE.Mesh(new THREE.SphereGeometry(0.46, 26, 20), shoulderMat);
          wingBicep.scale.set(1.38, 0.74, 1.18);
          wingBicep.position.set(side * 0.12, 0.04, 0.02);
          wingNode.add(wingBicep);
        }
        const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.58, 28, 22), shoulderMat);
        deltoid.scale.set(1.20, 0.80, 1.42);
        deltoid.position.set(side * 0.60, 0.24, -0.22);
        ventralCore.add(deltoid);
        const scapCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.16, 0.46, -0.16),
          new THREE.Vector3(side * 0.46, 0.44, -0.20),
          new THREE.Vector3(side * 0.76, 0.28, -0.24),
        ]);
        const scapularRidge = new THREE.Mesh(new THREE.TubeGeometry(scapCurve, 18, 0.22, 16, false), shoulderMat);
        ventralCore.add(scapularRidge);
      }
    } catch {}

    const seatRider = this._buildMountedRiderSilhouette();
    seatRider.position.set(0, 0.72, -0.15);
    modelWrap.add(seatRider);
    rig.riderSeatMesh = seatRider;

    modelWrap.add(rig.accessoryGroup);
    this.applyAccessories(rig, equippedAccessoryIds);
    return rig;
  }

  _buildMountedRiderSilhouette() {
    // v16.0 Photorealistic PBR-Textured Armored Dragon Rider (chainmail/plate, crested helm, pauldrons, war-lance & tapestry cloak)
    const g = new THREE.Group();
    if (!this._riderArmorMat) {
      const tl = new THREE.TextureLoader();
      const aMap = tl.load('./assets/textures/tex_rider_armor_albedo.jpg');
      aMap.colorSpace = THREE.SRGBColorSpace;
      aMap.wrapS = aMap.wrapT = THREE.RepeatWrapping;
      aMap.repeat.set(2, 2);
      const aNrm = tl.load('./assets/textures/tex_rider_armor_normal.jpg');
      aNrm.wrapS = aNrm.wrapT = THREE.RepeatWrapping;
      aNrm.repeat.set(2, 2);
      this._riderArmorMat = new THREE.MeshStandardMaterial({
        map: aMap, normalMap: aNrm, normalScale: new THREE.Vector2(1.1, 1.1),
        color: 0xd0d8e4, roughness: 0.34, metalness: 0.84
      });
      const cMap = tl.load('./assets/textures/tex_rider_cloak_albedo.jpg');
      cMap.colorSpace = THREE.SRGBColorSpace;
      this._riderCloakMat = new THREE.MeshStandardMaterial({
        map: cMap, color: 0xc22b22, roughness: 0.72, metalness: 0.08, side: THREE.DoubleSide
      });
      this._riderGoldMat = new THREE.MeshStandardMaterial({ color: 0xd9a845, roughness: 0.28, metalness: 0.90 });
      this._riderLeatherMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.82, metalness: 0.1 });
    }
    const armorMat = this._riderArmorMat;
    const cloakMat = this._riderCloakMat.clone();
    const goldMat = this._riderGoldMat;
    const leatherMat = this._riderLeatherMat;

    // Armored Cuirass & Waist Belt
    const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.56, 14), armorMat);
    cuirass.scale.set(1.15, 1.0, 0.82);
    cuirass.position.y = 0.34;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.195, 0.10, 12), leatherMat);
    belt.position.y = 0.14;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.06), goldMat);
    buckle.position.set(0, 0.14, -0.17);

    // Sculpted Pauldrons, Arms & Gauntlets gripping reins + War-Lance
    for (const sx of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), armorMat);
      pauldron.scale.set(1.15, 0.85, 1.1);
      pauldron.position.set(sx * 0.27, 0.54, 0);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.018, 6, 12), goldMat);
      trim.rotation.y = Math.PI / 2;
      trim.position.set(sx * 0.28, 0.52, 0);
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.30, 10), armorMat);
      upperArm.position.set(sx * 0.28, 0.38, -0.06);
      upperArm.rotation.x = 0.55;
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.050, 0.28, 10), leatherMat);
      forearm.position.set(sx * 0.22, 0.28, -0.22);
      forearm.rotation.x = 1.25;
      // Armored Thighs straddling dragon saddle
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.38, 10), armorMat);
      thigh.position.set(sx * 0.24, 0.04, -0.06);
      thigh.rotation.z = sx * 0.58;
      thigh.rotation.x = 0.35;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.18), leatherMat);
      boot.position.set(sx * 0.36, -0.14, -0.14);
      g.add(pauldron, trim, upperArm, forearm, thigh, boot);
    }

    // Visored Greathelm + Gilded Plume Crest
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), armorMat);
    helm.scale.set(0.92, 1.12, 1.05);
    helm.position.set(0, 0.76, -0.02);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.05, 0.12), goldMat);
    visor.position.set(0, 0.76, -0.13);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.26), cloakMat);
    crest.position.set(0, 0.92, 0.02);

    // Tall War-Lance in Right Hand
    const lance = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 2.3, 8), leatherMat);
    lance.position.set(0.30, 0.65, -0.45);
    lance.rotation.x = -0.68;
    const lanceTip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.36, 6), armorMat);
    lanceTip.position.set(0.30, 1.54, -1.18);
    lanceTip.rotation.x = -0.68;

    // Flowing Textured Tapestry Cloak (curved 2-segment cape)
    const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.92, 4, 6), cloakMat);
    cloak.position.set(0, 0.30, 0.30);
    cloak.rotation.x = 0.46;

    g.add(cuirass, belt, buckle, helm, visor, crest, lance, lanceTip, cloak);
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
    // v11.2 Sculpted 3D Medieval Dragon-Knight (full plate cuirass, pauldrons, visor helm, flowing cloak, 3D Longsword & Heater Shield!)
    const root = new THREE.Group();
    const steelMat   = new THREE.MeshStandardMaterial({ color: 0x6f7b8a, roughness: 0.28, metalness: 0.86 });
    const darkSteel  = new THREE.MeshStandardMaterial({ color: 0x2c333d, roughness: 0.38, metalness: 0.78 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.80, metalness: 0.08 });
    const cloakMat   = new THREE.MeshStandardMaterial({ color: 0x8c1814, roughness: 0.74, side: THREE.DoubleSide });
    const oakMat     = new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.78, metalness: 0.05 });
    const bladeMat   = new THREE.MeshStandardMaterial({ color: 0xdbe5f0, roughness: 0.18, metalness: 0.94 });

    // Sculpted V-tapered plate cuirass + gorget + waist faulds
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.21, 0.56, 12), steelMat);
    chest.scale.set(1.12, 1.0, 0.76);
    chest.position.y = 1.34; chest.castShadow = true;
    const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.28, 12), darkSteel);
    abdomen.scale.set(1.05, 1.0, 0.78);
    abdomen.position.y = 0.98;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.10, 12), leatherMat);
    belt.scale.set(1.06, 1.0, 0.82); belt.position.y = 0.90;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.06), this.matGold);
    buckle.position.set(0, 0.90, -0.21);
    const gorget = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.14, 12), steelMat);
    gorget.position.y = 1.64;

    // Armored Shoulder Pauldrons
    const pauldronGeo = new THREE.SphereGeometry(0.17, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65);
    const pauldronL = new THREE.Mesh(pauldronGeo, steelMat);
    pauldronL.position.set(-0.36, 1.56, 0); pauldronL.rotation.z = 0.42;
    const pauldronR = new THREE.Mesh(pauldronGeo, steelMat);
    pauldronR.position.set( 0.36, 1.56, 0); pauldronR.rotation.z = -0.42;

    // Sculpted Greathelm with Visor Slit & Crimson Crest Plume
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.32, 14), steelMat);
    helm.scale.set(0.95, 1.0, 1.08); helm.position.y = 1.84; helm.castShadow = true;
    const helmCrown = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), steelMat);
    helmCrown.position.y = 1.98;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.05), darkSteel);
    visor.position.set(0, 1.85, -0.17);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 8), cloakMat);
    plume.position.set(0, 2.08, 0.12); plume.rotation.x = 0.85;

    // Flowing Royal Crimson Mantle / Cloak
    const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.24, 2, 3), cloakMat);
    cloak.position.set(0, 1.04, 0.24);
    cloak.rotation.x = 0.16;

    // Armored Legs with Knee Cops & Leather Boots
    const makeLeg = (sx) => {
      const g = new THREE.Group(); g.position.set(sx * 0.14, 0.88, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.42, 10), darkSteel);
      thigh.position.y = -0.21;
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), steelMat);
      knee.position.set(0, -0.43, -0.02);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.075, 0.38, 10), steelMat);
      shin.position.y = -0.64;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.24), leatherMat);
      boot.position.set(0, -0.82, -0.05);
      g.add(thigh, knee, shin, boot);
      return g;
    };
    const legL = makeLeg(-1);
    const legR = makeLeg(1);

    // Left Arm + 3D Riveted Steel & Oak Heater Shield
    const armL = new THREE.Group(); armL.position.set(-0.36, 1.52, 0);
    const upperL = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.34, 10), darkSteel);
    upperL.position.y = -0.17;
    const foreL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.34, 10), steelMat);
    foreL.position.set(0, -0.46, -0.08); foreL.rotation.x = 0.35;
    const shieldGrp = new THREE.Group();
    shieldGrp.position.set(-0.12, -0.46, -0.18);
    shieldGrp.rotation.y = 0.45;
    const shieldFace = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.74, 0.06), oakMat);
    const shieldRim  = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.78, 0.04), steelMat);
    shieldRim.position.z = 0.005;
    const shieldBoss = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 8), this.matGold);
    shieldBoss.scale.set(1, 1, 0.45); shieldBoss.position.z = -0.04;
    shieldGrp.add(shieldRim, shieldFace, shieldBoss);
    armL.add(upperL, foreL, shieldGrp);

    // Right Arm + 3D Forged Steel Royal Longsword!
    const armR = new THREE.Group(); armR.position.set(0.36, 1.52, 0);
    const upperR = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.34, 10), darkSteel);
    upperR.position.y = -0.17;
    const foreR = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.34, 10), steelMat);
    foreR.position.set(0, -0.46, -0.08); foreR.rotation.x = 0.45;
    const swordGrp = new THREE.Group();
    swordGrp.position.set(0.02, -0.56, -0.22);
    swordGrp.rotation.x = -1.15;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 8), leatherMat);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), this.matGold);
    pommel.position.y = -0.14;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.045, 0.05), this.matGold);
    guard.position.y = 0.12;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.18, 0.022), bladeMat);
    blade.position.y = 0.72;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.20, 4), bladeMat);
    tip.position.y = 1.40; tip.rotation.y = Math.PI / 4;
    swordGrp.add(hilt, pommel, guard, blade, tip);
    armR.add(upperR, foreR, swordGrp);

    root.add(chest, abdomen, belt, buckle, gorget, pauldronL, pauldronR, helm, helmCrown, visor, plume, cloak, legL, legR, armL, armR);
    return { root, legL, legR, armL, armR, cloak, swordGrp };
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
    this.skyBolts = [];
    this.spawnSeq = 0;
    this._boltGeo = new THREE.SphereGeometry(0.95, 10, 8);
    this._foeBoltMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
    this._allyBoltMat = new THREE.MeshBasicMaterial({ color: 0x38ff9c });
  }

  clearWilds() {
    for (const w of this.wilds) {
      this.scene.remove(w.rig.root);
    }
    this.wilds = [];
    for (const b of this.skyBolts) {
      this.scene.remove(b.mesh);
    }
    this.skyBolts = [];
  }

  _buildFactionCrest(faction) {
    const g = new THREE.Group();
    const isAlly = faction === 'ally';
    const color = isAlly ? 0x2eff8a : 0xff263b;
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 0),
      new THREE.MeshBasicMaterial({ color })
    );
    beacon.position.set(0, 2.35, -0.15);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.08, 8, 18),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 2.35, -0.15);

    // Distinct rider cloak tint for Friend (Emerald/Gold) vs Foe (Crimson/Obsidian)
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 1.85),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    banner.position.set(0, 1.35, 1.05);
    banner.rotation.x = 0.55;
    g.add(beacon, ring, banner);
    return { group: g, beacon, ring };
  }

  async spawnWildDragons(realmId = 'european') {
    this.clearWilds();
    const mySeq = ++this.spawnSeq;

    const realmSpecies = {
      european: ['crimson_highland', 'aurelian_sovereign', 'obsidian_ashwing'],
      chinese:  ['imperial_jade', 'aurelian_sovereign', 'crimson_highland'],
      nordic:   ['frostspire_drake', 'obsidian_ashwing', 'aurelian_sovereign'],
      aztec:    ['solar_quetzal', 'aurelian_sovereign', 'crimson_highland'],
    };
    const pool = realmSpecies[realmId] || realmSpecies.european;

    const realmRiderTitles = {
      european: { ally: 'Highland Dragon-Knight', foe: 'Black-Iron Raider Rider' },
      chinese:  { ally: 'Imperial Sky-Lancer',    foe: 'Crimson Lotus Warlord' },
      nordic:   { ally: 'Valkyrie Storm-Rider',   foe: 'Frost-Reaver Marauder' },
      aztec:    { ally: 'Sun-Eagle Sky-Guard',    foe: 'Obsidian Eclipse Raider' },
    };
    const titles = realmRiderTitles[realmId] || realmRiderTitles.european;

    // 2 Allied Dragon Riders + 3 Hostile Enemy Dragon Riders + 2 Wild Soaring + 2 Wild Perched
    const spawns = [
      { speciesId: pool[0], faction: 'ally', name: titles.ally, x: 55,   z: 50,   perched: false, radius: 130, alt: 46, speed: 0.24 },
      { speciesId: pool[1], faction: 'ally', name: titles.ally, x: -75,  z: -140, perched: false, radius: 145, alt: 58, speed: -0.22 },
      { speciesId: pool[2], faction: 'foe',  name: titles.foe,  x: 165,  z: -80,  perched: false, radius: 125, alt: 52, speed: 0.27 },
      { speciesId: pool[2], faction: 'foe',  name: titles.foe,  x: -175, z: 130,  perched: false, radius: 135, alt: 48, speed: -0.26 },
      { speciesId: pool[2], faction: 'foe',  name: titles.foe,  x: 15,   z: -280, perched: false, radius: 115, alt: 68, speed: 0.24 },
      { speciesId: pool[0], faction: 'wild', name: 'Wild Dragon', x: 250, z: 200, perched: false, radius: 110, alt: 54, speed: -0.25 },
      { speciesId: pool[1], faction: 'wild', name: 'Wild Dragon', x: -120, z: 265, perched: false, radius: 125, alt: 56, speed: 0.23 },
      { speciesId: pool[1], faction: 'wild', name: 'Wild Dragon', x: 225, z: 165, perched: true,  radius: 40,  alt: 0,  speed: 0 },
      { speciesId: pool[0], faction: 'wild', name: 'Wild Dragon', x: 35,  z: -248, perched: true, radius: 40,  alt: 0,  speed: 0 },
    ];

    for (let i = 0; i < spawns.length; i++) {
      if (mySeq !== this.spawnSeq) return;
      const sp = spawns[i];
      try {
        const gear = sp.faction === 'ally'
          ? ['royal_saddle', 'wing_guards']
          : (sp.faction === 'foe' ? ['royal_saddle', 'ember_crown', 'tail_banner'] : []);
        const rig = await this.factory.createDragonInstance(sp.speciesId, gear);
        if (mySeq !== this.spawnSeq) return;

        // Show armored rider on Allied and Hostile mounted dragons; hide on Wild dragons
        if (rig.riderSeatMesh) {
          rig.riderSeatMesh.visible = (sp.faction !== 'wild');
        }
        let crest = null;
        if (sp.faction !== 'wild') {
          crest = this._buildFactionCrest(sp.faction);
          rig.root.add(crest.group);
        }

        const groundY = Math.max(WATER_LEVEL + 2, getTerrainHeight(sp.x, sp.z));
        const y = sp.perched ? groundY + 1.2 : groundY + sp.alt;
        rig.root.position.set(sp.x, y, sp.z);
        this.scene.add(rig.root);

        this.wilds.push({
          id: `dragon_${sp.faction}_${i}`,
          faction: sp.faction,
          riderTitle: sp.name,
          speciesId: sp.speciesId,
          spec: getSpeciesById(sp.speciesId),
          rig,
          crest,
          homeX: sp.x,
          homeZ: sp.z,
          perched: sp.perched,
          radius: sp.radius,
          alt: sp.alt,
          speed: sp.speed,
          phase: i * 1.15,
          hp: sp.faction === 'foe' ? 140 : 180,
          maxHp: sp.faction === 'foe' ? 140 : 180,
          alive: true,
          respawnTimer: 0,
          engageTimer: 0,
          fireCd: 1.8 + Math.random() * 2.0,
          jawOpen: 0,
        });
      } catch (err) {
        console.warn('Dragon actor spawn skipped:', sp.speciesId, err);
      }
    }
  }

  findNearestWild(pos, maxDist = 18) {
    let best = null;
    let bestD = maxDist;
    for (const w of this.wilds) {
      if (!w.alive || w.faction !== 'wild') continue;
      const d = pos.distanceTo(w.rig.root.position);
      if (d < bestD) {
        bestD = d;
        best = w;
      }
    }
    return best;
  }

  checkProjectileHit(pos, radius, dmg, onFoeDown, fromFootArrow = false) {
    for (const w of this.wilds) {
      if (!w.alive || w.faction !== 'foe') continue;
      if (w.rig.root.position.distanceTo(pos) < radius + 5.5) {
        w.hp -= dmg;
        if (fromFootArrow) {
          w.footProvokeTimer = 10.0; // Brief retaliation pass only if directly struck by player arrow!
        } else {
          w.engageTimer = 90; // Lock into 1.5-minute aerial battle when struck from the sky!
        }
        if (w.hp <= 0) {
          w.alive = false;
          w.respawnTimer = 45;
          w.rig.root.visible = false;
          if (onFoeDown) onFoeDown(w);
        }
        return true;
      }
    }
    return false;
  }

  getActiveFoeBattleStatus() {
    let engagedCount = 0;
    let maxTimer = 0;
    for (const w of this.wilds) {
      if (w.alive && w.faction === 'foe' && w.engageTimer > 0) {
        engagedCount++;
        if (w.engageTimer > maxTimer) maxTimer = w.engageTimer;
      }
    }
    return { engagedCount, maxTimer };
  }

  _spawnSkyBolt(origin, targetPos, faction) {
    const mesh = new THREE.Mesh(
      this._boltGeo,
      (faction === 'foe' || faction === 'foe_sky') ? this._foeBoltMat : this._allyBoltMat
    );
    mesh.position.copy(origin);
    const dir = targetPos.clone().sub(origin).normalize();
    this.scene.add(mesh);
    this.skyBolts.push({
      mesh,
      vel: dir.multiplyScalar(faction === 'foe' ? 74 : 86),
      faction,
      life: 3.2,
    });
  }

  update(dt, time, playerPos = null, onPlayerHit = null, onFoeDown = null, playerOnFoot = false) {
    const foes = this.wilds.filter(w => w.alive && w.faction === 'foe');
    const allies = this.wilds.filter(w => w.alive && w.faction === 'ally');

    for (const w of this.wilds) {
      if (!w.alive) {
        w.respawnTimer -= dt;
        if (w.respawnTimer <= 0) {
          w.alive = true;
          w.hp = w.maxHp;
          w.engageTimer = 0;
          w.rig.root.visible = true;
        }
        continue;
      }

      if (w.crest) {
        w.crest.beacon.rotation.y += dt * 2.4;
      }
      w.jawOpen = Math.max(0, w.jawOpen - dt * 2.2);
      w.fireCd = Math.max(0, w.fireCd - dt);

      if (w.perched) {
        const gy = Math.max(WATER_LEVEL + 1.5, getTerrainHeight(w.homeX, w.homeZ));
        w.rig.root.position.set(w.homeX, gy + 1.1, w.homeZ);
        w.rig.root.rotation.y = Math.sin(time * 0.25 + w.phase) * 0.6;
        animateOpenWorldDragon(w.rig, time + w.phase, 'IDLE', 0, 0, 0);
        continue;
      }

      let targetX, targetY, targetZ, bank = w.speed > 0 ? -0.32 : 0.32;

      if (w.faction === 'foe') {
        w.footProvokeTimer = Math.max(0, (w.footProvokeTimer || 0) - dt);
        const distP = playerPos ? w.rig.root.position.distanceTo(playerPos) : 9999;

        // v20.1: Sky dragons care about OTHER DRAGONS in the sky — NOT some human walking on foot!
        if (!playerOnFoot && playerPos && distP < 165) {
          w.engageTimer = Math.max(w.engageTimer, 90);
        } else if (playerOnFoot && w.footProvokeTimer <= 0) {
          w.engageTimer = 0; // Disengage from grounded player immediately so they aren't spammed by dragonfire!
        }

        // Find nearest rival sky dragon (ally) to duel in the sky!
        let nearAlly = null;
        let nearAllyD = 340;
        for (const a of allies) {
          const d = w.rig.root.position.distanceTo(a.rig.root.position);
          if (d < nearAllyD) { nearAllyD = d; nearAlly = a; }
        }

        if (!playerOnFoot && w.engageTimer > 0 && playerPos) {
          // Aerial dogfight against mounted player dragon
          w.engageTimer = Math.max(0, w.engageTimer - dt);
          const orbitAng = time * 0.62 + w.phase;
          targetX = playerPos.x + Math.cos(orbitAng) * 58;
          targetZ = playerPos.z + Math.sin(orbitAng) * 58;
          const gy = Math.max(WATER_LEVEL + 6, getTerrainHeight(targetX, targetZ));
          targetY = Math.max(gy + 16, playerPos.y + 12 + Math.sin(time * 1.4 + w.phase) * 9);
          bank = -0.45;
          if (distP < 150 && w.fireCd <= 0) {
            w.fireCd = 2.8 + Math.random() * 1.6;
            w.jawOpen = 1.0;
            this._spawnSkyBolt(w.rig.root.position.clone().add(new THREE.Vector3(0, 1, 0)), playerPos, 'foe');
          }
        } else if (playerOnFoot && w.footProvokeTimer > 0 && playerPos && distP < 130) {
          // Only if directly shot by player arrow on foot: one brief flyby pass, then back to sky duels
          const orbitAng = time * 0.55 + w.phase;
          targetX = playerPos.x + Math.cos(orbitAng) * 72;
          targetZ = playerPos.z + Math.sin(orbitAng) * 72;
          const gy = Math.max(WATER_LEVEL + 10, getTerrainHeight(targetX, targetZ));
          targetY = Math.max(gy + 26, playerPos.y + 24);
          bank = -0.35;
          if (w.fireCd <= 0) {
            w.fireCd = 5.5 + Math.random() * 2.5;
            w.jawOpen = 1.0;
            this._spawnSkyBolt(w.rig.root.position.clone().add(new THREE.Vector3(0, 1, 0)), playerPos, 'foe');
          }
        } else if (nearAlly) {
          // Dramatic dragon-vs-dragon aerial duel in the sky!
          const orbitAng = time * 0.56 + w.phase;
          targetX = nearAlly.rig.root.position.x + Math.cos(orbitAng) * 52;
          targetZ = nearAlly.rig.root.position.z + Math.sin(orbitAng) * 52;
          const gy = Math.max(WATER_LEVEL + 12, getTerrainHeight(targetX, targetZ));
          targetY = Math.max(gy + 28, nearAlly.rig.root.position.y + Math.sin(time * 1.2 + w.phase) * 10);
          bank = -0.40;
          if (nearAllyD < 145 && w.fireCd <= 0) {
            w.fireCd = 2.6 + Math.random() * 1.6;
            w.jawOpen = 1.0;
            this._spawnSkyBolt(w.rig.root.position.clone().add(new THREE.Vector3(0, 1, 0)), nearAlly.rig.root.position, 'foe_sky');
          }
        } else {
          const ang = time * w.speed + w.phase;
          targetX = w.homeX + Math.cos(ang) * w.radius;
          targetZ = w.homeZ + Math.sin(ang) * w.radius;
          const gy = Math.max(WATER_LEVEL + 4, getTerrainHeight(targetX, targetZ));
          targetY = gy + w.alt + Math.sin(time * 0.85 + w.phase) * 8;
        }
      } else if (w.faction === 'ally' && foes.length > 0) {
        // Allied Dragon Riders intercept nearby hostile Dragon Riders!
        let nearFoe = null;
        let nearD = 260;
        for (const f of foes) {
          const d = w.rig.root.position.distanceTo(f.rig.root.position);
          if (d < nearD) { nearD = d; nearFoe = f; }
        }
        if (nearFoe) {
          const orbitAng = time * 0.55 + w.phase;
          targetX = nearFoe.rig.root.position.x + Math.cos(orbitAng) * 48;
          targetZ = nearFoe.rig.root.position.z + Math.sin(orbitAng) * 48;
          const gy = Math.max(WATER_LEVEL + 6, getTerrainHeight(targetX, targetZ));
          targetY = Math.max(gy + 20, nearFoe.rig.root.position.y + 8);
          if (nearD < 135 && w.fireCd <= 0) {
            w.fireCd = 2.6 + Math.random() * 1.4;
            w.jawOpen = 1.0;
            this._spawnSkyBolt(w.rig.root.position.clone(), nearFoe.rig.root.position, 'ally');
          }
        } else {
          const ang = time * w.speed + w.phase;
          targetX = w.homeX + Math.cos(ang) * w.radius;
          targetZ = w.homeZ + Math.sin(ang) * w.radius;
          const gy = Math.max(WATER_LEVEL + 4, getTerrainHeight(targetX, targetZ));
          targetY = gy + w.alt + Math.sin(time * 0.85 + w.phase) * 8;
        }
      } else {
        const ang = time * w.speed + w.phase;
        targetX = w.homeX + Math.cos(ang) * w.radius;
        targetZ = w.homeZ + Math.sin(ang) * w.radius;
        const gy = Math.max(WATER_LEVEL + 4, getTerrainHeight(targetX, targetZ));
        targetY = gy + w.alt + Math.sin(time * 0.85 + w.phase) * 8;
      }

      const prevX = w.rig.root.position.x;
      const prevZ = w.rig.root.position.z;
      const blend = Math.min(1, dt * (w.engageTimer > 0 ? 1.85 : 2.6));
      const nx = prevX + (targetX - prevX) * blend;
      const ny = w.rig.root.position.y + (targetY - w.rig.root.position.y) * blend;
      const nz = prevZ + (targetZ - prevZ) * blend;

      w.rig.root.rotation.order = 'YXZ';
      if (Math.hypot(nx - prevX, nz - prevZ) > 0.01) {
        w.rig.root.rotation.y = Math.atan2(nx - prevX, nz - prevZ) + Math.PI;
      }
      w.rig.root.rotation.z = bank;
      w.rig.root.position.set(nx, ny, nz);
      animateOpenWorldDragon(w.rig, time + w.phase, 'FLY', 0.78, w.jawOpen, bank);
    }

    // Update Allied & Hostile Sky Fireballs
    for (let i = this.skyBolts.length - 1; i >= 0; i--) {
      const b = this.skyBolts[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      let remove = b.life <= 0;

      if (!remove && b.faction === 'foe' && !playerOnFoot && playerPos && b.mesh.position.distanceTo(playerPos) < 6.2) {
        remove = true;
        if (onPlayerHit) onPlayerHit(10, b.mesh.position);
      } else if (!remove && b.faction === 'ally') {
        if (this.checkProjectileHit(b.mesh.position, 4.5, 22, onFoeDown)) {
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(b.mesh);
        this.skyBolts.splice(i, 1);
      }
    }
  }
}
