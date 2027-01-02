// Realm-specific architecture. Photographic surfaces are projected at a
// physical scale; the extra geometry supplies relief, openings and silhouette.
import * as Moon from '../../moonstone/index.mjs';

const V=Moon.Vector3;
const lengths=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
function geometry(positions,uv,indices){
  const g=new Moon.BufferGeometry();
  g.setAttribute('position',new Moon.Float32BufferAttribute(positions.flat(),3));
  g.setAttribute('uv',new Moon.Float32BufferAttribute(uv.flat(),2));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}
export function materialScale(mat,width,height=width){
  mat.userData={...mat.userData,architectureTile:[width,height],photoWeather:.24};
  return mat;
}
function repeat(mat){return [mat.map?.repeat?.x||1,mat.map?.repeat?.y||1];}
// Box faces are oriented explicitly. The reverse and side faces no longer
// turn plank grain, carved stone courses or windows sideways.
export function scaleSurface(mesh){
  const g=mesh.geometry,mat=mesh.material,tile=mat?.userData?.architectureTile;
  if(!tile||!g?.attributes?.uv||mesh.userData.architectureUV)return mesh;
  const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
  const [rx,ry]=repeat(mat),[tw,th]=tile;
  if(g.type==='BoxGeometry'){
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=n.getX(i),b=n.getY(i),c=n.getZ(i);
      const u=Math.abs(a)>.5?-Math.sign(a)*z:x*(Math.abs(c)>.5?Math.sign(c):1);
      const v=Math.abs(b)>.5?-Math.sign(b)*z:y;
      uv.setXY(i,u/(tw*rx),v/(th*ry));
    }
  }else if(g.type==='CylinderGeometry'||g.type==='ConeGeometry'){
    const {radiusTop:r,radiusBottom:R,height:h}=g.parameters;
    const circum=Math.PI*(r+R),slant=Math.hypot(h,r-R);
    for(let i=0;i<p.count;i++){
      if(Math.abs(n.getY(i))>.999&&g.type!=='ConeGeometry'){
        uv.setXY(i,p.getX(i)/(tw*rx),p.getZ(i)/(th*ry));
      }else uv.setXY(i,uv.getX(i)*circum/(tw*rx),uv.getY(i)*slant/(th*ry));
    }
  }else return mesh;
  uv.needsUpdate=true;mesh.userData.architectureUV=true;
  return mesh;
}
export function solid(parent,mat,w,h,d,x=0,y=0,z=0){
  const m=new Moon.Mesh(new Moon.BoxGeometry(w,h,d),mat);
  m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);
  return scaleSurface(m);
}
export function column(parent,mat,r,R,h,x,y,z,n=16){
  const m=new Moon.Mesh(new Moon.CylinderGeometry(r,R,h,n),mat);
  m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);
  return scaleSurface(m);
}
function texturedMesh(group,mat,p,uv,ix){
  const mesh=new Moon.Mesh(geometry(p,uv,ix),mat);
  mesh.castShadow=mesh.receiveShadow=true;mesh.userData.architectureUV=true;group.add(mesh);
  return mesh;
}
function quad(group,mat,a,b,c,d,coords){
  const [rx,ry]=repeat(mat),[w,h]=mat.userData.architectureTile??[1,1];
  const u=lengths(a,b)/(w*rx),v=lengths(a,d)/(h*ry);
  return texturedMesh(group,mat,[a,b,c,d],coords??[[0,0],[u,0],[u,v],[0,v]],[0,1,2,0,2,3]);
}
// Real boxy foundations remain solid. The actual roof is two sloping sheets
// with a stone or timber gable end, rounded ridge and independent eave edges.
export function gableRoof(w,h,d,roof,wall,wood){
  const group=new Moon.Group(),a=w/2,b=d/2;
  // Order edges for outward faces, with u along the ridge and v up the slope.
  quad(group,roof,[-a,0,-b],[-a,0,b],[0,h,b],[0,h,-b]);
  quad(group,roof,[a,0,b],[a,0,-b],[0,h,-b],[0,h,b]);
  const [rx,ry]=repeat(wall),[tw,th]=wall.userData.architectureTile??[4,4];
  for(const s of [-1,1]){
    const z=s*b,points=[[-a,0,z],[a,0,z],[0,h,z]];
    texturedMesh(group,wall,points,[[0,0],[w/(tw*rx),0],[w/(2*tw*rx),h/(th*ry)]],s>0?[0,1,2]:[2,1,0]);
  }
  for(const s of [-1,1])solid(group,wood,.23,.25,d+.16,s*a,.02,0);
  const ridge=column(group,roof,.18,.18,d+.25,0,h,0,12);
  ridge.rotation.x=Math.PI/2;
  return group;
}
// Curved hipped tile eaves. The cross section follows an eased slope while
// corner lift is concentrated toward the last quarter of each edge.
export function sweepingRoof(halfX,halfZ,height,topFraction,mat,trim){
  const g=new Moon.Group(),p=[],uv=[],ix=[];
  const [rx,ry]=repeat(mat),[tw,th]=mat.userData.architectureTile??[2.5,2.5];
  const rings=8,cols=20;
  for(let side=0;side<4;side++){
    const k=p.length,angle=side*Math.PI/2,co=Math.cos(angle),si=Math.sin(angle);
    const xlen=side%2?halfZ:halfX,zlen=side%2?halfX:halfZ;
    for(let r=0;r<=rings;r++){
      const t=r/rings,f=1-(1-topFraction)*t;
      for(let j=0;j<=cols;j++){
        const u=j/cols*2-1,x=u*xlen*f,z=zlen*f;
        const lift=.11*height*Math.pow(Math.abs(u),5)*Math.pow(1-t,2);
        p.push([x*co+z*si,height*Math.pow(t,1.62)+lift,z*co-x*si]);
        uv.push([xlen*(u+1)/(tw*rx),Math.hypot(zlen*(1-topFraction),height)*t/(th*ry)]);
        if(j&&r){const n=p.length-1;ix.push(n-cols-2,n-cols-1,n,n-cols-2,n,n-1)}
      }
    }
    // Eave fascia follows the actual edge instead of putting a box over it.
    const start=p[k],end=p[k+cols],middle=p[k+Math.floor(cols/2)];
    for(const [a,b] of [[start,middle],[middle,end]]){
      const rail=solid(g,trim,lengths(a,b),.17,.22,(a[0]+b[0])/2,(a[1]+b[1])/2-.04,(a[2]+b[2])/2);
      rail.rotation.y=Math.atan2(-(b[2]-a[2]),b[0]-a[0]);
    }
  }
  texturedMesh(g,mat,p,uv,ix);
  // Seal the ridge (the inner roof overlaps the next storey where applicable).
  solid(g,mat,2*halfX*topFraction,height*.08,2*halfZ*topFraction,0,height-.035,0);
  return g;
}
export function photoOpening(group,mat,frame,x,y,z,ry,w,h,door=false){
  const facing=new Moon.Group();facing.position.set(x,y,z);facing.rotation.y=ry;
  // Trim the original photograph to the actual arched silhouette. The
  // photographic frame retains its source pixels and no rectangular plate
  // survives at glancing camera angles.
  const xHalf=w*.435,bottom=-h*.46,spring=h*.095,cap=h*.342;
  const outline=[[-xHalf,bottom,0],[xHalf,bottom,0]];
  for(let i=0;i<=18;i++){
    const a=i/18*Math.PI;
    outline.push([xHalf*Math.cos(a),spring+cap*Math.sin(a),0]);
  }
  const points=[[0,(bottom+spring)/2,.10],...outline.map(([x,y])=>[x,y,.10])];
  const coords=points.map(([x,y])=>[x/w+.5,y/h+.5]);
  const ix=[];
  for(let i=1;i<points.length;i++)ix.push(0,i,i===points.length-1?1:i+1);
  texturedMesh(facing,mat,points,coords,ix);
  // Shallow real reveal: visible from the side, aligned with the photo edge.
  for(let i=0;i<outline.length;i++){
    const a=outline[i],b=outline[(i+1)%outline.length];
    quad(facing,frame,[a[0],a[1],-.035],[b[0],b[1],-.035],[b[0],b[1],.102],[a[0],a[1],.102]);
  }
  const border=Math.min(.14,w*.06);
  solid(facing,frame,w*.94,border*1.25,.31,0,bottom-.08,.04);
  if(door)solid(facing,frame,w*.98,.16,.49,0,bottom-.21,.15);
  group.add(facing);return facing;
}
export function archMasonry(group,mat,trim,halfWidth,spring,depth){
  // The blocks curve above the clear rectangular passage, never across it.
  for(const side of [-1,1]){
    const z=side*(depth/2+.13);
    for(let k=0;k<12;k++){
      const a=k*Math.PI/12,b=(k+1)*Math.PI/12,r=halfWidth,outer=r+.48;
      const point=(t,d)=>[Math.cos(t)*d,spring+Math.sin(t)*d,z];
      const coords=[point(a,r),point(a,outer),point(b,outer),point(b,r)];
      if(side<0)coords.reverse();
      quad(group,mat,...coords);
    }
    for(const s of [-1,1])solid(group,trim,.32,spring,.28,s*(halfWidth+.22),spring/2,z);
  }
}
export function courseBand(g,mat,w,d,y,h=.25){
  return solid(g,mat,w,h,d,0,y,0);
}
// Merge static details by their shared material, leaving original structural
// colliders, animated meshes and photograph planes untouched.
export function batchDetails(group){
  group.updateWorldMatrix(false,true);
  const buckets=new Map(),inv=group.matrixWorld.clone().invert();
  const visit=o=>{
    if(!o.isMesh||o.material.transparent||o.skin||!o.geometry.attributes.uv)return;
    const p=o.geometry.attributes.position,uv=o.geometry.attributes.uv;
    const tr=new Moon.Matrix4().multiplyMatrices(inv,o.matrixWorld);
    const b=buckets.get(o.material)??{v:[],uv:[],ix:[]};
    const base=b.v.length;
    for(let i=0;i<p.count;i++){
      b.v.push(new V().fromBufferAttribute(p,i).applyMatrix4(tr).toArray());
      b.uv.push([uv.getX(i),uv.getY(i)]);
    }
    for(const i of o.geometry.index?.array??Array.from({length:p.count},(_,i)=>i))b.ix.push(base+i);
    buckets.set(o.material,b);
  };
  group.traverse(visit);
  if(!buckets.size)return group;
  const keep=group.children.filter(o=>o.material?.transparent);
  for(const child of [...group.children])group.remove(child);
  for(const [mat,b] of buckets)texturedMesh(group,mat,b.v,b.uv,b.ix);
  group.add(...keep);return group;
}

