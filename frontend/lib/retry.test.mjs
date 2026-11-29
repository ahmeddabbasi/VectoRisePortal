import assert from "node:assert/strict";
import test from "node:test";
import { createSharedWake, retryDelay, runWithRetry, shouldRetryError, shouldRetryStatus } from "./retry.mjs";

test("a wrong password status is not retried", () => {
  assert.equal(shouldRetryStatus(401, true), false);
  assert.equal(shouldRetryStatus(400, true), false);
  assert.equal(shouldRetryStatus(422, false), false);
});

test("gateway failures retry and timeouts retry only when the call is safe", () => {
  assert.equal(shouldRetryStatus(502, false), true);
  assert.equal(shouldRetryStatus(503, false), true);
  assert.equal(shouldRetryStatus(504, false), false);
  assert.equal(shouldRetryStatus(504, true), true);
  assert.equal(shouldRetryError(Object.assign(new Error("aborted"), { name: "AbortError" }), false), false);
  assert.equal(shouldRetryError(Object.assign(new Error("aborted"), { name: "AbortError" }), true), true);
  assert.equal(shouldRetryError(new TypeError("Failed to fetch"), false), true);
});

test("backoff grows then stays at five seconds", () => {
  const random = () => 0;
  assert.equal(retryDelay(0, random), 1000);
  assert.equal(retryDelay(1, random), 2000);
  assert.equal(retryDelay(2, random), 3000);
  assert.equal(retryDelay(3, random), 5000);
  assert.equal(retryDelay(8, random), 5000);
});

test("network failures are retried until one succeeds", async () => {
  let calls = 0;
  const result = await runWithRetry(async () => {
    calls += 1;
    if (calls < 3) throw new TypeError("Failed to fetch");
    return { status: 200 };
  }, { idempotent: false, sleep: async () => {}, random: () => 0 });
  assert.equal(result.status, 200);
  assert.equal(calls, 3);
});

test("a 401 is returned without another attempt", async () => {
  let calls = 0;
  const result = await runWithRetry(async () => {
    calls += 1;
    return { status: 401 };
  }, { idempotent: true, sleep: async () => {} });
  assert.equal(result.status, 401);
  assert.equal(calls, 1);
});

test("the retry budget stops a request that keeps failing", async () => {
  let clock = 0;
  let calls = 0;
  await assert.rejects(
    () => runWithRetry(async () => {
      calls += 1;
      throw new TypeError("Failed to fetch");
    }, {
      idempotent: true,
      now: () => clock,
      sleep: async (ms) => { clock += ms; },
      random: () => 0,
      budget: 9000,
    }),
    (error) => error.code === "retry-budget",
  );
  assert.equal(calls, 4);
});

test("one shared warm-up is used by overlapping requests", async () => {
  const wake = createSharedWake();
  let calls = 0;
  const run = () => new Promise((resolve) => {
    calls += 1;
    setTimeout(resolve, 20);
  });
  await Promise.all([wake.start(run), wake.start(run), wake.start(run)]);
  assert.equal(calls, 1);
  assert.equal(wake.runs(), 1);
});
