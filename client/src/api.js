export async function api(path, options = {}) {
  const isForm = options.body instanceof FormData;
  const res = await fetch(path, {
    credentials: 'include',
    headers: isForm ? options.headers : { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
    body: isForm ? options.body : options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch((err) => {
    // A good answer that was cut off (for example by a reload) is a failure, never an empty result.
    if (res.ok) throw err;
    return {};
  });
  if (!res.ok) {
    const err = new Error(data.message || data.error || 'Request failed');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  if (options.method && CHANGES_WHAT_VISITORS_SEE.test(path)) forget();
  return data;
}

// Data already fetched stays in memory, so going back shows it at once.
const cache = new Map();

// A copy is also kept so that a reload shows the page at once while the latest data loads behind it.
// Pages that are the same for everyone stay on the device. Lists and movie pages, which can depend on the
// visitor's plan, last only as long as the tab and are cleared on signing in or out.
const SAVED_ON_DEVICE = /^\/api\/(home|browse|config|genres)$/;
const SAVED_IN_TAB = /^\/api\/movies(\?|\/\d+(\/comments)?$)/;
const savedKey = (path) => `page:${path}`;

// Reading storage can itself throw when the browser blocks it, so callers keep this inside try.
function storeFor(path) {
  if (SAVED_ON_DEVICE.test(path)) return localStorage;
  if (SAVED_IN_TAB.test(path)) return sessionStorage;
  return null;
}

function readSaved(path) {
  try {
    return JSON.parse(storeFor(path)?.getItem(savedKey(path)) ?? 'null') ?? undefined;
  } catch {
    return undefined;
  }
}

function writeSaved(path, data) {
  try {
    storeFor(path)?.setItem(savedKey(path), JSON.stringify(data));
  } catch { /* storage is full or blocked: the next visit simply loads normally */ }
}

const CHANGES_WHAT_VISITORS_SEE = /^\/api\/(admin|login|logout|register|subscribe)\b/;

// What is already fetched for this path, if anything. Lets a page draw its first frame complete.
export function peek(path) {
  return cache.get(path)?.data ?? readSaved(path);
}

// Fetches a path once. Parts of a page asking for the same thing share one request; failures are not kept.
export function load(path) {
  const hit = cache.get(path);
  if (hit) return hit.promise;
  const entry = {};
  entry.promise = api(path).then(
    (data) => {
      entry.data = data;
      writeSaved(path, data);
      return data;
    },
    (err) => {
      if (cache.get(path) === entry) cache.delete(path);
      // No connection or a server fault: keep showing the saved copy. A clear "no" (a removed movie) is passed on.
      const saved = err.status < 500 ? undefined : readSaved(path);
      if (saved) return saved;
      throw err;
    },
  );
  cache.set(path, entry);
  return entry.promise;
}

export function remember(path, data) {
  cache.set(path, { data, promise: Promise.resolve(data) });
  writeSaved(path, data);
}

export function forget() {
  cache.clear();
  try {
    for (const store of [localStorage, sessionStorage]) {
      Object.keys(store).filter((key) => key.startsWith(savedKey(''))).forEach((key) => store.removeItem(key));
    }
  } catch { /* nothing was saved */ }
}
