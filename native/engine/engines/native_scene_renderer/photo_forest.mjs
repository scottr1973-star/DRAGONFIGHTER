// Photographic foliage qualification. Image alpha, not mesh silhouette, defines every visible leaf.
// Geometry supplies height, directional volume, UVs and a separate real trunk.
import {createMeshDocument,validateMeshDocument} from '../mesh_authoring/index.mjs';
const blankPixels=btoa('\xff'.repeat(128*128*4));
const TAU=2*Math.PI;
const profiles=Object.freeze({
 oak:{aspect:1,base:.29},birch:{aspect:1,base:.24},tropical:{aspect:479/640,base:.29},
 cherry:{aspect:481/640,base:.30},pine:{aspect:1,base:.14},snow:{aspect:1,base:.14}
});
function trunk(species,lod,seed){
 const m=createMeshDocument('empty');m.name=species+' dimensional bark support';
 Object.assign(m.materials[0],{name:'Photographic bark',color:'#68584b',roughness:.96,metallic:0,emissive:'#000000',smooth:true});
 const rings=[8,6,6][lod],height=species==='birch'?.52:species==='pine'||species==='snow'?.57:.53;
 const thick=species==='birch'?.008:species==='oak'||species==='tropical'?.018:.012;
 const levels=[[0,thick*1.5],[.065,thick],[.20,thick*.77],[.45,thick*.55],[height,thick*.17]];
 for(let j=0;j<levels.length;j++){
  const [y,r]=levels[j];
  for(let k=0;k<rings;k++){
   const a=TAU*k/rings,rr=r*(1+.13*Math.sin(k*3.1+seed+j));
   m.vertices.push([rr*Math.cos(a)+.013*y*Math.sin(seed),y,rr*Math.sin(a)+.009*y*Math.cos(seed)]);
  }
 }
 for(let j=0;j<levels.length-1;j++)for(let k=0;k<rings;k++){
  const a=j*rings+k,b=j*rings+(k+1)%rings;
  m.faces.push({v:[a,a+rings,b],m:0},{v:[b,a+rings,b+rings],m:0});
 }
 // Bottom/top caps with opposite winding.
 for(let k=1;k<rings-1;k++){m.faces.push({v:[0,k,k+1],m:0});const e=(levels.length-1)*rings;m.faces.push({v:[e,e+k+1,e+k],m:0});}
 return validateMeshDocument(m);
}
function mesh(name) {
 const m=createMeshDocument('empty');m.name=name;
 Object.assign(m.materials[0],{name:'Photographic foliage (alpha masked)',color:'#ffffff',roughness:.87,metallic:0,emissive:'#000000',smooth:true});
 return m;
}
function face(m,uvs,v,uv){m.faces.push({v,m:0});uvs.push(uv);}
function finish(m,uvs){
 m.surface={format:'moonskai.surface.v1',uvMode:'continuous',size:128,pixels:blankPixels,faces:m.faces.map(f=>f.v),uvs};
 return validateMeshDocument(m);
}
// A diametric curved sheet supplies two radial directions. Six sheets = 12 at 30°.
// Texture V is inverted here to match the renderer's explicit UV texture origin.
function sheet(m,uvs,{a,width,height,bottom=0,cx=0,cz=0,curve=0,lean=0,tilt=0,y0=0,y1=1,x0=.002,x1=.498,columns=2,rows=2,inflate=0,side=1,seed=0}){
 const dx=Math.cos(a),dz=Math.sin(a),nx=-dz,nz=dx,base=m.vertices.length;
 const uv=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
  const t=i/columns,v=j/rows,u=t*2-1;
  const taper=(1-u*u)*Math.sin(v*Math.PI);
   const depth=side*inflate*taper*(.75+.25*Math.sin(seed+u*5.7+v*3.9));
   const bend=curve*taper+lean*v+height*(v-.5)*Math.sin(tilt)+depth*Math.cos(tilt);
  m.vertices.push([cx+dx*u*width/2+nx*bend,bottom+height*v*Math.cos(tilt)-depth*Math.sin(tilt),cz+dz*u*width/2+nz*bend]);
  uv.push([x0+(x1-x0)*t,1-y1+(y1-y0)*v]);
 }
 for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
  const a0=j*(columns+1)+i,b=a0+1,c=a0+columns+1,d=c+1;
  face(m,uvs,[base+a0,base+b,base+c],[uv[a0],uv[b],uv[c]]);
  face(m,uvs,[base+b,base+d,base+c],[uv[b],uv[d],uv[c]]);
 }
}
export function createPhotoForestTree({species='oak',seed=1,lod=0,aspect=null,bounds=null}={}){
 const p=profiles[species];
 if(!p||![0,1,2].includes(lod)||aspect!==null&&(!Number.isFinite(aspect)||aspect<.4||aspect>1.6))throw Error('Invalid photographic tree profile');
 const rect=bounds??[0,0,1,1];
 if(rect.length!==4||!rect.every(v=>Number.isFinite(v)&&v>=0&&v<=1)||rect[2]<=rect[0]||rect[3]<=rect[1])throw Error('Invalid foliage UV bounds');
 const width=(aspect??p.aspect)*(rect[2]-rect[0])/(rect[3]-rect[1]),rotation=(seed*.61803398875%1)*TAU;
 const crown=mesh(species+' actual photographic silhouette'),uvs=[];
 // Retain the source roots and trunk silhouette in all tiers; the physical bark support stays inside it.
 const n=[4,4,3][lod];
 for(let k=0;k<n;k++){
  const base=0;
  sheet(crown,uvs,{a:rotation+k*Math.PI/n,width,height:1-base,bottom:base,x0:Math.max(.002,rect[0]/2),x1:Math.min(.498,rect[2]/2),y0:rect[1],y1:rect[3],curve:lod===0?.024:0,lean:lod===0?Math.sin(seed+k)*.018:0,columns:2,rows:lod===0?2:1});
 }
 // Separate oblique layers give overhead views a canopy rather than visible radial star lines.
 const layers=[7,4,2][lod],conifer=species==='pine'||species==='snow';
 for(let k=0;k<layers;k++){
  const a=rotation+k*2.399963,level=k%3;
  const scale=conifer?[.42,.32,.22][level]:[.43,.45,.36][level];
  const radial=lod===0
    ?width*(conifer?.12:.17)*(1-level*.18)
    :(k===0?0:width*(conifer?.045:.07));
  for(const side of (lod===0?[-1,1]:[1]))
   sheet(crown,uvs,{a,width:width*scale*1.35,height:width*scale,bottom:(conifer?[.42,.55,.67]:[.58,.68,.77])[level],
   cx:radial*Math.cos(a),cz:radial*Math.sin(a),tilt:1.42+.12*Math.sin(k+seed),
   curve:.013,x0:.502,x1:.998,
     inflate:lod===0?width*scale*.16:0,
     side,seed:seed+k*2.399963,columns:2,rows:2});
 }
 // Only the physical trunk is modeled; visible foliage comes exclusively from the photograph mask.
 const bark=trunk(species,lod,seed);
 return {bark,crown:finish(crown,uvs)};
}
export function createPhotoUnderstory(){
 const m=mesh('Actual photographic shrub and fern fronds'),uvs=[];
 for(let i=0;i<4;i++)sheet(m,uvs,{a:i*Math.PI/4,width:1.28,height:.86,curve:.09,x0:0,x1:1,columns:3,rows:2});
 return finish(m,uvs);
}

