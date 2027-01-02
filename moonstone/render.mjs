import {sunFrame,depthMaterial,allocateSun} from './shadows.mjs';
import * as M from './index.mjs';
import {sources} from './shading.mjs';
export class RenderPass {constructor(scene,camera){Object.assign(this,{scene,camera})}}
export class ShaderPass {constructor(shader){Object.assign(this,shader)}}
export class OutputPass {output=true}
export class UnrealBloomPass {constructor(size,strength,radius,threshold){Object.assign(this,{strength,radius,threshold})}}
export class EffectComposer {
 constructor(renderer){this.renderer=renderer}
 addPass(pass){
  if(pass.scene)this.view=pass;
  if(pass.fragmentShader)this.grade=pass;
  if(pass.strength!=null)this.bloom=pass;
 }
 setSize(w,h){this.grade?.uniforms.uResolution.value.set(w,h)}
 render(){this.renderer.render(this.view.scene,this.view.camera,this.grade,this.bloom)}
}
function program(gl,v,f){
 const p=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(p,s);gl.deleteShader(s);
 }
 gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const slots=new Map();
 for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
  const info=gl.getActiveUniform(p,i);
  slots.set(info.name.replace(/\[0\]$/,''),[gl.getUniformLocation(p,info.name),info.type]);
 }
 return {p,slots}
}
const white=[1,1,1],black=[0,0,0];
const rgb=(c,d=white)=>c?.toArray?.()??d;
const energy=(l,c=l?.color,d=white)=>rgb(c,d).map(x=>x*(l?.intensity??1));
export class MoonstoneRenderer {
 constructor({canvas,antialias=true}){
  this.domElement=canvas;this.shadowMap={enabled:false};this.ratio=1;this.toneMappingExposure=1;
  const gl=this.gl=canvas.getContext('webgl2',{alpha:false,antialias});
  if(!gl)throw Error('WebGL2 required');
  this.anisotropy=gl.getExtension('EXT_texture_filter_anisotropic');
  this.maxAnisotropy=this.anisotropy?gl.getParameter(this.anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT):1;
  this.programs=new Map();this.bindings=new WeakMap();this.geometry=new Map();this.textures=new Map();
  this.target=gl.createFramebuffer();this.depth=gl.createRenderbuffer();this.frame=gl.createTexture();
  this.info={render:{calls:0,triangles:0}};
 }
 setPixelRatio(r){this.ratio=r}
 setSize(w,h){
  const gl=this.gl,c=this.domElement;
  c.width=Math.max(1,Math.floor(w*this.ratio));c.height=Math.max(1,Math.floor(h*this.ratio));
  c.style.width=w+'px';c.style.height=h+'px';
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.target);gl.bindTexture(gl.TEXTURE_2D,this.frame);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,c.width,c.height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  for(const a of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,a,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.frame,0);
  gl.bindRenderbuffer(gl.RENDERBUFFER,this.depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,c.width,c.height);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,this.depth);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete color target');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 texture(t){
  const g=this.gl;
  if(t===this.frame||t&&t===this.sunTarget?.texture)return t;
  if(t?.pending||!t?.image?.width)t=null;
  this.usedTextures.add(t);
  let id=this.textures.get(t);
  if(id&&!t?.needsUpdate)return id;
  if(!id){id=g.createTexture();this.textures.set(t,id)}
  g.bindTexture(g.TEXTURE_2D,id);
  if(t){
   g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,!!t.isTexture&&t.flipY!==false);
   g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,t.image);
   g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);t.needsUpdate=false;
  }else g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,t?.sampler?.wrapS??(t?.wrapS===M.ClampToEdgeWrapping?g.CLAMP_TO_EDGE:g.REPEAT));
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,t?.sampler?.wrapT??(t?.wrapT===M.ClampToEdgeWrapping?g.CLAMP_TO_EDGE:g.REPEAT));
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,t?.sampler?.minFilter??g.LINEAR_MIPMAP_LINEAR);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,t?.sampler?.magFilter??g.LINEAR);
  if(this.anisotropy&&Number.isFinite(this.maxAnisotropy))
    g.texParameterf(g.TEXTURE_2D,this.anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(this.maxAnisotropy,t?.anisotropy??4));
  g.generateMipmap(g.TEXTURE_2D);return id;
 }
 bind(mat,flags,uniforms){
  const gl=this.gl;
  let map=this.bindings.get(mat);
  if(!map||mat.needsUpdate){map=new Map();this.bindings.set(mat,map);mat.needsUpdate=false}
  if(!map.has(flags)){
   const [v,f,extras]=sources(mat,flags),key=v+'\n'+f;
   if(!this.programs.has(key))this.programs.set(key,program(gl,v,f));
   map.set(flags,{...this.programs.get(key),extras});
  }
  const {p,slots,extras}=map.get(flags);gl.useProgram(p);
  let unit=0;
  for(const [name,[loc,type]] of slots){
   let a=extras[name]?extras[name].value:uniforms[name];
   if(type===gl.SAMPLER_2D){
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,this.texture(a));gl.uniform1i(loc,unit++);continue;
   }
   if(a==null)continue;
   a=a.elements??a.toArray?.()??a;
   switch(type){
    case gl.FLOAT:gl.uniform1f(loc,a);break;
    case gl.BOOL:case gl.INT:gl.uniform1i(loc,a);break;
    case gl.FLOAT_VEC2:gl.uniform2fv(loc,a.x!=null?[a.x,a.y]:a);break;
    case gl.FLOAT_VEC3:gl.uniform3fv(loc,a);break;
    case gl.FLOAT_VEC4:gl.uniform4fv(loc,a);break;
    case gl.FLOAT_MAT4:gl.uniformMatrix4fv(loc,false,a);break;
    case gl.FLOAT_MAT3:gl.uniformMatrix3fv(loc,false,a);break;
   }
  }
 }
 mesh(o){
  const gl=this.gl,g=o.geometry,key=o.instanceMatrix?o:g;
  this.used.add(key);
  let r=this.geometry.get(key);
  if(!r){
   r={vao:gl.createVertexArray(),buffers:new Map()};this.geometry.set(key,r);
  }
  gl.bindVertexArray(r.vao);
  const upload=(slot,a,instance=false)=>{
   if(!a)return;
   let b=r.buffers.get(slot);
   if(b&&b.array===a.array&&b.version===a.version)return;
   const target=slot<0?gl.ELEMENT_ARRAY_BUFFER:gl.ARRAY_BUFFER;
   if(!b){b={id:gl.createBuffer()};r.buffers.set(slot,b)}
   b.array=a.array;b.version=a.version;gl.bindBuffer(target,b.id);
   const Type=slot<0?Uint32Array:Float32Array;
   gl.bufferData(target,a.array instanceof Type?a.array:new Type(a.array),gl.STATIC_DRAW);
   a.needsUpdate=false;
   if(slot<0)return;
   for(let j=0;j<(slot===6?4:1);j++){
    gl.enableVertexAttribArray(slot+j);gl.vertexAttribPointer(slot+j,slot===6?4:a.itemSize,gl.FLOAT,false,slot===6?64:0,16*j);
    if(instance)gl.vertexAttribDivisor(slot+j,1);
   }
  };
  ['position','normal','uv','color','joints','weights'].forEach((k,i)=>upload(i,g.attributes[k]));
  upload(11,g.attributes.aDepth);upload(12,g.attributes.photoPatch);upload(-1,g.index);upload(6,o.instanceMatrix,true);upload(10,o.instanceColor,true);
  gl.vertexAttrib4f(3,1,1,1,1);gl.vertexAttrib3f(10,1,1,1);
  const mode=o.points?gl.POINTS:o.lines?gl.LINES:gl.TRIANGLES;
  const count=g.index?.array.length??g.attributes.position.count,instances=o.instanceMatrix?o.count:1;
  if(g.index)gl.drawElementsInstanced(mode,count,gl.UNSIGNED_INT,0,instances);
  else gl.drawArraysInstanced(mode,0,count,instances);
  this.info.render.calls++;if(mode===gl.TRIANGLES)this.info.render.triangles+=count*instances/3;
 }
 render(scene,camera,grade,bloom){
  const gl=this.gl,c=this.domElement;
  this.used=new Set();this.usedTextures=new Set();this.info.render={calls:0,triangles:0};
  scene.updateMatrixWorld();camera.updateWorldMatrix(true,true);
  const eye=camera.matrixWorld.elements.slice(12,15),draws=[],lights=[],casters=[];
  const vp=new M.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements;
  const planes=[0,1,2].flatMap(i=>[-1,1].map(sign=>{
   const p=[0,4,8,12].map(j=>vp[j+3]+sign*vp[j+i]);
   const length=Math.hypot(...p.slice(0,3));return p.map(x=>x/length);
  }));
  function inView(o,e){
   if(o.frustumCulled===false||o.instanceMatrix||o.skin||o.points||o.lines)return true;
   const g=o.geometry;
   if(!g.boundingSphere)g.computeBoundingSphere();
   const {center:t,radius}=g.boundingSphere;
   const x=e[0]*t.x+e[4]*t.y+e[8]*t.z+e[12],y=e[1]*t.x+e[5]*t.y+e[9]*t.z+e[13],z=e[2]*t.x+e[6]*t.y+e[10]*t.z+e[14];
   const r=radius*Math.max(Math.hypot(e[0],e[1],e[2]),Math.hypot(e[4],e[5],e[6]),Math.hypot(e[8],e[9],e[10]));
   return planes.every(p=>p[0]*x+p[1]*y+p[2]*z+p[3]>=-r);
  }
  const visit=o=>{
   if(o.visible===false)return;
   if(o.isMesh&&o.geometry?.attributes?.position&&o.material?.visible!==false){
    const e=o.matrixWorld.elements;
    o.range=Math.hypot(e[12]-eye[0],e[13]-eye[1],e[14]-eye[2]);
    if(o.selectGeometry)o.geometry=o.selectGeometry(o.range);
    if(o.range<135&&o.castShadow&&!o.material.vertexShader&&!o.points&&!o.lines&&(!o.material.transparent||o.material.alphaTest>0))casters.push(o);
    if(inView(o,e))draws.push(o);
   }
   if(o instanceof M.PointLight)lights.push(o);
   for(const child of o.children)visit(child);
  };
  visit(scene);
  const sun=lights.find(o=>o instanceof M.DirectionalLight),sky=lights.find(o=>o instanceof M.HemisphereLight);
  const lamps=lights.filter(o=>o!==sun&&o!==sky&&o.intensity>0).sort((a,b)=>a.position.distanceTo(camera.position)-b.position.distanceTo(camera.position)).slice(0,8);
  const key=sun?.position.clone().sub(sun.target.position).normalize().toArray()??[.4,.8,.4];
  let shadowVP=null;
  if(this.shadowMap.enabled&&sun&&key[1]>.01&&casters.length){
   const {texture,target,size}=this.sunTarget??=allocateSun(gl,c.width<900?1024:2048);
   const cam=camera.matrixWorld.elements;
   shadowVP=sunFrame(key,eye.map((x,i)=>x-24*cam[8+i]),size);
   gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.viewport(0,0,size,size);
   gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
   gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.4,2);
   const identity=new M.Matrix4();
   for(const o of casters){
    const flags=(o.skin?'#define RIG\n':'')+(o.instanceMatrix?'#define INST\n':'');
    this.bind(depthMaterial,flags,{modelMatrix:o.matrixWorld,viewMatrix:identity,projectionMatrix:shadowVP,
      bones:o.skin?.flatMap(j=>Array.from(new M.Matrix4().multiplyMatrices(j.node.matrixWorld,{elements:j.inverse}).elements)),
      cut:o.material.alphaTest??0,albedoTex:o.material.alphaTest?o.material.map:null});
    this.mesh(o);
   }
   gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  const bg=rgb(scene.background,[.48,.62,.76]);
  const common={viewMatrix:camera.matrixWorldInverse,projectionMatrix:camera.projectionMatrix,cameraPosition:eye,
   key,shadowVP,shadowTex:shadowVP?this.sunTarget.texture:null,hasShadow:!!shadowVP,sun:energy(sun),sky:energy(sky,sky?.color??scene.environment?.sky),ground:energy(sky,sky?.groundColor??scene.environment?.ground,[.35,.32,.28]),
   fog:[...rgb(scene.fog?.color,bg),scene.fog?.density??0],exposure:this.toneMappingExposure,
   nLights:lamps.length,bulbs:lamps.length?lamps.flatMap(l=>[...l.matrixWorld.elements.slice(12,15),l.distance||1e4]):null,
   power:lamps.length?lamps.flatMap(l=>energy(l)):null,envTex:scene.environment,hasEnv:!!scene.environment?.image};
  gl.bindFramebuffer(gl.FRAMEBUFFER,grade?this.target:null);gl.viewport(0,0,c.width,c.height);
  gl.depthMask(true);gl.clearColor(...bg,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  draws.sort((a,b)=>Number(!!a.material.transparent)-Number(!!b.material.transparent)||(a.renderOrder||0)-(b.renderOrder||0)||(a.material.transparent?b.range-a.range:0));
  for(const o of draws){
   let model=o.matrixWorld;
   if(o.isSprite){
    model=model.clone();const e=model.elements,cam=camera.matrixWorld.elements;
    for(const i of [0,4,8]){const size=Math.hypot(e[i],e[i+1],e[i+2]);for(let j=0;j<3;j++)e[i+j]=cam[i+j]*size}
   }
   if(Math.abs(model.determinant())<1e-15)continue;
   const m=o.material,mv=new M.Matrix4().multiplyMatrices(camera.matrixWorldInverse,model);
   const nm=m.vertexShader?mv.clone().invert().elements:null;
   const flags=(o.skin?'#define RIG\n':'')+(o.instanceMatrix?'#define INST\n':'');
   this.bind(m,flags,{...common,modelMatrix:model,modelViewMatrix:mv,normalMatrix:nm&&[nm[0],nm[4],nm[8],nm[1],nm[5],nm[9],nm[2],nm[6],nm[10]],
    bones:o.skin?.flatMap(j=>Array.from(new M.Matrix4().multiplyMatrices(j.node.matrixWorld,{elements:j.inverse}).elements)),
    base:[...rgb(m.color),m.opacity??1],emission:energy({intensity:m.emissiveIntensity},m.emissive,black),
    rough:m.roughness??1,metal:m.metalness??0,cut:m.alphaTest??0,coat:m.clearcoat??0,
    albedoTex:m.map,normalTex:m.normalMap,metalTex:m.roughnessMap,emissionTex:m.emissiveMap,aoTex:m.aoMap,
    hasNormal:!!m.normalMap,normalStrength:m.normalScale??[1,1],unlit:!!m.unlit,particles:!!o.points,
    photoWeather:m.userData?.photoWeather??0,architectureGround:o.userData?.architectureGround??model.elements[13],
    photoRelief:m.userData?.photoRelief??0,
    tiling:m.map?.repeat??[1,1],offset:m.map?.offset??[0,0],envGain:m.envMapIntensity??1,pointSize:(m.size??1)*c.height*.5});
   if(m.depthTest===false)gl.disable(gl.DEPTH_TEST);else gl.enable(gl.DEPTH_TEST);
   gl.depthMask(m.depthWrite!==false);
   if(m.transparent||m.blending===M.AdditiveBlending){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,m.blending===M.AdditiveBlending?gl.ONE:gl.ONE_MINUS_SRC_ALPHA)}else gl.disable(gl.BLEND);
   if(m.side===M.DoubleSide||m.doubleSided){gl.disable(gl.CULL_FACE)}else{gl.enable(gl.CULL_FACE);gl.cullFace(m.side===M.BackSide?gl.FRONT:gl.BACK)}
   gl.frontFace(model.determinant()<0?gl.CW:gl.CCW);this.mesh(o);
  }
  gl.bindVertexArray(null);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
  if(grade){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   if(!this.post)this.post={vertexShader:'out vec2 vUv; void main(){vUv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(vUv*2.-1.,0.,1.);}',
    fragmentShader:grade.fragmentShader.replace('void main()',`uniform float bloomStrength,bloomThreshold;
    void main()`).replace('gl_FragColor =',`if(bloomStrength>0.){
     vec3 glow=vec3(0.);for(int i=0;i<12;i++){float t=float(i)*2.4;
     glow+=max(texture(tDiffuse,vUv+vec2(cos(t),sin(t))*sqrt(float(i)+1.)*2./uResolution).rgb-bloomThreshold,vec3(0.));}
     col+=glow*bloomStrength/12.;}
     gl_FragColor =`),uniforms:grade.uniforms};
   grade.uniforms.tDiffuse.value=this.frame;
   this.bind(this.post,'',{bloomStrength:bloom?.strength??0,bloomThreshold:bloom?.threshold??1});
   gl.drawArrays(gl.TRIANGLES,0,3);
  }
  for(const [k,r] of this.geometry)if(!this.used.has(k)){gl.deleteVertexArray(r.vao);for(const b of r.buffers.values())gl.deleteBuffer(b.id);this.geometry.delete(k)}
  for(const [k,t] of this.textures)if(!this.usedTextures.has(k)){gl.deleteTexture(t);this.textures.delete(k)}
 }
}
