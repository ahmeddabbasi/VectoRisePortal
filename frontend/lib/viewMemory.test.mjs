import assert from "node:assert/strict";
import test from "node:test";
import { clearViewMemory, readScroll, readView, writeScroll, writeView } from "./viewMemory.mjs";

test("filters and scroll survive a route change and clear on logout", () => {
  writeView("evaluations", { search: "Ada", page: 2 });
  writeScroll("/admin/evaluations", 240);
  assert.deepEqual(readView("evaluations", { search: "", page: 0 }), { search: "Ada", page: 2 });
  assert.equal(readScroll("/admin/evaluations"), 240);
  clearViewMemory();
  assert.deepEqual(readView("evaluations", { search: "", page: 0 }), { search: "", page: 0 });
  assert.equal(readScroll("/admin/evaluations"), 0);
});
