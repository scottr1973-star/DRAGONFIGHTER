
/*
 * Moonskai Native Spatial Acceleration.
 * Static triangle bounding volume hierarchy.
 * No third-party runtime dependencies.
 */

const MAX_TRIANGLES=1000000;

function vector(value){
  return Array.isArray(value)&&
    value.length===3&&
    value.every(Number.isFinite);
}

export function createNativeTriangleBVH({
  positions,
  indices,
  leafSize=8
}={}){
  if(!(positions instanceof Float32Array)||
     positions.length%3!==0)
    throw new TypeError('Invalid spatial positions');

  if(!(indices instanceof Uint16Array||
       indices instanceof Uint32Array)||
     indices.length%3!==0)
    throw new TypeError('Invalid spatial indices');

  if(!Number.isInteger(leafSize)||
     leafSize<1||leafSize>64)
    throw new RangeError('Invalid spatial leaf size');

  const count=indices.length/3;

  if(count>MAX_TRIANGLES)
    throw new RangeError('Spatial triangle budget exceeded');

  for(const value of positions)
    if(!Number.isFinite(value))
      throw new RangeError('Nonfinite spatial position');

  for(const index of indices)
    if(index>=positions.length/3)
      throw new RangeError('Spatial index out of bounds');

  const bounds=new Float64Array(count*6);
  const centers=new Float64Array(count*3);
  const order=new Uint32Array(count);

  for(let t=0;t<count;t++){
    order[t]=t;

    for(let axis=0;axis<3;axis++){
      const a=positions[indices[t*3]*3+axis];
      const b=positions[indices[t*3+1]*3+axis];
      const c=positions[indices[t*3+2]*3+axis];

      bounds[t*6+axis]=Math.min(a,b,c);
      bounds[t*6+3+axis]=Math.max(a,b,c);
      centers[t*3+axis]=(a+b+c)/3;
    }
  }

  const nodes=[];
  let leaves=0;
  let maximumDepth=0;

  function build(start,end,depth){
    const min=[Infinity,Infinity,Infinity];
    const max=[-Infinity,-Infinity,-Infinity];

    const cmin=[Infinity,Infinity,Infinity];
    const cmax=[-Infinity,-Infinity,-Infinity];

    for(let i=start;i<end;i++){
      const t=order[i];

      for(let k=0;k<3;k++){
        min[k]=Math.min(min[k],bounds[t*6+k]);
        max[k]=Math.max(max[k],bounds[t*6+3+k]);

        const center=centers[t*3+k];

        cmin[k]=Math.min(cmin[k],center);
        cmax[k]=Math.max(cmax[k],center);
      }
    }

    const id=nodes.length;

    const node={
      min,max,start,
      count:end-start,
      left:-1,right:-1
    };

    nodes.push(node);
    maximumDepth=Math.max(maximumDepth,depth);

    if(end-start<=leafSize){
      leaves++;
      return id;
    }

    let axis=0;

    for(let k=1;k<3;k++)
      if(cmax[k]-cmin[k]>cmax[axis]-cmin[axis])
        axis=k;

    order.subarray(start,end).sort(
      (a,b)=>centers[a*3+axis]-
             centers[b*3+axis]||a-b
    );

    const middle=start+Math.floor((end-start)/2);

    node.left=build(start,middle,depth+1);
    node.right=build(middle,end,depth+1);
    node.count=0;

    return id;
  }

  const root=count?build(0,count,0):-1;

  function rayBox(origin,direction,min,max,limit){
    let near=0;
    let far=limit;

    for(let k=0;k<3;k++){
      if(direction[k]===0){
        if(origin[k]<min[k]||origin[k]>max[k])
          return false;

        continue;
      }

      const a=(min[k]-origin[k])/direction[k];
      const b=(max[k]-origin[k])/direction[k];

      near=Math.max(near,Math.min(a,b));
      far=Math.min(far,Math.max(a,b));

      if(near>far)return false;
    }

    return true;
  }

  function queryRay(origin,direction,{
    maxDistance=Infinity
  }={}){
    if(!vector(origin)||!vector(direction))
      throw new TypeError('Invalid spatial ray');

    const length=Math.hypot(...direction);

    if(!Number.isFinite(length)||length===0)
      throw new RangeError('Invalid ray direction');

    if(!(maxDistance>=0))
      throw new RangeError('Invalid ray distance');

    const d=direction.map(v=>v/length);

    const candidates=[];
    const stack=root<0?[]:[root];

    let visitedNodes=0;
    let visitedLeaves=0;
    let testedTriangleBounds=0;

    while(stack.length){
      const node=nodes[stack.pop()];
      visitedNodes++;

      if(!rayBox(origin,d,node.min,node.max,maxDistance))
        continue;

      if(node.left!==-1){
        stack.push(node.right,node.left);
        continue;
      }

      visitedLeaves++;

      for(let i=node.start;i<node.start+node.count;i++){
        const t=order[i];
        const offset=t*6;

        testedTriangleBounds++;

        if(rayBox(
          origin,d,
          bounds.subarray(offset,offset+3),
          bounds.subarray(offset+3,offset+6),
          maxDistance
        )){
          candidates.push(t);
        }
      }
    }

    return {
      triangles:Uint32Array.from(candidates),
      visitedNodes,
      visitedLeaves,
      testedTriangleBounds,
      totalTriangles:count
    };
  }

  function queryBox(minimum,maximum){
    if(!vector(minimum)||!vector(maximum)||
       minimum.some((v,k)=>v>maximum[k]))
      throw new TypeError('Invalid spatial query box');

    const overlaps=(min,max)=>minimum.every(
      (v,k)=>v<=max[k]&&maximum[k]>=min[k]
    );

    const candidates=[];
    const stack=root<0?[]:[root];

    let visitedNodes=0;

    while(stack.length){
      const node=nodes[stack.pop()];
      visitedNodes++;

      if(!overlaps(node.min,node.max))
        continue;

      if(node.left!==-1){
        stack.push(node.right,node.left);
        continue;
      }

      for(let i=node.start;i<node.start+node.count;i++){
        const t=order[i];
        const offset=t*6;

        if(overlaps(
          bounds.subarray(offset,offset+3),
          bounds.subarray(offset+3,offset+6)
        )){
          candidates.push(t);
        }
      }
    }

    return {
      triangles:Uint32Array.from(candidates),
      visitedNodes,
      totalTriangles:count
    };
  }

  return Object.freeze({
    queryRay,
    queryBox,
    statistics:()=>({
      triangles:count,
      nodes:nodes.length,
      leaves,
      maximumDepth,
      leafSize,
      typedArrayBytes:
        bounds.byteLength+order.byteLength
    })
  });
}


