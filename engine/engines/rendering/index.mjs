// Moonskai Game Engine Suite 0.1 | rendering
// Source-derived portable extraction; independent browser qualification pending.
export function buildReflectionEnvironment(THREE,renderer){
  const studio=new THREE.Scene();
  studio.background=new THREE.Color(0x4a5666);
  function panel(w,h,x,y,z,color,intensity){
    const material=new THREE.MeshBasicMaterial({
      color:new THREE.Color(color).multiplyScalar(intensity),
      side:THREE.DoubleSide,
      toneMapped:false
    });
    const light=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
    light.position.set(x,y,z);
    light.lookAt(0,0,0);
    studio.add(light);
  }
  panel(12,4,0,7,0,0xe6f4ff,2.1);
  panel(4,9,-7,2,0,0xc4e5ff,1.5);
  panel(3,8,7,1,0,0xffedd4,1.35);
  panel(10,2,0,2,-8,0xe8f2ff,1.25);
  panel(12,12,0,-5,0,0x536579,0.65);

  const pmrem=new THREE.PMREMGenerator(renderer);
  try{
    return pmrem.fromScene(studio,0.04,0.1,50);
  }finally{
    studio.traverse(obj=>{
      if(obj.isMesh){
        obj.geometry.dispose();
        obj.material.dispose();
      }
    });
    pmrem.dispose();
  }
}
export function createRenderer(THREE,{canvas,pixelRatio=globalThis.devicePixelRatio||1,exposure=1.06}={}){
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(pixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=exposure;return renderer;
}
export function installStudioLighting(THREE,scene,renderer){
 const hemi=new THREE.HemisphereLight(0xb9dfff,0x354250,1.15),key=new THREE.DirectionalLight(0xfff5e6,1.7),fill=new THREE.DirectionalLight(0x85c9ff,.8);key.position.set(4,18,10);fill.position.set(-8,5,-10);scene.add(hemi,key,fill);
 const prior=scene.environment,target=buildReflectionEnvironment(THREE,renderer);scene.environment=target.texture;
 return {target,dispose(){scene.remove(hemi,key,fill);if(scene.environment===target.texture)scene.environment=prior;target.dispose();}};
}
