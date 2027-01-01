// Error-driven edge subdivision. Each shared edge decides independently of either
// incident face. Matching tile boundary vertices therefore refine identically.
export function refineHeightfield(input,{heightAt,spacing=.85,error=.15,locked=0,normalRadius=0,passes=3}={}){
 if(typeof heightAt!=='function'||![spacing,error,locked,normalRadius].every(Number.isFinite)||spacing<=0||error<0||normalRadius<0||locked<0||!Number.isInteger(passes)||passes<0||passes>5)throw RangeError('Invalid tessellation');
 const xyz=[],uv=[],verts=new Map(),keys=[];
 function vertex(x,y,z,u,v){
  const k=Math.round(x*65536)+':'+Math.round(z*65536);
  if(verts.has(k))return verts.get(k);
  const i=xyz.length/3;xyz.push(x,y,z);uv.push(u,v);verts.set(k,i);return i;
 }
 for(let i=0;i<input.positions.length/3;i++)keys.push(vertex(input.positions[3*i],input.positions[3*i+1],input.positions[3*i+2],input.uv[i*2],input.uv[i*2+1]));
 let faces=Array.from(input.indices,i=>keys[i]);
 const edges=new Map();
 function mid(a,b){
  const key=Math.min(a,b)*16777216+Math.max(a,b);
  if(edges.has(key))return edges.get(key);
  const x=(xyz[a*3]+xyz[b*3])*.5,z=(xyz[a*3+2]+xyz[b*3+2])*.5;
  const width=Math.hypot(xyz[a*3]-xyz[b*3],xyz[a*3+2]-xyz[b*3+2]);
  let result=-1;
  if(width>spacing&&(!locked||Math.max(Math.abs(x),Math.abs(z))>locked+width)){
   const y=heightAt(x,z);
   if(!Number.isFinite(y))throw Error('Heightfield sample outside bounds');
   const residual=Math.abs(y-(xyz[a*3+1]+xyz[b*3+1])*.5);
   if(residual>error||width>spacing*4&&residual>error*.16)
    result=vertex(x,y,z,(uv[2*a]+uv[2*b])*.5,(uv[2*a+1]+uv[2*b+1])*.5);
  }
  edges.set(key,result);return result;
 }
 for(let level=0;level<passes;level++){
  const next=[];
  for(let j=0;j<faces.length;j+=3){
   const a=faces[j],b=faces[j+1],c=faces[j+2],ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);
   if(ab>=0&&bc>=0&&ca>=0)next.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
   else if(ab>=0&&bc>=0)next.push(a,ab,c,ab,b,bc,ab,bc,c);
   else if(bc>=0&&ca>=0)next.push(b,bc,a,bc,c,ca,bc,ca,a);
   else if(ca>=0&&ab>=0)next.push(c,ca,b,ca,a,ab,ca,ab,b);
   else if(ab>=0)next.push(a,ab,c,ab,b,c);
   else if(bc>=0)next.push(b,bc,a,bc,c,a);
   else if(ca>=0)next.push(c,ca,b,ca,a,b);
   else next.push(a,b,c);
  }
  if(next.length===faces.length)break;
  if(next.length>1500000)throw RangeError('Refined terrain over budget');
  faces=next;
 }
 const normals=new Float32Array(xyz.length);
 for(let j=0;j<faces.length;j+=3){
  const a=3*faces[j],b=3*faces[j+1],c=3*faces[j+2];
  const x=xyz[b]-xyz[a],y=xyz[b+1]-xyz[a+1],z=xyz[b+2]-xyz[a+2];
  const u=xyz[c]-xyz[a],v=xyz[c+1]-xyz[a+1],w=xyz[c+2]-xyz[a+2];
  for(const k of [a,b,c]){
   normals[k]+=y*w-z*v;normals[k+1]+=z*u-x*w;normals[k+2]+=x*v-y*u;
  }
 }
 for(let i=0;i<normals.length;i+=3){
  // Central differences sample across triangle and tile boundaries.
  if(normalRadius>0){
   const x=xyz[i],z=xyz[i+2],r=normalRadius;
   const dx=heightAt(x-r,z)-heightAt(x+r,z),dz=heightAt(x,z-r)-heightAt(x,z+r);
   if(!Number.isFinite(dx)||!Number.isFinite(dz))throw RangeError('Invalid terrain normal sample');
   const sign=normals[i+1]<0?-1:1;
   normals[i]=dx*sign;normals[i+1]=2*r*sign;normals[i+2]=dz*sign;
  }
  const len=Math.hypot(normals[i],normals[i+1],normals[i+2])||1;
  normals[i]/=len;normals[i+1]/=len;normals[i+2]/=len;
 }
 return {...input,positions:new Float32Array(xyz),uv:new Float32Array(uv),normals,indices:xyz.length/3>65535?new Uint32Array(faces):new Uint16Array(faces)};
}
