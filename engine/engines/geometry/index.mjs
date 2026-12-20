// Moonskai Game Engine Suite 0.1 | geometry
// Source-derived portable extraction; independent browser qualification pending.
export function createGeometryEngine(THREE){
 const arsGeometry=new Map();
  function industrialChamfer(w,h,d,r=.035){
    if (![w,h,d,r].every(Number.isFinite) || Math.min(w,h,d)<=0 || r<0) throw new RangeError("Invalid geometry dimensions");
    if(r===0){const key=[w,h,d,0].join("|");if(!arsGeometry.has(key))arsGeometry.set(key,new THREE.BoxGeometry(w,h,d));return arsGeometry.get(key);}
    const half=[w/2,h/2,d/2];
    const b=Math.min(r,...half.map(v=>v*.45));
    const key=[w,h,d,b].join('|');
    if(arsGeometry.has(key))return arsGeometry.get(key);
    const core=half.map(v=>v-b),positions=[],normals=[],uvs=[];

    function face(points){
      const a=points[0],p=points[1],q=points[2];
      const u=p.map((v,i)=>v-a[i]),v=q.map((n,i)=>n-a[i]);
      let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      if(n.reduce((sum,value,i)=>sum+value*a[i],0)<0){points.reverse();n=n.map(value=>-value);}
      const length=Math.hypot(...n);n=n.map(value=>value/length);
      const axis=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));
      const uvAxes=axis===0?[2,1]:axis===1?[0,2]:[0,1];
      for(let j=1;j<points.length-1;j++)for(const point of [points[0],points[j],points[j+1]]){
        positions.push(...point);normals.push(...n);
        uvs.push(...uvAxes.map(k=>point[k]/(2*half[k])+.5));
      }
    }

    // Six broad faces, twelve light-catching edge facets, eight corners.
    for(let a=0;a<3;a++)for(const s of [-1,1]){
      const j=(a+1)%3,k=(a+2)%3;
      face([[-1,-1],[1,-1],[1,1],[-1,1]].map(([t,v])=>{
        const p=[0,0,0];p[a]=s*half[a];p[j]=t*core[j];p[k]=v*core[k];return p;
      }));
    }
    for(let a=0;a<3;a++)for(let j=a+1;j<3;j++)for(const s of [-1,1])for(const t of [-1,1]){
      const k=3-a-j;
      face([[0,-1],[1,-1],[1,1],[0,1]].map(([side,v])=>{
        const p=[0,0,0];p[a]=s*(side?core[a]:half[a]);p[j]=t*(side?half[j]:core[j]);p[k]=v*core[k];return p;
      }));
    }
    for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]){
      const s=[sx,sy,sz];
      face([0,1,2].map(a=>s.map((v,i)=>v*(i===a?half[i]:core[i]))));
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    geo.computeBoundingBox();geo.computeBoundingSphere();
    arsGeometry.set(key,geo);return geo;
  }
 return {chamfer:industrialChamfer, turned(profile,segments=48){
 const g=new THREE.LatheGeometry(profile.map(([x,r])=>new THREE.Vector2(r,x)),segments);g.rotateZ(-Math.PI/2);return g;
 },dispose(){for(const g of arsGeometry.values())g.dispose();arsGeometry.clear();}};
}
