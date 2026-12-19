import assert from "node:assert/strict";
import test from "node:test";
import { createMutationGate, createToggleCoalescer, enqueue, readQueue } from "./mutation.mjs";

test("a second click while the first action is in flight reuses the same request", async () => {
  const gate = createMutationGate();
  let calls = 0;
  const work = () => {
    calls += 1;
    return new Promise((resolve) => setTimeout(() => resolve("saved"), 20));
  };
  const [first, second] = await Promise.all([gate.run("check-in", work), gate.run("check-in", work)]);
  assert.equal(calls, 1);
  assert.equal(first.result, "saved");
  assert.equal(second.result, "saved");
});

test("rapid toggles send only the final value", async () => {
  const sent = [];
  const coalescer = createToggleCoalescer(async (value) => {
    sent.push(value);
    return value;
  }, 20);
  const first = coalescer.push("item-1", true);
  const second = coalescer.push("item-1", false);
  const third = coalescer.push("item-1", true);
  await Promise.all([first, second, third]);
  assert.deepEqual(sent, [true]);
});

test("an older response is marked stale after a newer local change", async () => {
  const gate = createMutationGate();
  const older = gate.mark("task-1");
  gate.mark("task-1");
  assert.equal(gate.isCurrent("task-1", older), false);
});

test("an offline action stays in the queue until it is replayed", () => {
  const memory = new Map();
  const storage = {
    getItem: (key) => memory.get(key) || null,
    setItem: (key, value) => memory.set(key, value),
  };
  enqueue(storage, { path: "/api/employee/attendance/check-in", key: "abc" });
  assert.equal(readQueue(storage).length, 1);
});
