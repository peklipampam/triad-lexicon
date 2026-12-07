/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#0B0F19',
        slatecard: '#131926',
        slateborder: '#232C42',
        accent: '#38BDF8',
        tamil: '#F59E0B',
        turkish: '#F43F5E',
        english: '#38BDF8'
      }
    }
  },
  plugins: []
};
