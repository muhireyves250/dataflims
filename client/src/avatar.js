// A translator photo that fails to load (deleted file, bad connection) shows their initials instead of a broken image.
function initials(name = '') {
  const words = name.replace(/^vj\.?\s+/i, '').split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || name || '?').slice(0, 2)).toUpperCase();
}

export function initialsAvatar(name) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#dc2626"/><stop offset="1" stop-color="#7f1d1d"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><text x="32" y="33" dominant-baseline="middle" text-anchor="middle" font-family="Arial,sans-serif" font-size="24" font-weight="700" fill="#fff">${initials(name)}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function photoFallback(name) {
  return (e) => {
    const img = e.currentTarget;
    if (img.dataset.fallback) return;
    img.dataset.fallback = '1';
    img.src = initialsAvatar(name);
  };
}
