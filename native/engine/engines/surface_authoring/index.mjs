// Native face-island texture authoring. Top-left UV/image origin follows glTF.
const clone=x=>JSON.parse(JSON.stringify(x)),finite=Number.isFinite,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const SIZE=[128,256,512],FORMAT='moonskai.surface.v1',PAD=3;
const hex=c=>{if(!/^#[0-9a-f]{6}$/i.test(c))throw Error('Expected #RRGGBB color');return [1,3,5].map(i=>parseInt(c.slice(i,i+2),16))};
const area=p=>p.reduce((s,a,i)=>s+a[0]*p[(i+1)%p.length][1]-a[1]*p[(i+1)%p.length][0],0)/2;
function dimensions(size,n){if(!SIZE.includes(size)||!Number.isInteger(n)||n<1||Math.floor(size/Math.ceil(Math.sqrt(n)))<12)throw Error('Atlas capacity exceeded: choose a larger texture or fewer faces');return Math.ceil(Math.sqrt(n))}
function cell(size,n,i){const k=dimensions(size,n),x=i%k,y=Math.floor(i/k);return [Math.floor(x*size/k),Math.floor(y*size/k),Math.floor((x+1)*size/k),Math.floor((y+1)*size/k)]}
function bytes64(bytes){let out='';for(let i=0;i<bytes.length;i+=16384)out+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(out)}
/** Decode only the bounded, opaque RGBA texture payload. */
export function decodeSurfacePixels(s){
 if(!s||s.format!==FORMAT||!SIZE.includes(s.size)||typeof s.pixels!=='string'||s.pixels.length!==4*Math.ceil(s.size*s.size*4/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(s.pixels))throw Error('Invalid surface texture payload');
 const raw=atob(s.pixels),n=s.size*s.size*4;if(raw.length!==n)throw Error('Invalid texture length');const out=new Uint8Array(n);for(let i=0;i<n;i++){out[i]=raw.charCodeAt(i);if(i%4===3&&out[i]!==255)throw Error('Surface texture must be opaque');}if(bytes64(out)!==s.pixels)throw Error('Noncanonical texture payload');return out;
}
export function validateMeshSurface(mesh){
 const s=mesh.surface;if(s===undefined)return mesh;
 if(s?.format!==FORMAT||!Array.isArray(s.faces)||!Array.isArray(s.uvs)||s.faces.length!==mesh.faces.length||s.uvs.length!==mesh.faces.length)throw Error('Surface topology mismatch');
 const continuous=s.uvMode==='continuous';
 if(!continuous){
  if(s.uvMode!==undefined&&s.uvMode!=='atlas')throw Error('Invalid surface uvMode');
  dimensions(s.size,mesh.faces.length);
 }
 for(let i=0;i<mesh.faces.length;i++){const f=mesh.faces[i].v,u=s.uvs[i],ids=s.faces[i],c=continuous?null:cell(s.size,mesh.faces.length,i);
  if(!Array.isArray(ids)||ids.length!==f.length||ids.some((v,j)=>v!==f[j])||!Array.isArray(u)||u.length!==f.length)throw Error('Surface face topology mismatch');
  if(!u.every(p=>Array.isArray(p)&&p.length===2&&p.every(finite)&&(continuous?p.every(x=>x>=0&&x<=1):p[0]*s.size>=c[0]+PAD-1e-5&&p[0]*s.size<=c[2]-PAD+1e-5&&p[1]*s.size>=c[1]+PAD-1e-5&&p[1]*s.size<=c[3]-PAD+1e-5))||Math.abs(area(u))<1e-12)throw Error('Invalid or collapsed UV island');
 }
 decodeSurfacePixels(s);return mesh;
}
const normal=ps=>{const n=[0,0,0];for(let i=0;i<ps.length;i++){const a=ps[i],b=ps[(i+1)%ps.length];n[0]+=a[1]*b[2]-a[2]*b[1];n[1]+=a[2]*b[0]-a[0]*b[2];n[2]+=a[0]*b[1]-a[1]*b[0];}return n};
function paintCell(pixels,size,c,color){for(let y=c[1];y<c[3];y++)for(let x=c[0];x<c[2];x++){const j=(y*size+x)*4;pixels[j]=color[0];pixels[j+1]=color[1];pixels[j+2]=color[2];pixels[j+3]=255}}
/** Generate independent, aspect-preserving planar face charts in fixed nonoverlapping cells.
 * Face colors are baked as actual sRGB pixels; baseColorFactor becomes white in export. */
export function createSurfaceAtlas(mesh,size=256){
 if(mesh.surface)throw Error('Mesh already has an atlas; discard explicitly before creating another');
 dimensions(size,mesh.faces.length);const out=clone(mesh),pixels=new Uint8Array(size*size*4);pixels.fill(255);
 const uvs=mesh.faces.map((f,i)=>{const ps=f.v.map(j=>mesh.vertices[j]),n=normal(ps),axis=n.reduce((k,a,j)=>Math.abs(a)>Math.abs(n[k])?j:k,0),p=ps.map(v=>{const a=v.filter((_,j)=>j!==axis);return [a[0]*(n[axis]>0?1:-1),-a[1]]});
 const mi=[Math.min(...p.map(a=>a[0])),Math.min(...p.map(a=>a[1]))],ma=[Math.max(...p.map(a=>a[0])),Math.max(...p.map(a=>a[1]))],c=cell(size,mesh.faces.length,i),w=ma[0]-mi[0],h=ma[1]-mi[1];if(w<=0||h<=0)throw Error('Collapsed projected face');const scale=Math.min((c[2]-c[0]-2*PAD)/w,(c[3]-c[1]-2*PAD)/h);
 paintCell(pixels,size,c,hex(mesh.materials[f.m].color));return p.map(v=>[( (c[0]+c[2])/2+(v[0]-(mi[0]+ma[0])/2)*scale)/size,((c[1]+c[3])/2+(v[1]-(mi[1]+ma[1])/2)*scale)/size]);});
 out.surface={format:FORMAT,size,faces:mesh.faces.map(f=>[...f.v]),uvs,pixels:bytes64(pixels)};return validateMeshSurface(out);
}
export function discardSurfaceAtlas(mesh){const out=clone(mesh);delete out.surface;return out}
export function surfaceWithPixels(mesh,pixels){
 const s=mesh.surface;if(!s||!(pixels instanceof Uint8Array)||pixels.length!==s.size*s.size*4)throw Error('Texture size mismatch');
 const out={...mesh,surface:{...s,pixels:bytes64(pixels)}};return validateMeshSurface(out);
}
export function surfaceFaceBounds(s,face){if(s.uvMode==='continuous')throw Error('Face painting requires atlas UVs');if(!Number.isInteger(face)||face<0||face>=s.uvs.length)throw Error('Unknown atlas face');return cell(s.size,s.uvs.length,face)}
/** Mutable raw pixel brush for live previews; the caller commits a new immutable mesh once per stroke.
 * x/y are in texels. Optional face bounds prevent strokes leaking into adjacent chart cells. */
export function strokeSurfacePixels(s,pixels,from,to,{color='#ffffff',radius=6,opacity=1,hardness=.75,face=null}={}){
 if(!(pixels instanceof Uint8Array)||pixels.length!==s.size*s.size*4||![...from,...to,radius,opacity,hardness].every(finite)||from.length!==2||to.length!==2||radius<.5||radius>128||opacity<0||opacity>1||hardness<0||hardness>1||[...from,...to].some(x=>x<0||x>s.size))throw Error('Invalid paint stroke');
 const c=face===null?[0,0,s.size,s.size]:surfaceFaceBounds(s,face),rgb=hex(color),n=Math.max(1,Math.ceil(Math.hypot(to[0]-from[0],to[1]-from[1])/Math.max(.5,radius*.35)));
 for(let k=1;k<=n;k++){const cx=from[0]+(to[0]-from[0])*k/n,cy=from[1]+(to[1]-from[1])*k/n;
 for(let y=Math.max(c[1],Math.floor(cy-radius));y<Math.min(c[3],Math.ceil(cy+radius));y++)for(let x=Math.max(c[0],Math.floor(cx-radius));x<Math.min(c[2],Math.ceil(cx+radius));x++){const dist=Math.hypot(x+.5-cx,y+.5-cy)/radius;if(dist>1)continue;const a=opacity*(hardness===1?1:clamp((1-dist)/(1-hardness),0,1)),i=(y*s.size+x)*4;for(let j=0;j<3;j++)pixels[i+j]=Math.round(pixels[i+j]+(rgb[j]-pixels[i+j])*a);pixels[i+3]=255;}}
 return pixels;
}
export function fillSurfaceFace(mesh,face,color){const s=mesh.surface;if(!s)throw Error('Create an atlas first');const pixels=decodeSurfacePixels(s);paintCell(pixels,s.size,surfaceFaceBounds(s,face),hex(color));return surfaceWithPixels(mesh,pixels)}
/** Project an opaque source image onto a selected UV chart rectangle, edge-clamping its gutter.
 * UV bounds maintain chart aspect; source is stretched to chart bounds. Input RGBA, alpha composited over current texture. */
export function projectSurfaceImage(mesh,face,{width,height,pixels:source}){
 const s=mesh.surface;if(!s)throw Error('Create an atlas first');if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>2048||height>2048||!(source instanceof Uint8Array)||source.length!==width*height*4)throw Error('Invalid source image');
 const u=s.uvs[face],c=surfaceFaceBounds(s,face),pixels=decodeSurfacePixels(s),lo=[Math.min(...u.map(p=>p[0]))*s.size,Math.min(...u.map(p=>p[1]))*s.size],hi=[Math.max(...u.map(p=>p[0]))*s.size,Math.max(...u.map(p=>p[1]))*s.size];
 for(let y=c[1];y<c[3];y++)for(let x=c[0];x<c[2];x++){const ix=clamp(Math.floor((x+.5-lo[0])/(hi[0]-lo[0])*width),0,width-1),iy=clamp(Math.floor((y+.5-lo[1])/(hi[1]-lo[1])*height),0,height-1),j=(iy*width+ix)*4,i=(y*s.size+x)*4,a=source[j+3]/255;for(let k=0;k<3;k++)pixels[i+k]=Math.round(pixels[i+k]*(1-a)+source[j+k]*a);}
 return surfaceWithPixels(mesh,pixels);
}
// Portable PNG encoding with uncompressed zlib blocks; no canvas or external dependency.
const u32=n=>new Uint8Array([n>>>24,(n>>>16)&255,(n>>>8)&255,n&255]);
const cat=arrays=>{const out=new Uint8Array(arrays.reduce((n,a)=>n+a.length,0));let i=0;for(const a of arrays){out.set(a,i);i+=a.length}return out};
const crcTable=new Uint32Array(256);for(let i=0;i<256;i++){let a=i;for(let k=0;k<8;k++)a=(a>>>1)^((a&1)?0xedb88320:0);crcTable[i]=a}
function chunk(type,data){const part=cat([new TextEncoder().encode(type),data]);let crc=0xffffffff;for(const b of part)crc=(crc>>>8)^crcTable[(crc^b)&255];return cat([u32(data.length),part,u32((crc^0xffffffff)>>>0)])}
export function encodeSurfacePNG(s){
 const pixels=decodeSurfacePixels(s),n=s.size,stride=n*4,raw=new Uint8Array((stride+1)*n);for(let y=0;y<n;y++)raw.set(pixels.subarray(y*stride,(y+1)*stride),y*(stride+1)+1);
 let a=1,b=0;for(const v of raw){a=(a+v)%65521;b=(b+a)%65521}const blocks=[new Uint8Array([0x78,0x01])];for(let i=0;i<raw.length;){const len=Math.min(65535,raw.length-i),inv=65535-len;blocks.push(new Uint8Array([i+len===raw.length?1:0,len&255,len>>>8,inv&255,inv>>>8]),raw.subarray(i,i+len));i+=len}blocks.push(u32((b*65536+a)>>>0));
 const ihdr=cat([u32(n),u32(n),new Uint8Array([8,6,0,0,0])]);return cat([new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',cat(blocks)),chunk('IEND',new Uint8Array())]);
}

