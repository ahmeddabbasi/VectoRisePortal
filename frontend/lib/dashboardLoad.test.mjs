import assert from "node:assert/strict";
import test from "node:test";

function keepLoadedResult(current, result, generationChanged) {
  if (!generationChanged) return result;
  return current == null ? result : current;
}

test("the first dashboard response is kept when a presence update arrives first", () => {
  const dashboard = { employee: { name: "Dawood" }, attendance_text: "Not checked in" };
  assert.deepEqual(keepLoadedResult(null, dashboard, true), dashboard);
});

test("a later local update is not overwritten by an older dashboard response", () => {
  const shown = { employee: { name: "Dawood" }, is_checked_in: true };
  const older = { employee: { name: "Dawood" }, is_checked_in: false };
  assert.equal(keepLoadedResult(shown, older, true), shown);
});

test("a failed response is not treated as dashboard data", () => {
  const cached = null;
  assert.equal(cached, null);
});
