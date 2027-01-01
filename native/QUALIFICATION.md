# Dragon Fighter • Four Realms preview DF-N02

Base 013a6648ddad81fc89bd6928d1b385f64dabd83e. The main menu links to native/ and keeps Classic Open World and Arcade accessible. The original game and its saves are separate from the preview.

The mounted camera opens in flight, sweeps to chase position over six seconds and releases immediately on input. All forest tiers use physical branch and folded leaf meshes. A crop of the existing oak photograph supplies bark. The world shader preserves photographic ground color. Each landmark gains different roof or masonry details. The main halls have simple furniture, vessels and local lights.

Run node native/test-world.mjs for geometry, collision, camera and asset checks. GLB parsing uses a stub for image decoding. The qualification branch workflow renders four opening, chase, ground and hall views, checks roof dismount and records a dungeon view. Inspect actual images for framing, foliage density, materials and clipping. Measure frame time on target devices separately.

This remains a world preview. Existing dragon models are reused. Decorative details can lack collision, structures and props still use simplified geometry, and the crypt layout is shared. Creature combat, NPCs, progression and complete offline support are pending. The legacy game still uses Three.js.
