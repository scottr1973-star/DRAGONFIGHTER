// Wave & Water Shader. Depth is bed clearance in metres, or the optional alpha depth channel.
export const waves=`
void wave16(inout vec3 base,inout vec3 N,inout float rough,inout float metal){
 vec2 q=p.xz;float t=uSeconds;
 float flow=dust16(q*vec2(1.2,2.)-vec2(.14,.75)*t);
 float wave=sin(q.y*5.+flow*6.-t*3.)+.35*sin(dot(q,vec2(6.,13.))-t*5.+flow*3.);
 float cap=sin(q.y*63.+q.x*27.+wave*4.-t*9.)*(1.-smoothstep(.01,.06,length(fwidth(q))));
 // Analytic slope avoids derivative quads breaking up the reflected horizon.
 float swell=cos(dot(q,vec2(1.2,.8))-t*1.8);
 vec2 slope=vec2(.027,.018)*swell+vec2(.025,.049)*cos(q.y*5.+flow*6.-t*3.);
 slope+=vec2(.014,.029)*cos(dot(q,vec2(6.,13.))-t*5.+flow*3.)+cap*vec2(.007,.011);
 N=normalize(N-vec3(slope.x,0.,slope.y));
 float depth=uDepth*(uSurfaceData?texture(uSurface,uTile>1.?p.xz/uTile+.5:uv).a:1.);
 vec3 transmission=exp(-vec3(1.8,.59,.93)*depth);
 base=mix(vec3(.003,.068,.046),vec3(.063,.54,.51),transmission)+.19*transmission*pow(max(0.,cos(wave*4.+flow)),14.);
 rough=.14;metal=0.;
}
vec3 water16(vec3 lit,vec3 N,vec3 V,float visibility){
 vec3 r=reflect(-V,N);
 float f=.0204+.9796*pow(1.-max(0.,dot(N,V)),5.);
 vec3 reflected=sky16(r,uSun);
 if(uMirror==2){
  vec2 st=gl_FragCoord.xy/uResolution+N.xz*vec2(.15,.27);
  st.x=1.-st.x;
  vec3 sampleColor=textureLod(uReflection,clamp(st,.001,.999),1.).rgb;
  if(dot(sampleColor,sampleColor)>.001)reflected=sampleColor*sampleColor*16.;
 }
 float glitter=pow(max(0.,dot(r,uSun)),440.)*visibility;
 return mix(lit,reflected,f)+glitter*solar16(uSun)*2.6;
}
`;
