// Elliptical lantern roof with staggered lozenge courses and a central oculus.
export function createRoseVault({bays=16,courses=8,radius=15.2,height=8.8}={}){
 if(!Number.isInteger(bays)||bays<4||bays>48||!Number.isInteger(courses)||courses<3||courses>24||
    ![radius,height].every(x=>Number.isFinite(x)&&x>=.25&&x<=100))throw Error('Invalid vault dimensions');
 const vertices=[],faces=[],count=2*bays;
 const materials=['#13739b','#37beb6','#5850a0','#b53c78','#f6b75a','#fce2ab'].map((color,i)=>({
  name:['Lagoon','Jade','Iris','Rose','Amber','Pearl'][i],color,emissive:'#08070d',roughness:.22,metallic:.12,smooth:false
 }));
 for(let j=0;j<=courses;j++){
  const t=1.38*j/courses,r=radius*Math.cos(t);
  for(let i=0;i<count;i++){
   const a=(i+(j%2)*.5)*2*Math.PI/count;
   vertices.push([r*Math.cos(a),height*Math.sin(t),r*Math.sin(a)]);
  }
 }
 for(let j=0;j<courses;j++)for(let i=0;i<count;i++){
  const a=j*count+i,b=j*count+(i+1)%count,c=a+count,d=b+count;
  const pair=j%2?[[a,c,d],[a,d,b]]:[[a,c,b],[b,c,d]];
  pair.forEach((v,k)=>faces.push({v,m:j===courses-1?4+k:(i%2+j+k*2)%5}));
 }
 return {format:'moonskai.mesh.v1',name:'Rose vault',vertices,faces,materials};
}
