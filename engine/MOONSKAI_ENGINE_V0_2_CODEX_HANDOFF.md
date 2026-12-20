# Moonskai Game Engine Suite v0.2 — Cohesive Glass Edition (Codex Handoff)

## What Changed from v0.1 -> v0.2
All 12 original `Moonskai_Game_Engine_Suite_0_1` modules are preserved verbatim (zero breaking changes to Photon Racer), plus 4 cohesive new modules that bring pre-Blender shading, Escher gravity-walking, MCE V5 character loading, and unified lifecycle orchestration into one clean API:

1. **`engines/core/createMoonskaiEngine.mjs`** — Unified entry point wiring Renderer, Studio Lighting, World Registry, Gravity-Walk, Input, NPCs, and Frame Loop with single-call `.start()`, `.setPreset()`, and `.dispose()`.
2. **`engines/studio/index.mjs`** — Pre-Blender procedural PBR canvas textures (glass tiles, stained-glass rose windows), parametric cathedral arch builders, and 4 studio lighting presets (`sunlit`, `sunset`, `moonlit`, `industrial`).
3. **`engines/gravity/index.mjs`** — Full 3D surface gravity-walk physics (`Floor <-> Walls <-> Upside-Down Ceiling`) with smooth quaternion slerp and non-violent rescue.
4. **`engines/characters/index.mjs`** — Unified MCE V5 GLB loader (1-draw-call `OPAQUE` PBR, `SRGBColorSpace` albedo, animation crossfading, `Talk_Jaw` lip-sync).
5. **`examples/glass-labyrinth/index.html`** — Working playable 3D vertical slice (Grand Atrium Hub + Prism Chamber + Acoustic Chime Hall + Escher Gravity Gallery).

## Codex Next-Step Checklist (When Resuming)
1. Drop the unpacked Glass Labyrinth asset packs (`characters/`, `items/`, `sfx/`) into `examples/glass-labyrinth/assets/`.
2. Swap the sculpted prototype meshes in `examples/glass-labyrinth/` to load the real MCE V5 character GLBs (`GL_CREATURE_001_GLIM_V5` + all 18 companions/NPCs), 8 item GLBs, and 16 SFX WAVs via `engines/characters/index.mjs`.
3. Expand from the 4 playable vertical-slice wings to all 25 wings listed in `examples/glass-labyrinth/GLASS_LABYRINTH_MASTER_CODEX_BUILD_PROMPT.md`.
4. **Git Reminder:** Always `git status`, `git add`, `git commit`, and `git push` after every verified milestone so live deployments stay in sync!