/*
 * Exact two-sided triangle intersection.
 * Distance is expressed in world units.
 */

const spatialSubtract=(a,b)=>[
  a[0]-b[0],
  a[1]-b[1],
  a[2]-b[2]
];

const spatialDot=(a,b)=>
  a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

const spatialCross=(a,b)=>[
  a[1]*b[2]-a[2]*b[1],
  a[2]*b[0]-a[0]*b[2],
  a[0]*b[1]-a[1]*b[0]
];

function spatialUnit(v){
  const length=Math.hypot(...v);

  if(!Number.isFinite(length)||length===0)
    throw new RangeError('Invalid spatial direction');

  return v.map(x=>x/length);
}

export function intersectNativeTriangle(
  origin,direction,a,b,c,{
    minDistance=0,
    maxDistance=Infinity,
    cullBackface=false
  }={}
){
  if(![origin,direction,a,b,c].every(vector))
    throw new TypeError('Invalid triangle intersection input');

  if(!Number.isFinite(minDistance)||
     minDistance<0||
     !(maxDistance>=minDistance))
    throw new RangeError('Invalid intersection range');

  const d=spatialUnit(direction);

  const e1=spatialSubtract(b,a);
  const e2=spatialSubtract(c,a);

  const geometricNormal=spatialCross(e1,e2);
  const area=Math.hypot(...geometricNormal);

  if(!Number.isFinite(area)||area===0)
    return null;

  const p=spatialCross(d,e2);
  const determinant=spatialDot(e1,p);

  const tolerance=area*1e-12;

  if(cullBackface){
    if(determinant<=tolerance)return null;
  }else{
    if(Math.abs(determinant)<=tolerance)return null;
  }

  const inverse=1/determinant;
  const s=spatialSubtract(origin,a);
  const u=spatialDot(s,p)*inverse;

  if(!Number.isFinite(u)||u<0||u>1)
    return null;

  const q=spatialCross(s,e1);
  const v=spatialDot(d,q)*inverse;

  if(!Number.isFinite(v)||v<0||u+v>1)
    return null;

  const distance=spatialDot(e2,q)*inverse;

  if(!Number.isFinite(distance)||
     distance<minDistance||
     distance>maxDistance)
    return null;

  return {
    distance,
    point:origin.map((x,k)=>x+d[k]*distance),
    normal:geometricNormal.map(x=>x/area),
    barycentric:[1-u-v,u,v],
    frontFacing:determinant>0
  };
}

