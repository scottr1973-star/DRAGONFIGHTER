
/*
 * Moonskai Native Geometry
 * Renderer-independent vertex storage optimization.
 * No third-party runtime dependencies.
 */

const MAX_VERTICES=4000000;
const MAX_INDICES=12000000;

const supported=[
  Float32Array,Float64Array,
  Uint8Array,Uint8ClampedArray,
  Uint16Array,Uint32Array,
  Int8Array,Int16Array,Int32Array
];

function checkAttribute(name,attribute,count){
  if(!attribute||
     !supported.some(T=>attribute.data instanceof T)||
     !Number.isInteger(attribute.size)||
     attribute.size<1||
     attribute.size>16||
     attribute.data.length!==count*attribute.size)
    throw new TypeError('Invalid attribute: '+name);

  for(const value of attribute.data)
    if(!Number.isFinite(value))
      throw new RangeError('Nonfinite attribute: '+name);
}

export function optimizeNativeGeometry({
  positions,
  indices,
  attributes={}
}={}){
  if(!(positions instanceof Float32Array)||
     positions.length%3!==0)
    throw new TypeError('Expected Float32 XYZ positions');

  const count=positions.length/3;

  if(count>MAX_VERTICES)
    throw new RangeError('Vertex budget exceeded');

  if(!(indices instanceof Uint16Array||
       indices instanceof Uint32Array)||
     indices.length%3!==0||
     indices.length>MAX_INDICES)
    throw new TypeError('Invalid triangle indices');

  if(!attributes||
     typeof attributes!=='object'||
     Array.isArray(attributes))
    throw new TypeError('Invalid attributes');

  const entries=Object.entries(attributes);

  if(entries.length>32)
    throw new RangeError('Attribute budget exceeded');

  for(const n of positions)
    if(!Number.isFinite(n))
      throw new RangeError('Nonfinite position');

  for(const [name,attribute] of entries)
    checkAttribute(name,attribute,count);

  for(const i of indices)
    if(i>=count)
      throw new RangeError('Index outside geometry');

  const remap=new Int32Array(count);
  remap.fill(-1);

  const order=new Uint32Array(count);
  let used=0;

  for(const i of indices){
    if(remap[i]===-1){
      remap[i]=used;
      order[used++]=i;
    }
  }

  const IndexType=used<=65535
    ? Uint16Array
    : Uint32Array;

  const nextIndices=new IndexType(indices.length);

  for(let i=0;i<indices.length;i++)
    nextIndices[i]=remap[indices[i]];

  function reorder(data,size){
    const result=new data.constructor(used*size);

    for(let i=0;i<used;i++){
      const from=order[i]*size;
      const to=i*size;

      for(let j=0;j<size;j++)
        result[to+j]=data[from+j];
    }

    return result;
  }

  const nextPositions=reorder(positions,3);
  const nextAttributes=Object.create(null);

  let before=positions.byteLength+indices.byteLength;
  let after=nextPositions.byteLength+
            nextIndices.byteLength;

  for(const [name,attribute] of entries){
    const data=reorder(attribute.data,attribute.size);

    nextAttributes[name]={
      ...attribute,
      data
    };

    before+=attribute.data.byteLength;
    after+=data.byteLength;
  }

  return {
    positions:nextPositions,
    indices:nextIndices,
    attributes:nextAttributes,
    statistics:{
      originalVertices:count,
      retainedVertices:used,
      removedVertices:count-used,
      triangles:indices.length/3,
      indexBits:IndexType.BYTES_PER_ELEMENT*8,
      originalBytes:before,
      optimizedBytes:after,
      savedBytes:before-after,
      reduction:before?(before-after)/before:0
    }
  };
}


/*
 * Exact attribute-aware vertex deduplication.
 * Preserves texture seams and normal discontinuities.
 */

export function deduplicateNativeGeometry(input){
  const compact=optimizeNativeGeometry(input);

  const {
    positions,
    indices,
    attributes
  }=compact;

  const count=positions.length/3;
  const entries=Object.entries(attributes);

  const lookup=new Map();
  const remap=new Uint32Array(count);
  const representatives=new Uint32Array(count);

  let unique=0;

  for(let i=0;i<count;i++){
    const values=[
      positions[i*3],
      positions[i*3+1],
      positions[i*3+2]
    ];

    for(const [,attribute] of entries){
      const {data,size}=attribute;
      const offset=i*size;

      for(let j=0;j<size;j++)
        values.push(data[offset+j]);
    }

    const key=values.map(value=>
      Object.is(value,-0)?'-0':String(value)
    ).join('|');

    let destination=lookup.get(key);

    if(destination===undefined){
      destination=unique++;
      lookup.set(key,destination);
      representatives[destination]=i;
    }

    remap[i]=destination;
  }

  function compactAttribute(data,size){
    const output=new data.constructor(unique*size);

    for(let i=0;i<unique;i++){
      const from=representatives[i]*size;
      const to=i*size;

      for(let j=0;j<size;j++)
        output[to+j]=data[from+j];
    }

    return output;
  }

  const IndexType=unique<=65535
    ? Uint16Array
    : Uint32Array;

  const nextIndices=new IndexType(indices.length);

  for(let i=0;i<indices.length;i++)
    nextIndices[i]=remap[indices[i]];

  const nextAttributes=Object.create(null);

  for(const [name,attribute] of entries){
    nextAttributes[name]={
      ...attribute,
      data:compactAttribute(
        attribute.data,
        attribute.size
      )
    };
  }

  const nextPositions=compactAttribute(positions,3);

  let bytes=nextPositions.byteLength+
            nextIndices.byteLength;

  for(const attribute of Object.values(nextAttributes))
    bytes+=attribute.data.byteLength;

  const originalBytes=compact.statistics.originalBytes;

  return {
    positions:nextPositions,
    indices:nextIndices,
    attributes:nextAttributes,
    statistics:{
      ...compact.statistics,
      retainedVertices:unique,
      removedVertices:
        compact.statistics.originalVertices-unique,
      mergedVertices:count-unique,
      indexBits:IndexType.BYTES_PER_ELEMENT*8,
      optimizedBytes:bytes,
      savedBytes:originalBytes-bytes,
      reduction:originalBytes
        ? (originalBytes-bytes)/originalBytes
        : 0
    }
  };
}
