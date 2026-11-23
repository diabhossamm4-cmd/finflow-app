/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          500: '#0284c7',
          600: '#0369a1',
          700: '#075985',
          900: '#0c4a6e',
        },
        brand: {
          dark: '#0F172A',
          card: '#1E293B',
          accent: '#3B82F6',
          emerald: '#10B981',
          crimson: '#EF4444',
        }
      }
    },
  },
  plugins: [],
};
