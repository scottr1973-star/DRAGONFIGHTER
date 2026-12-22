# DRAGON FIGHTER v3 — Mythic Fantasy & Moonskai v1.16 Edition

Powered by the lean **Moonskai Game Engine v1.16** runtime (zero Editor/Studio UI bundled, zero build step — ready for GitHub Pages).

## What's New in v3
- **Real Dragon Audio Engine (`src/audio/DragonAudio.js`)**: Replaced legacy `SpaceAudio.js` with 7 custom WAV sound effects (`sfx_dragon_breath.wav`, `sfx_inferno_nova.wav`, `sfx_dragon_roar.wav`, `sfx_wing_flap.wav`, `sfx_dragon_explosion.wav`, `sfx_relic_pickup.wav`, `sfx_hit_impact.wav`).
- **Integrated Moonskai Fantasy Packs (`v7`, `v11`, `v13`, `v14`, `v15`, `v16`)**:
  - **4 Realm Heraldry Banners** fluttering from overhead stone viaducts and cliff battlements.
  - **Sculpted Gargoyle Guardians** perched along stone bridges and medieval watchtower silhouettes.
  - **Mid-Air Fantasy Relic Pickups**: Golden Sacred Chalice (+28 Vitality), Arcane Mana Crystal (Dragonfire Surge), and Enchanted Signet Ring (+1 Inferno Nova + bonus score)—spawning in flight and guaranteed on Elder Dragon boss kills.
  - **Upgraded 2K Fantasy Skyboxes** for European Highlands, Imperial Jade Sky, and Frostspire Fjord.
- **Moonskai v1.16 Lean Runtime Sync**: Added `creature_rig`, `contact_physics`, and `cinematic_grade` runtime modules and stripped unused sci-fi/Asterbattle leftovers.
