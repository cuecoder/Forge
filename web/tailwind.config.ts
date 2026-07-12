import type { Config } from 'tailwindcss'

// Forge — "Lakehouse" design system, matched to databricks.com's real tokens
// (extracted from their production CSS: brand red #FF3621, navy-teal ink
// #1B3139, warm cream surfaces, soft navy-tinted shadows — NOT a dark theme,
// NOT a multi-hue gradient). All product UI reads these tokens; flip a value
// here and it cascades across the whole app. Never hardcode hex in
// components — the `lint:tokens` gate fails the build if you do.
const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Lava — the single brand accent, used sparingly (primary CTA,
        // links, focus, active nav). Not a gradient source.
        brand: {
          DEFAULT: '#FF3621',
          hover: '#EB1600',
          muted: '#FDECEA',
        },
        ink: {
          DEFAULT: '#FF3621',
          hover: '#EB1600',
        },
        fg: {
          primary: '#1B3139',
          secondary: '#5A6F77',
          tertiary: '#86989E',
          inverse: '#FFFFFF',
          brand: '#EB1600',
        },
        surface: {
          page: '#F9F7F4',
          DEFAULT: '#FFFFFF',
          sidebar: '#F9F7F4',
          raised: '#EEEDE9',
        },
        border: {
          DEFAULT: '#DCE0E2',
          strong: '#C4CCD6',
          card: '#DCE0E2',
        },
        success: {
          DEFAULT: '#00A972',
          bg: '#E7F7F0',
        },
        warning: {
          DEFAULT: '#B45309',
          bg: '#FFF6E5',
        },
        danger: {
          DEFAULT: '#BD2B26',
          hover: '#801C17',
          bg: '#FDECEA',
        },
        info: {
          DEFAULT: '#2684FF',
          bg: '#EAF2FF',
        },
        'ai-gen': {
          DEFAULT: '#2684FF',
          bg: '#EAF2FF',
        },
        // Dark contrast band — databricks alternates light sections with a
        // deep navy band (nav dark mode, "platform" section, stats). Use
        // `dark-*` utilities only for full-bleed section wrappers, never for
        // individual product cards.
        dark: {
          bg: '#1B3139',
          surface: '#22323B',
          border: 'rgba(255,255,255,0.08)',
          text: '#FFFFFF',
          'text-secondary': '#90A5B1',
          accent: '#FF9E94',
        },
      },
      fontFamily: {
        // Hubot Sans is Databricks' proprietary display face; DM Sans is
        // their own public fallback (confirmed in their CSS font stack), so
        // we use it directly rather than hotlink their private font file.
        sans: ['DM Sans', 'Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        display: ['DM Sans', 'Inter', 'sans-serif'],
        mono: ['DM Mono', 'JetBrains Mono', 'Fira Code', 'monospace'],
      },
      fontSize: {
        xs: ['11px', { lineHeight: '1.5' }],
        sm: ['13px', { lineHeight: '1.6' }],
        base: ['14px', { lineHeight: '1.6' }],
        md: ['15px', { lineHeight: '1.5' }],
        lg: ['18px', { lineHeight: '1.4' }],
        xl: ['22px', { lineHeight: '1.3' }],
        '2xl': ['28px', { lineHeight: '1.2' }],
        '3xl': ['40px', { lineHeight: '1.1', letterSpacing: '-0.015em' }],
        '4xl': ['56px', { lineHeight: '1.04', letterSpacing: '-0.02em' }],
      },
      borderRadius: {
        sm: '4px',
        md: '6px',
        lg: '8px',
        xl: '12px',
        '2xl': '16px',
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
        16: '64px',
        20: '80px',
        24: '96px',
      },
      boxShadow: {
        // Soft, navy-tinted, layered — matches databricks' own card/mock
        // shadow stack (rgba(27,49,57,...)), not a black drop shadow.
        card: '0 1px 2px rgba(27,49,57,0.06), 0 1px 3px rgba(27,49,57,0.05)',
        'card-hover': '0 4px 12px rgba(27,49,57,0.10), 0 2px 4px rgba(27,49,57,0.06)',
        modal: '0 20px 30px rgba(27,49,57,0.15), 0 8px 16px rgba(27,49,57,0.08)',
        focus: '0 0 0 3px rgba(255,54,33,0.20)',
        'focus-danger': '0 0 0 3px rgba(189,43,38,0.20)',
        mock: '0 72px 52px rgba(27,49,57,.07), 0 32px 20px rgba(27,49,57,.05), 0 16px 12px rgba(27,49,57,.04), 0 9px 6.5px rgba(27,49,57,.04), 0 4px 4px rgba(27,49,57,.04), 0 2px 1.5px rgba(27,49,57,.02)',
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
