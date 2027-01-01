import plugin from 'tailwindcss/plugin';

// Site colours and font. Styles are built with the site, so a page opens already styled.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#2463bd',
        dark: '#0b1018',
        ink: '#0b1018',
        signal: '#2463bd',
        gold: '#f5c518', // star ratings only
        brand: { DEFAULT: '#2463bd', dark: '#1d539f', light: '#8fbcec' }, // buttons and current items; light is for text and icons
        // Greys with blue in them, so panels match the background.
        zinc: { 50: '#f7f9fb', 100: '#eef1f5', 200: '#e4e9f0', 300: '#d2d9e3', 400: '#b4becc', 500: '#9eaabb', 600: '#8592a5', 700: '#3d4a5d', 800: '#273345', 900: '#1b2534', 950: '#131b27' },
      },
      fontFamily: {
        sans: ['Outfit', 'system-ui', 'sans-serif'],
        display: ['Outfit', 'sans-serif'],
      },
    }
  },
  // short: a phone held sideways.
  plugins: [plugin(({ addVariant }) => addVariant('short', '@media (orientation: landscape) and (max-height: 500px)'))],
}
