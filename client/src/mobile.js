// Same width as Tailwind's lg breakpoint, where the site switches to its phone and tablet layout.
export const isMobile = () => window.matchMedia('(max-width: 1023px)').matches;
