/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/client/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        vault: {
          /* RGB-channel vars -- support Tailwind opacity modifiers (/10, /80, etc.) */
          base: 'rgb(var(--vq-base) / <alpha-value>)',
          elevated: 'rgb(var(--vq-elevated) / <alpha-value>)',
          text: 'rgb(var(--vq-text) / <alpha-value>)',
          muted: 'rgb(var(--vq-text-secondary) / <alpha-value>)',
          dim: 'rgb(var(--vq-text-dim) / <alpha-value>)',
          accent: 'rgb(var(--vq-accent) / <alpha-value>)',
          'accent-hover': 'rgb(var(--vq-accent-hover) / <alpha-value>)',
          /* Full-color vars -- already contain alpha, used directly */
          surface: 'var(--vq-surface)',
          border: 'var(--vq-border)',
          glow: 'var(--vq-accent-glow)',
          /* Static semantic colors */
          success: 'rgb(52, 211, 153)',
          warn: 'rgb(251, 191, 36)',
          error: 'rgb(248, 113, 113)',
        },
      },
      fontFamily: {
        brand: ['Space Grotesk', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace'],
      },
      fontSize: {
        '2xs': ['0.65rem', { lineHeight: '1rem' }],
      },
    },
  },
  plugins: [],
};
