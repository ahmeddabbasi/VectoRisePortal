import assert from "node:assert/strict";
import test from "node:test";
import { notificationUi } from "./push.mjs";

test("the prompt stays until permission is granted", () => {
  assert.deepEqual(notificationUi({ supported: true, permission: "default", sessionDismissed: false }), { banner: "default", dialog: true });
  assert.deepEqual(notificationUi({ supported: true, permission: "default", sessionDismissed: true }), { banner: "default", dialog: false });
});

test("a denied browser keeps the banner and hides the dialog", () => {
  assert.deepEqual(notificationUi({ supported: true, permission: "denied" }), { banner: "denied", dialog: false });
});

test("granted permission removes the prompt", () => {
  assert.deepEqual(notificationUi({ supported: true, permission: "granted", subscribed: true }), { banner: "granted", dialog: false });
  assert.deepEqual(notificationUi({ supported: true, permission: "granted", subscribed: false }), { banner: "granted", dialog: false });
});

test("iOS Safari that is not installed explains Add to Home Screen", () => {
  assert.deepEqual(notificationUi({ supported: false, permission: "default", ios: true, installed: false }), { banner: "ios-not-installed", dialog: false });
});

test("an unsupported browser is quiet", () => {
  assert.deepEqual(notificationUi({ supported: false, permission: "default", ios: false }), { banner: "unsupported", dialog: false });
});
