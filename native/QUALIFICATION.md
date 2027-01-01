# Dragon Fighter • Four Realms preview DF-N03

Base 1bcef08c1da223c20333dc897de21b2c2d810798. The main menu links to native/ and keeps Classic Open World and Arcade accessible. The original game and its saves are separate from the preview.

The mounted camera opens in flight, sweeps to chase position over six seconds and releases immediately on input. All forest tiers use physical branch and folded leaf meshes. A crop of the existing oak photograph supplies bark. The world shader preserves photographic ground color. Each landmark gains different roof or masonry details. The main halls have simple furniture, vessels and local lights.

Run node native/test-world.mjs for geometry, collision, camera and asset checks. GLB parsing uses a stub for image decoding. The qualification branch workflow renders four opening, chase, ground and hall views, checks roof dismount and records a dungeon view. Inspect actual images for framing, foliage density, materials and clipping. Measure frame time on target devices separately.

This remains a world preview. Existing dragon models are reused. Decorative details can lack collision, structures and props still use simplified geometry, and the crypt layout is shared. Creature combat, NPCs, progression and complete offline support are pending. The legacy game still uses Three.js.

DF-N02 passed browser run 53147448617. Review of the 17 captures led to revised terrain, camera, forest proportions, halls and crypt in DF-N03. Browser review of DF-N03 is pending. Turf collision uses stepped conservative cells.
