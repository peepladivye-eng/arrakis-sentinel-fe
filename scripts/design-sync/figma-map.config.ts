/**
 * Configuration mapping Figma Variable names to src/theme/tokens.json dot-paths.
 * Designers and engineers update only this data file when adding new token mappings.
 */

export interface DesignSyncConfig {
  readonly tokensJsonRelPath: string;
  readonly iconTargetDirRelPath: string;
  readonly iconRegistryRelPath: string;
  readonly iconViewBox: string;
  readonly iconSize: number;
  readonly defaultStrokeWidth: number;
  readonly defaultModeName: string;
  readonly hexDigitsShort: number;
  readonly hexDigitsFull: number;
}

export const designSyncConfig: DesignSyncConfig = {
  tokensJsonRelPath: 'src/theme/tokens.json',
  iconTargetDirRelPath: 'src/icons/svg',
  iconRegistryRelPath: 'src/icons/registry.ts',
  iconViewBox: '0 0 24 24',
  iconSize: 24,
  defaultStrokeWidth: 1.5,
  defaultModeName: 'default',
  hexDigitsShort: 3,
  hexDigitsFull: 6,
};

/**
 * Maps slash-delimited Figma variable names to dot-delimited keys in src/theme/tokens.json.
 * Every unmapped variable in a Figma export is reported rather than silently dropped.
 */
export const figmaTokenMap: Readonly<Record<string, string>> = {
  'color/bg': 'colors.bg',
  'color/surface-1': 'colors.surface-1',
  'color/surface-2': 'colors.surface-2',
  'color/line': 'colors.line',
  'color/text': 'colors.text',
  'color/text-dim': 'colors.text-dim',
  'color/spice': 'colors.spice',
  'color/water': 'colors.water',
  'color/trust': 'colors.trust',
  'color/warn': 'colors.warn',
  'color/threat': 'colors.threat',
  'radius/panel': 'radius.panel',
  'panel/opacity': 'panel.opacity',
  'panel/blur': 'panel.blur',
  'panel/border-opacity': 'panel.borderOpacity',
  'panel/border-width': 'panel.borderWidth',
  'panel/margin': 'panel.margin',
  'spacing/margin': 'spacing.margin',
  'motion/fast': 'motion.fast',
  'motion/base': 'motion.base',
  'motion/slow': 'motion.slow',
  'font/display': 'fonts.display',
  'font/sans': 'fonts.sans',
  'font/mono': 'fonts.mono',
  'typography/min-text-px': 'typography.minTextPx',
  'semantic/surface-chrome': 'semantic.surface-chrome',
  'semantic/surface-recessed': 'semantic.surface-recessed',
  'semantic/surface-projector': 'semantic.surface-projector',
  'semantic/surface-overlay': 'semantic.surface-overlay',
  'semantic/surface-selected': 'semantic.surface-selected',
  'semantic/surface-map-label': 'semantic.surface-map-label',
  'semantic/surface-status-nominal': 'semantic.surface-status-nominal',
  'semantic/surface-status-warning': 'semantic.surface-status-warning',
  'semantic/surface-status-critical': 'semantic.surface-status-critical',
  'semantic/border-subtle': 'semantic.border-subtle',
  'semantic/text-primary': 'semantic.text-primary',
  'semantic/text-secondary': 'semantic.text-secondary',
  'semantic/accent-interactive': 'semantic.accent-interactive',
  'semantic/status-nominal': 'semantic.status-nominal',
  'semantic/status-warning': 'semantic.status-warning',
  'semantic/status-critical': 'semantic.status-critical',
  'semantic/status-info': 'semantic.status-info',
  'semantic/data-solari': 'semantic.data-solari',
  'semantic/map-terrain': 'semantic.map-terrain',
  'semantic/map-route': 'semantic.map-route',
  'semantic/map-risk-upper-bound': 'semantic.map-risk-upper-bound',
  'semantic/map-thumper': 'semantic.map-thumper',
  'semantic/font-sans': 'semantic.font-sans',
  'semantic/font-telemetry': 'semantic.font-telemetry',
};
