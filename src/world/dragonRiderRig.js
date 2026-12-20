/**
 * DRAGON FIGHTER v1 — True First-Person Dragon-Back Rider Rig (dragonRiderRig.js)
 * Wide-open panoramic sky view from your armored war-dragon saddle:
 *  - Sculpted armored dragon neck & culture-specific horned/antlered/feathered head ahead
 *  - Sweeping articulated scaled wingtips flanking the outer screen edges
 *  - Forged bronze & iron saddle pommel + glowing runic heat/ward crystals below
 *  - Fiery maw flare & recoil kick when breathing dragonfire
 */
import * as THREE from 'three';

export function buildDragonRiderRig(scaleMat, realm) {
  const root = new THREE.Group();
  const style = realm.dragonStyle || 'european';

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x5c4226,
    roughness: 0.32,
    metalness: 0.88,
    envMapIntensity: 1.5
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e24,
    roughness: 0.36,
    metalness: 0.86
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: realm.hornColor,
    roughness: style === 'nordic' ? 0.14 : 0.34,
    metalness: style === 'chinese' || style === 'aztec' ? 0.84 : 0.45,
    emissive: style === 'nordic' ? realm.accentGlow : 0x000000,
    emissiveIntensity: style === 'nordic' ? 0.5 : 0
  });
  const runeMat = new THREE.MeshBasicMaterial({
    color: realm.breathColor,
    transparent: true,
    opacity: 0.9
  });
  const wingWebMat = new THREE.MeshStandardMaterial({
    color: realm.scaleTint,
    emissive: realm.accentGlow,
    emissiveIntensity: 0.22,
    roughness: 0.45,
    metalness: 0.25,
    side: THREE.DoubleSide
  });

  // 1. Forged Bronze & Iron Saddle Pommel (low & out of the way for panoramic sky view)
  const pommel = new THREE.Group();
  pommel.position.set(0, -0.78, -0.92);
  const arch = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.22), bronzeMat);
  pommel.add(arch);
  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 0.26, 8), ironMat);
    grip.position.set(sx * 0.38, 0.08, 0.02);
    grip.rotation.z = sx * -0.42;
    pommel.add(grip);

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), runeMat);
    crystal.position.set(sx * 0.24, 0.075, -0.05);
    pommel.add(crystal);
  }
  root.add(pommel);

  // 2. Sculpted Dragon Neck & Culture-Specific Head extending forward-below center sightline
  const headRig = new THREE.Group();
  headRig.position.set(0, -0.64, -1.65);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 1.15, 8), scaleMat);
  neck.rotation.x = Math.PI / 2 - 0.16;
  neck.position.set(0, -0.08, 0.35);
  headRig.add(neck);

  // Dorsal neck ridges
  for (let i = 0; i < 3; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.16, 4), hornMat);
    spike.position.set(0, 0.14 - i * 0.03, 0.55 - i * 0.24);
    spike.rotation.x = -0.5;
    headRig.add(spike);
  }

  const skull = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.78, 6), scaleMat);
  skull.rotation.x = -Math.PI / 2;
  skull.scale.set(1.05, 1.0, 0.65);
  skull.position.set(0, 0.02, -0.45);
  headRig.add(skull);

  // Culture-specific horns / antlers / feathered crest visible right ahead of rider
  if (style === 'chinese') {
    for (const sx of [-1, 1]) {
      const antler = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.042, 0.68, 6), hornMat);
      antler.position.set(sx * 0.18, 0.24, -0.15);
      antler.rotation.set(-0.55, 0, sx * -0.48);
      headRig.add(antler);
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.026, 0.32, 6), hornMat);
      branch.position.set(sx * 0.28, 0.36, -0.08);
      branch.rotation.set(-0.2, 0, sx * -0.92);
      headRig.add(branch);
    }
  } else if (style === 'aztec') {
    for (let k = -3; k <= 3; k++) {
      const feather = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.36 - Math.abs(k) * 0.035, 0.18),
        k % 2 === 0 ? hornMat : runeMat
      );
      feather.position.set(k * 0.07, 0.2, -0.18);
      feather.rotation.z = -k * 0.24;
      feather.rotation.x = -0.3;
      headRig.add(feather);
    }
  } else {
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(0.055, style === 'nordic' ? 0.64 : 0.56, 6),
        hornMat
      );
      horn.position.set(sx * 0.17, 0.18, -0.14);
      horn.rotation.set(-0.85, 0, sx * -0.42);
      headRig.add(horn);
    }
  }

  // Fiery Breath Muzzle Glow (flashes brightly when breathing fire)
  const mawFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 10),
    new THREE.MeshBasicMaterial({
      color: realm.breathColor,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  mawFlash.position.set(0, -0.02, -0.95);
  headRig.add(mawFlash);
  root.add(headRig);

  // 3. Peripheral Sweeping Dragon Wingtips (far left & right so center view stays wide open!)
  const wingPivots = [];
  for (const sx of [-1, 1]) {
    const wp = new THREE.Group();
    wp.position.set(sx * 1.18, -0.48, -1.15);

    const spar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.11), scaleMat);
    spar.position.set(sx * 0.55, 0.04, 0.08);
    spar.rotation.y = sx * -0.22;
    wp.add(spar);

    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24, 5), hornMat);
    claw.position.set(sx * 1.05, 0.08, -0.08);
    claw.rotation.x = -Math.PI / 2;
    wp.add(claw);

    const web = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.72), wingWebMat);
    web.rotation.x = -Math.PI / 2 + 0.12;
    web.position.set(sx * 0.52, -0.02, 0.36);
    wp.add(web);

    root.add(wp);
    wingPivots.push({ pivot: wp, side: sx });
  }

  // 4. Subtle Arcane Wind-Ward Shimmer Sphere (visible during Wing Roll)
  const wardShell = new THREE.Mesh(
    new THREE.SphereGeometry(1.42, 20, 14),
    new THREE.MeshBasicMaterial({
      color: realm.breathColor,
      transparent: true,
      opacity: 0.0,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  wardShell.position.set(0, 0, -0.6);
  root.add(wardShell);

  const rig = {
    root,
    heat: 0,
    recoil: 0,
    triggerFire() {
      this.recoil = 1.0;
      this.heat = Math.min(1.0, this.heat + 0.16);
    },
    update(dt, bankZ = 0, pitchX = 0, elapsed = 0, shieldPct = 1, rollTimer = 0) {
      this.recoil = Math.max(0, this.recoil - dt * 6.8);
      this.heat = Math.max(0, this.heat - dt * 0.32);

      // Subtle living dragon breathing + flight banking
      const breathBob = Math.sin(elapsed * 2.8) * 0.022;
      headRig.position.y = -0.64 + breathBob - this.recoil * 0.03;
      headRig.position.z = -1.65 + this.recoil * 0.12;
      headRig.rotation.z = -bankZ * 0.45;
      headRig.rotation.x = pitchX * 0.35 + this.recoil * 0.08;

      mawFlash.material.opacity = this.recoil * 0.92;
      mawFlash.scale.setScalar(0.6 + this.recoil * 1.15);

      // Dynamic wing flap & bank response
      const flapFreq = rollTimer > 0 ? 11.0 : 4.2;
      const flapAmp = rollTimer > 0 ? 0.38 : 0.18;
      for (const w of wingPivots) {
        const beat = Math.sin(elapsed * flapFreq) * flapAmp;
        w.pivot.rotation.z = w.side * (0.14 + beat) - bankZ * 0.55;
        w.pivot.rotation.x = pitchX * 0.25;
      }

      // Wing-roll arcane ward shimmer
      if (rollTimer > 0) {
        wardShell.material.opacity = 0.22 + Math.sin(elapsed * 28) * 0.08;
        wardShell.rotation.z += dt * 4.5;
      } else {
        wardShell.material.opacity = Math.max(0, wardShell.material.opacity - dt * 3.0);
      }
    }
  };

  return rig;
}
