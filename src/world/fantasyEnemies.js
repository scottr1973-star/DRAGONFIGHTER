/**
 * DRAGON FIGHTER v1 — Articulated 3D Fantasy Aerial Enemies & Apex Bosses (fantasyEnemies.js)
 * Powered by bioRig.js (multi-segment wings, serpentine spines, snapping jaws, aiming ballistas).
 * Covers European Wyverns, Chinese Storm-Lungs, Nordic Frost-Drakes, Iron Sky-Galleons & Bosses.
 */
import * as THREE from 'three';

export const ENEMY_SPECS = {
  wyvern:   { name: 'ASH WYVERN',         kind: 'beast',  hp: 3,  score: 180, speed: 52, radius: 1.9, fireRate: 2.3, isBoss: false },
  griffin:  { name: 'STORM GRIFFIN',      kind: 'beast',  hp: 4,  score: 220, speed: 56, radius: 2.0, fireRate: 2.1, isBoss: false },
  gargoyle: { name: 'OBSIDIAN GARGOYLE',  kind: 'beast',  hp: 5,  score: 260, speed: 46, radius: 2.1, fireRate: 1.9, isBoss: false },
  serpent:  { name: 'SKY LUNG-SERPENT',   kind: 'beast',  hp: 6,  score: 320, speed: 44, radius: 2.3, fireRate: 1.8, isBoss: false },
  skiff:    { name: 'IRON SKY-SKIFF',     kind: 'armada', hp: 4,  score: 210, speed: 50, radius: 2.0, fireRate: 2.0, isBoss: false },
  galleon:  { name: 'WAR SKY-GALLEON',    kind: 'armada', hp: 8,  score: 420, speed: 36, radius: 2.8, fireRate: 1.7, isBoss: false },
  firebomb: { name: 'ARCANE MAGMA ORB',   kind: 'armada', hp: 2,  score: 140, speed: 68, radius: 1.4, fireRate: 9.9, isBoss: false },
  ignis:    { name: 'IGNIS REX • ELDER DRAGON', kind: 'beast',  hp: 36, score: 2400, speed: 28, radius: 4.8, fireRate: 1.45, isBoss: true },
  hydra:    { name: 'CELESTIAL STORM-LUNG',     kind: 'beast',  hp: 40, score: 2800, speed: 26, radius: 5.0, fireRate: 1.35, isBoss: true },
  zeppelin: { name: 'IRONCLAD DREAD-ZEPPELIN',  kind: 'armada', hp: 44, score: 3000, speed: 24, radius: 5.2, fireRate: 1.5,  isBoss: true }
};

function addHitShell(group, radius, colorHex) {
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.95, 12, 10),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  group.add(shell);
  return shell;
}

