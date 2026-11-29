import assert from "node:assert/strict";
import test from "node:test";
import { cacheKey, canServe, isFresh } from "./cache.mjs";

test("cache keys stay with the signed-in user", () => {
  const ada = cacheKey("ada@example.com", "GET", "/api/hrm/weekly-schedules");
  const ben = cacheKey("ben@example.com", "GET", "/api/hrm/weekly-schedules");
  assert.notEqual(ada, ben);
  assert.equal(ada.startsWith("ada@example.com|"), true);
});

test("stale entries can render while a refresh is due", () => {
  const now = 1_000_000;
  const entry = { freshUntil: now - 1, holdUntil: now + 1, data: { items: [] } };
  assert.equal(canServe(entry, now), true);
  assert.equal(isFresh(entry, now), false);
  assert.equal(canServe(entry, now + 2), false);
});
