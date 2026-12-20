/**
 * Moonskai Ballistics, Roof Turret & Raider Convoy AI Engine (v1.1)
 * Manages 360-degree dual-barrel turret aiming, glowing tracer rounds,
 * canyon-rim armored raider truck waves, and explosive hit detection.
 */
export function createTurretAndConvoyEngine(THREE, scene, {
  vfx = null,
  audio = null,
  signals = null
} = {}) {
  const projectiles = [];
  const raiders = [];
  let spawnTimer = 2.0;

  const tracerGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6);
  tracerGeo.rotateX(Math.PI / 2);
  const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });
  const heavyMat = new THREE.MeshBasicMaterial({ color: 0xff5a2b });

  function fireRound(origin, direction, { heavy = false } = {}) {
    const mesh = new THREE.Mesh(tracerGeo, heavy ? heavyMat : tracerMat);
    if (heavy) mesh.scale.set(2.1, 2.1, 1.5);
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(direction));
    scene.add(mesh);

    projectiles.push({
      mesh,
      vel: direction.clone().normalize().multiplyScalar(heavy ? 185 : 230),
      damage: heavy ? 65 : 24,
      heavy,
      age: 0,
      maxAge: 2.2
    });
  }

  function spawnRaiderTruck(railEngine, truckBuilder) {
    const side = Math.random() > 0.5 ? 1 : -1;
    const ahead = 45 + Math.random() * 55;
    const dist = Math.min(railEngine.totalLen - 60, railEngine.state.distance + ahead);
    const mesh = truckBuilder();
    scene.add(mesh);
    raiders.push({
      mesh,
      side,
      lateralOffset: side * (16 + Math.random() * 9),
      dist,
      hp: 100,
      fireCooldown: 1.8 + Math.random() * 1.5,
      alive: true
    });
  }

  function update(dt, railEngine, truckBuilder, onHullHit = () => {}) {
    // Spawn pursuit waves
    spawnTimer -= dt;
    if (spawnTimer <= 0 && raiders.length < 5 && !railEngine.state.finished && !railEngine.state.failed) {
      spawnRaiderTruck(railEngine, truckBuilder);
      spawnTimer = 3.4 + Math.random() * 2.2;
    }

    const p = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);

    // Update Raider Convoy Trucks racing along the canyon rim beside the trestle
    for (let i = raiders.length - 1; i >= 0; i--) {
      const r = raiders[i];
      if (!r.alive) {
        scene.remove(r.mesh);
        raiders.splice(i, 1);
        continue;
      }

      // Match train speed + slight weaving
      const desiredDist = railEngine.state.distance - 10 + Math.sin(performance.now() * 0.001 + i) * 26;
      r.dist = THREE.MathUtils.lerp(r.dist, desiredDist, Math.min(1, dt * 1.4));
      railEngine.sampleTrack(r.dist, p, tan);
      right.crossVectors(tan, up).normalize();

      r.mesh.position.copy(p).addScaledVector(right, r.lateralOffset);
      r.mesh.position.y -= 5.2; // Canyon rim road sits below the trestle bridge!
      r.mesh.lookAt(r.mesh.position.clone().add(tan));

      // Raider harassment shots against the train hull
      r.fireCooldown -= dt;
      if (r.fireCooldown <= 0) {
        r.fireCooldown = 2.6 + Math.random() * 1.8;
        if (Math.abs(r.dist - railEngine.state.distance) < 55) {
          onHullHit(3.5);
          if (vfx) vfx.emitBurst(r.mesh.position.clone().add(new THREE.Vector3(0, 2.2, 0)), { color: 0xff6b2b, count: 10, speed: 4, life: 0.35 });
        }
      }
    }

    // Update Turret Projectiles & Hit Detection
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.age += dt;
      pr.mesh.position.addScaledVector(pr.vel, dt);

      let hit = false;
      for (const r of raiders) {
        if (!r.alive) continue;
        const targetCenter = r.mesh.position.clone().add(new THREE.Vector3(0, 1.8, 0));
        if (pr.mesh.position.distanceTo(targetCenter) < (pr.heavy ? 5.2 : 3.8)) {
          r.hp -= pr.damage;
          hit = true;
          if (vfx) vfx.emitBurst(pr.mesh.position, { color: 0xff9b38, count: pr.heavy ? 36 : 16, speed: 8 });
          if (r.hp <= 0) {
            r.alive = false;
            railEngine.state.raidersDestroyed += 1;
            railEngine.state.score += 250;
            if (vfx) {
              vfx.emitBurst(targetCenter, { color: 0xff5518, count: 55, speed: 12, life: 1.2, size: 0.45 });
              vfx.emitShockwave(targetCenter, { color: 0xffa838, maxScale: 11, life: 0.75 });
            }
            if (audio) audio.playSfx('explosion', 0.72);
            if (signals) signals.emit('raider:destroyed', { count: railEngine.state.raidersDestroyed, score: railEngine.state.score });
          } else if (audio) {
            audio.playSfx('impact', 0.35);
          }
          break;
        }
      }

      if (hit || pr.age >= pr.maxAge) {
        scene.remove(pr.mesh);
        projectiles.splice(i, 1);
      }
    }
  }

  return { fireRound, spawnRaiderTruck, update, raiders, projectiles };
}
