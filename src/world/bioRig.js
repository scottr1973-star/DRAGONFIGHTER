/**
 * Moonskai Articulated Creature & Craft Kinematics Engine (bioRig.js)
 * Reusable 3D procedural animation rig for flapping wings, serpentine spines,
 * writhing tentacles, snapping jaws, and player-tracking rotary turrets.
 * Built for Space Bio-Leviathans now AND Fantasy Winged-Riders & Dragons next!
 */
import * as Moon from '../../moonstone/index.mjs';

const _tmpVec = new Moon.Vector3();

/**
 * Animate articulated multi-segment wings (left/right arrays of joint pivots)
 * with a realistic traveling sine wave from shoulder -> mid -> wingtip.
 */
export function updateWingRig(wingRig, t, flapSpeed = 4.2, amplitude = 0.42, phaseOffset = 0) {
  if (!wingRig) return;
  const { left = [], right = [] } = wingRig;
  for (let i = 0; i < left.length; i++) {
    const lag = i * 0.65;
    const gain = 1 + i * 0.28;
    const angle = Math.sin(t * flapSpeed + phaseOffset - lag) * amplitude * gain;
    left[i].rotation.z = angle;
    left[i].rotation.x = Math.cos(t * flapSpeed + phaseOffset - lag) * 0.08 * gain;
  }
  for (let i = 0; i < right.length; i++) {
    const lag = i * 0.65;
    const gain = 1 + i * 0.28;
    const angle = Math.sin(t * flapSpeed + phaseOffset - lag) * amplitude * gain;
    right[i].rotation.z = -angle;
    right[i].rotation.x = Math.cos(t * flapSpeed + phaseOffset - lag) * 0.08 * gain;
  }
}

/**
 * Animate a multi-segment tail or tentacle array with phase-offset 3D undulation.
 * Supports an optional `flare` (0..1) that spreads tentacles outward during attack telegraph.
 */
export function updateTentacleRig(tentacles, t, speed = 3.6, amp = 0.26, flare = 0) {
  if (!tentacles) return;
  for (let ti = 0; ti < tentacles.length; ti++) {
    const chain = tentacles[ti];
    const baseAngle = chain.baseAngle || 0;
    const segs = chain.segments || [];
    for (let s = 0; s < segs.length; s++) {
      const phase = t * speed + ti * 1.15 - s * 0.55;
      const gain = 0.65 + s * 0.3;
      const waveX = Math.sin(phase) * amp * gain;
      const waveY = Math.cos(phase * 0.85) * amp * 0.75 * gain;
      const flareOut = flare * (0.38 + s * 0.12);
      segs[s].rotation.x = waveX - flareOut * Math.cos(baseAngle);
      segs[s].rotation.y = waveY + flareOut * Math.sin(baseAngle);
    }
  }
}

/**
 * Animate a serpentine multi-segment spine (Solar Wyrm / Space Dragon / Fantasy Dragon)
 * where each segment waves smoothly behind the head with a traveling phase delay.
 */
export function updateSpineRig(spineSegments, t, waveSpeed = 3.2, swayX = 0.22, swayY = 0.14) {
  if (!spineSegments) return;
  for (let i = 0; i < spineSegments.length; i++) {
    const seg = spineSegments[i];
    const lag = i * 0.48;
    seg.rotation.y = Math.sin(t * waveSpeed - lag) * swayX;
    seg.rotation.x = Math.cos(t * waveSpeed * 0.8 - lag) * swayY;
    seg.rotation.z = Math.sin(t * waveSpeed * 0.6 - lag) * 0.08;
  }
}

/**
 * Animate snapping jaws or mandibles (opens wider during attack charge telegraph).
 */
export function updateJawRig(jawRig, t, chargeAmount = 0) {
  if (!jawRig) return;
  const idleSnap = Math.max(0, Math.sin(t * 2.8)) * 0.14;
  const open = 0.08 + idleSnap + chargeAmount * 0.58;
  if (jawRig.upper) jawRig.upper.rotation.x = -open * 0.55;
  if (jawRig.lower) jawRig.lower.rotation.x = open * 0.85;
  if (jawRig.leftMandible) jawRig.leftMandible.rotation.y = -open * 0.75;
  if (jawRig.rightMandible) jawRig.rightMandible.rotation.y = open * 0.75;
}

/**
 * Rotate enemy turret pods smoothly to aim toward the player's world position.
 */
export function updateTurretAim(turrets, targetWorldPos) {
  if (!turrets || !turrets.length || !targetWorldPos) return;
  for (const turret of turrets) {
    _tmpVec.copy(targetWorldPos);
    if (turret.parent) {
      turret.parent.worldToLocal(_tmpVec);
    }
    const dx = _tmpVec.x - turret.position.x;
    const dy = _tmpVec.y - turret.position.y;
    const dz = _tmpVec.z - turret.position.z;
    const yaw = Math.atan2(dx, dz);
    const distXZ = Math.max(0.001, Math.hypot(dx, dz));
    const pitch = -Math.atan2(dy, distXZ);
    turret.rotation.y = Moon.MathUtils.clamp(yaw, -1.2, 1.2);
    turret.rotation.x = Moon.MathUtils.clamp(pitch, -0.7, 0.7);
  }
}
