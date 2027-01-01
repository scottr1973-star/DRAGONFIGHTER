// Atmospheric Scattering Pass. Optical air mass and normalized Rayleigh / Henyey-Greenstein phases.
export const atmosphereShader=`
vec3 solar16(vec3 sun){
 float mass=1./max(.06,sun.y+.09);
 return exp(-vec3(.043,.104,.225)*mass)*smoothstep(-.12,.02,sun.y);
}
vec3 sky16(vec3 dir,vec3 sun){
 float mu=clamp(dot(dir,sun),-1.,1.),g=.79;
 float ray=.05968*(1.+mu*mu);
 float mie=.07958*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);
 vec3 ext=1.-exp(-vec3(.094,.207,.47)/max(.055,dir.y+.085));
 vec3 day=solar16(sun);
 vec3 sky=day*(ray*ext*12.+mie*.32)+vec3(.09,.14,.27)*smoothstep(-.18,.42,sun.y);
 sky+=vec3(.072,.031,.089)*exp(-abs(sun.y+.045)*18.-abs(dir.y)*5.);
 sky+=day*19.*smoothstep(.99992,.99999,mu);
 return mix(vec3(.026,.04,.044),sky,smoothstep(-.16,.015,dir.y));
}
`;
export function sunPosition(elevation,azimuth=0){
 if(!Number.isFinite(elevation)||!Number.isFinite(azimuth)||Math.abs(elevation)>90)throw RangeError('Invalid solar angles');
 const t=elevation*Math.PI/180,a=azimuth*Math.PI/180;
 return [Math.cos(t)*Math.sin(a),Math.sin(t),-Math.cos(t)*Math.cos(a)];
}
