import assert from "node:assert/strict";
import test from "node:test";
import {
  autoDialog,
  bannerVisible,
  classifyPlatform,
  dialogVisible,
  notificationState,
  notificationStates,
  safeReturnPath,
  shouldRequestPermission,
} from "./platform.mjs";

const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const IPHONE_OLD = "Mozilla/5.0 (iPhone; CPU iPhone OS 15_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/119.0.6045.109 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0.0.0";
const ANDROID_CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const DESKTOP_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const DESKTOP_FIREFOX = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0";

function detect(userAgent, extra = {}) {
  return classifyPlatform({
    userAgent,
    platform: extra.platform || "",
    maxTouchPoints: extra.maxTouchPoints || 0,
    standalone: Boolean(extra.standalone),
    displayMode: extra.displayMode || "browser",
    hasServiceWorker: extra.push !== false,
    hasPushManager: extra.push !== false,
    hasNotification: extra.push !== false,
    permission: extra.permission || "default",
    subscribed: Boolean(extra.subscribed),
  });
}

test("iPhone Safari is iOS and needs the Home Screen", () => {
  const facts = detect(IPHONE_SAFARI, { push: false });
  assert.equal(facts.os, "ios");
  assert.equal(facts.browser, "safari");
  assert.equal(facts.form, "iphone");
  assert.equal(facts.osVersion, 17.4);
  assert.equal(facts.isStandalone, false);
  assert.equal(notificationState(facts), "NEEDS_INSTALL_IOS");
});

test("iPhone standalone can enable notifications", () => {
  const facts = detect(IPHONE_SAFARI, { standalone: true, permission: "default" });
  assert.equal(facts.isStandalone, true);
  assert.equal(notificationState(facts), "CAN_ENABLE");
});

test("iPad requesting the desktop site is still iOS", () => {
  const facts = detect(IPAD_DESKTOP, { platform: "MacIntel", maxTouchPoints: 5, push: false });
  assert.equal(facts.os, "ios");
  assert.equal(facts.form, "ipad");
  assert.equal(facts.browser, "safari");
  assert.equal(facts.osVersion, null);
  assert.equal(notificationState(facts), "NEEDS_INSTALL_IOS");
});

test("iPhone Chrome still needs the Home Screen", () => {
  const facts = detect(IPHONE_CHROME, { push: false });
  assert.equal(facts.os, "ios");
  assert.equal(facts.browser, "chrome");
  assert.equal(notificationState(facts), "NEEDS_INSTALL_IOS");
});

test("an in-app browser is called out before install steps", () => {
  const facts = detect(INSTAGRAM, { push: false });
  assert.equal(facts.inAppBrowser, true);
  assert.equal(facts.browser, "in-app");
  assert.equal(notificationState(facts), "IN_APP_BROWSER");
});

test("Android Chrome and desktop browsers can enable push", () => {
  assert.equal(notificationState(detect(ANDROID_CHROME)), "CAN_ENABLE");
  assert.equal(detect(ANDROID_CHROME).os, "android");
  assert.equal(detect(ANDROID_CHROME).browser, "chrome");
  const chrome = detect(DESKTOP_CHROME);
  assert.equal(chrome.os, "desktop");
  assert.equal(chrome.browser, "chrome");
  assert.equal(notificationState(chrome), "CAN_ENABLE");
  const firefox = detect(DESKTOP_FIREFOX);
  assert.equal(firefox.browser, "firefox");
  assert.equal(notificationState(firefox), "CAN_ENABLE");
});

test("a browser without push support stays quiet", () => {
  const facts = detect(DESKTOP_CHROME, { push: false });
  assert.equal(facts.supportsPush, false);
  assert.equal(notificationState(facts), "UNSUPPORTED");
});

test("iOS below 16.4 asks for an update", () => {
  const facts = detect(IPHONE_OLD, { push: false });
  assert.equal(facts.osVersion, 15.6);
  assert.equal(notificationState(facts), "IOS_TOO_OLD");
});

test("the state function returns exactly one known state for every combination", () => {
  const allowed = new Set(notificationStates());
  const versions = [null, 16.3, 16.4];
  for (const os of ["ios", "android", "desktop", "other"]) {
    for (const isStandalone of [true, false]) {
      for (const supportsPush of [true, false]) {
        for (const permission of ["default", "granted", "denied"]) {
          for (const subscribed of [true, false]) {
            for (const inAppBrowser of [true, false]) {
              for (const osVersion of versions) {
                const state = notificationState({ os, isStandalone, supportsPush, permission, subscribed, inAppBrowser, osVersion });
                assert.equal(allowed.has(state), true, state);
              }
            }
          }
        }
      }
    }
  }
  assert.equal(notificationState({ os: "desktop", supportsPush: true, permission: "denied", subscribed: true, inAppBrowser: false, isStandalone: false, osVersion: null }), "DENIED");
  assert.equal(notificationState({ os: "ios", supportsPush: true, permission: "granted", subscribed: false, inAppBrowser: false, isStandalone: true, osVersion: 16.4 }), "CAN_ENABLE");
  assert.equal(notificationState({ os: "ios", supportsPush: true, permission: "granted", subscribed: true, inAppBrowser: false, isStandalone: true, osVersion: 17.4 }), "ENABLED");
});

test("the native prompt is only requested from a click that can enable", () => {
  assert.equal(shouldRequestPermission("CAN_ENABLE", "click"), true);
  assert.equal(shouldRequestPermission("CAN_ENABLE", "load"), false);
  assert.equal(shouldRequestPermission("CAN_ENABLE", "effect"), false);
  assert.equal(shouldRequestPermission("NEEDS_INSTALL_IOS", "click"), false);
  assert.equal(shouldRequestPermission("DENIED", "click"), false);
  assert.equal(shouldRequestPermission("ENABLED", "click"), false);
  assert.equal(shouldRequestPermission("IN_APP_BROWSER", "click"), false);
});

test("the banner persists until notifications are on and returns if they are blocked", () => {
  assert.equal(bannerVisible("CAN_ENABLE"), true);
  assert.equal(bannerVisible("NEEDS_INSTALL_IOS"), true);
  assert.equal(bannerVisible("ENABLED"), false);
  assert.equal(bannerVisible("DENIED"), true);
  assert.equal(bannerVisible("UNSUPPORTED"), false);
  assert.equal(autoDialog("NEEDS_INSTALL_IOS"), true);
  assert.equal(dialogVisible("NEEDS_INSTALL_IOS", true, false), false);
  assert.equal(dialogVisible("NEEDS_INSTALL_IOS", false, false), true);
  assert.equal(dialogVisible("CAN_ENABLE", true, false), false);
  assert.equal(bannerVisible("CAN_ENABLE"), bannerVisible("CAN_ENABLE"));
});

test("return paths stay inside the portal", () => {
  assert.equal(safeReturnPath("/employee/tasks"), "/employee/tasks");
  assert.equal(safeReturnPath("/login"), null);
  assert.equal(safeReturnPath("//evil.example"), null);
  assert.equal(safeReturnPath("https://example.com"), null);
});
