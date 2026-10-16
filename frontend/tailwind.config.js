/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        receipt: '#F4F1EA',
        brutalBlack: '#111111',
        neonLime: '#D4FF00',
        neonOrange: '#FF4D00',
        neonAmber: '#FFB800',
        neonGreen: '#00E599',
        paperYellow: '#FFF8D6'
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        'mono-tech': ['"JetBrains Mono"', 'monospace']
      }
    },
  },
  plugins: [],
}
