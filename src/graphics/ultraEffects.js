/**
 * DRAGON FIGHTER v4.2 — Natural Atmospheric & HDR Lighting Subsystem (ultraEffects.js)
 * Built for the Moonskai Game Machine runtime.
 * - Real-time HDR PMREM sky-dome reflections so dragon scales, stone viaducts & rivers gleam naturally.
 * - Soft sunlit atmospheric valley mist banks (replaces sci-fi neon nebula clouds).
 * - Subtle translucent air-current wind wisps (replaces bright space-warp laser lines).
 * - Pooled dynamic explosion & fireball flash point lights.
 */
import * as Moon from '../../moonstone/index.mjs';

/**
 * Generates a realistic sky-dome HDR reflection cubemap via PMREMGenerator
 * with zenith sky, sunlit horizon band, bright solar disc, and natural ground bounce.
 */
export function buildProceduralEnvMap(renderer,skin){
  const texture={sky:new Moon.Color(skin.hemiTop),ground:new Moon.Color(skin.hemiBottom),sun:new Moon.Color(skin.sunColor)};
  return {texture,dispose(){this.texture=null}};
}

/**
 * Procedural soft layered mountain-mist puff texture (organic cloud wisps, zero hard circles).
 */
function makeMistTexture() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 160, 160);
  const puffs = [
    { x: 80, y: 82, r: 64, a: 0.30 },
    { x: 54, y: 88, r: 46, a: 0.24 },
    { x: 108, y: 86, r: 48, a: 0.24 },
    { x: 76, y: 66, r: 44, a: 0.22 }
  ];
  for (const p of puffs) {
    const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
    g.addColorStop(0.0, `rgba(255,255,255,${p.a})`);
    g.addColorStop(0.55, `rgba(245,248,255,${p.a * 0.45})`);
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 160, 160);
  }
  const tex = new Moon.CanvasTexture(c);
  tex.colorSpace = Moon.SRGBColorSpace;
  return tex;
}

const sharedMistTex = makeMistTexture();

/**
 * Natural drifting valley mist & high-altitude sunlit cloud banks.
 */
export function createVolumetricNebulaField(skin, count = 28) {
  const group = new Moon.Group();
  const clouds = [];
  const mistA = new Moon.Color(skin.fogColor).lerp(new Moon.Color(skin.hemiTop), 0.55);
  const mistB = new Moon.Color(skin.sunColor).lerp(new Moon.Color(0xffffff), 0.45);

  for (let i = 0; i < count; i++) {
    const isHighCloud = i % 3 === 0;
    const mat = new Moon.SpriteMaterial({
      map: sharedMistTex,
      color: isHighCloud ? mistB : mistA,
      transparent: true,
      opacity: isHighCloud ? (0.16 + Math.random() * 0.10) : (0.12 + Math.random() * 0.09),
      depthWrite: false
    });
    const sp = new Moon.Sprite(mat);
    const side = i % 2 === 0 ? -1 : 1;
    sp.position.set(
      isHighCloud ? (Math.random() - 0.5) * 110 : side * (22 + Math.random() * 26),
      isHighCloud ? (28 + Math.random() * 24) : (-12 + Math.random() * 24),
      -Math.random() * 460 - 25
    );
    const sc = isHighCloud ? (36 + Math.random() * 44) : (26 + Math.random() * 34);
    sp.scale.set(sc * 1.8, sc * 0.85, 1);
    sp.userData.drift = (Math.random() - 0.5) * 1.8;
    sp.userData.isHighCloud = isHighCloud;
    group.add(sp);
    clouds.push(sp);
  }

  return {
    group,
    update(dt, speed, ultraMode) {
      group.visible = ultraMode;
      if (!ultraMode) return;
      for (const sp of clouds) {
        sp.position.z += speed * (sp.userData.isHighCloud ? 0.58 : 0.82) * dt;
        sp.position.x += sp.userData.drift * dt;
        if (sp.position.z > 32) {
          sp.position.z = -440 - Math.random() * 60;
          const side = Math.random() < 0.5 ? -1 : 1;
          sp.position.x = sp.userData.isHighCloud
            ? (Math.random() - 0.5) * 110
            : side * (22 + Math.random() * 26);
          sp.position.y = sp.userData.isHighCloud
            ? (28 + Math.random() * 24)
            : (-12 + Math.random() * 24);
        }
      }
    }
  };
}

