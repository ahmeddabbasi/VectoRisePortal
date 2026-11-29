export const ATTEMPT_TIMEOUT_MS = 10_000;
export const RETRY_BUDGET_MS = 90_000;
export const RETRY_DELAYS_MS = [1000, 2000, 3000, 5000];

const FINAL_STATUSES = new Set([400, 401, 403, 404, 409, 422, 429]);

export function retryDelay(attempt, random = Math.random) {
  const base = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
  return base + Math.floor(random() * 250);
}

export function shouldRetryStatus(status, idempotent) {
  if (FINAL_STATUSES.has(status)) return false;
  if (status === 502 || status === 503) return true;
  if (status === 504) return Boolean(idempotent);
  return false;
}

export function shouldRetryError(error, idempotent) {
  if (!error) return false;
  if (error.name === "AbortError") return Boolean(idempotent);
  return error instanceof TypeError;
}

export async function runWithRetry(attempt, options = {}) {
  const idempotent = Boolean(options.idempotent);
  const now = options.now || (() => Date.now());
  const sleep = options.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const budget = options.budget ?? RETRY_BUDGET_MS;
  const random = options.random || Math.random;
  const started = now();
  let count = 0;
  while (true) {
    if (budget - (now() - started) <= 0) {
      const error = new Error("budget");
      error.code = "retry-budget";
      throw error;
    }
    let retry = false;
    try {
      const result = await attempt();
      if (result && typeof result.status === "number" && shouldRetryStatus(result.status, idempotent)) retry = true;
      else return result;
    } catch (error) {
      if (!shouldRetryError(error, idempotent)) throw error;
      retry = true;
    }
    if (!retry) return undefined;
    const wait = retryDelay(count, random);
    count += 1;
    if (now() + wait - started > budget) {
      const error = new Error("budget");
      error.code = "retry-budget";
      throw error;
    }
    await sleep(wait);
  }
}

export function createSharedWake() {
  let pending = null;
  let runs = 0;
  return {
    runs: () => runs,
    start(run) {
      if (!pending) {
        runs += 1;
        pending = Promise.resolve()
          .then(run)
          .finally(() => {
            pending = null;
          });
      }
      return pending;
    },
  };
}
