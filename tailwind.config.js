/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Instrument Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: { DEFAULT: '#241B33', soft: '#4A4160', mute: '#7C7592' },
        plum: { 50: '#F7F1FA', 100: '#EBDDF2', 200: '#D6BBE5', 400: '#9B5CB8', 600: '#6B2F8A', 700: '#552470', 800: '#411B56' },
        paper: '#F5F3F8',
        mint: { 50: '#E9F7F1', 100: '#CDEEDF', 600: '#1C8A63', 700: '#146B4C' },
      },
      borderRadius: { xl2: '1.125rem' },
      boxShadow: { card: '0 1px 2px rgba(36,27,51,.06), 0 4px 14px -6px rgba(36,27,51,.10)' },
    },
  },
  plugins: [],
};
