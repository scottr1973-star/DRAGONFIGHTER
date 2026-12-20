/**
 * First-Person 3D Starfighter Cockpit Rig (cockpitRig.js)
 * Built with real 3D PBR console geometry, angled canopy titanium struts,
 * glowing trim strips, and recoiling twin forward laser cannons.
 * Attaches cleanly to the camera for true 60fps First-Person flight!
 */
export function buildFirstPersonCockpitWithBackend(THREE, cockpitMat, hullMat, skin) {
  const root = new THREE.Group();

  const accentMat = new THREE.MeshBasicMaterial({
    color: skin.laserColor,
    transparent: true,
    opacity: 0.92
  });
  const strutMat = new THREE.MeshStandardMaterial({
    color: 0x1a2436,
    roughness: 0.34,
    metalness: 0.85
  });

  // Lower sculpted PBR cockpit dashboard cowl
  const dashGeo = new THREE.BoxGeometry(2.6, 0.56, 1.15);
  const dash = new THREE.Mesh(dashGeo, cockpitMat);
  dash.position.set(0, -0.96, -1.35);
  dash.rotation.x = 0.28;
  root.add(dash);

  // Center holographic instrument hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.65), strutMat);
  hood.position.set(0, -0.66, -1.38);
  hood.rotation.x = 0.2;
  root.add(hood);

  // Glowing dashboard accent edge strip
  const dashStrip = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.024, 0.04), accentMat);
  dashStrip.position.set(0, -0.68, -1.16);
  root.add(dashStrip);

  // Angled left & right canopy titanium frame struts (keeps center wide open!)
  for (const sx of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.25, 0.12), strutMat);
    strut.position.set(sx * 1.18, 0.16, -1.22);
    strut.rotation.z = sx * 0.24;
    strut.rotation.x = 0.18;
    root.add(strut);

    const strutGlow = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.95, 0.03), accentMat);
    strutGlow.position.set(sx * 1.12, 0.16, -1.17);
    strutGlow.rotation.z = sx * 0.24;
    strutGlow.rotation.x = 0.18;
    root.add(strutGlow);

    // Side console cheek panels
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 1.2), cockpitMat);
    cheek.position.set(sx * 1.12, -0.78, -1.05);
    cheek.rotation.z = sx * -0.45;
    root.add(cheek);
  }

  // Subtle top canopy brow arch
  const brow = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.08, 0.14), strutMat);
  brow.position.set(0, 1.18, -1.18);
  root.add(brow);

  // Twin Forward Recoiling Laser Cannons (visible at lower-left & lower-right!)
  const cannons = [];
  const flashes = [];
  for (const sx of [-1, 1]) {
    const cGroup = new THREE.Group();
    cGroup.position.set(sx * 0.92, -0.58, -1.85);

    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 1.35), hullMat);
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.075, 1.85, 10),
      strutMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.72);

    const coil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.072, 0.42, 10),
      accentMat
    );
    coil.rotation.x = Math.PI / 2;
    coil.position.set(0, 0.02, -1.25);

    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 8),
      new THREE.MeshBasicMaterial({
        color: skin.laserColor,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending
      })
    );
    flash.position.set(0, 0.02, -1.72);

    cGroup.add(shroud, barrel, coil, flash);
    root.add(cGroup);
    cannons.push(cGroup);
    flashes.push(flash);
  }

  // Subtle interior instrument bounce light
  const dashLight = new THREE.PointLight(skin.laserColor, 0.85, 4.5);
  dashLight.position.set(0, -0.42, -0.9);
  root.add(dashLight);

  return {
    root,
    cannons,
    flashes,
    recoil: 0,
    triggerFire() {
      this.recoil = 1.0;
      for (const f of this.flashes) {
        f.material.opacity = 0.95;
        f.scale.setScalar(1.3);
      }
    },
    update(dt, bankZ, pitchX, speedBob) {
      if (this.recoil > 0) {
        this.recoil = Math.max(0, this.recoil - dt * 9.5);
        for (const c of this.cannons) {
          c.position.z = -1.85 + this.recoil * 0.24;
        }
        for (const f of this.flashes) {
          f.material.opacity = this.recoil * 0.85;
          f.scale.setScalar(0.5 + this.recoil * 0.9);
        }
      }
      // Subtle cockpit inertial lag on steering
      root.rotation.z = THREE.MathUtils.lerp(root.rotation.z, bankZ * 0.16, Math.min(1, dt * 10));
      root.rotation.x = THREE.MathUtils.lerp(root.rotation.x, pitchX * 0.14, Math.min(1, dt * 10));
      root.position.y = Math.sin(speedBob * 6.5) * 0.012;
    }
  };
}
