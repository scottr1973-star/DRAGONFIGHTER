// Erosion Noise Terrain Generator. Fixed seed and bilinear sampling keep collision reproducible.
export function createErosionField({seed=17,size=129,half=160,iterations=12,octaves=6,amplitude=16}={}){
 if(![seed,size,iterations,octaves].every(Number.isInteger)||size<8||size>513||octaves<1||octaves>8||iterations<0||iterations>64||!Number.isFinite(half)||half<=0||!Number.isFinite(amplitude)||amplitude<0)throw RangeError('Invalid erosion field');
 const n=size*size,h=new Float32Array(n),water=new Float32Array(n),load=new Float32Array(n),dw=new Float32Array(n),ds=new Float32Array(n);
 const clamp=x=>Math.min(size-1,Math.max(0,x)),fade=x=>x*x*(3-2*x);
 function hash(i,j){
  let a=Math.imul(i,1597334677)^Math.imul(j,3812015801)^seed;
  a=Math.imul(a^(a>>>15),2246822519);return ((a^(a>>>13))>>>0)/2147483648-1;
 }
 function noise(x,z){
  const i=Math.floor(x),j=Math.floor(z),a=fade(x-i),b=fade(z-j);
  return (1-b)*((1-a)*hash(i,j)+a*hash(i+1,j))+b*((1-a)*hash(i,j+1)+a*hash(i+1,j+1));
 }
 for(let i=0;i<n;i++){
  let x=i%size*7/size,z=Math.floor(i/size)*7/size,amp=amplitude,weight=1;
  x+=noise(x*.7,z*.7)*.61;
  for(let k=0;k<octaves;k++){
   const ridge=(1-Math.abs(noise(x,z)))**2;
   h[i]+=amp*ridge*weight;
   weight=Math.min(1,ridge*1.8);amp*=.53;
   [x,z]=[1.71*x+1.13*z,1.71*z-1.13*x];
  }
 }
 // Conservative water and suspended sediment transfers with local erosion, deposition and evaporation.
 for(let step=0;step<iterations;step++){
  dw.fill(0);ds.fill(0);
  for(let i=0;i<n;i++)water[i]+=.065;
  for(let j=1;j<size-1;j++)for(let i=j*size+1;i<(j+1)*size-1;i++){
   let to=i,drop=0;
   for(const k of [i-1,i+1,i-size,i+size]){
    const dh=h[i]+water[i]-h[k]-water[k];
    if(dh>drop){drop=dh;to=k}
   }
   const flow=Math.min(water[i]*.65,drop*.25);
   const lift=Math.min(.18*h[i],(.54*flow*drop-load[i])*.29);
   h[i]-=lift;load[i]+=lift;
   const suspended=load[i]*flow/water[i];
   dw[i]-=flow;dw[to]+=flow;ds[i]-=suspended;ds[to]+=suspended;
  }
  for(let i=0;i<n;i++){water[i]=(water[i]+dw[i])*.8;load[i]+=ds[i]}
 }
 for(let i=0;i<n;i++)h[i]+=load[i];
 function heightAt(x,z){
  const a=clamp((x/half+1)*.5*(size-1)),b=clamp((z/half+1)*.5*(size-1));
  const i=Math.min(size-2,Math.floor(a)),j=Math.min(size-2,Math.floor(b)),k=i+j*size,u=a-i,v=b-j;
  return (1-v)*(h[k]*(1-u)+h[k+1]*u)+v*(h[k+size]*(1-u)+h[k+size+1]*u);
 }
 return {heightAt,heights:h,size,half};
}
