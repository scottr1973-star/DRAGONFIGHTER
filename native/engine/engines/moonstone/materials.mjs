// glTF field order also defines sampler bindings in the viewport.
export const layers=['baseColorTexture','metallicRoughnessTexture','normalTexture','occlusionTexture','emissiveTexture',
 'clearcoatTexture','clearcoatRoughnessTexture','clearcoatNormalTexture','specularTexture','specularColorTexture',
 'sheenColorTexture','sheenRoughnessTexture','transmissionTexture','thicknessTexture'];
export function materialChannels(desc,textures,attrs){
 const ext=desc.extensions??{},coat=ext.KHR_materials_clearcoat??{},spec=ext.KHR_materials_specular??{},
  sheen=ext.KHR_materials_sheen??{},glass=ext.KHR_materials_transmission??{},volume=ext.KHR_materials_volume??{};
 const channels={...desc,...desc.pbrMetallicRoughness,...coat,...spec,...sheen,...glass,...volume};
 const maps=layers.map(key=>{
  const ref=channels[key];if(!ref)return null;
  const tex=textures[ref.index],tr=ref.extensions?.KHR_texture_transform??{};
  const uv=tr.texCoord??ref.texCoord??0;
  if(!tex||![0,1].includes(uv)||!('TEXCOORD_'+uv in attrs))throw Error('Invalid texture or UV set for '+key);
  const [x,y]=tr.offset??[0,0],[a,b]=tr.scale??[1,1],c=Math.cos(tr.rotation??0),s=Math.sin(tr.rotation??0);
  return {tex,uv,matrix:[a*c,a*s,0,-b*s,b*c,0,x,y,1]};
 });
 return {maps,normalScale:desc.normalTexture?.scale??1,occlusion:desc.occlusionTexture?.strength??1,
  coatScale:coat.clearcoatNormalTexture?.scale??1,coatRough:coat.clearcoatRoughnessFactor??0,
  specular:spec.specularFactor??1,specularColor:spec.specularColorFactor??[1,1,1],
  sheen:sheen.sheenColorFactor??[0,0,0],sheenRough:sheen.sheenRoughnessFactor??0,
  ior:ext.KHR_materials_ior?.ior??1.5,transmission:glass.transmissionFactor??0,
  dispersion:ext.KHR_materials_dispersion?.dispersion??0,
  thickness:volume.thicknessFactor??0,attenuation:volume.attenuationColor??[1,1,1],distance:volume.attenuationDistance??1e20,
  doubleSided:!!desc.doubleSided};
}
export function rebaseTextures(desc,start){
 // Only texture-info records carry a texture index. Traverse all material extension blocks.
 for(const [name,ref] of Object.entries(desc)){
  if(!ref||typeof ref!=='object'||Array.isArray(ref))continue;
  if(name.endsWith('Texture')&&Number.isInteger(ref.index))ref.index+=start;
  else rebaseTextures(ref,start);
 }
}
export function primitiveIndices(mode=4,input){
 if(mode===4)return input;
 if(mode!==5&&mode!==6)throw Error('Expected triangle list, strip or fan');
 const out=[];
 for(let i=2;i<input.length;i++){
  const a=mode===6?input[0]:input[i-2],b=input[i-1],c=input[i];
  if(a===b||a===c||b===c)continue;
  if(mode===5&&i%2)out.push(b,a,c);else out.push(a,b,c);
 }
 return out;
}
