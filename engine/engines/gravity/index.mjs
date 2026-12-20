/**
 * Moonskai Gravity-Walk Engine (v0.2)
 * Enables smooth arbitrary-surface locomotion (Floor, Walls +/-X/+/-Z, Ceiling -Y)
 * with quaternion alignment, raycast grounding along -upVector, and non-violent rescue.
 */

export function createGravityWalkEngine(THREE, { gravity = 22.0, jumpSpeed = 8.4, slerpRate = 8.0 } = {}) {
  const raycaster = new THREE.Raycaster();
  const surfaces = [];
  const pads = [];

  function registerSurface(mesh, normal = new THREE.Vector3(0, 1, 0)) {
    surfaces.push({ mesh, normal: normal.clone().normalize() });
    return mesh;
  }

  function registerGravityPad({ position, targetUp, snapPos, radius = 1.65, label = 'Surface' }) {
    pads.push({ position: position.clone(), targetUp: targetUp.clone().normalize(), snapPos: snapPos.clone(), radius, label });
  }

  function computeBasis(upVec, yaw) {
    const ref = Math.abs(upVec.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    const right0 = new THREE.Vector3().crossVectors(ref, upVec).normalize();
    const fwd0 = new THREE.Vector3().crossVectors(upVec, right0).normalize();
    const forward = new THREE.Vector3().addScaledVector(fwd0, Math.cos(yaw)).addScaledVector(right0, Math.sin(yaw)).normalize();
    const right = new THREE.Vector3().crossVectors(forward, upVec).normalize();
    return { forward, right };
  }

  function stepBody(body, { moveForward = 0, moveRight = 0, speed = 7.2, dt = 0.016, onGravityChange = null, onRescue = null }) {
    body.up.lerp(body.targetUp, Math.min(1, dt * slerpRate)).normalize();
    if (body.gravityCooldown > 0) body.gravityCooldown -= dt;

    const { forward, right } = computeBasis(body.up, body.yaw);
    const moveDir = new THREE.Vector3().addScaledVector(forward, moveForward).addScaledVector(right, moveRight);
    const moving = moveDir.lengthSq() > 0.01;
    if (moving) {
      moveDir.normalize();
      body.position.addScaledVector(moveDir, speed * dt);
    }

    body.velUp -= gravity * dt;
    body.position.addScaledVector(body.up, body.velUp * dt);

    const origin = body.position.clone().addScaledVector(body.up, 0.9);
    raycaster.set(origin, body.up.clone().negate());
    raycaster.far = 1.6;
    const hits = raycaster.intersectObjects(surfaces.map((s) => s.mesh), false);
    if (hits.length > 0 && body.velUp <= 0.5 && hits[0].distance <= 1.05) {
      body.position.copy(hits[0].point).addScaledVector(body.up, 0.04);
      body.velUp = 0;
      body.grounded = true;
      body.hopsLeft = 2;
      body.lastSafePos.copy(body.position);
      body.lastSafeUp.copy(body.targetUp);
    } else {
      body.grounded = false;
    }

    if (body.gravityCooldown <= 0) {
      for (const pad of pads) {
        if (body.position.distanceTo(pad.position) < pad.radius && body.targetUp.distanceTo(pad.targetUp) > 0.2) {
          body.targetUp.copy(pad.targetUp);
          body.position.copy(pad.snapPos);
          body.velUp = 0;
          body.gravityCooldown = 1.0;
          if (onGravityChange) onGravityChange(pad);
          break;
        }
      }
    }

    if (body.position.y < -12 || body.position.y > 40) {
      body.position.copy(body.lastSafePos).addScaledVector(body.lastSafeUp, 0.5);
      body.targetUp.copy(body.lastSafeUp);
      body.up.copy(body.lastSafeUp);
      body.velUp = 0;
      if (onRescue) onRescue(body);
    }

    return { forward, right, moving, moveDir };
  }

  return { registerSurface, registerGravityPad, computeBasis, stepBody, jumpSpeed };
}
