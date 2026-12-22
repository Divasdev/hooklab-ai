import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Channel variables plus <alpha-value> let opacity modifiers work
      // (bg-amber/10, border-cyan/40) while the theme can still be swapped.
      colors: {
        bg: 'rgb(var(--bg-rgb) / <alpha-value>)',
        surface: 'rgb(var(--surface-rgb) / <alpha-value>)',
        'surface-elevated': 'rgb(var(--surface-elevated-rgb) / <alpha-value>)',
        amber: 'rgb(var(--accent-amber-rgb) / <alpha-value>)',
        cyan: 'rgb(var(--accent-cyan-rgb) / <alpha-value>)',
        primary: 'rgb(var(--text-primary-rgb) / <alpha-value>)',
        secondary: 'rgb(var(--text-secondary-rgb) / <alpha-value>)',
        red: 'rgb(var(--accent-error-rgb) / <alpha-value>)',
        muted: 'rgb(var(--text-muted-rgb) / <alpha-value>)',
        border: 'rgb(var(--border-rgb) / <alpha-value>)',
      },
      fontFamily: {
        display: ['Space Grotesk', 'Inter', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['IBM Plex Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        panel: 'var(--shadow-panel)',
        cyan: 'var(--shadow-cyan)',
        amber: 'var(--shadow-amber)',
        'amber-vivid': 'var(--shadow-amber-vivid)',
      },
      keyframes: {
        cardIn: {
          '0%': {
            opacity: '0',
            transform: 'translateY(20px) scale(0.97)',
            filter: 'blur(4px)',
          },
          '100%': {
            opacity: '1',
            transform: 'translateY(0) scale(1)',
            filter: 'blur(0)',
          },
        },
        drawLine: {
          '0%': { strokeDashoffset: '260' },
          '100%': { strokeDashoffset: '0' },
        },
        skeletonShimmer: {
          '0%': { opacity: '0.35' },
          '50%': { opacity: '0.65' },
          '100%': { opacity: '0.35' },
        },
        menuIn: {
          '0%': { opacity: '0', transform: 'translateY(-4px) scale(0.97)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        drawerIn: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(0)' },
        },
        triggerPulse: {
          '0%, 100%': {
            transform: 'scale(1)',
            boxShadow: 'var(--shadow-trigger-idle)',
          },
          '50%': {
            transform: 'scale(1.04)',
            boxShadow: 'var(--shadow-trigger-peak)',
          },
        },
      },
      animation: {
        cardIn: 'cardIn 480ms cubic-bezier(0.16, 1, 0.3, 1) both',
        drawLine: 'drawLine 780ms cubic-bezier(0.22, 1, 0.36, 1) both',
        skeletonShimmer: 'skeletonShimmer 1.45s ease-in-out infinite',
        menuIn: 'menuIn 140ms ease-out both',
        drawerIn: 'drawerIn 220ms cubic-bezier(0.16, 1, 0.3, 1) both',
        triggerPulse: 'triggerPulse 600ms ease-in-out 2',
      },
    },
  },
  plugins: [],
};

export default config;
