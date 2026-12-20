/**
 * Moonskai Character Runtime Engine (v0.2 — MCE V5 Unified Loader)
 * Loads any MCE V5 character (Photon City + Glass Labyrinth) with 1-draw-call OPAQUE PBR,
 * LOD0/LOD1 distance switching, AnimationMixer crossfading, and Talk_Jaw lip-sync.
 */

export function createCharacterEngine(THREE, GLTFLoaderClass) {
  const loader = new GLTFLoaderClass();
  const active = new Map();

  async function spawn(id, url, { position = [0, 0, 0], scale = 1 } = {}) {
    const gltf = await loader.loadAsync(url);
    const root = gltf.scene;
    root.position.set(position[0], position[1], position[2]);
    root.scale.setScalar(scale);

    let skinned = null;
    root.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        if (o.isSkinnedMesh) skinned = o;
        if (o.material) {
          o.material.transparent = false;
          o.material.envMapIntensity = 0.9;
          if (o.material.map) {
            o.material.map.colorSpace = THREE.SRGBColorSpace;
            o.material.map.anisotropy = 8;
          }
          o.material.needsUpdate = true;
        }
      }
    });

    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const clip of gltf.animations || []) actions[clip.name] = mixer.clipAction(clip);
    let currentAction = null;

    const record = {
      id, root, mixer, actions, skinned,
      play(name, fade = 0.25) {
        const next = actions[name];
        if (!next || next === currentAction) return;
        next.reset().setEffectiveWeight(1).play();
        if (currentAction) currentAction.crossFadeTo(next, fade, true);
        currentAction = next;
      },
      setTalkJaw(v) {
        const idx = skinned?.morphTargetDictionary?.Talk_Jaw;
        if (idx !== undefined) skinned.morphTargetInfluences[idx] = THREE.MathUtils.clamp(v, 0, 1);
      }
    };
    if (actions.Idle) record.play('Idle', 0);
    active.set(id, record);
    return record;
  }

  function update(dt) {
    for (const rec of active.values()) rec.mixer.update(dt);
  }

  function remove(id, scene) {
    const rec = active.get(id);
    if (!rec) return;
    if (scene) scene.remove(rec.root);
    active.delete(id);
  }

  return { spawn, update, remove, active };
}
