/**
 * Moonskai Signal Bus (v0.3 — inspired by Godot 4 Signals)
 * Decoupled pub/sub event bus for gameplay, UI, audio, and editor tooling.
 */
export function createSignalBus() {
  const listeners = new Map();

  function on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => off(event, fn);
  }

  function once(event, fn) {
    const wrap = (payload) => {
      off(event, wrap);
      fn(payload);
    };
    return on(event, wrap);
  }

  function off(event, fn) {
    const set = listeners.get(event);
    if (set) set.delete(fn);
  }

  function emit(event, payload = null) {
    const set = listeners.get(event);
    if (!set) return 0;
    let count = 0;
    for (const fn of [...set]) {
      fn(payload);
      count++;
    }
    return count;
  }

  function clear() {
    listeners.clear();
  }

  return { on, once, off, emit, clear };
}
