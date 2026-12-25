import type { ComponentType } from 'react';

export interface KitModule {
  id?: string;
  title?: string;
  order?: number;
  component?: ComponentType;
}

export interface KitEntry {
  id: string;
  title: string;
  order: number;
  component: ComponentType;
  path: string;
}

const kitModules = import.meta.glob<KitModule>('../**/*.kit.tsx', {
  eager: true,
});

function buildKitEntries(modules: Record<string, KitModule>): KitEntry[] {
  const entries: KitEntry[] = [];
  for (const [filePath, mod] of Object.entries(modules)) {
    if (!mod.id || !mod.title || !mod.component) {
      throw new Error(`Invalid *.kit.tsx module at ${filePath}: must export id, title, component.`);
    }
    entries.push({
      id: mod.id,
      title: mod.title,
      order: mod.order ?? 100,
      component: mod.component,
      path: filePath,
    });
  }
  return entries.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

export const kitEntries: readonly KitEntry[] = buildKitEntries(kitModules);
