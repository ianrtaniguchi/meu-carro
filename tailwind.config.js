/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        gh: {
          bg: '#0d1117',
          surface: '#161b22',
          elevated: '#21262d',
          border: '#30363d',
          text: '#e6edf3',
          muted: '#8b949e',
          blue: '#58a6ff',
          blueBtn: '#1f6feb',
          green: '#3fb950',
          greenBtn: '#238636',
          yellow: '#d29922',
          red: '#f85149',
          purple: '#bc8cff',
        }
      }
    },
  },
  plugins: [],
}
