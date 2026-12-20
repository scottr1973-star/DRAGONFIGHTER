/**
 * Moonskai Logic Triggers (v1.0)
 * Declarative 3D spherical/box trigger volumes with onEnter / onExit callbacks
 * and automatic Signal Bus integration.
 */
export function createTriggerEngine(signals = null) {
  const volumes = [];

  function addSphere({ id, position, radius = 3.5, onEnter = null, onExit = null, metadata = {} }) {
    volumes.push({ id, position, radius, onEnter, onExit, metadata, inside: false });
  }

  function update(actorPos) {
    for (const v of volumes) {
      const dx = actorPos.x - v.position.x;
      const dy = actorPos.y - v.position.y;
      const dz = actorPos.z - v.position.z;
      const hit = (dx * dx + dy * dy + dz * dz) <= (v.radius * v.radius);
      if (hit && !v.inside) {
        v.inside = true;
        if (v.onEnter) v.onEnter(v);
        if (signals) signals.emit('trigger:enter', { id: v.id, metadata: v.metadata });
      } else if (!hit && v.inside) {
        v.inside = false;
        if (v.onExit) v.onExit(v);
        if (signals) signals.emit('trigger:exit', { id: v.id, metadata: v.metadata });
      }
    }
  }

  return { addSphere, update, volumes };
}
