/**
 * Moonskai Studio Probes, Gobo Projectors & GPU Instancing (v0.3 — inspired by Blender EEVEE Next & PlayCanvas)
 * - createGoboSpotlight: Projects real stained-glass / caustic gobo textures through a Three.js SpotLight.
 * - createReflectionProbe: On-demand CubeCamera environment baking for realistic crystal/mirror reflections.
 * - createInstancedBatch: Packs hundreds of repeated crystals/props into 1 GPU draw call.
 */

export function createGoboSpotlight(THREE, {
  textureUrl,
  position = [0, 18, 0],
  target = [0, 0, 0],
  color = 0xffffff,
  intensity = 140,
  distance = 45,
  angle = Math.PI / 3.4,
  penumbra = 0.45,
  decay = 1.6
} = {}) {
  const texLoader = new THREE.TextureLoader();
  const goboMap = texLoader.load(textureUrl);
  goboMap.colorSpace = THREE.SRGBColorSpace;
  goboMap.minFilter = THREE.LinearMipmapLinearFilter;
  goboMap.magFilter = THREE.LinearFilter;

  const light = new THREE.SpotLight(color, intensity, distance, angle, penumbra, decay);
  light.position.set(position[0], position[1], position[2]);
  light.target.position.set(target[0], target[1], target[2]);
  light.map = goboMap;
  light.castShadow = false; // Keep shadow budget focused on hero sun for 60fps mobile

  return {
    light,
    target: light.target,
    goboMap,
    addTo(scene) {
      scene.add(light);
      scene.add(light.target);
    }
  };
}

export function createReflectionProbe(THREE, { resolution = 256, near = 0.5, far = 120, position = [0, 3.5, 0] } = {}) {
  const renderTarget = new THREE.WebGLCubeRenderTarget(resolution, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    type: THREE.HalfFloatType
  });
  const cubeCamera = new THREE.CubeCamera(near, far, renderTarget);
  cubeCamera.position.set(position[0], position[1], position[2]);

  return {
    cubeCamera,
    texture: renderTarget.texture,
    bake(renderer, scene, hiddenObjects = []) {
      hiddenObjects.forEach((o) => { if (o) o.visible = false; });
      cubeCamera.update(renderer, scene);
      hiddenObjects.forEach((o) => { if (o) o.visible = true; });
      return renderTarget.texture;
    },
    dispose() {
      renderTarget.dispose();
    }
  };
}

export function createInstancedBatch(THREE, geometry, material, transforms = []) {
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  transforms.forEach((t, i) => {
    dummy.position.set(t.pos[0], t.pos[1], t.pos[2]);
    dummy.rotation.set(t.rot?.[0] || 0, t.rot?.[1] || 0, t.rot?.[2] || 0);
    const sc = typeof t.scale === 'number' ? [t.scale, t.scale, t.scale] : (t.scale || [1, 1, 1]);
    dummy.scale.set(sc[0], sc[1], sc[2]);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (t.color !== undefined) {
      color.setHex(t.color);
      mesh.setColorAt(i, color);
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}