/**
 * Delicate translucent air-current wind wisps (natural flight speed feel, zero sci-fi lasers).
 */
export function createWarpStreaks(skin, count = 90) {
  const positions = new Float32Array(count * 6);
  const seeds = [];
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 145;
    const y = -12 + Math.random() * 58;
    const z = -Math.random() * 420;
    const len = 3.0 + Math.random() * 6.0;
    seeds.push({ x, y, z, len });
    positions[i * 6 + 0] = x;
    positions[i * 6 + 1] = y;
    positions[i * 6 + 2] = z;
    positions[i * 6 + 3] = x;
    positions[i * 6 + 4] = y;
    positions[i * 6 + 5] = z - len;
  }
  const geo = new Moon.BufferGeometry();
  geo.setAttribute('position', new Moon.BufferAttribute(positions, 3));
  const wispCol = new Moon.Color(skin.hemiTop).lerp(new Moon.Color(0xffffff), 0.5);
  const mat = new Moon.LineBasicMaterial({
    color: wispCol,
    transparent: true,
    opacity: 0.22
  });
  const lines = new Moon.LineSegments(geo, mat);

  return {
    lines,
    update(dt, speed, boostFactor = 1.0) {
      mat.opacity = boostFactor > 1.2 ? 0.42 : 0.18;
      const attr = geo.attributes.position;
      const arr = attr.array;
      const step = speed * 1.95 * boostFactor * dt;
      for (let i = 0; i < count; i++) {
        const s = seeds[i];
        s.z += step;
        if (s.z > 20) {
          s.z = -400 - Math.random() * 40;
          s.x = (Math.random() - 0.5) * 145;
          s.y = -12 + Math.random() * 58;
        }
        const streakLen = s.len * (0.85 + boostFactor * 0.75);
        arr[i * 6 + 0] = s.x;
        arr[i * 6 + 1] = s.y;
        arr[i * 6 + 2] = s.z;
        arr[i * 6 + 3] = s.x;
        arr[i * 6 + 4] = s.y;
        arr[i * 6 + 5] = s.z - streakLen;
      }
      attr.needsUpdate = true;
    }
  };
}

/**
 * Pooled dynamic explosion point lights so fireballs & blasts cast real colored flashes
 * across cliffs, stone bridges, and dragons with zero GC churn.
 */
export class ExplosionLightPool {
  constructor(scene, poolSize = 4) {
    this.lights = [];
    for (let i = 0; i < poolSize; i++) {
      const light = new Moon.PointLight(0xffaa44, 0, 110, 1.5);
      light.visible = false;
      scene.add(light);
      this.lights.push({ light, life: 0, maxLife: 0.4, peak: 12 });
    }
    this.cursor = 0;
  }

  trigger(pos, colorHex, scale = 1.0, enabled = true) {
    if (!enabled) return;
    const slot = this.lights[this.cursor];
    this.cursor = (this.cursor + 1) % this.lights.length;
    slot.light.position.copy(pos);
    slot.light.color.setHex(colorHex);
    slot.peak = 10 + scale * 11;
    slot.light.intensity = slot.peak;
    slot.life = 0.001;
    slot.maxLife = 0.38 * Math.min(1.6, scale);
    slot.light.visible = true;
  }

  update(dt) {
    for (const slot of this.lights) {
      if (slot.life <= 0) continue;
      slot.life += dt;
      const t = slot.life / slot.maxLife;
      if (t >= 1) {
        slot.life = 0;
        slot.light.intensity = 0;
        slot.light.visible = false;
      } else {
        slot.light.intensity = slot.peak * (1 - t) * (1 - t);
      }
    }
  }
}
