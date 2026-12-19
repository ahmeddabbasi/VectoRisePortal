export function newIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `k-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createMutationGate() {
  const inflight = new Map();
  const sequence = new Map();
  return {
    busy(key) {
      return inflight.has(key);
    },
    async run(key, work) {
      if (inflight.has(key)) return inflight.get(key);
      const mine = (sequence.get(key) || 0) + 1;
      sequence.set(key, mine);
      const pending = Promise.resolve()
        .then(work)
        .then((result) => ({ result, stale: sequence.get(key) !== mine }))
        .finally(() => {
          if (inflight.get(key) === pending) inflight.delete(key);
        });
      inflight.set(key, pending);
      return pending;
    },
    latest(key) {
      return sequence.get(key) || 0;
    },
    mark(key) {
      const mine = (sequence.get(key) || 0) + 1;
      sequence.set(key, mine);
      return mine;
    },
    isCurrent(key, mine) {
      return sequence.get(key) === mine;
    },
  };
}

export function createToggleCoalescer(send, waitMs = 180) {
  const timers = new Map();
  const latest = new Map();
  return {
    push(key, value) {
      latest.set(key, value);
      const previous = timers.get(key);
      if (previous) {
        clearTimeout(previous.timer);
        previous.resolve(value);
      }
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          timers.delete(key);
          const finalValue = latest.get(key);
          Promise.resolve(send(finalValue)).then(resolve, reject);
        }, waitMs);
        timers.set(key, { timer, resolve });
      });
    },
  };
}

const QUEUE_KEY = "portal_mutation_queue";

export function readQueue(storage) {
  try {
    return JSON.parse(storage.getItem(QUEUE_KEY) || "[]");
  } catch {
    return [];
  }
}

export function writeQueue(storage, rows) {
  storage.setItem(QUEUE_KEY, JSON.stringify(rows.slice(-40)));
}

export function enqueue(storage, item) {
  const rows = readQueue(storage);
  rows.push(item);
  writeQueue(storage, rows);
  return rows;
}
