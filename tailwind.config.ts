import type { Config } from 'tailwindcss';
import tokens from './src/theme/tokens.json' with { type: 'json' };

const colorEntries = Object.fromEntries(
  Object.keys(tokens.colors).map((name) => [name, `rgb(var(--${name}-rgb) / <alpha-value>)`]),
);

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ...colorEntries,
        'panel-bg': 'var(--panel-bg)',
        'panel-border': 'var(--panel-border)',
      },
      borderRadius: {
        panel: `${tokens.radius.panel}px`,
      },
      spacing: {
        margin: `${tokens.spacing.margin}px`,
      },
      backdropBlur: {
        panel: `${tokens.panel.blur}px`,
      },
      opacity: {
        panel: `${tokens.panel.opacity}`,
      },
      transitionDuration: {
        fast: `${tokens.motion.fast}ms`,
        base: `${tokens.motion.base}ms`,
        slow: `${tokens.motion.slow}ms`,
      },
      fontFamily: {
        display: [tokens.fonts.display],
        sans: [tokens.fonts.sans],
        mono: [tokens.fonts.mono],
      },
      fontSize: {
        xs: [`${tokens.typography.minTextPx}px`, { lineHeight: '16px' }],
      },
    },
  },
  plugins: [],
};

export default config;