export function buildFantasyEnemy(type, mats, realm) {
  const group = new THREE.Group();
  const rig = { wings: null, spine: null, jaws: null, turrets: null, spinners: null, tentacles: null };
  const engines = [];
  const bioNodes = [];
  const accentHex = realm.enemyPalette[(Math.random() * realm.enemyPalette.length) | 0];
  const glowMat = new THREE.MeshBasicMaterial({ color: accentHex });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x221a16, roughness: 0.35, metalness: 0.55 });
  const webMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.38,
    roughness: 0.4,
    metalness: 0.2,
    side: THREE.DoubleSide
  });

  const chargeCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff0aa, transparent: true, opacity: 0, blending: THREE.AdditiveBlending })
  );
  chargeCore.position.set(0, 0, 1.8);
  group.add(chargeCore);

  if (type === 'wyvern' || type === 'griffin' || type === 'gargoyle' || type === 'ignis') {
    const s = type === 'ignis' ? 2.4 : (type === 'gargoyle' ? 1.15 : 1.0);
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.72 * s, 2.8 * s, 8), mats.scaleMat);
    body.rotation.x = Math.PI / 2;
    body.scale.set(1.05, 1.0, 0.72);
    group.add(body);

    // Articulated Jaw + Glowing Eyes
    const upperJaw = new THREE.Mesh(new THREE.ConeGeometry(0.36 * s, 1.1 * s, 6), mats.scaleMat);
    upperJaw.rotation.x = Math.PI / 2;
    upperJaw.position.set(0, 0.14 * s, 1.5 * s);
    const lowerJaw = new THREE.Mesh(new THREE.ConeGeometry(0.28 * s, 0.9 * s, 6), hornMat);
    lowerJaw.rotation.x = Math.PI / 2;
    lowerJaw.position.set(0, -0.1 * s, 1.45 * s);
    group.add(upperJaw, lowerJaw);
    rig.jaws = { upper: upperJaw, lower: lowerJaw };

    for (const sx of [-0.22, 0.22]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09 * s, 8, 8), glowMat);
      eye.position.set(sx * s, 0.22 * s, 1.25 * s);
      group.add(eye);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09 * s, 0.75 * s, 5), hornMat);
      horn.position.set(sx * 1.1 * s, 0.42 * s, 0.95 * s);
      horn.rotation.set(0.7, 0, sx * -0.4);
      group.add(horn);
    }

    // Multi-segment flapping wings
    rig.wings = [];
    for (const sx of [-1, 1]) {
      const innerPivot = new THREE.Group();
      innerPivot.position.set(sx * 0.55 * s, 0.15 * s, 0.1 * s);
      const innerSpar = new THREE.Mesh(new THREE.BoxGeometry(1.8 * s, 0.12 * s, 0.18 * s), mats.scaleMat);
      innerSpar.position.set(sx * 0.9 * s, 0, 0);
      const innerWeb = new THREE.Mesh(new THREE.PlaneGeometry(1.8 * s, 1.35 * s), webMat);
      innerWeb.rotation.x = -Math.PI / 2;
      innerWeb.position.set(sx * 0.9 * s, -0.03 * s, -0.55 * s);
      innerPivot.add(innerSpar, innerWeb);

      const outerPivot = new THREE.Group();
      outerPivot.position.set(sx * 1.78 * s, 0, 0);
      const outerSpar = new THREE.Mesh(new THREE.BoxGeometry(1.55 * s, 0.09 * s, 0.14 * s), hornMat);
      outerSpar.position.set(sx * 0.78 * s, 0, -0.1 * s);
      const outerWeb = new THREE.Mesh(new THREE.PlaneGeometry(1.55 * s, 1.1 * s), webMat);
      outerWeb.rotation.x = -Math.PI / 2;
      outerWeb.position.set(sx * 0.78 * s, -0.03 * s, -0.52 * s);
      outerPivot.add(outerSpar, outerWeb);

      innerPivot.add(outerPivot);
      group.add(innerPivot);
      rig.wings.push({ innerPivot, outerPivot, side: sx });
    }

    // Undulating spiked tail
    rig.spine = [];
    let prev = group;
    const segs = type === 'ignis' ? 6 : 4;
    for (let i = 0; i < segs; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, 0, i === 0 ? -1.35 * s : -0.62 * s);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.28 * s, 0.65 * s, 6), mats.scaleMat);
      mesh.rotation.x = Math.PI / 2;
      seg.add(mesh);
      const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.14 * s, 0), glowMat);
      node.position.set(0, 0.26 * s, 0);
      seg.add(node);
      bioNodes.push(node);
      prev.add(seg);
      rig.spine.push(seg);
      prev = seg;
    }
    chargeCore.position.set(0, 0.02, 1.9 * s);
  } else if (type === 'serpent' || type === 'hydra') {
    // Serpentine Celestial Lung / Storm-Dragon with antlers & undulating body
    const s = type === 'hydra' ? 2.1 : 1.05;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.62 * s, 1.65 * s, 7), mats.bioMat);
    head.rotation.x = Math.PI / 2;
    group.add(head);

    for (const sx of [-1, 1]) {
      const antler = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.08 * s, 1.25 * s, 6), glowMat);
      antler.position.set(sx * 0.35 * s, 0.45 * s, -0.25 * s);
      antler.rotation.set(0.5, 0, sx * -0.5);
      group.add(antler);
    }

    rig.spine = [];
    let prev = group;
    const segs = type === 'hydra' ? 9 : 6;
    for (let i = 0; i < segs; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, 0, i === 0 ? -0.95 * s : -0.78 * s);
      const r = Math.max(0.18 * s, (0.52 - i * 0.04) * s);
      const body = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mats.bioMat);
      body.scale.set(1.0, 0.85, 1.35);
      seg.add(body);
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.18 * s, 0), glowMat);
      crest.position.set(0, r + 0.12 * s, 0);
      seg.add(crest);
      bioNodes.push(crest);
      prev.add(seg);
      rig.spine.push(seg);
      prev = seg;
    }
    chargeCore.position.set(0, 0, 1.15 * s);
  } else if (type === 'firebomb') {
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), glowMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.11, 8, 20), new THREE.MeshBasicMaterial({ color: 0xffe49c }));
    group.add(core, ring);
    rig.spinners = [ring];
  } else {
    // Iron Armada: Sky-Skiff, War Sky-Galleon, or Ironclad Dread-Zeppelin
    const s = type === 'zeppelin' ? 2.4 : (type === 'galleon' ? 1.45 : 1.0);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.8 * s, 0.95 * s, 3.4 * s), mats.ironMat);
    group.add(hull);

    // Armored Gasbag / Upper Deck Balloon
    const bag = new THREE.Mesh(new THREE.SphereGeometry(1.15 * s, 14, 10), mats.ironMat);
    bag.scale.set(0.95, 0.72, 2.15);
    bag.position.set(0, 1.15 * s, -0.1 * s);
    group.add(bag);

    // Glowing Furnace Core
    const furnace = new THREE.Mesh(new THREE.SphereGeometry(0.42 * s, 10, 8), glowMat);
    furnace.position.set(0, -0.05 * s, 1.65 * s);
    group.add(furnace);
    engines.push(furnace);

    // Spinning Side Propellers
    rig.spinners = [];
    for (const sx of [-1, 1]) {
      const prop = new THREE.Mesh(new THREE.BoxGeometry(0.14 * s, 1.45 * s, 0.16 * s), hornMat);
      prop.position.set(sx * 1.35 * s, 0.15 * s, -0.4 * s);
      group.add(prop);
      rig.spinners.push(prop);
    }

    // Aiming Ballista / Cannon Turret
    const turret = new THREE.Group();
    turret.position.set(0, -0.58 * s, 0.65 * s);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.18 * s, 1.3 * s, 8), hornMat);
    barrel.rotation.x = Math.PI / 2;
    turret.add(barrel);
    group.add(turret);
    rig.turrets = [turret];
    chargeCore.position.set(0, -0.58 * s, 1.5 * s);
  }

  const spec = ENEMY_SPECS[type];
  const hitShell = addHitShell(group, spec.radius, 0xffd088);
  return { group, rig, chargeCore, engines, strobes: [], bioNodes, hitShell };
}

export function buildInfernoOrb(scaleMat, realm) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.42, 1),
    new THREE.MeshBasicMaterial({ color: 0xfff4c2 })
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 12, 10),
    new THREE.MeshBasicMaterial({
      color: realm.breathColor,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending
    })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.06, 6, 18),
    new THREE.MeshBasicMaterial({ color: realm.thrusterColor })
  );
  g.add(core, halo, ring);
  return g;
}
