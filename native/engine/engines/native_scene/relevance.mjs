import {nativeCameraMatrices, nativeWorldBounds, nativeBoundsVisible, prepareNativeSceneMesh,
  collectNativeScene} from './index.mjs';

// One small, consumer-owned cache. The graph replaces its frozen document on every edit.
// Keep no camera lists, GPU objects, network state or simulation clocks between calls.
export function createNativeRelevance({maxNodes=20000}={}){
  if(!Number.isSafeInteger(maxNodes)||maxNodes<0||maxNodes>100000) throw RangeError('Invalid node budget');
  let document, entries=[], hidden=0, builds=0, passes=0, bypasses=0;
  function clear(){document=null;entries=[];hidden=0}
  function prepare(graph){
    const doc=graph.document();
    if(doc===document)return true;
    clear();
    if(!Object.isFrozen(doc)||doc.nodes.length>maxNodes)return false;
    for(const node of doc.nodes){
      if(node.meshId===null)continue;
      const world=graph.world(node.id);
      if(!world.visible){hidden++;continue}
      const resource=graph.mesh(node.meshId),data=prepareNativeSceneMesh(resource);
      const bounds=nativeWorldBounds(data.bounds,world.matrix);
      Object.freeze(bounds.center);Object.freeze(bounds.extent);Object.freeze(bounds);
      entries.push(Object.freeze({node,resource,data,matrix:world.matrix,bounds}));
    }
    document=doc;builds++;return true;
  }
  function collect(graph,camera,aspect=1,{cull=true}={}){
    if(!prepare(graph)){
      bypasses++;
      return collectNativeScene(graph,camera,aspect,{cull});
    }
    const matrices=nativeCameraMatrices(camera,aspect),items=[];
    for(const entry of entries){
      if(!cull||nativeBoundsVisible(entry.bounds,matrices.planes))items.push(entry);
    }
    passes++;
    return {matrices,items,counts:{hidden,culled:entries.length-items.length,visible:items.length}};
  }
  // Inspection is on demand. Hints are local to one observer, never a client allow-list.
  function inspect(graph,camera=graph.document().camera,policy={}){
    if(!policy||typeof policy!=='object'||Array.isArray(policy))throw TypeError('Expected MARS options');
    const {residencyMiB=64,timeline=null,previewTick}=policy;
    if(!Number.isInteger(residencyMiB)||residencyMiB<0||residencyMiB>4096)throw RangeError('Invalid residency MiB');
    let simulation=null;
    if(timeline){
      const routes=createRouteTimeline(timeline);
      const events=routes.advance(previewTick??timeline.tick??0);
      simulation={events,states:timeline.routes.map(r=>routes.sample(r.id))};
    }
    const {aspect=1.6,height=720,previewLimit=4,critical=[],regions=[],audio=[],threats=[],
      reflection=null,shadow=null,future=null,velocity=[0,0,0],horizon=0,turnDegrees=0,previous=[],enterPx=96,exitPx=72}=policy;
    const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
    if(!Number.isInteger(height)||height<1||height>16384||!Number.isInteger(previewLimit)||
       previewLimit<0||previewLimit>64||!vector(velocity)||!Number.isFinite(horizon)||horizon<0||horizon>1||
       !Number.isFinite(turnDegrees)||Math.abs(turnDegrees)>180||!Number.isFinite(enterPx)||!Number.isFinite(exitPx)||exitPx<0||exitPx>=enterPx)
      throw RangeError('Invalid MARS budget or transition');
    if(!Array.isArray(regions)||regions.length>32||regions.some(r=>!vector(r?.center)||!Number.isFinite(r.radius)||r.radius<0))
      throw RangeError('Invalid critical region');
    const ids=list=>{
      if(!Array.isArray(list)||list.some(id=>!graph.node(id)))throw Error('Unknown relevance node');
      return new Set(list);
    };
    const pinned=ids(critical),danger=ids(threats),last=ids(previous);
    if(!Array.isArray(audio)||audio.some(s=>!graph.node(s?.id)||!Number.isFinite(s.range)||s.range<0))
      throw RangeError('Invalid audio source');
    const ranges=new Map(audio.map(s=>[s.id,s.range]));
    const {matrices,items}=collect(graph,camera,aspect,{cull:false});
    const c=matrices.camera,shift=p=>p.map((x,i)=>x+velocity[i]*horizon);
    // Rotate the look vector about the author's up axis, including rolled cameras.
    let forecast=future;
    if(!forecast&&(horizon||turnDegrees)){
      const eye=shift(c.eye),v=c.target.map((x,i)=>x-c.eye[i]);
      const length=Math.hypot(...c.up),axis=c.up.map(x=>x/length);
      const a=turnDegrees*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a);
      const dot=axis.reduce((s,x,i)=>s+x*v[i],0);
      const target=eye.map((x,i)=>{
        const j=(i+1)%3,k=(i+2)%3;
        return x+v[i]*cos+(axis[j]*v[k]-axis[k]*v[j])*sin+axis[i]*dot*(1-cos);
      });
      forecast={...c,eye,target};
    }
    const view=(v,a)=>v?nativeCameraMatrices(v,a).planes:null;
    const mirror=view(reflection,aspect),lamp=view(shadow,1),next=view(forecast,aspect);
    const byId=new Map(items.map(i=>[i.node.id,i.bounds]));
    const rows=[],queue=[];
    for(const node of graph.document().nodes){
      if(node.meshId===null)continue;
      const id=node.id,b=byId.get(id);
      // Hidden is an authoring property. It does not remove a collider or emitter.
      const bounds=b??nativeWorldBounds(prepareNativeSceneMesh(graph.mesh(node.meshId)).bounds,graph.world(id).matrix);
      const {center,extent}=bounds;
      const distance=p=>Math.hypot(...center.map((x,i)=>Math.max(0,Math.abs(x-p[i])-extent[i])));
      const d=distance(c.eye);
      const sees=planes=>!!(b&&planes&&nativeBoundsVisible(b,planes));
      const direct=sees(matrices.planes),reflected=sees(mirror),casts=sees(lamp);
      const critical=pinned.has(id)||danger.has(id)||regions.some(r=>distance(r.center)<=r.radius);
      const radius=Math.hypot(...extent);
      const depth=matrices.back.reduce((sum,x,i)=>sum+(c.eye[i]-center[i])*x,0);
      const pixels=height*matrices.projection[5]*radius/(c.type==='orthographic'?1:Math.max(c.near,depth-radius));
      const detailed=critical||reflected||casts||(direct&&pixels>=(last.has(id)?exitPx:enterPx));
      const row={id,hidden:!b,direct,reflected,casts,critical,distance:d,pixels,
        audio:ranges.has(id)?(d<=ranges.get(id)?'in-range':'check-propagation'):'unchanged',
        simulation:'unchanged',occlusion:'unknown',predicted:sees(next),detailed,prepare:false};
      if(policy.representations&&Object.hasOwn(policy.representations,id)){
        const variants=policy.representations[id];
        if(!Array.isArray(variants)||!variants.length||variants.length>8||variants.some(v=>!v||typeof v.key!=='string'||!Number.isFinite(v.minPixels)||v.minPixels<0))throw Error('Invalid MARS variants');
        // Recommendation only. Neither the identity nor the simulation owner changes.
        const sorted=[...variants].sort((a,b)=>b.minPixels-a.minPixels);
        row.presentation=!(direct||reflected||casts||critical)?null:
          (detailed?sorted[0]:sorted.find(v=>pixels>=v.minPixels)??sorted.at(-1)).key;
      }
      rows.push(row);
      if(row.predicted&&!direct&&!reflected&&!casts&&previewLimit){
        let i=0;
        while(i<queue.length&&(queue[i].critical!==critical?queue[i].critical:queue[i].distance<=d))i++;
        if(i<previewLimit){queue.splice(i,0,row);if(queue.length>previewLimit)queue.pop()}
      }
    }
    for(const row of queue)row.prepare=true;
    return {rows,residencyMiB,simulation,prepare:queue.map(r=>r.id),previous:rows.filter(r=>r.detailed).map(r=>r.id),
      metrics:metrics(),gpuMeasured:false};
  }
  function metrics(){return {entries:entries.length,builds,passes,bypasses,maxNodes}}
  return {collect,inspect,metrics,clear};
}

