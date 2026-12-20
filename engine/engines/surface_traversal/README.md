# Surface traversal — GL-D03 compatibility copy
Reconstructed from the published GL-D03 construction transcript; API-compatible
but not verified byte-for-byte against commit 235b98a. Preserve the authoritative
game checkout during integration. Optional tick sixth argument is a motion profile:
`{jumpSpeed, gravity, fallGravity}` from createMovementPowers.resolve().
Static triangle-ray collision; sampled body rather than continuous capsule physics.
The old five-argument tick remains valid.