/*
 * Interpolate a vertex attribute at a surface hit.
 * Supports UVs, colors, normals and scalar fields.
 */

export function interpolateNativeTriangleAttribute(
  a,b,c,barycentric
){
  if(!Array.isArray(a)||
     !Array.isArray(b)||
     !Array.isArray(c)||
     a.length<1||a.length>16||
     b.length!==a.length||
     c.length!==a.length||
     ![...a,...b,...c].every(Number.isFinite)||
     !vector(barycentric))
    throw new TypeError('Invalid interpolation input');

  if(barycentric.some(v=>v<0||v>1)||
     Math.abs(
       barycentric.reduce((sum,v)=>sum+v,0)-1
     )>1e-9)
    throw new RangeError('Invalid barycentric coordinates');

  return a.map((v,k)=>
    v*barycentric[0]+
    b[k]*barycentric[1]+
    c[k]*barycentric[2]
  );
}

/*
 * Immutable mesh snapshot with accelerated raycasting.
 * Geometry is copied to prevent stale spatial bounds.
 */

export function createNativeMeshRaycaster({
  positions,
  indices,
  leafSize=8
}={}){
  if(!(positions instanceof Float32Array)||
     !(indices instanceof Uint16Array||
       indices instanceof Uint32Array))
    throw new TypeError('Invalid raycaster geometry');

  const p=positions.slice();
  const ix=indices.slice();

  const hierarchy=createNativeTriangleBVH({
    positions:p,
    indices:ix,
    leafSize
  });

  function vertex(i){
    const offset=i*3;

    return [
      p[offset],
      p[offset+1],
      p[offset+2]
    ];
  }

  function raycast(origin,direction,{
    minDistance=0,
    maxDistance=Infinity,
    cullBackface=false
  }={}){
    if(!Number.isFinite(minDistance)||
       minDistance<0||
       !(maxDistance>=minDistance))
      throw new RangeError('Invalid raycast range');

    const query=hierarchy.queryRay(
      origin,direction,{maxDistance}
    );

    let nearest=null;
    let limit=maxDistance;
    let testedTriangles=0;

    for(const triangle of query.triangles){
      const offset=triangle*3;

      const ids=[
        ix[offset],
        ix[offset+1],
        ix[offset+2]
      ];

      testedTriangles++;

      const hit=intersectNativeTriangle(
        origin,direction,
        vertex(ids[0]),
        vertex(ids[1]),
        vertex(ids[2]),
        {
          minDistance,
          maxDistance:limit,
          cullBackface
        }
      );

      if(hit&&(
        !nearest||
        hit.distance<limit||
        (
          hit.distance===limit&&
          triangle<nearest.triangle
        )
      )){
        limit=hit.distance;

        nearest={
          ...hit,
          triangle,
          vertexIndices:ids
        };
      }
    }

    return {
      hit:nearest,
      statistics:{
        totalTriangles:query.totalTriangles,
        visitedNodes:query.visitedNodes,
        visitedLeaves:query.visitedLeaves,
        testedTriangleBounds:
          query.testedTriangleBounds,
        testedTriangles
      }
    };
  }

  return Object.freeze({
    raycast,
    queryBox:hierarchy.queryBox,
    statistics:()=>({
      ...hierarchy.statistics(),
      geometrySnapshotBytes:
        p.byteLength+ix.byteLength
    })
  });
}


/*
 * Native affine transformations.
 * Column-major matrices, compatible with WebGL.
 */

function spatialMatrix(m){
  if(!Array.isArray(m)||
     m.length!==16||
     !m.every(Number.isFinite))
    throw new TypeError('Invalid native matrix');

  if(m[3]!==0||m[7]!==0||
     m[11]!==0||m[15]!==1)
    throw new TypeError('Expected affine matrix');

  return m;
}

