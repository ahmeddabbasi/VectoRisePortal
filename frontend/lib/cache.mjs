export function cacheKey(owner, method, path) {
  return `${String(owner || "anonymous")}|${method}|${path}`;
}

export function canServe(entry, now) {
  return Boolean(entry && entry.holdUntil > now);
}

export function isFresh(entry, now) {
  return Boolean(entry && entry.freshUntil > now);
}
