# GLASS LABYRINTH — MASTER CODEX BUILD PROMPT (V2 — WHIMSICAL CREATURE HERO EDITION)

> **HOW TO USE THIS FILE:** Drop this prompt along with **both** unpacked packs (`glass_labyrinth_complete_starter_and_codex_build_pack/` + `glass_labyrinth_whimsical_creatures_v5_codex_pack/`) and your Wave 1–4 Glass Labyrinth visual lookbooks/clips into Codex and say **"BUILD"**. Everything below is engineered for **Blender 5.3.1 + Three.js + Moonskai Game Engine + Moonskai Character Engine V5**.

---

## 1. PROJECT OVERVIEW & TECHNICAL STACK

You are building **Glass Labyrinth**, an original **non-violent, whimsical, surreal 3D exploration, traversal, and puzzle-adventure game** created by **Moonskai Labs LLC** (Scott Russo).

### Target Tech Stack & Runtime Architecture
- **3D Rendering Engine:** **Three.js** (ES Modules, WebGL2, PBR `MeshPhysicalMaterial` / `MeshStandardMaterial`, ACESFilmic tone mapping, PMREM environment reflections, `InstancedMesh` for repeating glass arches/crystals/gears).
- **3D Authoring & Asset Pipeline:** **Blender 5.3.1** (glTF 2.0 `.glb` export, Y-up, meters scale, baked ORM maps, single-draw-call characters & modular Escher glass kits).
- **Game Engine Framework:** **Moonskai Game Engine** + **Moonskai Character Engine (MCE) V5** (shared desktop browser + mobile PWA runtime, 60 FPS desktop / 30–60 FPS mobile with adaptive DPR and LOD0/LOD1 switching).
- **Design Tone & Inspiration:** Zero violence, zero gore, zero failure stress. Combines the joyful mascot personality, hub-world portals, and wall-climbing wonder of classic PS1 **Gex: Enter the Gecko** with the trippy, whimsical fantasy charm of **Alice in Wonderland**, **Spirited Away**, and Escher's impossible glass architecture.

---

## 2. STORYLINE & WORLD LORE

### Premise: *The Shattered Compass of the Grand Atrium*
Floating inside a sunlit fold of impossible geometry stands the **Glass Labyrinth**—a dazzling cathedral of mirrored staircases, sideways gravity corridors, clockwork observatories, sunken botanical domes, and lantern-lit tea houses inhabited by odd, endearing, trippy glass-and-crystal creatures.

When a harmless harmonic tremor shattered the **Grand Compass Star** into **Solar Prism Keys** and scattered **Radiant Shard Crystals** across the Labyrinth's 25 wings, the world turned delightfully topsy-turvy: gravity flips onto walls and ceilings, shifting mirrors play hide-and-seek, and the acoustic glass chimes fell silent.

### The Playable Hero & Whimsical Cast (9 Rigged V5 Characters Total)
- **Playable Main Character — Glim the Prism-Fox Gecko (`GL_CREATURE_001_GLIM_V5`):** A zippy, expressive, whimsical bipedal crystal-eared fox-gecko with glowing sticky glass-grip paws that naturally walk across floors, vertical walls, and upside-down ceilings!
- **Floating Companion — Pip the Prism Sprite (`GL_CHAR_003_PIP_V5`):** Glim's hovering brass-and-stained-glass clockwork owl-sprite sidekick who chimes near hidden crystals and draws glowing hint trails on `Q`.
- **Trippy & Odd Labyrinth Creatures (Wing Guides & Tricksters):**
  - **Balthazar the Clockwork-Glass Frog Baron (`GL_CREATURE_002_BALTHAZAR_V5`):** Dapper translucent glass tree-frog with glowing golden gears turning inside his belly. Runs the **Tidal Water-Lock Canal** & **Clockwork Observatory**.
  - **Lumia the Stained-Glass Moth Oracle (`GL_CREATURE_003_LUMIA_V5`):** Ethereal cathedral-glass moth spirit guiding players through the **Constellation Dome**, **Prism Light Chamber**, and **Crystal Spire**.
  - **Tumble the Mirror-Faced Mushroom Nomad (`GL_CREATURE_004_TUMBLE_V5`):** Endearing rainbow crystal-cap mushroom with a chrome-mirror face and a basket of glowing marbles, wandering the **Sunken Botanical Wing** & **Butterfly Kaleidoscope Garden**.
  - **Vexel the Kaleidoscope Jester-Cat (`GL_CREATURE_005_VEXEL_V5`):** Mischievous Cheshire-meets-Escher feline with floating stained-glass rings who hosts playful riddles in the **Gravity-Flip Gallery** and **Shifting Mirror Maze**.
