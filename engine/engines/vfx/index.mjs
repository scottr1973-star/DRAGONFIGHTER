/**
 * Moonskai Particle VFX Engine (v0.4 — inspired by Unreal Niagara / Unity Particle System)
 * Lightweight pooled 3D burst particles + expanding crystalline shockwave rings.
 */
export function createVfxEngine(THREE, scene) {
  const bursts = [];
  const rings = [];

  function emitBurst(position, { color = 0x56f0ff, count = 28, speed = 5.5, life = 0.9, size = 0.22 } = {}) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = position.x;
      pos[i * 3 + 1] = position.y;
      pos[i * 3 + 2] = position.z;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const sp = speed * (0.4 + Math.random() * 0.75);
      vel.push(new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * sp,
        Math.abs(Math.cos(phi)) * sp + 1.8,
        Math.sin(phi) * Math.sin(theta) * sp
      ));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color,
      size,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    bursts.push({ points, vel, age: 0, life });
  }

  function emitShockwave(position, { color = 0xc878ff, maxScale = 6.5, life = 0.7 } = {}) {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.6, 0.08, 10, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.position.copy(position);
    scene.add(mesh);
    rings.push({ mesh, age: 0, life, maxScale });
  }

  function update(dt) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.age += dt;
      const arr = b.points.geometry.attributes.position.array;
      for (let j = 0; j < b.vel.length; j++) {
        b.vel[j].y -= 6.5 * dt;
        arr[j * 3] += b.vel[j].x * dt;
        arr[j * 3 + 1] += b.vel[j].y * dt;
        arr[j * 3 + 2] += b.vel[j].z * dt;
      }
      b.points.geometry.attributes.position.needsUpdate = true;
      b.points.material.opacity = Math.max(0, 1 - b.age / b.life);
      if (b.age >= b.life) {
        scene.remove(b.points);
        b.points.geometry.dispose();
        b.points.material.dispose();
        bursts.splice(i, 1);
      }
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.age += dt;
      const t = Math.min(1, r.age / r.life);
      const sc = 0.4 + t * r.maxScale;
      r.mesh.scale.set(sc, sc, sc);
      r.mesh.material.opacity = Math.max(0, 1 - t);
      if (t >= 1) {
        scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        rings.splice(i, 1);
      }
    }
  }

  return { emitBurst, emitShockwave, update };
}
