const views = new Map();
const scrolls = new Map();

export function readView(key, fallback) {
  return views.has(key) ? views.get(key) : fallback;
}

export function writeView(key, value) {
  views.set(key, value);
}

export function readScroll(path) {
  return scrolls.get(path) || 0;
}

export function writeScroll(path, value) {
  scrolls.set(path, value);
}

export function clearViewMemory() {
  views.clear();
  scrolls.clear();
}
