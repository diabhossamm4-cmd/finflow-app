/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#eef2ff',
          100: '#e0e7ff',
          200: '#c7d2fe',
          300: '#a5b4fc',
          400: '#818cf8',
          500: '#6366f1',
          600: '#4f46e5',
          700: '#4338ca',
          800: '#3730a3',
          900: '#312e81',
          950: '#1e1b4b',
        },
        fintech: {
          dark: '#080C14',
          surface: '#0F1626',
          elevated: '#182234',
          border: '#1E293B',
          lightBg: '#F8FAFC',
          lightSurface: '#FFFFFF',
          lightElevated: '#F1F5F9',
          lightBorder: '#E2E8F0',
        },
        brand: {
          dark: '#080C14',
          surface: '#0F1626',
          card: '#182234',
          border: '#1E293B',
          muted: '#94A3B8',
          accent: '#6366F1',
          accentHover: '#4F46E5',
          cyan: '#06B6D4',
          emerald: '#10B981',
          amber: '#F59E0B',
          rose: '#F43F5E',
        }
      },
      borderRadius: {
        '2xl': '16px',
        '3xl': '24px',
        '4xl': '32px',
      }
    },
  },
  plugins: [],
};
