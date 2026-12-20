/** Moonskai Optical Logic 0.1. Renderer-neutral finite-surface ray puzzles. */
const EPS = 1e-5;
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add = (a,b) => a.map((v,i)=>v+b[i]);
const sub = (a,b) => a.map((v,i)=>v-b[i]);
const mul = (a,k) => a.map(v=>v*k);
const length = a => Math.sqrt(dot(a,a));
const vec = (a,label) => {
  if (!Array.isArray(a) || a.length !== 3 || !a.every(Number.isFinite)) throw new TypeError(label);
  return a.slice();
};
export function normalizeOpticalDirection(a) {
  a=vec(a,'direction needs three finite numbers');
  const n=length(a);
  if(n<EPS) throw new RangeError('zero direction');
  return mul(a,1/n);
}
export function reflectOpticalDirection(direction, normal) {
  const d=normalizeOpticalDirection(direction), n=normalizeOpticalDirection(normal);
  return normalizeOpticalDirection(sub(d,mul(n,2*dot(d,n))));
}
function color(a=[1,1,1]) {
  const c=vec(a,'color needs three finite channels');
  if(c.some(v=>v<0||v>1)) throw new RangeError('color must be 0..1');
  return c;
}
function finite(v,min,max,label) {
  if(!Number.isFinite(v)||v<min||v>max) throw new RangeError(label);
  return v;
}
function getDiskHit(o,d,s) {
  const denom=dot(d,s.normal);
  if(Math.abs(denom)<EPS || (s.oneSided && denom>=0)) return null;
  const t=dot(sub(s.center,o),s.normal)/denom;
  if(t<EPS) return null;
  const p=add(o,mul(d,t));
  if(length(sub(p,s.center))>s.radius+EPS) return null;
  return {t,p};
}
/**
 * Surfaces have finite circular apertures. Mirror normals are double sided
 * unless oneSided=true. Filter color is multiplicative transmission.
 * Receivers stop a ray and register incident spectral power.
 */
export function createOpticalField({maxBounces=12,maxRange=100,minEnergy=.001}={}) {
  finite(maxBounces,0,64,'maxBounces');
  if(!Number.isInteger(maxBounces)) throw new RangeError('integer bounce count');
  finite(maxRange,EPS,100000,'maxRange'); finite(minEnergy,0,1,'minEnergy');
  const surfaces=new Map(), emitters=new Map();
  function setSurface(desc) {
    const {id,type,center,normal=[0,0,1],radius=1,oneSided=false,
      transmission=[1,1,1],efficiency=1,target=[1,1,1],threshold=.4,tolerance=.25}=desc;
    if(typeof id!=='string'||!id) throw new TypeError('surface id required');
    if(!['mirror','filter','receiver','blocker'].includes(type)) throw new TypeError('invalid surface type');
    const s={id,type,center:vec(center,'center'),normal:normalizeOpticalDirection(normal),
      radius:finite(radius,EPS,1e5,'radius'),oneSided:Boolean(oneSided),
      transmission:color(transmission),efficiency:finite(efficiency,0,1,'efficiency'),
      target:color(target),threshold:finite(threshold,0,100,'threshold'),
      tolerance:finite(tolerance,0,1,'tolerance')};
    surfaces.set(id,s);
    return id;
  }
  function setEmitter({id,origin,direction,color:rgb=[1,1,1],energy=1}) {
    if(typeof id!=='string'||!id) throw new TypeError('emitter id required');
    if(emitters.size>=64&&!emitters.has(id)) throw new RangeError('emitter limit');
    emitters.set(id,{id,origin:vec(origin,'origin'),direction:normalizeOpticalDirection(direction),
      color:color(rgb),energy:finite(energy,0,100,'energy')});
    return id;
  }
  function trace(emitter) {
    let o=emitter.origin.slice(), d=emitter.direction.slice(), c=emitter.color.slice(), energy=emitter.energy, range=maxRange;
    const segments=[];
    for(let hop=0;hop<=maxBounces && range>EPS && energy*Math.max(...c)>minEnergy;hop++) {
      let next=null;
      for(const s of surfaces.values()) {
        const h=getDiskHit(o,d,s);
        if(h && h.t<=range && (!next||h.t<next.t-EPS||
          (Math.abs(h.t-next.t)<=EPS && s.id<next.surface.id))) next={...h,surface:s};
      }
      const end=next?next.p:add(o,mul(d,range));
      const segment={emitter:emitter.id,from:o.slice(),to:end.slice(),color:c.slice(),energy,hit:next?.surface.id??null};
      segments.push(segment);
      if(!next) break;
      const s=next.surface;
      if(s.type==='receiver'||s.type==='blocker') break;
      range-=next.t+EPS*4;
      if(s.type==='mirror') d=reflectOpticalDirection(d,s.normal);
      else if(s.type==='filter') c=c.map((v,i)=>v*s.transmission[i]);
      energy*=s.efficiency;
      o=add(end,mul(d,EPS*4));
    }
    return segments;
  }
  function solve() {
    const segments=[], received={};
    for(const s of surfaces.values()) if(s.type==='receiver')
      Object.defineProperty(received,s.id,{value:{spectrum:[0,0,0],lit:false,emitters:[]},enumerable:true});
    for(const e of emitters.values()) {
      for(const seg of trace(e)) {
        segments.push(seg);
        const r=seg.hit && Object.hasOwn(received,seg.hit)?received[seg.hit]:null;
        if(r) {
          r.spectrum=r.spectrum.map((v,i)=>v+seg.color[i]*seg.energy);
          if(!r.emitters.includes(e.id)) r.emitters.push(e.id);
        }
      }
    }
    for(const s of surfaces.values()) if(s.type==='receiver') {
      const r=received[s.id], peak=Math.max(...r.spectrum), wantedPeak=Math.max(...s.target);
      const shape=peak>EPS?r.spectrum.map(v=>v/peak):[0,0,0];
      const want=wantedPeak>EPS?s.target.map(v=>v/wantedPeak):[0,0,0];
      r.lit=peak>=s.threshold && wantedPeak>EPS && shape.every((v,i)=>Math.abs(v-want[i])<=s.tolerance);
    }
    return {segments,receivers:received};
  }
  return {setSurface,setEmitter,removeSurface:id=>surfaces.delete(id),removeEmitter:id=>emitters.delete(id),solve,
    clear(){surfaces.clear();emitters.clear();}};
}
