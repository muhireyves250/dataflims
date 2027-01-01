import { useEffect } from 'react';

// Keeps the browser tab and history titles in step with the page. The server writes the same titles
// into the HTML for search engines and link previews (server/seo.js).
const BRAND = 'Agasobanuye Dataflims';
export const HOME_TITLE = `${BRAND} – Filime z'agasobanuye | Translated movies in Kinyarwanda`;
export const cleanTitle = (title) => String(title || '').replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | ${BRAND}` : HOME_TITLE;
  }, [title]);
}