- **Human Travelers & Hub Keepers (Supporting NPCs / Optional Alternate Playable Skin):**
  - **Orion the Glasskeeper (`GL_CHAR_002_ORION_V5`):** Grand Atrium Hub archivist who tracks your Solar Prism Keys.
  - **Sora the Lantern Tea-Master (`GL_CHAR_004_SORA_V5`):** Cozy host of the **Tea House of Lanterns** where Glim trades Radiant Shards for lantern glows and compass trails.
  - **Lyra (`GL_CHAR_001_LYRA_V5`):** Fellow human explorer NPC met on the **Sunset Glass Promenade** (also selectable as an unlockable alternate playable character!).

---

## 3. WORLD ARCHITECTURE (ALL 25 ESTABLISHED SCENES)

Build modular **Blender 5.3.1** glass-and-brass architectural kits matching our 25 established visual lookbooks/clips:
- **Hub & Core Wings (Tier 1):** `01_grand_atrium_hub`, `02_mirrored_staircases`, `03_prism_light_puzzle`, `04_sunken_botanical_wing`, `05_clockwork_observatory`, `25_grand_compass_plaza`.
- **Gravity, Sound & Trippy Physics Wings (Tier 2 — 2+ Keys):** `07_acoustic_chime_hall`, `08_gravity_flip_gallery`, `13_gravity_walk_sideways_upsidedown`, `09_wind_chute_atrium`, `10_shifting_mirror_maze`, `11_tidal_water_lock_canal`, `12_constellation_dome`.
- **Advanced Surreal Wings (Tier 3 — 5+ Keys):** `14_glass_gondola_skyway`, `15_pendulum_balancing_bridge`, `16_color_filter_prism_gallery`, `17_floating_library_of_echoes`, `18_crystal_geode_cavern`, `19_infinity_elevator_shaft`.
- **Cozy Sanctuaries & Finale:** `20_sunset_glass_promenade`, `21_tea_house_of_lanterns`, `22_rainfall_glass_courtyard`, `23_butterfly_kaleidoscope_garden`, `24_moonlit_aqueduct_balcony`, and `06_crystal_spire_portal` (Finale).

---

## 4. CORE GAMEPLAY, GRAVITY-WALKING & PUZZLE MECHANICS

- **Strict Non-Violence:** No health bars, no death screens, no combat. Falling off a glass span triggers Pip's aqua-ribbon rescue back to the last safe pad in `< 0.8s` with a soft chime.
- **Glim's Signature Gravity-Walk Controller:** Store `playerUpVector` (default `(0, 1, 0)`). Stepping onto violet **Gravity Pads** or activating a **Gravity Flip Charm** smoothly slerps (`0.45s` cubic ease) Glim's quaternion, movement basis, and camera up-vector onto walls (`±X`, `±Z`) or ceilings (`-Y`), raycasting ground along `-playerUpVector`.
- **Controls:** Desktop (`WASD`/Arrows, `Space` jump/double-hop, `E`/Click interact, `Shift` zippy dash, `Q` Pip hint trail, `V` camera toggle) + Mobile PWA virtual stick and translucent glass touch buttons.
- **Interactive Puzzle Systems:**
  1. **Prism Light Beams:** Rotate `Sunbeam Focusing Lens` pedestals + combine cyan/magenta/amber `Color-Filter` panes to unlock crystal doors.
  2. **Acoustic Chime Hall:** Play tuned crystal bells (`sfx_chime_note_c5`, `e5`, `g5`, `c6`) to materialize glass bridges.
  3. **Shifting Mirror Maze & Vexel Riddles:** Reflections reveal hidden levers and upside-down alcoves.
  4. **Tidal Water-Lock Canal:** Open brass sluice gates for Balthazar to float glass stepping barges.
  5. **Collectibles & Progression:** Auto-save `radiantShards`, `solarPrismKeys`, `butterflyRelics`, and unlocked wings to `localStorage`.

