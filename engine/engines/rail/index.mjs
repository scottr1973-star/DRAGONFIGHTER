/**
 * Moonskai Spline Rail & Articulated Train Physics Engine (v1.1)
 * Drives multi-car coupled trains along a 3D Catmull-Rom track spline with
 * throttle, brake, boiler heat thermodynamics, wheel spin, and eruption pursuit.
 */
export function createRailEngine(THREE, {
  trackLength = 2400,
  carSpacing = 17.5,
  maxSpeed = 62,
  cruiseSpeed = 34
} = {}) {
  // Build sweeping volcanic canyon trestle & switchback spline
  const pts = [];
  const segs = 48;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = -t * trackLength;
    const x = Math.sin(t * Math.PI * 5.0) * 44 + Math.cos(t * Math.PI * 2.2) * 18;
    const y = 14 + Math.sin(t * Math.PI * 3.0) * 4.5;
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
  const totalLen = curve.getLength();

  const state = {
    distance: 95,
    eruptionDistance: 10,
    speed: cruiseSpeed,
    throttle: 0.58,
    boilerHeat: 28,
    overheated: false,
    hull: 100,
    score: 0,
    raidersDestroyed: 0,
    finished: false,
    failed: false
  };

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();

  function sampleTrack(distMeters, outPos = new THREE.Vector3(), outTan = new THREE.Vector3()) {
    const u = THREE.MathUtils.clamp(distMeters / totalLen, 0.001, 0.999);
    curve.getPointAt(u, outPos);
    curve.getTangentAt(u, outTan);
    return { u, position: outPos, tangent: outTan };
  }

  function ventBoiler() {
    state.boilerHeat = Math.max(0, state.boilerHeat - 28);
    if (state.boilerHeat < 60) state.overheated = false;
  }

  function update(dt, cars = []) {
    if (state.finished || state.failed) return state;

    // Boiler thermodynamics
    const heatDelta = state.throttle > 0.72 ? (state.throttle - 0.65) * 26 : -14 * (1 - state.throttle * 0.5);
    state.boilerHeat = THREE.MathUtils.clamp(state.boilerHeat + heatDelta * dt, 0, 100);
    if (state.boilerHeat >= 99) state.overheated = true;
    if (state.overheated && state.boilerHeat < 55) state.overheated = false;

    const effThrottle = state.overheated ? 0.25 : state.throttle;
    const targetSpeed = 12 + effThrottle * (maxSpeed - 12);
    state.speed = THREE.MathUtils.lerp(state.speed, targetSpeed, Math.min(1, dt * 1.8));
    state.distance += state.speed * dt;

    // Advancing pyroclastic eruption wave (speeds up gradually!)
    const eruptionSpeed = 29 + (state.distance / totalLen) * 14;
    state.eruptionDistance += eruptionSpeed * dt;

    // Position & orient every coupled car along the spline
    cars.forEach((car, idx) => {
      const carDist = Math.max(2, state.distance - idx * carSpacing);
      sampleTrack(carDist, tmpPos, tmpTan);
      car.root.position.copy(tmpPos);
      tmpLook.copy(tmpPos).add(tmpTan);
      car.root.lookAt(tmpLook);
      // Spin bogie wheels proportionally to speed
      if (car.wheels) {
        for (const w of car.wheels) w.rotation.x += state.speed * dt * 0.85;
      }
    });

    if (state.distance >= totalLen - 45) state.finished = true;
    if (state.eruptionDistance >= state.distance - 18 || state.hull <= 0) state.failed = true;

    return state;
  }

  return {
    curve,
    totalLen,
    state,
    sampleTrack,
    ventBoiler,
    update
  };
}
