import { useSyncExternalStore } from 'react';

// Movies marked with the heart. They stay on this device, so no account is needed.
const KEY = 'saved-movies';
const MAX = 200;
const EMPTY = [];
const listeners = new Set();
let cache = null;

function read() {
  if (cache) return cache;
  cache = EMPTY;
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(list)) cache = list.filter((m) => m?.id);
  } catch { /* first visit, or storage is blocked */ }
  return cache;
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Another tab changed the list.
window.addEventListener('storage', (e) => {
  if (e.key !== null && e.key !== KEY) return;
  cache = null;
  listeners.forEach((fn) => fn());
});

export const useSaved = () => useSyncExternalStore(subscribe, read);

export function toggleSaved({ id, title, thumbnail, year, genre, translator, parts_count }) {
  const list = read();
  cache = list.some((m) => m.id === id)
    ? list.filter((m) => m.id !== id)
    : [{ id, title, thumbnail, year, genre, translator, parts_count }, ...list].slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch { /* storage is blocked: the list lasts until the page is closed */ }
  listeners.forEach((fn) => fn());
}
