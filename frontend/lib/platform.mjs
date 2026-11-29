const STATES = ["ENABLED", "CAN_ENABLE", "NEEDS_INSTALL_IOS", "IOS_TOO_OLD", "DENIED", "UNSUPPORTED", "IN_APP_BROWSER"];

const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|FB4A|LinkedInApp|WhatsApp|Line\/|TikTok|Musical_ly|Snapchat|Twitter|MicroMessenger|Pinterest|GSA\//i;

export function notificationStates() {
  return STATES.slice();
}

export function parseOsVersion(userAgent) {
  const match = /(?:iPhone OS|CPU OS|CPU iPhone OS)\s(\d+)[_.](\d+)/.exec(String(userAgent || ""));
  if (!match) return null;
  return Number(`${match[1]}.${match[2]}`);
}

export function classifyPlatform(input = {}) {
  const userAgent = String(input.userAgent || "");
  const touch = Number(input.maxTouchPoints || 0);
  const platform = String(input.platform || "");
  const iphone = /iPhone|iPod/.test(userAgent);
  const ipad = /iPad/.test(userAgent) || ((platform === "MacIntel" || /Macintosh/.test(userAgent)) && touch > 1);
  const ios = iphone || ipad;
  const android = /Android/i.test(userAgent) && !ios;
  const inAppBrowser = IN_APP.test(userAgent);
  let os = "other";
  if (ios) os = "ios";
  else if (android) os = "android";
  else if (/Windows|Macintosh|Mac OS X|Linux|CrOS|X11/i.test(userAgent)) os = "desktop";

  let browser = "other";
  if (inAppBrowser) browser = "in-app";
  else if (/Edg\//.test(userAgent)) browser = "edge";
  else if (/Firefox|FxiOS/.test(userAgent)) browser = "firefox";
  else if (/CriOS|Chrome\//.test(userAgent)) browser = "chrome";
  else if (/Safari\//.test(userAgent)) browser = "safari";

  const permission = input.permission === "granted" || input.permission === "denied" ? input.permission : "default";
  return {
    os,
    osVersion: ios ? parseOsVersion(userAgent) : null,
    browser,
    form: ipad ? "ipad" : iphone ? "iphone" : android ? "android" : os === "desktop" ? "desktop" : "other",
    inAppBrowser,
    isStandalone: Boolean(input.standalone) || input.displayMode === "standalone",
    supportsPush: Boolean(input.hasServiceWorker && input.hasPushManager && input.hasNotification),
    permission,
    subscribed: Boolean(input.subscribed),
  };
}

export function notificationState(facts) {
  if (facts.inAppBrowser) return "IN_APP_BROWSER";
  if (facts.os === "ios" && facts.osVersion != null && facts.osVersion < 16.4) return "IOS_TOO_OLD";
  if (facts.os === "ios" && !facts.isStandalone) return "NEEDS_INSTALL_IOS";
  if (!facts.supportsPush) return "UNSUPPORTED";
  if (facts.permission === "denied") return "DENIED";
  if (facts.permission === "granted" && facts.subscribed) return "ENABLED";
  return "CAN_ENABLE";
}

export function shouldRequestPermission(state, source) {
  return source === "click" && state === "CAN_ENABLE";
}

export function bannerVisible(state) {
  return state === "NEEDS_INSTALL_IOS" || state === "IOS_TOO_OLD" || state === "DENIED" || state === "CAN_ENABLE" || state === "IN_APP_BROWSER";
}

export function autoDialog(state) {
  return state === "NEEDS_INSTALL_IOS" || state === "IN_APP_BROWSER" || state === "CAN_ENABLE";
}

export function dialogVisible(state, sessionDismissed, forced) {
  if (forced) return state !== "ENABLED";
  if (sessionDismissed) return false;
  return autoDialog(state);
}

export function deviceLabel(facts) {
  if (facts.form === "iphone") return "iPhone";
  if (facts.form === "ipad") return "iPad";
  if (facts.os === "android") return "Android";
  if (facts.os === "desktop" && facts.browser === "firefox") return "Desktop Firefox";
  if (facts.os === "desktop" && facts.browser === "safari") return "Desktop Safari";
  if (facts.os === "desktop" && facts.browser === "edge") return "Desktop Edge";
  if (facts.os === "desktop") return "Desktop";
  return "This device";
}

export function installSteps(facts) {
  const share = facts.form === "ipad"
    ? "Tap the Share button in the top toolbar."
    : facts.browser === "chrome"
      ? "Tap the Share icon at the top of Chrome."
      : "Tap the Share button in the bottom toolbar.";
  return [
    share,
    "Scroll down and tap Add to Home Screen.",
    "Tap Add.",
    "Open VectoRise from the new Home Screen icon, sign in, and tap Enable notifications.",
  ];
}

export function deniedSteps(facts) {
  if (facts.os === "ios") {
    return [
      "Open Settings on your iPhone or iPad.",
      "Tap Notifications, then VectoRise.",
      "Turn Allow Notifications on.",
      "Come back here and tap I've turned it on.",
    ];
  }
  if (facts.browser === "safari") {
    return [
      "Open Safari Settings.",
      "Choose Websites, then Notifications.",
      "Allow this site.",
      "Come back here and tap I've turned it on.",
    ];
  }
  if (facts.browser === "firefox") {
    return [
      "Click the lock icon beside the address.",
      "Open the permission settings for this site.",
      "Set Notifications to Allow.",
      "Come back here and tap I've turned it on.",
    ];
  }
  if (facts.os === "android") {
    return [
      "Open the browser menu.",
      "Tap Settings, then Site settings, then Notifications.",
      "Find this site and choose Allow.",
      "Come back here and tap I've turned it on.",
    ];
  }
  return [
    "Click the lock icon beside the address.",
    "Open Site settings.",
    "Set Notifications to Allow.",
    "Come back here and tap I've turned it on.",
  ];
}

export function inAppAdvice(facts) {
  if (facts.os === "android") return "Open this page in Chrome to turn on notifications.";
  if (facts.os === "ios") return "Open this page in Safari, then add VectoRise to your Home Screen.";
  return "Open this page in Chrome or Safari to turn on notifications.";
}

export function safeReturnPath(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || value.startsWith("/login")) return null;
  return value;
}
