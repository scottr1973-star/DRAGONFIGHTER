# Moonskai Game Engine 1.3 R01 — integration candidate

See the accompanying MOONSKAI_AI_HANDOFF_R01.md for new modules, API contracts, limitations and test evidence. The historical README follows for continuity.

---

# Moonskai Game Engine Suite — 0.1.0
**Source-derived portable development candidate | 2026-12-12 | Moonskai Labs L.L.C.**

This archive separates engine code from Photon Racer game content. It is intended as the starting point for reusable game development, not a claim that Photon Racer already runs from these separated modules or that the suite is a production-certified SDK. The installed game remains untouched.

## Contents
- `engines/`: twelve independently importable ES-module components.
- `index.mjs`: combined public entry point.
- `individual-engines/`: one ZIP per component, including any required sibling module and original source evidence.
- `examples/`: adapted factory, racer/actor and camera-relative equipment source examples; a small separate integration demo.
- `provenance/`: exact recovered source excerpts and manifest of supplied transcripts. Some subsystems are based on earlier CP2.8.2 source rather than a complete current checkout; these are explicitly marked.
- `docs/`: previously created engineering manuals and addenda, plus API notes and qualification status.
- `tests/`: automated pure-logic and mocked browser/Three.js tests.
- `SHA256SUMS.txt`: content checksums (excluding itself).

## Components
| Engine | Current capability |
|---|---|
| geometry | cached chamfered solids, turned profiles |
| materials | texture cache, PBR industrial profiles, contact shading |
| rendering | renderer setup, procedural PMREM reflection environment |
| world | world/layer registration, instanced construction, obstacle records |
| collision | XZ swept collision, segment distances, bounded movement |
| vehicles | hybrid controls, acceleration, boost, snap turns, sculpted racer sample |
| trails | energy ribbons, permanent/temporary lifetime and independent solidity |
| input | keyboard and pointer ownership, release and lifecycle |
| camera | walking/chase cameras, independent viewmodel rendering |
| npc | actor registration and collision-aware waypoint patrol |
| audio | procedural motor and collision sound, browser lifecycle |
| runtime | frame scheduling and performance measurement |

## Use in a new game
The modules accept an injected Three.js namespace where needed, rather than embedding a copy of Three.js. Use the same Three.js release as the game baseline, **0.160.0**. The logic-only modules may be imported without Three.js. For example:

```js
import * as THREE from 'three';
import {createGeometryEngine,createMaterialEngine} from './index.mjs';
const geometry = createGeometryEngine(THREE);
const materials = createMaterialEngine(THREE);
const palette = materials.palette();
const crate = new THREE.Mesh(geometry.chamfer(2,1,1.5,.06),palette.paint);
scene.add(crate);
```

For the local integration example, install the specified dependency from the package root with `npm install --no-audit --no-fund` (requires access to the npm registry or a cached package); then serve the directory with a local HTTP server such as `python -m http.server 8000` and open `http://localhost:8000/examples/demo.html`. No library download or browser execution was performed during packaging. The example is a new small environment, not a screenshot or an extracted complete game.

Run `npm test` for the logic/mocked smoke test. It does not require installation of Three.js. Real GPU shader compilation, rendering, input devices, audio and mobile performance require browser qualification.

## Baseline and exclusions
CP3.D4 deployed source identity: `b2b38381fef36da0558c84acc50fbe3ccebc6e28`, 5,379 lines, 169,449 bytes; SHA-256 `e7fd18cbf603bd0847a723d3563c4a7366d314bb92b0fae9da7429a77dfae502`. Identity is from the Director's Git Bash verification. We did not obtain a complete hash-matching source checkout. Portable APIs are adaptations, and excerpts retain provenance. They must not be blindly substituted into Photon Racer.

The image/audio asset library and Three.js distribution are not duplicated in this archive. Use separately retained assets and supply paths through the material resolver; the sample factory requires the original game image tree. This archive deliberately freezes the CP3.D4 source basis. Later CP3.D5.A recovery passes full installed JavaScript syntax (5,890 lines, SHA-256 4cacc8ad1d417f8b3176304e27e82051d3827811e1a50a9e3649c46f66445e9d), but browser qualification is pending; D5.A and the proposed R3 equipment upgrade are excluded. Facility-wide patrol routing, accessible trailer, workshop, interaction/inventory, IndexedDB persistence, realistic articulated characters, combat and Game Builder UI remain future construction. Do not interpret their descriptions in older architecture manuals as implementation evidence.
