export function notificationUi(input) {
  const supported = Boolean(input.supported);
  const permission = input.permission || "default";
  if (!supported && !(input.ios && !input.installed)) return { banner: "unsupported", dialog: false };
  if (permission === "granted") return { banner: "granted", dialog: false };
  if (input.ios && !input.installed) return { banner: "ios-not-installed", dialog: false };
  if (permission === "denied") return { banner: "denied", dialog: false };
  return { banner: "default", dialog: !input.sessionDismissed };
}
