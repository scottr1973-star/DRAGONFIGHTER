/**
 * Moonskai Entity-Component & Prefab Registry (v0.3 — inspired by Unity Prefabs + Godot Scene Tree)
 * Provides lightweight data-driven entity composition, component queries, and JSON scene serialization.
 */
export function createEcsWorld() {
  let nextId = 1;
  const entities = new Map();
  const prefabs = new Map();

  function definePrefab(name, factoryFn) {
    prefabs.set(name, factoryFn);
  }

  function createEntity(name = '', components = {}) {
    const id = `ent_${nextId++}`;
    const entity = {
      id,
      name: name || id,
      tags: new Set(),
      components: { ...components }
    };
    entities.set(id, entity);
    return entity;
  }

  function instantiate(prefabName, overrides = {}) {
    const factory = prefabs.get(prefabName);
    if (!factory) throw new Error(`Moonskai ECS: Unknown prefab "${prefabName}"`);
    const base = factory(overrides) || {};
    const ent = createEntity(overrides.name || prefabName, { ...base, ...overrides });
    ent.tags.add(prefabName);
    return ent;
  }

  function addComponent(entity, key, data) {
    entity.components[key] = data;
    return entity;
  }

  function query(...requiredComponents) {
    const results = [];
    for (const ent of entities.values()) {
      let ok = true;
      for (const req of requiredComponents) {
        if (!(req in ent.components)) { ok = false; break; }
      }
      if (ok) results.push(ent);
    }
    return results;
  }

  function removeEntity(id) {
    entities.delete(id);
  }

  function serialize() {
    return [...entities.values()].map((e) => ({
      id: e.id,
      name: e.name,
      tags: [...e.tags],
      components: Object.keys(e.components)
    }));
  }

  return {
    definePrefab,
    createEntity,
    instantiate,
    addComponent,
    query,
    removeEntity,
    serialize,
    get count() { return entities.size; }
  };
}
