/**
 * DRAGON FIGHTER v6 — DreamWorks-Style Lush Foliage, Boulders & Animated Cliff Waterfalls
 * Built for the Moonskai Game Machine runtime.
 * Populates every realm's canyon banks & cliff terraces so European Highlands, Jade Sky,
 * Frostspire Fjord, and Solar Quetzal feel alive like a high-end animated feature film:
 * - European Highlands: Lush multi-tier alpine pine forests, mossy boulders & cascading cliff waterfalls
 * - Imperial Jade Sky: Blossoming cherry/peach trees, misty jade pines & karst waterfalls
 * - Frostspire Fjord: Snow-laden Nordic spruce pines & glistening glacial ice spires
 * - Solar Quetzal: Lush tropical jungle canopy trees around grounded step-pyramids & jungle waterfalls
 */
import * as THREE from 'three';

/* ===== Animated Cascading Waterfall Shader ===== */
const WATERFALL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WATERFALL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uWaterColor;
  uniform vec3 uFoamColor;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    // Fast downward rushing water streaks (vUv.y = 1 top -> 0 bottom splash)
    vec2 uv1 = vec2(vUv.x * 5.0, vUv.y * 4.5 + uTime * 3.8);
    vec2 uv2 = vec2(vUv.x * 11.0, vUv.y * 8.0 + uTime * 6.2);
    float streak = noise2(uv1) * 0.65 + noise2(uv2) * 0.35;

    // Soft feathered vertical edges + bright foaming splash at bottom & crest at top
    float edgeFade = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
    float splash = smoothstep(0.28, 0.0, vUv.y) * 0.85 + smoothstep(0.84, 1.0, vUv.y) * 0.45;
    float foam = smoothstep(0.42, 0.78, streak + splash * 0.55);

    vec3 col = mix(uWaterColor, uFoamColor, clamp(foam + splash * 0.5, 0.0, 1.0));
    float alpha = edgeFade * (0.48 + foam * 0.46) * smoothstep(0.0, 0.08, vUv.y);
    gl_FragColor = vec4(col, alpha);
  }
