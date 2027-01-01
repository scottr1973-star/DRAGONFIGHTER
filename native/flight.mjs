// Six seconds of controllable camera movement. A stationary player stays exactly where they spawned.
export function flightCamera(s,look,elapsed){
 const [x,y,z]=s.pos,dx=-Math.sin(s.yaw),dz=-Math.cos(s.yaw);
 if(!s.mounted)return {eye:[x,y+1.65,z],target:[x+dx*10,y+1.65+look*10,z+dz*10],fov:68,near:.08,far:430};
 const t=s.reveal?Math.max(0,1-elapsed/6):0,arc=t*t*(3-2*t);
 const distance=23+6*arc,side=10*arc;
 return {eye:[x-dx*distance-dz*side,y+11+arc*4-look*6,z-dz*distance+dx*side],
 target:[x+dx*29,y-1.5+look*19,z+dz*29],fov:55+arc*4,near:.15,far:480};
}
export function poseFlight(s,dt,turn,thrust){
 const ease=1-Math.exp(-5*dt);
 s.bank+=((s.airborne?turn*.3:0)-s.bank)*ease;
 s.pitch+=((s.airborne?thrust*.17:0)-s.pitch)*ease;
}
