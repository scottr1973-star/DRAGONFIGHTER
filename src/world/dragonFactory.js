/**
 * DRAGON FIGHTER v1 — Photorealistic PBR Material Loader & Articulated 3D Hero Dragon Builder
 * Builds culture-specific hero dragon mounts (European Horned, Chinese Antlered Lung,
 * Nordic Ice-Drake, Aztec Feathered Quetzal) rigged for bioRig wing/spine animation.
 */
import * as THREE from 'three';

export function loadPbrMat(loader, baseName, {
  rx = 1, ry = 1,
  roughness = 0.42, metalness = 0.45,
  color = 0xffffff,
  emissive = 0x000000, emissiveIntensity = 0,
  envMapIntensity = 1.35
} = {}) {
  const mk = (suf, isColor) => {
    const t = loader.load(`./assets/textures/${baseName}${suf}`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const map = mk('_albedo.jpg', true);
  const normalMap = mk('_normal.jpg', false);
  const orm = mk('_orm.jpg', false);
  const cfg = {
    color,
    map,
    normalMap,
    roughnessMap: orm,
    metalnessMap: orm,
    aoMap: orm,
    roughness,
    metalness,
    envMapIntensity
  };
  if (emissive !== 0x000000) {
    cfg.emissive = new THREE.Color(emissive);
    cfg.emissiveMap = map;
    cfg.emissiveIntensity = emissiveIntensity;
  }
  return new THREE.MeshStandardMaterial(cfg);
}

export function buildHeroDragon(scaleMat, realm) {
  const g = new THREE.Group();
  const style = realm.dragonStyle || 'european';

  const hornMat = new THREE.MeshStandardMaterial({
    color: realm.hornColor,
    roughness: style === 'nordic' ? 0.14 : 0.34,
    metalness: style === 'chinese' || style === 'aztec' ? 0.82 : 0.45,
    emissive: style === 'nordic' ? realm.accentGlow : 0x000000,
    emissiveIntensity: style === 'nordic' ? 0.45 : 0
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: realm.breathColor });
  const membraneMat = new THREE.MeshStandardMaterial({
    color: realm.scaleTint,
    emissive: realm.accentGlow,
    emissiveIntensity: 0.25,
    roughness: 0.45,
    metalness: 0.25,
    side: THREE.DoubleSide
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x6b4f2e,
    roughness: 0.32,
    metalness: 0.88
  });

  // Sculpted armored torso
  const torso = new THREE.Mesh(
    new THREE.ConeGeometry(0.62, style === 'chinese' ? 3.4 : 2.6, 8),
    scaleMat
  );
  torso.rotation.x = -Math.PI / 2;
  torso.scale.set(1.05, 1.0, 0.72);
  g.add(torso);

  // Armored Neck + Sculpted Dragon Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 1.45, 8), scaleMat);
  neck.rotation.x = Math.PI / 2 - 0.22;
  neck.position.set(0, 0.28, -1.38);
  g.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.48, -2.05);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.15, 6), scaleMat);
  snout.rotation.x = -Math.PI / 2;
  snout.scale.set(0.95, 1.0, 0.68);
  head.add(snout);

  // Glowing dragon eyes
  for (const sx of [-0.18, 0.18]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), glowMat);
    eye.position.set(sx, 0.08, -0.08);
    head.add(eye);
  }

  // Culture-specific horns / antlers / feathered crest
  if (style === 'chinese') {
    for (const sx of [-1, 1]) {
      const antler = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.055, 0.95, 6), hornMat);
      antler.position.set(sx * 0.2, 0.32, 0.24);
      antler.rotation.set(-0.65, 0, sx * -0.45);
      head.add(antler);
      const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 0.42, 6), hornMat);
      tine.position.set(sx * 0.32, 0.48, 0.35);
      tine.rotation.set(-0.3, 0, sx * -0.85);
      head.add(tine);
      // Flowing golden whiskers
      const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.85, 5), glowMat);
      whisker.position.set(sx * 0.24, -0.02, -0.25);
      whisker.rotation.set(0.2, 0, sx * 1.1);
      head.add(whisker);
    }
  } else if (style === 'aztec') {
    // Radiant feathered sun-plume crest
    for (let k = -3; k <= 3; k++) {
      const plume = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55 - Math.abs(k) * 0.05, 0.28), k % 2 === 0 ? hornMat : glowMat);
      plume.position.set(k * 0.085, 0.26, 0.22);
      plume.rotation.z = -k * 0.22;
      plume.rotation.x = -0.35;
      head.add(plume);
    }
  } else {
    // European curved obsidian horns or Nordic jagged crystal horns
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.075, style === 'nordic' ? 0.92 : 0.78, 6), hornMat);
      horn.position.set(sx * 0.2, 0.24, 0.25);
      horn.rotation.set(-0.95, 0, sx * -0.38);
      head.add(horn);
    }
  }
  g.add(head);

  // Forged Bronze Saddle + Rider Silhouette
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.22, 0.72), bronzeMat);
  saddle.position.set(0, 0.38, -0.15);
  g.add(saddle);
  const rider = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.58, 6), bronzeMat);
  rider.position.set(0, 0.68, -0.15);
  g.add(rider);

  // Articulated Multi-Segment Wings (driven by bioRig.updateWingRig)
  const wings = [];
  const spanScale = style === 'chinese' ? 0.82 : 1.12;
  for (const sx of [-1, 1]) {
    const innerPivot = new THREE.Group();
    innerPivot.position.set(sx * 0.45, 0.16, -0.2);

    const innerSpar = new THREE.Mesh(new THREE.BoxGeometry(1.55 * spanScale, 0.09, 0.14), scaleMat);
    innerSpar.position.set(sx * 0.78 * spanScale, 0, 0);
    innerPivot.add(innerSpar);

    const innerWeb = new THREE.Mesh(new THREE.PlaneGeometry(1.55 * spanScale, 1.25), membraneMat);
    innerWeb.rotation.x = -Math.PI / 2;
    innerWeb.position.set(sx * 0.78 * spanScale, -0.02, 0.55);
    innerPivot.add(innerWeb);

    const outerPivot = new THREE.Group();
    outerPivot.position.set(sx * 1.52 * spanScale, 0, 0);

    const outerSpar = new THREE.Mesh(new THREE.BoxGeometry(1.45 * spanScale, 0.07, 0.11), hornMat);
    outerSpar.position.set(sx * 0.72 * spanScale, 0, 0.12);
    outerPivot.add(outerSpar);

    const outerWeb = new THREE.Mesh(new THREE.PlaneGeometry(1.45 * spanScale, 1.05), membraneMat);
    outerWeb.rotation.x = -Math.PI / 2;
    outerWeb.position.set(sx * 0.72 * spanScale, -0.02, 0.56);
    outerPivot.add(outerWeb);

    innerPivot.add(outerPivot);
    g.add(innerPivot);
    wings.push({ innerPivot, outerPivot, side: sx });
  }

  // Articulated Spiked Tail (driven by bioRig.updateSpineRig)
  const spine = [];
  let prev = g;
  const segCount = style === 'chinese' ? 7 : 5;
  for (let i = 0; i < segCount; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 0.02 : 0, i === 0 ? 1.15 : 0.52);
    const r = Math.max(0.08, 0.34 - i * 0.045);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.78, r, 0.55, 6), scaleMat);
    mesh.rotation.x = Math.PI / 2;
    seg.add(mesh);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 4), i === segCount - 1 ? glowMat : hornMat);
    fin.position.set(0, r + 0.08, 0);
    seg.add(fin);
    prev.add(seg);
    spine.push(seg);
    prev = seg;
  }

  g.userData.wings = wings;
  g.userData.spine = spine;
  g.userData.head = head;
  return g;
}