---

## 5. READY-TO-LOAD ASSETS ACROSS BOTH PACKS

- **Whimsical Creatures Pack (`glass_labyrinth_whimsical_creatures_v5_codex_pack.zip`):**
  - `GL_CREATURE_001_GLIM_V5` (Playable Hero, 1.15 m), `GL_CREATURE_002_BALTHAZAR_V5` (1.18 m), `GL_CREATURE_003_LUMIA_V5` (1.58 m), `GL_CREATURE_004_TUMBLE_V5` (0.95 m), `GL_CREATURE_005_VEXEL_V5` (1.32 m) — each with `LOD0`/`LOD1` rigged GLBs, 8 transparent PNG views, and 5 `.wav` voice files (full bank + 4 split cues).
- **Starter Cast, 3D Items & SFX Pack (`glass_labyrinth_complete_starter_and_codex_build_pack.zip`):**
  - `GL_CHAR_001_LYRA_V5`, `GL_CHAR_002_ORION_V5`, `GL_CHAR_003_PIP_V5`, `GL_CHAR_004_SORA_V5` (rigged V5 GLBs + voices).
  - **8 3D Collectible GLBs + 512px Transparent PNG Icons:** `gl_item_radiant_shard_crystal`, `gl_item_solar_prism_key`, `gl_item_gravity_flip_charm`, `gl_item_echo_chime_bell`, `gl_item_sunbeam_focusing_lens`, `gl_item_lantern_of_whispers`, `gl_item_kaleidoscope_butterfly`, `gl_item_grand_compass_star`.
  - **16 Non-Violent Crystalline SFX WAVs:** pickups, fanfares, gravity flip whoosh, glass footsteps, hops, landings, mirror doors, prism beams, tuned `C5/E5/G5/C6` bells, portal warp, wind-chute & atrium ambient loops.

---

## 6. CODEX MILESTONE EXECUTION ORDER (JUST SAY "BUILD")

1. **Milestone 1 — Engine Bootstrap & Grand Atrium Hub:** Scaffold Three.js + Moonskai Game Engine project, spawn **Glim** as playable hero with **Pip** hovering beside him, place **Orion** & **Balthazar** in the Grand Atrium Hub, wire desktop + mobile controls and ambient audio.
2. **Milestone 2 — First 4 Playable Wings:** Connect portal arches to (1) **Prism Light Puzzle Chamber** (with **Lumia**), (2) **Gravity-Flip Gallery & Sideways/Upside-Down Corridor** (with **Vexel**), (3) **Acoustic Chime Hall** (`C5/E5/G5/C6` bells), and (4) **Sunken Botanical Wing & Tea House of Lanterns** (with **Tumble** & **Sora**).
3. **Milestone 3 — Full 25-Scene World & Crystal Spire Finale:** Add all remaining Tier 2/3 wings, **Lyra** on the Sunset Glass Promenade, the **Crystal Spire** finale, and a `tools/blender_export_kit.py` helper for Blender 5.3.1 modular glass assets.
4. **Milestone 4 — Verification & Polish:** Confirm 60 FPS desktop / smooth mobile PWA play, zero console errors, `localStorage` save/resume, and working LOD0/LOD1 + WebAudio unlock.
