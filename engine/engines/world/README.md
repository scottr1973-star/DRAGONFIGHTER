# world

World/layer registry, static obstacle records and instanced assembly batches.

Import the named exports from `index.mjs` using ES modules. See the root API guide and examples.

Registry deliberately rejects world/layer switching without a teardown, as in the source. Streaming and reusable teardown remain future work. Batch builder owns instance objects, not supplied shared geometries/materials.

Source provenance: Pasted text(20261210-165616).txt, index.html lines 1511–1566; Pasted text(20261212-165438).txt, index.html lines 1833–1855; Pasted text(20261212-165438).txt, index.html lines 2956–2977.

Status: source-derived extraction / adaptation, not a certified production SDK.
