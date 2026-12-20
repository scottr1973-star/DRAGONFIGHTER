/**
 * Moonskai Game Engine v0.2 — Cohesive Unified Orchestrator
 * Wires Renderer, Studio PBR/Lighting, Gravity-Walk, World Registry, Input, NPC,
 * and Frame Loop under one clean lifecycle API so games like Photon Racer and Glass Labyrinth
 * share one rock-solid foundation.
 */
import { createGeometryEngine } from '../geometry/index.mjs';
import { createMaterialEngine } from '../materials/index.mjs';
import { createRenderer } from '../rendering/index.mjs';
import { createWorldRegistry } from '../world/index.mjs';
import { createInputEngine } from '../input/index.mjs';
import { createActorEngine } from '../npc/index.mjs';
import { createFrameLoop, createPerformanceMeter } from '../runtime/index.mjs';
import { createStudioEngine } from '../studio/index.mjs';
import { createGravityWalkEngine } from '../gravity/index.mjs';

export function createMoonskaiEngine(THREE, {
  canvas,
  preset = 'sunlit',
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2),
  exposure = 1.15,
  onUpdate = () => {},
  onSample = null
}) {
  const renderer = createRenderer(THREE, { canvas, pixelRatio, exposure });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 240);

  const geometry = createGeometryEngine(THREE);
  const materials = createMaterialEngine(THREE, {});
  const studio = createStudioEngine(THREE, scene, renderer);
  studio.applyPreset(preset);

  const world = createWorldRegistry(THREE, scene);
  const gravity = createGravityWalkEngine(THREE);
  const input = createInputEngine({ window, document });
  const actors = createActorEngine({ canMove: () => true });
  const perf = createPerformanceMeter({ windowMs: 1000 });

  const onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  const loop = createFrameLoop({
    update: (dt, now) => {
      actors.update(dt);
      onUpdate({ dt, now, scene, camera, input, gravity, studio, world, actors });
    },
    render: () => renderer.render(scene, camera),
    onSample: (sample) => { if (onSample) onSample(sample); }
  });

  function dispose() {
    loop.stop();
    window.removeEventListener('resize', onResize);
    input.dispose();
    studio.dispose();
    geometry.dispose();
    materials.dispose();
    renderer.dispose();
  }

  return {
    THREE, renderer, scene, camera,
    geometry, materials, studio, world, gravity, input, actors, perf,
    start: () => loop.start(),
    stop: () => loop.stop(),
    setPreset: (name) => studio.applyPreset(name),
    dispose
  };
}