// Atlas is composed only from supplied real-image RGB/alpha. The right tile is a feathered
// upper branch region used on oblique canopy layers. Never manufacture a solid leaf polygon.
export function buildFoliageAtlas({width,height,pixels}){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<16||height<16||width>1024||height>1024||!(pixels instanceof Uint8Array)||pixels.length!==width*height*4)throw Error('Invalid foliage photograph');
 const stride=2*width,atlas=new Uint8Array(stride*height*4);
 let opaque=0,clear=0,minX=width,minY=height,maxX=0,maxY=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4,d=(y*stride+x)*4;atlas.set(pixels.subarray(i,i+4),d);
  if(pixels[i+3]>200)opaque++;if(pixels[i+3]<30)clear++;
  if(pixels[i+3]>=74){minX=Math.min(minX,x);maxX=Math.max(maxX,x+1);minY=Math.min(minY,y);maxY=Math.max(maxY,y+1);}
  const u=(x+.5)/width,v=(y+.5)/height,radial=Math.hypot((u-.5)*2,(v-.5)*2);
  const fade=Math.max(0,Math.min(1,(1-radial)/.24));
  const sx=Math.min(width-1,Math.floor((.10+.80*u)*width)),sy=Math.min(height-1,Math.floor((.055+.46*v)*height));
  const j=(sy*width+sx)*4,k=d+width*4;
  atlas[k]=pixels[j];atlas[k+1]=pixels[j+1];atlas[k+2]=pixels[j+2];atlas[k+3]=Math.round(pixels[j+3]*fade);
 }
 if(opaque<width*height*.05||clear<width*height*.05)throw Error('Foliage photograph has no usable silhouette mask');
 return {width:stride,height,pixels:atlas,sourceAspect:width/height,bounds:[Math.max(0,minX-1)/width,Math.max(0,minY-1)/height,Math.min(width,maxX+1)/width,Math.min(height,maxY+1)/height]};
}
