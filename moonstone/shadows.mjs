// Orthographic sun frame. Quantize the two lateral axes to whole texels.
export function sunFrame(direction,center,size,radius=52){
 const [x,y,z]=direction;
 const l=Math.hypot(x,z);
 const right=l>1e-6?[z/l,0,-x/l]:[1,0,0];
 const up=[y*right[2],z*right[0]-x*right[2],-y*right[0]];
 const rows=[right,up,direction.map(v=>-v)];
 const matrix=new Float32Array(16);
 rows.forEach((axis,i)=>{
  const span=i===2?180:radius;
  let t=0;
  axis.forEach((v,k)=>{matrix[4*k+i]=v/span;t-=center[k]*v/span});
  matrix[12+i]=i===2?t:Math.round(t*size/2)*2/size;
 });
 matrix[15]=1;return matrix;
}
export const depthMaterial={
 fragmentShader:`in vec2 texCoord,branchCoord;
 uniform sampler2D albedoTex;
 uniform float cut;
 void main(){
  if(cut>0. && texture(albedoTex,texCoord).a*(1.-smoothstep(.65,1.,length(branchCoord)))<cut)discard;
  pixel=vec4(1.);
 }`
};
export function allocateSun(gl,size){
 const texture=gl.createTexture(),target=gl.createFramebuffer();
 gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
 for(const a of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,a,gl.NEAREST);
 for(const a of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,a,gl.CLAMP_TO_EDGE);
 gl.bindFramebuffer(gl.FRAMEBUFFER,target);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,texture,0);
 gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Sun shadow framebuffer incomplete');
 return {texture,target,size};
}
