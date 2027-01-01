# Dragon Fighter – Native cinematic world qualification, DF-N01
Source authority: DRAGONFIGHTER main f8869625241c1a17f26a563514a91b59b3f3094f.
Machine source authority: MOONSKAI-GAME-EDITOR qualification/gm03-gm04 c6254f9833184741c8ba89742281fd0403a1b765.
Original game and assets remain unchanged. The isolated candidate entry point is native/index.html.

Implemented: native scene graph; cinematic renderer; original realm-specific terrain, materials, sky lighting, trees and textured dragon GLBs; 12 offset canopy cards near the initial region, six farther away; matching color and sun/lamp alpha testing; a meandering river, accessible realm-specific buildings, castle exterior and interior decks, physically supported roof landing and dismount, and terrain-cut underground crypt. Native asset loader mounts the existing articulated dragon hierarchy, driven by wing/tail transforms. Touch/keyboard and camera controls are included.

Source checks: runtime files were retrieved at the pinned commit and Git blob fingerprints matched before modification; 4 realm scene graphs validated, 4 actual dragon GLBs parsed with image decode stubs, castle interior staircase and all 4 dungeon approaches traversed using gameplay collision math, highest valid roof landing and independent lower floors checked. No third-party runtime imports in native/engine. Browser test included but not yet executed because the local Chromium executable target is missing. No visual, GPU-performance, or commercial release certification. Dungeons currently share underlying structural layout; stairs outside the European castle and other realms require full playthrough. No NPC combat, creature combat, save progression or offline candidate PWA integration yet. The planned crypt guardian position is metadata only. Existing legacy Three.js build remains present outside native/ and is not loaded by the native entry.

Next: run browser-world.mjs in qualification CI; examine each captured screenshot and iterate lighting, geometry, vegetation, interiors and traversal until accepted; then integrate NPC/creature combat, progression and native-only sale packaging. Promote alpha-cutout capability to Machine only after browser qualification and regression tests.

The workflow runs only on qualification/native-cinematic-world; does not publish or deploy.
