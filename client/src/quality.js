// The three versions of a video. MID is the main video. MID and LOW are free for everyone, no account needed;
// HD is for VIP members. The ids match server/helpers.js.
export const QUALITIES = [
  { id: 'hd', label: 'HD', vip: true },
  { id: 'mid', label: 'MID' },
  { id: 'low', label: 'LOW' },
];

export function sizeLabel(mb) {
  return mb >= 1000 ? `${Number((mb / 1000).toFixed(1))} GB` : `${mb} MB`;
}

// The viewer's last choice, kept on the device and used again for the next movie.
const KEY = 'quality';
export function savedQuality() {
  try {
    const id = localStorage.getItem(KEY);
    return QUALITIES.some((q) => q.id === id) ? id : 'mid';
  } catch {
    return 'mid';
  }
}
export function saveQuality(id) {
  try {
    localStorage.setItem(KEY, id);
  } catch { /* storage is blocked: the choice lasts until the page closes */ }
}

// Admin form fields. MID's link is the form's main video link, so only its size is here.
export const emptyQualities = { link_hd: '', link_low: '', mb_hd: '', mb_mid: '', mb_low: '' };
export const qualityFields = (row) => Object.fromEntries(Object.keys(emptyQualities).map((key) => [key, row[key] || '']));
