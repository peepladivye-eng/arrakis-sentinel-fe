/* GENERATED FILE - DO NOT EDIT. Source: src/theme/tokens.json via scripts/build-tokens.ts */
export const theme = {
  "colors": {
    "bg": "#0B0907",
    "surface-1": "#14100C",
    "surface-2": "#1C1611",
    "line": "#2B221A",
    "text": "#EDE3D3",
    "text-dim": "#A39684",
    "spice": "#E8923A",
    "water": "#5BC0E8",
    "trust": "#3FD1A5",
    "warn": "#F2C14E",
    "threat": "#E5484D"
  },
  "radius": {
    "panel": 12
  },
  "panel": {
    "opacity": 0.82,
    "blur": 14,
    "borderOpacity": 0.08,
    "borderWidth": 1,
    "margin": 16
  },
  "spacing": {
    "margin": 16
  },
  "motion": {
    "fast": 180,
    "base": 240,
    "slow": 400
  },
  "fonts": {
    "display": "\"Instrument Serif\", Georgia, serif",
    "sans": "\"IBM Plex Sans\", system-ui, sans-serif",
    "mono": "\"IBM Plex Mono\", ui-monospace, SFMono-Regular, monospace"
  },
  "typography": {
    "minTextPx": 12
  }
} as const;

export type Theme = typeof theme;
export type ThemeColor = keyof typeof theme.colors;
