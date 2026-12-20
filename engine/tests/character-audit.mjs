import assert from 'node:assert/strict';
import {auditCharacterGlb} from '../index.mjs';
function fixture(collapsed=false){
  const p=new Float32Array([0,0,0,1,0,0,0,1,0]);
  const uv=new Float32Array(collapsed?[0,0,.5,0,1,0]:[0,0,1,0,0,1]);
  const bytes=new Uint8Array(p.byteLength+uv.byteLength);
  bytes.set(new Uint8Array(p.buffer),0);bytes.set(new Uint8Array(uv.buffer),p.byteLength);
  const g={asset:{version:'2.0'},buffers:[{byteLength:bytes.length}],
    bufferViews:[{buffer:0,byteOffset:0,byteLength:p.byteLength},{buffer:0,byteOffset:p.byteLength,byteLength:uv.byteLength}],
    accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3'},{bufferView:1,componentType:5126,count:3,type:'VEC2'}],
    meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1}}]}]};
  const raw=new TextEncoder().encode(JSON.stringify(g)),jsonLength=Math.ceil(raw.length/4)*4;
  const result=new Uint8Array(12+8+jsonLength+8+bytes.length),v=new DataView(result.buffer);
  v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,result.length,true);
  v.setUint32(12,jsonLength,true);v.setUint32(16,0x4e4f534a,true);result.fill(32,20,20+jsonLength);result.set(raw,20);
  v.setUint32(20+jsonLength,bytes.length,true);v.setUint32(24+jsonLength,0x004e4942,true);result.set(bytes,28+jsonLength);
  return result;
}
const good=auditCharacterGlb(fixture());
assert.equal(good.qualified,true);assert.equal(good.vertices,3);assert.equal(good.triangles,1);
const bad=auditCharacterGlb(fixture(true));
assert.equal(bad.qualified,false);assert.equal(bad.collapsedUV,1);
assert.equal(bad.topologyFingerprint,good.topologyFingerprint);
assert.throws(()=>auditCharacterGlb(new Uint8Array(5)));
console.log('PASS valid and collapsed-UV GLB fixtures, topology identity and malformed rejection');
