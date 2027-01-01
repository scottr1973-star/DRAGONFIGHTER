// Local diffuse interreflection from visible neighbours. Reject samples
// separated by depth discontinuities, including sky and distant silhouettes.
export const contactBounce=`
vec3 reflectedFill(vec2 px,float z,float height,vec3 tint){
 if(z>48.)return vec3(0.);
 vec3 light=vec3(0.);
 float extent=clamp(height*.42/max(z,.25),3.,56.);
 for(int j=0;j<10;j++){
  float a=float(j)*2.399963;
  vec2 q=uv+px*vec2(cos(a),sin(a))*extent*(.19+.081*float(j));
  float gap=abs(distanceAt(q)-z);
  vec3 source=texture(colorTex,q).rgb;
  float valid=1.-smoothstep(.08,.78,gap);
  float bright=smoothstep(.28,.88,max(source.x,max(source.y,source.z)));
  light+=source*source*bright*valid;
 }
 return light*(.012+.035*tint)*(1.-smoothstep(20.,48.,z));
}
`;