// Each renderer owns a cache. Protect the union of all passes in a frame.
// Budget covers measured static buffer and image payloads, not driver memory.
export function createResidencyBudget(resources,release){
  let epoch=0;
  function begin(){epoch++}
  function touch(asset){asset.lastFrame=epoch}
  function finish(limit){
    if(limit==null)return {};
    if(!Number.isSafeInteger(limit)||limit<0)throw RangeError('Invalid residency budget');
    let residentBytes=0,activeBytes=0,evictions=0;
    const cold=[];
    for(const [id,a] of resources){
      residentBytes+=a.bytes;
      if(a.lastFrame===epoch)activeBytes+=a.bytes;
      else cold.push([id,a]);
    }
    if(residentBytes>limit){
      cold.sort((a,b)=>(a[1].lastFrame??0)-(b[1].lastFrame??0));
      for(const [id,a] of cold){
        if(residentBytes<=limit)break;
        release(a);resources.delete(id);residentBytes-=a.bytes;evictions++;
      }
    }
    return {residentBytes,activeBytes,evictions,overBudgetBytes:Math.max(0,residentBytes-limit)};
  }
  return {begin,touch,finish};
}

// Analytic movement for explicitly authored non-interactive routes only.
// The host retains collision, combat, AI and authority. Time is integer ticks.
export function createRouteTimeline({tick=0,routes=[]}={}){
  const validTime=t=>Number.isSafeInteger(t)&&t>=0;
  const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
  if(!validTime(tick)||!Array.isArray(routes)||routes.length>20000)throw RangeError('Invalid route timeline');
  const map=new Map();
  let count=0;
  for(const {id,points} of routes){
    if(typeof id!=='string'||!id||map.has(id)||!Array.isArray(points)||!points.length||
       (count+=points.length)>100000)throw RangeError('Invalid route');
    const keys=points.map(({at,position,event=null},i)=>{
      if(!validTime(at)||(i?at<=points[i-1].at:at>tick)||!vec(position)||
        (event!==null&&(typeof event!=='string'||event.length>128)))throw RangeError('Invalid waypoint');
      return {at,position:[...position],event};
    });
    map.set(id,keys);
  }
  const events=[];
  for(const [id,keys] of map)for(const {at,event} of keys)if(event!==null&&at>tick)events.push({id,at,event});
  events.sort((a,b)=>a.at-b.at);
  let cursor=0;
  function advance(to){
    if(!validTime(to)||to<tick)throw RangeError('Timeline cannot rewind');
    const start=cursor;
    while(cursor<events.length&&events[cursor].at<=to)cursor++;
    tick=to;
    return events.slice(start,cursor);
  }
  function sample(id){
    const keys=map.get(id);
    if(!keys)throw Error('Unknown route');
    let lo=0,hi=keys.length;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(keys[mid].at<=tick)lo=mid;else hi=mid;
    }
    const a=keys[lo],b=keys[hi],t=b?(tick-a.at)/(b.at-a.at):0;
    return {id,tick,position:b?a.position.map((x,i)=>x*(1-t)+b.position[i]*t):[...a.position],next:b?.at??null};
  }
  function snapshot(){
    return {tick,routes:Array.from(map,([id,points])=>({id,points:points.map(p=>({...p,position:[...p.position]}))}))};
  }
  // Called on the server with trusted grants, never a client-supplied allow-list.
  // Only transmit moving positions. Events, destinations and future ticks stay private.
  function positions(grants=new Set()){
    if(!(grants instanceof Set))throw TypeError('Expected server grants');
    const updates=[];
    for(const id of grants)if(map.has(id)){
      const {position}=sample(id);
      updates.push({id,position});
    }
    return {tick,updates};
  }
  return {advance,sample,snapshot,positions};
}
