// Where the visitor stopped in each video, kept on this device so no account is needed.
// Only direct video files report their time; a Google Drive player keeps it to itself.
const KEY = 'watched';
const MAX = 100;
const MIN_SECONDS = 10; // less than this is not worth continuing
const DONE = 0.95; // past this the movie counts as finished

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

// key is "<movie>-<part>", as the player names its videos.
export const watchedTime = (key) => Number(read()[key]?.time) || 0;

export function saveWatched(key, time, length) {
  const all = read();
  if (time >= MIN_SECONDS && time < length * DONE) all[key] = { time: Math.floor(time), at: Date.now() };
  else if (all[key]) delete all[key];
  else return;
  const newest = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(newest)));
  } catch { /* storage is full or blocked: the movie simply starts from the beginning next time */ }
}

// The part of this movie that was watched last, if it was left unfinished.
export function lastPart(movieId) {
  const mine = Object.entries(read()).filter(([key]) => key.startsWith(`${movieId}-`));
  return mine.sort((a, b) => b[1].at - a[1].at)[0]?.[0].split('-')[1] || '';
}
