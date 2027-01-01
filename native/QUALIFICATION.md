# Dragon Fighter • Four Realms preview DF-N03

Base 1bcef08c1da223c20333dc897de21b2c2d810798. The main menu links to native/ and keeps Classic Open World and Arcade accessible. The original game and its saves are separate from the preview.

The mounted camera opens in flight, sweeps to chase position over six seconds and releases immediately on input. All forest tiers use physical branch and folded leaf meshes. A crop of the existing oak photograph supplies bark. The world shader preserves photographic ground color. Each landmark gains different roof or masonry details. The main halls have simple furniture, vessels and local lights.

Run node native/test-world.mjs for geometry, collision, camera and asset checks. GLB parsing uses a stub for image decoding. The qualification branch workflow renders four opening, chase, ground and hall views, checks roof dismount and records a dungeon view. Inspect actual images for framing, foliage density, materials and clipping. Measure frame time on target devices separately.

This remains a world preview. Existing dragon models are reused. Decorative details can lack collision, structures and props still use simplified geometry, and the crypt layout is shared. Creature combat, NPCs, progression and complete offline support are pending. The legacy game still uses Three.js.

DF-N02 passed browser run 53147448617. Review of the 17 captures led to revised terrain, camera, forest proportions, halls and crypt in DF-N03. Browser review of DF-N03 is pending. Turf collision uses stepped conservative cells.

## DF-N05 photographic foliage experiment — not a production replacement

The production launcher must retain the original open-world experience, including its HUD and gameplay. This experiment is confined to the native world with the explicit `?photo=1` query flag. The original native geometric foliage remains only as the A/B control. Existing photographic tree and shrub images supply their actual visible leaf, needle, blossom, root and bark pixels. The alpha mask clips the silhouette in the color and shadow passes. Near trees use six diametric curved surfaces (12 radial directions) and additional oblique canopy layers; lower detail tiers reduce the geometry. A separate narrow trunk supports physical structure. No diamond-shaped geometric leaf is rendered in the photographic mode.

The atlas uses a byte-preserving source tile and a feathered upper-canopy projection tile, with measured image silhouette bounds used for grounding. The same realm layouts and collisions are preserved. The browser job captures paired views at identical ground, rotated and elevated camera positions in all four worlds. Those images require human or assistant visual examination before any release decision. Neither the local reference rendering nor source tests establish movie-quality graphics, performance on the user's device, or parity for the full game. The new technique remains a test candidate, not a replacement for the production game.
