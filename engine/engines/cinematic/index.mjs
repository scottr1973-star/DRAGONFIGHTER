/**
 * Moonskai Camera Director (v0.4 — inspired by Unity Cinemachine)
 * Smoothly blends between gameplay cameras and scripted cutscene orbit shots,
 * with subtle impulse shake support.
 */
export function createCameraDirector(THREE, camera) {
  let shot = null;
  let shakeTime = 0;
  let shakeAmp = 0;
  const tmpPos = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();

  function playShot({
    fromPos,
    toPos,
    lookAt,
    duration = 3.0,
    onComplete = null
  }) {
    shot = {
      from: fromPos ? fromPos.clone() : camera.position.clone(),
      to: toPos.clone(),
      lookAt: lookAt.clone(),
      duration: Math.max(0.2, duration),
      elapsed: 0,
      onComplete
    };
  }

  function impulse(amplitude = 0.2, duration = 0.25) {
    shakeAmp = Math.max(shakeAmp, amplitude);
    shakeTime = Math.max(shakeTime, duration);
  }

  function update(dt) {
    if (shot) {
      shot.elapsed += dt;
      const raw = Math.min(1, shot.elapsed / shot.duration);
      // Smoothstep easing
      const t = raw * raw * (3 - 2 * raw);
      tmpPos.lerpVectors(shot.from, shot.to, t);
      camera.position.copy(tmpPos);
      tmpLook.copy(shot.lookAt);
      camera.lookAt(tmpLook);
      if (raw >= 1) {
        const done = shot.onComplete;
        shot = null;
        if (done) done();
      }
      return true; // Director owns camera this frame
    }

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      const s = shakeAmp * (shakeTime / 0.25);
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s;
    }
    return false;
  }

  return {
    playShot,
    impulse,
    update,
    get isPlaying() { return Boolean(shot); }
  };
}
