// Moonskai Game Engine Suite 0.1 | world
// Source-derived portable extraction; independent browser qualification pending.
export function createWorldRegistry(THREE,world){
  const definitions=new Map();
  let active=null;

  function register(id,build){
    if(definitions.has(id)) throw new Error('Duplicate world: '+id);
    definitions.set(id,build);
  }

  function mount(id){
    if(active){
      if(active.id===id) return active.bounds;
      throw new Error('World transition requires a mode teardown');
    }

    const build=definitions.get(id);
    if(!build) throw new Error('Unknown world: '+id);

    const environment=new THREE.Group();
    environment.name='Environment/'+id;

    const bounds=build(environment);
    world.add(environment);
    active={id,environment,bounds};

    return bounds;
  }

  /* ===== CP2.7: Environmental layer registry ===== */
  const layerDefinitions=new Map();
  const emptyObstacles=Object.freeze([]);
  function registerLayer(id,build){
    if(layerDefinitions.has(id)) throw new Error('Duplicate layer: '+id);
    layerDefinitions.set(id,build);
  }
  function mountLayer(id){
    if(!active) throw new Error('Mount a world before its environment layer');
    if(active.layer){
      if(active.layer.id===id) return active.layer.obstacles;
      throw new Error('Layer transition requires teardown');
    }
    const build=layerDefinitions.get(id);
    if(!build) throw new Error('Unknown environment layer: '+id);
    const group=new THREE.Group();
    group.name='EnvironmentLayer/'+id;
    const obstacles=Object.freeze(build(group,active.bounds));
    // Generic registry does not hide existing world content automatically.
    active.environment.add(group);
    active.layer={id,group,obstacles};
    return obstacles;
  }
  return {
    register,mount,registerLayer,mountLayer,
    get obstacles(){return active?.layer?.obstacles||emptyObstacles;}
  };
}
export function createBatchBuilder(THREE,parent){
 const batches=new Map(),temp=new THREE.Object3D(),meshes=[];let committed=false;
 function add(geo,mat,x,y,z,w=1,h=1,d=1,angle=0){
  if(committed)throw new Error('Batch already committed');let byMat=batches.get(geo);if(!byMat)batches.set(geo,byMat=new Map());let matrices=byMat.get(mat);if(!matrices)byMat.set(mat,matrices=[]);
  temp.position.set(x,y,z);temp.rotation.set(0,angle,0);temp.scale.set(w,h,d);temp.updateMatrix();matrices.push(temp.matrix.clone());
 }
 function commit(){if(committed)throw new Error('Batch already committed');committed=true;for(const [geo,byMat] of batches)for(const [mat,matrices] of byMat){const mesh=new THREE.InstancedMesh(geo,mat,matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();parent.add(mesh);meshes.push(mesh);}batches.clear();return meshes.slice();}
 return {add,commit,dispose(){for(const m of meshes){parent.remove(m);m.dispose?.();}meshes.length=0;batches.clear();committed=true;}};
}
export function obstacle(id,x,z,w,d){if(![x,z,w,d].every(Number.isFinite)||w<=0||d<=0)throw new RangeError('Invalid obstacle');return Object.freeze({id,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});}
