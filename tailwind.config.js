/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        burgundy: {
          DEFAULT: '#7A0F2E',
          hover: '#670022',
          container: '#F3E6EA',
          dark: '#400012'
        },
        sand: {
          DEFAULT: '#E8DCC6',
          light: '#F3F0EB',
          dark: '#211B0D'
        },
        canvas: {
          DEFAULT: '#FAF7F2',
          card: '#FFFFFF',
          muted: '#F1F1F1'
        },
        charcoal: {
          DEFAULT: '#2D2D2D',
          muted: '#5F5E5E',
          soft: '#858380'
        },
        outline: {
          DEFAULT: '#C8C6C2',
          variant: '#E5E2DD'
        },
        mfg: {
          success: '#24865B',
          'success-bg': '#E6F4ED',
          warning: '#D99A32',
          'warning-bg': '#FFEEDC',
          error: '#C74747',
          'error-bg': '#FFEDEB',
        },
        'on-success-container': '#003822',
        'on-warning-container': '#442B00',
        'on-error-container': '#68000E',
      },
      fontFamily: {
        sans: ['"Instrument Sans"', '"Cairo"', 'system-ui', 'sans-serif'],
        heading: ['"Manrope"', '"Cairo"', 'system-ui', 'sans-serif'],
        mono: ['"Fragment Mono"', '"Cairo"', 'monospace'],
        arabic: ['"Cairo"', 'system-ui', 'sans-serif']
      },
      boxShadow: {
        'subtle': '0 4px 16px rgba(45, 45, 45, 0.05)',
        'elevated': '0 10px 28px -6px rgba(45, 45, 45, 0.08), 0 4px 12px rgba(45, 45, 45, 0.04)',
        'cad': '0 0 0 1px #E5E2DD, 0 4px 20px rgba(45, 45, 45, 0.05)'
      },
      transitionTimingFunction: {
        'cad': 'cubic-bezier(0.2, 0, 0, 1)',
      },
      animation: {
        'scan': 'scan 2.8s cubic-bezier(0.2, 0, 0, 1) infinite',
      },
      keyframes: {
        scan: {
          '0%, 100%': { transform: 'translateY(-100%)', opacity: '0.2' },
          '50%': { transform: 'translateY(400%)', opacity: '0.9' }
        }
      }
    },
  },
  plugins: [],
}
