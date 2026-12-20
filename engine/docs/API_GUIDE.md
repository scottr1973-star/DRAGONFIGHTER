# API and ownership notes

All paths below are relative to the suite root. The combined `index.mjs` re-exports these APIs. Individual component ZIPs retain `engines/<name>/index.mjs` paths; the NPC and trail archives also contain the collision dependency. Keep the folder structure when combining them.

| Module | Public interface |
|---|---|
| geometry | `createGeometryEngine(THREE)` → `chamfer(w,h,d,r)`, `turned(profile,segments)`, `dispose()` |
| materials | `createMaterialEngine(THREE,{resolveAsset,onError})` → `texture`, `surface`, `industrial`, `palette`, `contactShadow`, `dispose` |
| rendering | `createRenderer(THREE,{canvas,pixelRatio,exposure})`, `buildReflectionEnvironment`, `installStudioLighting` |
| world | `createWorldRegistry(THREE,world)`, `createBatchBuilder(THREE,parent)`, `obstacle(id,x,z,w,d)` |
| collision | `segmentHitsObstacle`, `segmentDistanceXZ`, `pointSegmentDistanceXZ`, `circleClear`, `staticClear`, `stepMovement` |
| vehicles | `createVehicleController({x,z,heading,maxSpeed,boostMax,canMove,onTurn,onBlocked})`, `buildSculptedRacer`, `updateRacerVisual` |
| trails | `createTrailEngine(THREE,world,{height,halfWidth,lifetimeMs,fadeMs})`, `createTrailMaterial`, `buildTrailRibbon` |
| input | `createInputEngine({window,document,enabled,keys,onPress})` → `held`, `bind`, `clear`, `dispose` |
| camera | `updateWalkingCamera`, `updateChaseCamera`, `createViewmodelLayer` |
| npc | `createActorEngine({canMove})` → `add`, `clear`, `update`, `remove`, `get`, `actors` |
| audio | `createMotorAudio({player,opponent,window,document})` |
| runtime | `createPerformanceMeter({windowMs})`, `createFrameLoop({update,render,aux,onSample,request,cancel,now,maxDelta})` |

## Resource ownership and lifetime
- Stop frame scheduling and input/audio event handlers before teardown. Remove meshes from the scene before disposing geometries/materials they use.
- Geometry engine owns cached chamfers, not caller-created turned geometry. Material engine owns its own material and texture cache, not caller-injected external maps. Dispose external maps separately only after all users detach.
- Batch builder owns instance objects, not supplied geometry/material. World registry deliberately rejects switching without teardown; construct a new registry and clean up the old scene/layer manually. Factory example and sculpted racer sample have caller-managed mesh resources.
- Studio lighting owns the PMREM target; call its dispose only after viewmodel/environment consumers detach. Renderer is caller-owned. Viewmodel layer detaches the model but does not destroy its resources.
- Trail engine owns trail meshes, geometry and cached materials; dispose on scene teardown. NPC engine manages actor records, not disposal or removal of caller-owned meshes. Its waypoint movement is not general pathfinding.
- Use one input engine per active gameplay owner. Clear held state on pause, focus changes, menus and gameplay mode switches. Audio requires a user gesture; browser autoplay policy and hardware need testing.
- Collision uses an XZ plane and does not implement vertical traversal or full rigid-body physics. Controller heading uses +X at zero and radians; walking yaw uses +Z at zero. Convert explicitly at integration boundaries.
- Frame-loop diagnostics report CPU-side elapsed times and not measured GPU time. Trail example lacks game-specific active-tail rules. All lifecycle and ownership behavior should be qualified in the target game.

## Suggested extraction integration order
1. Keep the live Photon Racer source immutable; create a separate developer sandbox project.
2. Verify geometry/material and renderer against visual references; measure on desktop/mobile.
3. Exercise input/collision/vehicles/trails and camera ownership using a small controlled arena.
4. Verify actor routes and audio stop behavior, then test combined resource teardown.
5. Only after qualification consider controlled migration of the live game, with source identity locks and the SD → HD → JD → QC procedure.

Future storage and inventory should use stable IDs and versioned schemas. IndexedDB, asset import/streaming, animation, combat, generalized NPC intelligence and editor UI are not implemented modules in this release.
