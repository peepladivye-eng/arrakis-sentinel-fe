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
  },
  "scene": {
    "sand": {
      "base": "#C79A66",
      "crest": "#E2BE89",
      "trough": "#8B6441",
      "slope": "#A87B50",
      "rock": "#4B3A2D",
      "rockHighlight": "#7A624E"
    },
    "sky": {
      "zenith": "#355373",
      "horizon": "#E7B982",
      "sun": "#FFF0CC",
      "ground": "#6B4C33",
      "ambient": "#9A8168"
    },
    "fog": {
      "clear": "#D8B084",
      "storm": "#8E5D34",
      "horizon": "#E1BA8C"
    },
    "rim": {
      "warm": "#F5CE93",
      "cool": "#8FA8BE",
      "dust": "#C98E56"
    }
  }
} as const;

export type Theme = typeof theme;
export type ThemeColor = keyof typeof theme.colors;
