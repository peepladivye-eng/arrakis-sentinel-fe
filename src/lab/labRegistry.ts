import type { ComponentType } from 'react';

export interface LabModule {
  id?: string;
  title?: string;
  order?: number;
  seed?: number;
  component?: ComponentType;
}

export interface LabEntry {
  id: string;
  title: string;
  order: number;
  seed: number;
  component: ComponentType;
  path: string;
}

const labModules = import.meta.glob<LabModule>('../**/*.lab.tsx', {
  eager: true,
});

function buildLabEntries(modules: Record<string, LabModule>): LabEntry[] {
  const entries: LabEntry[] = [];
  for (const [filePath, mod] of Object.entries(modules)) {
    if (!mod.id || !mod.title || !mod.component) {
      throw new Error(`Invalid *.lab.tsx module at ${filePath}: must export id, title, component.`);
    }
    entries.push({
      id: mod.id,
      title: mod.title,
      order: mod.order ?? 100,
      seed: mod.seed ?? 0,
      component: mod.component,
      path: filePath,
    });
  }
  return entries.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

export const labEntries: readonly LabEntry[] = buildLabEntries(labModules);
