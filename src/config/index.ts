export { runtimeConfig, type RuntimeConfig } from './runtime.config';
export {
  qualityConfig,
  drawCallBudget,
  type QualityTierName,
  type QualityTierConfig,
} from './quality.config';
export { keymapConfig, type KeyBinding } from './keymap.config';

export interface ConfigModuleExports {
  [exportName: string]: unknown;
}

const discoveredModules = import.meta.glob<ConfigModuleExports>('./*.config.ts', {
  eager: true,
});

function fileStem(filePath: string): string {
  const base = filePath.split('/').pop() ?? filePath;
  return base.replace(/\.config\.ts$/, '');
}

/**
 * Composed map of all src/config/*.config.ts modules keyed by file stem.
 * Modules that share a type (e.g. keyed config records) can be composed without
 * editing this file.
 */
export const configModules: Readonly<Record<string, ConfigModuleExports>> = Object.fromEntries(
  Object.entries(discoveredModules)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([filePath, mod]) => [fileStem(filePath), mod]),
);

export const configModuleKeys: readonly string[] = Object.keys(configModules);

/**
 * Collect every config entry across *.config.ts whose module exports a value
 * matching the provided type guard.
 */
export function collectTypedConfigs<T>(
  guard: (value: unknown) => value is T,
): Readonly<Record<string, T>> {
  const collected: Record<string, T> = {};
  for (const [stem, mod] of Object.entries(configModules)) {
    for (const [exportName, value] of Object.entries(mod)) {
      if (guard(value)) {
        collected[`${stem}.${exportName}`] = value;
      }
    }
  }
  return collected;
}
