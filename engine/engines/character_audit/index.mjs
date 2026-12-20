/** Moonskai GLB character qualification, no Blender/Three dependency.
 * Scope: glTF 2.0 binary, plain triangle primitives, nonsparse embedded accessors.
 * Reports defects; does not silently rewrite source assets.
 */
const COMPONENTS={5120:[1,'getInt8'],5121:[1,'getUint8'],5122:[2,'getInt16'],5123:[2,'getUint16'],5125:[4,'getUint32'],5126:[4,'getFloat32']};
const WIDTH={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
function unpack(input){
  const data=input instanceof Uint8Array?input:new Uint8Array(input);
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  if(data.length<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==data.length)throw new Error('Invalid GLB 2.0');
  let json=null,bin=null,offset=12;
  while(offset+8<=data.length){
    const len=view.getUint32(offset,true),type=view.getUint32(offset+4,true);offset+=8;
    if(offset+len>data.length)throw new Error('Invalid chunk bounds');
    if(type===0x4e4f534a)json=JSON.parse(new TextDecoder().decode(data.subarray(offset,offset+len)).trim());
    if(type===0x004e4942)bin=new DataView(data.buffer,data.byteOffset+offset,len);
    offset+=len;
  }
  if(offset!==data.length||!json||!bin)throw new Error('Missing GLB JSON/BIN');
  return {json,bin};
}
function accessor(g,bin,id){
  const a=g.accessors?.[id],v=g.bufferViews?.[a?.bufferView];
  if(!a||!v||a.sparse||v.buffer!==0||!COMPONENTS[a.componentType]||!WIDTH[a.type])throw new Error('Unsupported accessor '+id);
  const [size,method]=COMPONENTS[a.componentType],w=WIDTH[a.type],stride=v.byteStride??size*w;
  const offset=(v.byteOffset??0)+(a.byteOffset??0),limit=(v.byteOffset??0)+v.byteLength;
  if(!Number.isInteger(a.count)||a.count<0||a.count>5e6||stride<size*w||offset<0||
    (a.count&&offset+(a.count-1)*stride+size*w>Math.min(limit,bin.byteLength)))throw new Error('Accessor out of bounds '+id);
  function get(i,k=0){
    if(i<0||i>=a.count||k<0||k>=w)throw new Error('Invalid accessor index');
    let val=bin[method](offset+i*stride+k*size,true);
    if(a.normalized&&a.componentType!==5126){
      const signed=a.componentType===5120||a.componentType===5122;
      const max=2**(size*8-(signed?1:0))-1;
      val=Math.max(signed?-1:0,val/max);
    }
    return val;
  }
  return {count:a.count,width:w,get};
}
function crossArea(p,a,b,c) {
  const x=[0,1,2].map(i=>p.get(b,i)-p.get(a,i)),y=[0,1,2].map(i=>p.get(c,i)-p.get(a,i));
  return .5*Math.hypot(x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]);
}
export function auditCharacterGlb(input,{uvEpsilon=1e-9,geometryEpsilon=1e-9}={}) {
  const {json:g,bin}=unpack(input),primitives=[];
  let signature=2166136261>>>0;
  const hash=x=>{signature=Math.imul(signature^(x>>>0),16777619)>>>0;};
  for(const mesh of g.meshes??[])for(const p of mesh.primitives??[]){
    if((p.mode??4)!==4||p.attributes.POSITION===undefined)throw new Error('Only triangle primitives supported');
    const pos=accessor(g,bin,p.attributes.POSITION);
    if(pos.width!==3)throw new Error('Invalid POSITION');
    const uv=p.attributes.TEXCOORD_0===undefined?null:accessor(g,bin,p.attributes.TEXCOORD_0);
    if(uv&&(uv.width!==2||uv.count!==pos.count))throw new Error('UV count mismatch');
    const index=p.indices===undefined?null:accessor(g,bin,p.indices);
    if(index&&index.width!==1)throw new Error('Invalid indices');
    const count=index?.count??pos.count;
    if(count%3)throw new Error('Invalid triangle count');
    let collapsedUV=0,degenerateGeometry=0,outOfRangeUV=0,nonFinite=0,badWeightSum=0;
    const parent=new Int32Array(pos.count),used=new Uint8Array(pos.count);
    for(let i=0;i<parent.length;i++)parent[i]=i;
    const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
    const merge=(a,b)=>{const x=find(a),y=find(b);if(x!==y)parent[x]=y;};
    hash(pos.count);hash(count);
    for(let i=0;i<count;i+=3){
      const ids=[0,1,2].map(k=>index?index.get(i+k):i+k);
      for(const x of ids){if(!Number.isInteger(x)||x<0||x>=pos.count)throw new Error('Index out of bounds');hash(x);used[x]=1;}
      const [a,b,c]=ids;merge(a,b);merge(a,c);
      const area=crossArea(pos,a,b,c);
      if(area<=geometryEpsilon)degenerateGeometry++;
      else if(uv){
        const ux=uv.get(b,0)-uv.get(a,0),uy=uv.get(b,1)-uv.get(a,1),
          vx=uv.get(c,0)-uv.get(a,0),vy=uv.get(c,1)-uv.get(a,1);
        if(Math.abs(ux*vy-uy*vx)*.5<=uvEpsilon)collapsedUV++;
      }
    }
    const components=new Map();
    const w=p.attributes.WEIGHTS_0===undefined?null:accessor(g,bin,p.attributes.WEIGHTS_0);
    const j=p.attributes.JOINTS_0===undefined?null:accessor(g,bin,p.attributes.JOINTS_0);
    if(w&&(!j||w.count!==pos.count||j.count!==pos.count||w.width!==4||j.width!==4))throw new Error('Skin attribute mismatch');
    for(let i=0;i<pos.count;i++){
      if(used[i]){const k=find(i);components.set(k,(components.get(k)??0)+1);}
      for(let k=0;k<3;k++)if(!Number.isFinite(pos.get(i,k)))nonFinite++;
      if(uv)for(let k=0;k<2;k++){
        const x=uv.get(i,k);if(!Number.isFinite(x))nonFinite++;else if(x<0||x>1)outOfRangeUV++;
      }
      if(w){let sum=0;for(let k=0;k<4;k++){const x=w.get(i,k);sum+=x;if(!Number.isFinite(x)||x<0||x>1)nonFinite++;}
        if(!Number.isFinite(sum)||Math.abs(sum-1)>.002)badWeightSum++;}
    }
    primitives.push({name:mesh.name??'',vertices:pos.count,triangles:count/3,hasUV:Boolean(uv),collapsedUV,degenerateGeometry,
      indexComponents:components.size,componentVertices:[...components.values()].sort((a,b)=>b-a),outOfRangeUV,nonFinite,badWeightSum});
  }
  const total=key=>primitives.reduce((a,p)=>a+(p[key]||0),0);
  return {primitives,vertices:total('vertices'),triangles:total('triangles'),collapsedUV:total('collapsedUV'),
    degenerateGeometry:total('degenerateGeometry'),nonFinite:total('nonFinite'),badWeightSum:total('badWeightSum'),
    topologyFingerprint:signature.toString(16).padStart(8,'0'),skins:(g.skins??[]).map(s=>({name:s.name??'',joints:s.joints?.length??0})),
    clips:(g.animations??[]).map(a=>a.name??''),embeddedImages:g.images?.length??0,
    qualified:primitives.length>0&&primitives.every(p=>p.hasUV&&!p.collapsedUV&&!p.degenerateGeometry&&!p.nonFinite&&!p.badWeightSum)};
}