export function invertNativeAffine(matrix){
  const m=spatialMatrix(matrix);

  const a=m[0],b=m[4],c=m[8];
  const d=m[1],e=m[5],f=m[9];
  const g=m[2],h=m[6],i=m[10];

  const scale=Math.max(
    Math.abs(a),Math.abs(b),Math.abs(c),
    Math.abs(d),Math.abs(e),Math.abs(f),
    Math.abs(g),Math.abs(h),Math.abs(i)
  );

  if(scale===0)
    throw new RangeError('Singular affine matrix');

  const A=a/scale,B=b/scale,C=c/scale;
  const D=d/scale,E=e/scale,F=f/scale;
  const G=g/scale,H=h/scale,I=i/scale;

  const r00=E*I-F*H;
  const r01=C*H-B*I;
  const r02=B*F-C*E;

  const r10=F*G-D*I;
  const r11=A*I-C*G;
  const r12=C*D-A*F;

  const r20=D*H-E*G;
  const r21=B*G-A*H;
  const r22=A*E-B*D;

  const determinant=A*r00+B*r10+C*r20;

  if(!Number.isFinite(determinant)||
     determinant===0)
    throw new RangeError('Singular affine matrix');

  const k=(1/determinant)/scale;

  const out=[
    r00*k,r10*k,r20*k,0,
    r01*k,r11*k,r21*k,0,
    r02*k,r12*k,r22*k,0,
    0,0,0,1
  ];

  const x=m[12],y=m[13],z=m[14];

  out[12]=-(out[0]*x+out[4]*y+out[8]*z);
  out[13]=-(out[1]*x+out[5]*y+out[9]*z);
  out[14]=-(out[2]*x+out[6]*y+out[10]*z);

  if(!out.every(Number.isFinite))
    throw new RangeError('Affine inverse overflow');

  return out;
}

export function transformNativeSpatialPoint(matrix,point){
  const m=spatialMatrix(matrix);

  if(!vector(point))
    throw new TypeError('Invalid spatial point');

  const [x,y,z]=point;

  const result=[
    m[0]*x+m[4]*y+m[8]*z+m[12],
    m[1]*x+m[5]*y+m[9]*z+m[13],
    m[2]*x+m[6]*y+m[10]*z+m[14]
  ];

  if(!result.every(Number.isFinite))
    throw new RangeError('Point transformation overflow');

  return result;
}

export function transformNativeSpatialDirection(
  matrix,direction
){
  const m=spatialMatrix(matrix);

  if(!vector(direction))
    throw new TypeError('Invalid spatial direction');

  const [x,y,z]=direction;

  const result=[
    m[0]*x+m[4]*y+m[8]*z,
    m[1]*x+m[5]*y+m[9]*z,
    m[2]*x+m[6]*y+m[10]*z
  ];

  if(!result.every(Number.isFinite))
    throw new RangeError('Direction transformation overflow');

  return result;
}

export function transformNativeSpatialNormal(
  matrix,normal
){
  if(!vector(normal))
    throw new TypeError('Invalid spatial normal');

  const inverse=invertNativeAffine(matrix);
  const [x,y,z]=normal;

  return spatialUnit([
    inverse[0]*x+inverse[1]*y+inverse[2]*z,
    inverse[4]*x+inverse[5]*y+inverse[6]*z,
    inverse[8]*x+inverse[9]*y+inverse[10]*z
  ]);
}

/*
 * Transform a world ray into local mesh space.
 * Distance scaling preserves world-space clipping.
 */

export function nativeLocalRay(
  matrix,origin,direction
){
  const inverse=invertNativeAffine(matrix);
  const worldDirection=spatialUnit(direction);

  const localOrigin=transformNativeSpatialPoint(
    inverse,origin
  );

  const localVector=transformNativeSpatialDirection(
    inverse,worldDirection
  );

  const distanceScale=Math.hypot(...localVector);

  if(!Number.isFinite(distanceScale)||
     distanceScale===0)
    throw new RangeError('Invalid local ray scale');

  return {
    origin:localOrigin,
    direction:localVector.map(v=>v/distanceScale),
    distanceScale
  };
}
