/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./public/**/*.html', './public/js/**/*.js'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#f2f5f9', 100: '#e1e8f0', 200: '#c3d1e0', 300: '#94abc4', 400: '#5f7fa3',
          500: '#3b5f87', 600: '#2a4a6f', 700: '#213c5a', 800: '#182d45', 900: '#10202f', 950: '#0b1622',
        },
      },
      fontSize: { xs: ['12px', '16px'], sm: ['13.5px', '20px'], base: ['15px', '22px'] },
      borderRadius: { DEFAULT: '6px', md: '8px', lg: '10px' },
    },
  },
  plugins: [],
};
