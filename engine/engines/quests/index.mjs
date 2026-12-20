/**
 * Moonskai Quest & Objective Graph Engine (v0.4)
 * Data-driven quest tracker with progress counters and signal notifications.
 */
export function createQuestEngine(signals = null) {
  const quests = new Map();

  function register(quest) {
    quests.set(quest.id, {
      id: quest.id,
      title: quest.title,
      description: quest.description || '',
      target: quest.target || 1,
      progress: quest.progress || 0,
      completed: Boolean(quest.completed)
    });
  }

  function setProgress(id, value) {
    const q = quests.get(id);
    if (!q || q.completed) return q;
    q.progress = Math.min(q.target, value);
    if (q.progress >= q.target) {
      q.completed = true;
      if (signals) signals.emit('quest:completed', q);
    } else if (signals) {
      signals.emit('quest:updated', q);
    }
    return q;
  }

  function complete(id) {
    const q = quests.get(id);
    if (!q) return null;
    return setProgress(id, q.target);
  }

  function getAll() {
    return [...quests.values()];
  }

  return { register, setProgress, complete, getAll };
}
