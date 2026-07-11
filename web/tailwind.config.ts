import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#6366F1',
          hover: '#4F52D3',
          muted: '#EEF2FF',
        },
        ink: {
          DEFAULT: '#1A1A1A',
          hover: '#2D2D2D',
        },
        fg: {
          primary: '#1A1A1A',
          secondary: '#6B7280',
          tertiary: '#9CA3AF',
          inverse: '#FFFFFF',
          brand: '#4F52D3',
        },
        surface: {
          page: '#F5F5F5',
          DEFAULT: '#FFFFFF',
          sidebar: '#FAFAFA',
          raised: '#F0F0F0',
        },
        border: {
          DEFAULT: '#E5E7EB',
          strong: '#D1D5DB',
          card: '#E4E4E1',
        },
        success: {
          DEFAULT: '#059669',
          bg: '#ECFDF5',
        },
        warning: {
          DEFAULT: '#B45309',
          bg: '#FFFBEB',
        },
        danger: {
          DEFAULT: '#DC2626',
          hover: '#B91C1C',
          bg: '#FEF2F2',
        },
        info: {
          DEFAULT: '#2563EB',
          bg: '#EFF6FF',
        },
        'ai-gen': {
          DEFAULT: '#7C3AED',
          bg: '#F5F3FF',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Cascadia Code', 'monospace'],
      },
      fontSize: {
        xs: ['11px', { lineHeight: '1.5' }],
        sm: ['13px', { lineHeight: '1.6' }],
        base: ['14px', { lineHeight: '1.6' }],
        md: ['15px', { lineHeight: '1.5' }],
        lg: ['18px', { lineHeight: '1.4' }],
        xl: ['22px', { lineHeight: '1.3' }],
        '2xl': ['28px', { lineHeight: '1.2' }],
      },
      borderRadius: {
        sm: '4px',
        md: '8px',
        lg: '10px',
        xl: '12px',
        pill: '9999px',
      },
      spacing: {
        1: '4px',
        2: '8px',
        3: '12px',
        4: '16px',
        5: '20px',
        6: '24px',
        8: '32px',
        10: '40px',
        12: '48px',
      },
      boxShadow: {
        card: '0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)',
        'card-hover': '0 3px 8px rgba(0,0,0,0.09)',
        modal: '0 8px 32px rgba(0,0,0,0.12)',
        focus: '0 0 0 3px rgba(99,102,241,0.20)',
        'focus-danger': '0 0 0 3px rgba(220,38,38,0.20)',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.8s infinite linear',
        'slide-up': 'slide-up 0.2s ease forwards',
        'fade-in': 'fade-in 0.15s ease forwards',
      },
    },
  },
  plugins: [],
}

export default config
