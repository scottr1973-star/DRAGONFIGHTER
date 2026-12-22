/**
 * DRAGON FIGHTER v7 — Feature-Film 3D Crossed-Card Foliage & Animated Cliff Waterfalls
 * Zero Wii-era cone trees or low-poly blobs: uses ultra-crisp feature-film transparent
 * tree assets mounted on 3D crossed planes (AAA forest rendering technique) + cascading
 * animated GLSL cliffside waterfalls pouring into the flowing canyon river.
 */
import * as THREE from 'three';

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
    vec2 uv1 = vec2(vUv.x * 5.0, vUv.y * 4.5 + uTime * 3.8);
    vec2 uv2 = vec2(vUv.x * 11.0, vUv.y * 8.0 + uTime * 6.2);
    float streak = noise2(uv1) * 0.65 + noise2(uv2) * 0.35;
    float edgeFade = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
    float splash = smoothstep(0.28, 0.0, vUv.y) * 0.85 + smoothstep(0.84, 1.0, vUv.y) * 0.45;
    float foam = smoothstep(0.42, 0.78, streak + splash * 0.55);
    vec3 col = mix(uWaterColor, uFoamColor, clamp(foam + splash * 0.5, 0.0, 1.0));
    float alpha = edgeFade * (0.48 + foam * 0.46) * smoothstep(0.0, 0.08, vUv.y);
    gl_FragColor = vec4(col, alpha);
  }
`;

const REALM_TREE_ASSETS = {
  european: { tex: './assets/fantasy/tree_alpine_pine.png',     w: 14.5, h: 18.8, water: 0x4fa6c8, foam: 0xf0fbff },
  chinese:  { tex: './assets/fantasy/tree_cherry_blossom.png',  w: 15.0, h: 19.5, water: 0x48b8a4, foam: 0xf2fffc },
  nordic:   { tex: './assets/fantasy/tree_nordic_snow_pine.png',w: 14.0, h: 18.5, water: 0x7ad4ff, foam: 0xffffff },
  aztec:    { tex: './assets/fantasy/tree_jungle_canopy.png',   w: 16.0, h: 20.5, water: 0x3cc4a8, foam: 0xf4fff6 }
};

export const REALM_LANDMARK_ASSETS = {
  european: { tex: './assets/fantasy/landmark_european_castle.png', w: 46, h: 62, y: 12,   xDist: 53 },
  chinese:  { tex: './assets/fantasy/landmark_chinese_pagoda.png',  w: 44, h: 58, y: 12,   xDist: 52 },
  nordic:   { tex: './assets/fantasy/landmark_norse_stave.png',     w: 46, h: 62, y: 11,   xDist: 53 },
  aztec:    { tex: './assets/fantasy/landmark_aztec_pyramid.png',   w: 58, h: 43, y: 2.2,  xDist: 44 } // Base sits flush on valley floor (-19.3)!
};

const waterfallGeo = new THREE.PlaneGeometry(11.5, 54, 1, 1);

function buildCrossedTreeCard(treeMat, w, h) {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(w, h);
  geo.translate(0, h * 0.48, 0); // Anchor roots cleanly at y = 0
  const p1 = new THREE.Mesh(geo, treeMat);
  const p2 = new THREE.Mesh(geo, treeMat);
  p2.rotation.y = Math.PI * 0.5;
  g.add(p1, p2);
  return g;
}

export function createRealmFoliageKit(realm, loadTexFn) {
  const spec = REALM_TREE_ASSETS[realm.id] || REALM_TREE_ASSETS.european;
  const lmSpec = REALM_LANDMARK_ASSETS[realm.id] || REALM_LANDMARK_ASSETS.european;

  const treeTex = loadTexFn(spec.tex);
  const treeMat = new THREE.MeshBasicMaterial({
    map: treeTex,
    transparent: true,
    alphaTest: 0.25,
    side: THREE.DoubleSide
  });

  const lmTex = loadTexFn(lmSpec.tex);
  const lmMat = new THREE.MeshBasicMaterial({
    map: lmTex,
    transparent: true,
    alphaTest: 0.22,
    side: THREE.DoubleSide
  });
  const lmGeo = new THREE.PlaneGeometry(lmSpec.w, lmSpec.h);

  const treePrefab = buildCrossedTreeCard(treeMat, spec.w, spec.h);

  const waterfallUniforms = {
    uTime: { value: 0 },
    uWaterColor: { value: new THREE.Color(spec.water) },
    uFoamColor: { value: new THREE.Color(spec.foam) }
  };
  const waterfallMat = new THREE.ShaderMaterial({
    uniforms: waterfallUniforms,
    vertexShader: WATERFALL_VERT,
    fragmentShader: WATERFALL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const rand = (seed) => {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  return {
    waterfallUniforms,

    populateSegment(segGroup, segIdx) {
      // 1. Crisp Feature-Film Cultural Landmarks (Castles / Pagodas / Viking Stave / Grounded Step-Pyramids)
      for (const sx of [-1, 1]) {
        if ((segIdx + (sx > 0 ? 1 : 0)) % 2 === 0) {
          const lm = new THREE.Mesh(lmGeo, lmMat);
          lm.position.set(sx * lmSpec.xDist, lmSpec.y, -6);
          // Angled slightly toward the incoming dragon for dramatic cinematic 3/4 perspective!
          lm.rotation.y = sx > 0 ? -Math.PI * 0.16 : Math.PI * 0.16;
          segGroup.add(lm);
        }
      }

      // 2. Lush 3D Crossed-Card Feature-Film Forests lining BOTH riverbanks & rising canyon foothills
      const treesPerSide = realm.id === 'european' ? 6 : 5;
      for (const sx of [-1, 1]) {
        for (let k = 0; k < treesPerSide; k++) {
          const seed = segIdx * 31 + (sx > 0 ? 17 : 3) + k * 7;
          const r1 = rand(seed);
          const r2 = rand(seed + 1.3);
          const r3 = rand(seed + 2.7);
          const tree = treePrefab.clone();
          const xDist = 26 + r1 * 19;
          const yGround = -19.2 + Math.pow(Math.max(0, (xDist - 18) / 85), 1.85) * 18.0;
          const zOff = (k / treesPerSide - 0.5) * 62 + (r2 - 0.5) * 8;
          tree.position.set(sx * xDist, yGround - 0.8, zOff);
          tree.rotation.y = r3 * Math.PI;
          tree.scale.setScalar(0.82 + r2 * 0.58);
          segGroup.add(tree);
        }

        // High cliff-terrace trees
        for (let k = 0; k < 2; k++) {
          const seed = segIdx * 53 + (sx > 0 ? 11 : 5) + k * 13;
          const r1 = rand(seed);
          const r2 = rand(seed + 4.1);
          const ledgeTree = treePrefab.clone();
          ledgeTree.position.set(sx * (51 + r1 * 6), 16 + r2 * 16, (k - 0.5) * 34);
          ledgeTree.rotation.y = r1 * Math.PI;
          ledgeTree.scale.setScalar(0.95 + r2 * 0.45);
          segGroup.add(ledgeTree);
        }
      }

      // 3. Cascading Animated Cliffside Waterfalls pouring into the flowing canyon river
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