`;

/* ===== Shared Stylized DreamWorks Geometries (Built Once, Zero Per-Frame Overhead) ===== */
const trunkGeo = new THREE.CylinderGeometry(0.32, 0.62, 4.6, 8);
trunkGeo.translate(0, 2.3, 0);

const pineTier1 = new THREE.ConeGeometry(3.2, 6.2, 10);
pineTier1.translate(0, 5.4, 0);
const pineTier2 = new THREE.ConeGeometry(2.5, 5.4, 10);
pineTier2.translate(0, 8.6, 0);
const pineTier3 = new THREE.ConeGeometry(1.75, 4.4, 10);
pineTier3.translate(0, 11.4, 0);

const canopyMain = new THREE.DodecahedronGeometry(3.3, 1);
canopyMain.scale(1.25, 0.85, 1.25);
canopyMain.translate(0, 6.6, 0);
const canopySide = new THREE.DodecahedronGeometry(2.3, 1);
canopySide.scale(1.15, 0.82, 1.15);
canopySide.translate(1.8, 5.6, 0.8);

const boulderGeo = new THREE.DodecahedronGeometry(2.6, 1);
boulderGeo.scale(1.35, 0.72, 1.15);

const iceSpireGeo = new THREE.ConeGeometry(2.1, 13.5, 7);
iceSpireGeo.translate(0, 6.75, 0);

const waterfallGeo = new THREE.PlaneGeometry(11.5, 54, 1, 1);

/* ===== Realm-Specific Stylized DreamWorks Color Palettes ===== */
const FOLIAGE_PALETTES = {
  european: {
    trunk: 0x4e3524,
    leafA: 0x246b3c,
    leafB: 0x358c4a,
    leafC: 0x4ca858,
    boulder: 0x5c685e,
    water: 0x4fa6c8,
    foam: 0xf0fbff,
    style: 'pine'
  },
  chinese: {
    trunk: 0x4a2f28,
    leafA: 0xe87fa4, // DreamWorks Kung Fu Panda cherry/peach blossom!
    leafB: 0xf7b2c8,
    leafC: 0x2d7d5c,
    boulder: 0x5a6b62,
    water: 0x48b8a4,
    foam: 0xf2fffc,
    style: 'blossom'
  },
  nordic: {
    trunk: 0x3d3028,
    leafA: 0x224c58,
    leafB: 0x7cb0c4,
    leafC: 0xdff4ff, // Snow-capped spruce tips!
    boulder: 0x627c92,
    water: 0x7ad4ff,
    foam: 0xffffff,
    style: 'snowpine'
  },
  aztec: {
    trunk: 0x5c3e26,
    leafA: 0x1d7838,
    leafB: 0x38a244,
    leafC: 0x6ac44a,
    boulder: 0x6c684e,
    water: 0x3cc4a8,
    foam: 0xf4fff6,
    style: 'jungle'
  }
};

function makeStylizedMat(colorHex, roughness = 0.72, metalness = 0.04, emissiveHex = 0x000000, emissiveInt = 0) {
  return new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness,
    metalness,
    emissive: emissiveHex,
    emissiveIntensity: emissiveInt,
    flatShading: false
  });
}

function buildTreePrefab(pal, variant = 0) {
  const g = new THREE.Group();
  const trunkMat = makeStylizedMat(pal.trunk, 0.85, 0.02);
  const mA = makeStylizedMat(pal.leafA, 0.68, 0.04);
  const mB = makeStylizedMat(pal.leafB, 0.64, 0.04);
  const mC = makeStylizedMat(pal.leafC, 0.58, 0.04);

  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  g.add(trunk);

  if (pal.style === 'pine' || pal.style === 'snowpine') {
    const t1 = new THREE.Mesh(pineTier1, mA);
    const t2 = new THREE.Mesh(pineTier2, mB);
    const t3 = new THREE.Mesh(pineTier3, mC);
    t1.castShadow = t2.castShadow = t3.castShadow = true;
    t1.receiveShadow = t2.receiveShadow = true;
    g.add(t1, t2, t3);
  } else if (pal.style === 'blossom') {
    if (variant % 2 === 0) {
      // Blossoming Peach / Cherry Tree
      const c1 = new THREE.Mesh(canopyMain, mA);
      const c2 = new THREE.Mesh(canopySide, mB);
      c1.castShadow = c2.castShadow = true;
      g.add(c1, c2);
    } else {
      // Misty Jade Karst Pine
      const t1 = new THREE.Mesh(pineTier1, mC);
      const t2 = new THREE.Mesh(pineTier2, mC);
      t1.castShadow = t2.castShadow = true;
      g.add(t1, t2);
    }
  } else {
    // Lush Jungle Canopy Tree
    const c1 = new THREE.Mesh(canopyMain, variant % 2 === 0 ? mA : mB);
    const c2 = new THREE.Mesh(canopySide, mC);
    c1.castShadow = c2.castShadow = true;
    g.add(c1, c2);
  }
  return g;
}

/**
 * Creates a reusable realm foliage & waterfall factory for all 12 canyon segments.
 */
export function createRealmFoliageKit(realm) {
  const pal = FOLIAGE_PALETTES[realm.id] || FOLIAGE_PALETTES.european;
  const treeA = buildTreePrefab(pal, 0);
  const treeB = buildTreePrefab(pal, 1);
  const boulderMat = makeStylizedMat(pal.boulder, 0.82, 0.05);
  const iceMat = makeStylizedMat(0x9be6ff, 0.18, 0.15, 0x1e6090, 0.25);

  const waterfallUniforms = {
    uTime: { value: 0 },
    uWaterColor: { value: new THREE.Color(pal.water) },
    uFoamColor: { value: new THREE.Color(pal.foam) }
  };
  const waterfallMat = new THREE.ShaderMaterial({
    uniforms: waterfallUniforms,
    vertexShader: WATERFALL_VERT,
    fragmentShader: WATERFALL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  // Deterministic pseudo-random helper so every segment looks hand-dressed & balanced
  const rand = (seed) => {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  return {
    waterfallUniforms,

    populateSegment(segGroup, segIdx) {
      // 1. Lush Riverbank & Valley-Slope Tree Clusters on BOTH sides of the gorge!
      const treesPerSide = realm.id === 'european' ? 6 : 5;
      for (const sx of [-1, 1]) {
        for (let k = 0; k < treesPerSide; k++) {
          const seed = segIdx * 31 + (sx > 0 ? 17 : 3) + k * 7;
          const r1 = rand(seed);
          const r2 = rand(seed + 1.3);
          const r3 = rand(seed + 2.7);
          const tree = (k % 2 === 0 ? treeA : treeB).clone();
          const xDist = 27 + r1 * 18; // Line the riverbanks & rising foothills
          const yGround = -19.2 + Math.pow(Math.max(0, (xDist - 18) / 85), 1.85) * 18.0;
          const zOff = (k / treesPerSide - 0.5) * 62 + (r2 - 0.5) * 8;
          tree.position.set(sx * xDist, yGround - 0.5, zOff);
          tree.rotation.y = r3 * Math.PI * 2;
          const sc = 0.85 + r2 * 0.65;
          tree.scale.setScalar(sc);
          segGroup.add(tree);
        }

        // 2. Cliff-Terrace Trees / Glacial Ice Spires high up on the canyon ledges!
        for (let k = 0; k < 2; k++) {
          const seed = segIdx * 53 + (sx > 0 ? 11 : 5) + k * 13;
          const r1 = rand(seed);
          const r2 = rand(seed + 4.1);
          if (realm.id === 'nordic') {
            const spire = new THREE.Mesh(iceSpireGeo, iceMat);
            spire.position.set(sx * (48 + r1 * 8), -16 + r2 * 14, (k - 0.5) * 32);
            spire.rotation.z = -sx * (0.12 + r1 * 0.18);
            spire.scale.setScalar(0.85 + r2 * 0.75);
            segGroup.add(spire);
          } else {
            const ledgeTree = (k % 2 === 0 ? treeB : treeA).clone();
            ledgeTree.position.set(sx * (51 + r1 * 6), 14 + r2 * 18, (k - 0.5) * 34);
            ledgeTree.rotation.y = r1 * Math.PI * 2;
            ledgeTree.scale.setScalar(1.0 + r2 * 0.55);
            segGroup.add(ledgeTree);
          }
        }

        // 3. Smooth Stylized Riverbank Boulders anchoring the shoreline
        const bSeed = segIdx * 19 + (sx > 0 ? 7 : 2);
        const boulder = new THREE.Mesh(boulderGeo, boulderMat);
        boulder.position.set(sx * (23 + rand(bSeed) * 6), -18.8, (rand(bSeed + 3) - 0.5) * 56);
        boulder.rotation.set(rand(bSeed + 1), rand(bSeed + 2) * 6, 0);
        boulder.scale.setScalar(0.8 + rand(bSeed + 4) * 1.1);
        boulder.receiveShadow = true;
        segGroup.add(boulder);
      }

      // 4. Cascading Animated Cliffside Waterfalls pouring into the canyon river (every 3rd segment)!
      if (segIdx % 3 === 0) {
        const wfSide = segIdx % 6 === 0 ? 1 : -1;
        const wf = new THREE.Mesh(waterfallGeo, waterfallMat);
        wf.position.set(wfSide * 49.5, 6.5, 14);
        wf.rotation.y = wfSide > 0 ? -Math.PI * 0.48 : Math.PI * 0.48;
        segGroup.add(wf);
      }
    }
  };
}
