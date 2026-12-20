/**
 * ASTERBATTLE v4 — Ultra Graphics Subsystem (ultraEffects.js)
 * Real-time HDR PMREM environment reflections, volumetric parallax nebula clouds,
 * high-speed warp streaks, and pooled dynamic explosion point lights.
 * Zero external dependencies beyond Three.js; tuned for 60fps desktop & mobile.
 */
import * as THREE from 'three';

/**
 * Generates a rich theme-matched HDR reflection cubemap via PMREMGenerator
 * so metallic ship hulls, cockpit titanium struts, and canyon/crystal walls
 * catch real specular environment reflections.
 */
export function buildProceduralEnvMap(renderer, skin) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(skin.fogColor);

  // Overhead zenith nebula glow
  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshBasicMaterial({ color: skin.hemiTop, side: THREE.DoubleSide })
  );
  topPanel.position.set(0, 18, 0);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  // Key bright starlight disc for crisp specular highlights on hulls & glass
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(6.5, 24),
    new THREE.MeshBasicMaterial({ color: skin.sunColor, side: THREE.DoubleSide })
  );
  sunDisc.position.set(16, 14, 14);
  sunDisc.lookAt(0, 0, 0);
  envScene.add(sunDisc);

  // Twin side accent horizon strips (gives metallic wings & cannon barrels neon/gold rim glints)
  const accentLeft = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 5),
    new THREE.MeshBasicMaterial({ color: skin.laserColor, side: THREE.DoubleSide })
  );
  accentLeft.position.set(-18, 2, -4);
  accentLeft.rotation.y = Math.PI / 2;
  envScene.add(accentLeft);

  const accentRight = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 5),
    new THREE.MeshBasicMaterial({ color: skin.enemyBoltColor, side: THREE.DoubleSide })
  );
  accentRight.position.set(18, -1, -4);
  accentRight.rotation.y = -Math.PI / 2;
  envScene.add(accentRight);

  // Warm/cool under-deck bounce strip
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshBasicMaterial({ color: skin.hemiBottom, side: THREE.DoubleSide })
  );
  floorBounce.position.set(0, -18, 0);
  floorBounce.rotation.x = -Math.PI / 2;
  envScene.add(floorBounce);

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return rt;
}

/**
 * Procedural soft cloud texture for volumetric nebula / ember / prism dust layers.
 */
function makeCloudTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255,255,255,0.42)');
  g.addColorStop(0.35, 'rgba(220,235,255,0.20)');
  g.addColorStop(0.7, 'rgba(160,190,255,0.06)');
  g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const sharedCloudTex = makeCloudTexture();

export function createVolumetricNebulaField(skin, count = 34) {
  const group = new THREE.Group();
  const clouds = [];
  const colors = [skin.laserColor, skin.hemiTop, skin.enemyBoltColor];

  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({
      map: sharedCloudTex,
      color: colors[i % colors.length],
      transparent: true,
      opacity: 0.14 + Math.random() * 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const sp = new THREE.Sprite(mat);
    const side = i % 2 === 0 ? -1 : 1;
    sp.position.set(
      side * (16 + Math.random() * 22),
      (Math.random() - 0.35) * 26,
      -Math.random() * 440 - 20
    );
    const sc = 22 + Math.random() * 34;
    sp.scale.set(sc * 1.4, sc, 1);
    sp.userData.drift = (Math.random() - 0.5) * 2.2;
    sp.userData.baseOpacity = mat.opacity;
    group.add(sp);
    clouds.push(sp);
  }

  return {
    group,
    update(dt, speed, ultraMode) {
      group.visible = ultraMode;
      if (!ultraMode) return;
      for (const sp of clouds) {
        sp.position.z += speed * 0.92 * dt;
        sp.position.x += sp.userData.drift * dt;
        if (sp.position.z > 28) {
          sp.position.z = -430 - Math.random() * 60;
          const side = Math.random() < 0.5 ? -1 : 1;
          sp.position.x = side * (16 + Math.random() * 22);
          sp.position.y = (Math.random() - 0.35) * 26;
        }
      }
    }
  };
}

/**
 * Stretched high-speed warp light streaks rushing past the cockpit.
 */
export function createWarpStreaks(skin, count = 220) {
  const positions = new Float32Array(count * 6);
  const seeds = [];
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 140;
    const y = (Math.random() - 0.35) * 84;
    const z = -Math.random() * 420;
    const len = 3.5 + Math.random() * 7.5;
    seeds.push({ x, y, z, len });
    positions[i * 6 + 0] = x;
    positions[i * 6 + 1] = y;
    positions[i * 6 + 2] = z;
    positions[i * 6 + 3] = x;
    positions[i * 6 + 4] = y;
    positions[i * 6 + 5] = z - len;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: skin.sunColor,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending
  });
  const lines = new THREE.LineSegments(geo, mat);

  return {
    lines,
    update(dt, speed, boostFactor = 1.0) {
      const attr = geo.attributes.position;
      const arr = attr.array;
      const step = speed * 2.15 * boostFactor * dt;
      for (let i = 0; i < count; i++) {
        const s = seeds[i];
        s.z += step;
        if (s.z > 20) {
          s.z = -400 - Math.random() * 40;
          s.x = (Math.random() - 0.5) * 140;
          s.y = (Math.random() - 0.35) * 84;
        }
        const streakLen = s.len * (0.9 + boostFactor * 0.85);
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
 * Pooled dynamic explosion point lights so blasts cast real colored flashes
 * across trench walls, enemies, and cockpit canopy with zero GC churn.
 */
export class ExplosionLightPool {
  constructor(scene, poolSize = 4) {
    this.lights = [];
    for (let i = 0; i < poolSize; i++) {
      const light = new THREE.PointLight(0xffaa44, 0, 95, 1.6);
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
