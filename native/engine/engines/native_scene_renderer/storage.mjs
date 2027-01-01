// Vertex storage for WebGL2. Authoring arrays, physical positions and exported data stay unchanged.
export function packAttribute(channel,source){
 if(channel===0||!source.length)return source;
 if(channel===1){
  const values=new Int16Array(source.length);
  for(let j=0;j<source.length;j++){
   if(!Number.isFinite(source[j])||Math.abs(source[j])>1.00001)return source;
   values[j]=Math.round(Math.max(-1,Math.min(1,source[j]))*32767);
  }
  return values;
 }
 if(channel===2){
  const values=new Uint16Array(source.length);
  for(let j=0;j<source.length;j++){
   if(!(source[j]>=0&&source[j]<=1))return source;
   values[j]=Math.round(source[j]*65535);
  }
  return values;
 }
 return source;
}
// Keep the previous matrix block across passes. Only resize at power-of-two boundaries.
export function instanceBlock(p,items){
 const size=items.length*16;
 let changed=p.used!==size;
 if(!p.previous||size>p.previous.length){
  p.previous=new Float32Array(2**Math.ceil(Math.log2(size)));
  changed=true;
 }
 for(let i=0;i<items.length;i++){
  const m=items[i].matrix;
  for(let j=0;j<16;j++){
   const v=Math.fround(m[j]),at=i*16+j;
   if(p.previous[at]!==v){changed=true;p.previous[at]=v}
  }
 }
 p.used=size;
 return changed;
}
export function lampStorage(count,tier){
 if(!Number.isInteger(count)||count<0||count>6||![0,1,2].includes(tier))throw RangeError('Invalid lamp plan');
 const edge=count?(tier===0?256:512):1,layers=count||1;
 return {edge,layers,bytes:edge*edge*layers*4};
}
export function geometryReport(primitives){
 let source=0,packed=0,triangles=0;
 for(const p of primitives){
  source+=p.indices.byteLength;packed+=p.indices.byteLength;triangles+=p.indices.length/3;
  for(const [i,a] of [p.positions,p.normals,p.uv].entries()){
   source+=a.byteLength;packed+=packAttribute(i,a).byteLength;
  }
 }
 return {source,packed,saved:source-packed,triangles};
}
