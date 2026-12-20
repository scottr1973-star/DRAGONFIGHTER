// Moonskai Game Engine Suite 0.1 | materials
// Source-derived portable extraction; independent browser qualification pending.
export function createMaterialEngine(THREE,{resolveAsset=p=>p,onError=console.warn}={}){
 const loader=new THREE.TextureLoader(), maps=new Map(), materials=new Set();
 function texture(path,rx=1,ry=1,color=true){
  const key=JSON.stringify([path,rx,ry,color]);if(maps.has(key))return maps.get(key);
  const tex=loader.load(resolveAsset(path),undefined,undefined,e=>onError('Texture unavailable: '+path,e));
  tex.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(rx,ry);maps.set(key,tex);return tex;
 }
 function surface(path,color=0xffffff,roughness=.6,metalness=.1,rx=1,ry=1){
  const m=new THREE.MeshStandardMaterial({map:path?texture(path,rx,ry):null,color,roughness,metalness});materials.add(m);return m;
 }
 function industrial({color=0xffffff,roughness=.4,metalness=.8,envMapIntensity=1,map=null,normalMap=null,grain=0}={}){
  const mat=new THREE.MeshStandardMaterial({color,roughness,metalness,envMapIntensity,map});
  if(normalMap&&grain>0){mat.normalMap=normalMap;mat.normalScale.set(grain,grain);}materials.add(mat);return mat;
 }
 function palette({steelMap=null,wornMap=null,yellowMap=null,normalMap=null}={}){
  const p=(color,roughness,metalness,envMapIntensity,map=null,grain=0)=>industrial({color,roughness,metalness,envMapIntensity,map,grain,normalMap});
  return {steel:p(0xe0e4e8,.32,.94,1.55,steelMap,.16),edge:p(0xdce2e8,.21,.98,1.60),frame:p(0x65717c,.40,.85,1.25),dark:p(0x151b21,.68,.15,.55),paint:p(0x95a9b6,.43,.12,1,wornMap,.08),worn:p(0xbfc6cb,.46,.76,1.25,wornMap,.13),yellow:p(yellowMap?0xffffff:0xd99c20,.44,.10,1,yellowMap)};
 }
 function contactShadow({size=128,document:doc=globalThis.document}={}){
  const c=doc.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d'),h=size/2;
  const g=ctx.createRadialGradient(h,h,size/16,h,h,h-1);g.addColorStop(0,'rgba(0,0,0,0.70)');g.addColorStop(.6,'rgba(0,0,0,0.45)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
  const tex=new THREE.CanvasTexture(c);maps.set(Symbol(),tex);
  const mat=new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});materials.add(mat);return mat;
 }
 return {texture,surface,industrial,palette,contactShadow,dispose(){for(const m of materials)m.dispose();for(const t of maps.values())t.dispose();materials.clear();maps.clear();}};
}