export function fabricAwning(group,mat,w,d){
 const p=[],uv=[],ix=[],nx=28,nz=18;
 for(let z=0;z<=nz;z++)for(let x=0;x<=nx;x++){
  const u=x/nx,v=z/nz;
  const fold=.075*Math.sin(u*14*Math.PI)*Math.pow(Math.sin(v*Math.PI),.6);
  p.push([(u-.5)*w,-.22*v-.24*Math.sin(v*Math.PI)+fold,(v-.5)*d]);
  uv.push([u,v]);
  if(x&&z){const i=p.length-1;ix.push(i-nx-2,i,i-nx-1,i-nx-2,i-1,i)}
 }
 const mesh=texturedMesh(group,mat,p,uv,ix);
 for(const z of [-d/2,d/2]){
  const rail=column(group,mat,.045,.045,w,0,z>0?-.22:0,z,10);
  rail.rotation.z=Math.PI/2;
 }
 return mesh;
}

// Separate the authored rectangular light panels from the sculpted finials,
// lantern bodies and ornaments that share their GLB material. Keep every
// other source triangle; replace only the thin panel components.
export function landmarkPanels(mesh,kind,mats){
  const geo=mesh.geometry,p=geo.attributes.position,indices=geo.index?.array;
  if(!indices||!p)return;
  const parents=Array.from({length:p.count},(_,i)=>i),positions=new Map();
  const root=i=>{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i]}return i};
  const join=(a,b)=>{parents[root(a)]=root(b)};
  for(let i=0;i<p.count;i++){
    const k=[p.getX(i),p.getY(i),p.getZ(i)].map(n=>Math.round(n*1e5)).join(':');
    if(positions.has(k))join(i,positions.get(k));else positions.set(k,i);
  }
  for(let i=0;i<indices.length;i+=3){join(indices[i],indices[i+1]);join(indices[i],indices[i+2]);}
  const components=new Map();
  for(let i=0;i<p.count;i++){const k=root(i),v=components.get(k)??[];v.push(i);components.set(k,v);}
  const replaced=new Set(),detail=new Moon.Group();
  detail.name='Photographic landmark window relief';
  for(const [id,verts] of components){
    // Source thin cuboid panels are 24 duplicated hard-face vertices.
    if(verts.length!==24)continue;
    const box=new Moon.Box3();
    for(const i of verts)box.expandByPoint(new V().fromBufferAttribute(p,i));
    const v=box.getSize(new V()),c=box.getCenter(new V());
    if(v.y<1||Math.min(v.x,v.z)>.35||Math.max(v.x,v.z)<.7)continue;
    const front=v.z<v.x,ry=front?(c.z>0?0:Math.PI):(c.x>0?Math.PI/2:-Math.PI/2);
    const sign=front?Math.sign(c.z):Math.sign(c.x),w=front?v.x:v.z;
    const x=c.x+(front?0:sign*(v.x/2+.025)),z=c.z+(front?sign*(v.z/2+.025):0);
    if(kind==='WarmHearthWindow'){
      photoOpening(detail,mats.win,mats.stone,x,c.y,z,ry,w*1.28,v.y*1.14);
    }else{
      const frame=new Moon.Group();frame.position.set(x,c.y,z);frame.rotation.y=ry;
      if(kind==='LanternGoldGlow'){
        const mat=mats.pagoda;
        const [rx,ry0]=repeat(mat);
        const uv=[[.025/rx,.55/ry0],[.975/rx,.55/ry0],[.975/rx,.88/ry0],[.025/rx,.88/ry0]];
        quad(frame,mat,[-w/2,-v.y/2,0],[w/2,-v.y/2,0],[w/2,v.y/2,0],[-w/2,v.y/2,0],uv);
      }else{
        // A rectangular leaded pane, harvested from the center of the source
        // window photograph without its Gothic arch.
        quad(frame,mats.win,[-w/2,-v.y/2,0],[w/2,-v.y/2,0],[w/2,v.y/2,0],[-w/2,v.y/2,0],
            [[.31,.15],[.69,.15],[.69,.66],[.31,.66]]);
      }
      for(const s of [-1,1]){
        solid(frame,mats.darkWood,.11,v.y+.15,.14,s*w/2,0,.04);
        solid(frame,mats.darkWood,w+.16,.12,.14,0,s*v.y/2,.04);
      }
      const lattice=kind==='LanternGoldGlow'?Math.ceil(w/.7):2;
      for(let i=1;i<lattice;i++)solid(frame,mats.darkWood,.07,v.y,.09,w*(i/lattice-.5),0,.08);
      solid(frame,mats.darkWood,w,.07,.09,0,0,.08);
      detail.add(frame);
    }
    replaced.add(id);
  }
  if(!replaced.size)return;
  const keep=[];
  for(let i=0;i<indices.length;i+=3)if(!replaced.has(root(indices[i])))keep.push(indices[i],indices[i+1],indices[i+2]);
  // Only the unused source primitives are removed from the draw index.
  // Original vertices stay available as provenance; no search or substitution
  // of the source model is needed.
  geo.setIndex(keep);
  batchDetails(detail);
  mesh.parent.add(detail);
}
