import type { ComponentType } from 'react';
import type { PanelId, RegionId } from './layout.config';
import type { PanelMeta } from './panelMeta';
import { PlaceholderPanel } from '../ui/panels/PlaceholderPanel';
import type { PanelComponentProps } from '../ui/panels/PlaceholderPanel';

export type { PanelMeta } from './panelMeta';

const metaModules = import.meta.glob<Partial<PanelMeta>>('../ui/panels/**/panel.meta.ts', {
  eager: true,
});

export function buildPanelRegistry(modules: Record<string, Partial<PanelMeta>>): {
  registry: Record<PanelId, ComponentType<PanelComponentProps>>;
  metaList: PanelMeta[];
  metaById: Record<PanelId, PanelMeta>;
} {
  const metaList: PanelMeta[] = [];
  const metaById = {} as Record<PanelId, PanelMeta>;
  const registry = {} as Record<PanelId, ComponentType<PanelComponentProps>>;

  for (const [filePath, mod] of Object.entries(modules).sort(([a], [b]) => a.localeCompare(b))) {
    if (!mod.id || !mod.component || !mod.allowedRegions) {
      throw new Error(
        `Invalid panel.meta.ts at ${filePath}: must export id, component, and allowedRegions.`,
      );
    }
    if (mod.id in registry) {
      throw new Error(`Duplicate panel id "${mod.id}" registered in ${filePath}.`);
    }
    const meta: PanelMeta = {
      id: mod.id as PanelId,
      component: mod.component,
      allowedRegions: mod.allowedRegions as readonly RegionId[],
    };
    metaList.push(meta);
    metaById[meta.id] = meta;
    registry[meta.id] = meta.component;
  }

  // Wrap registry in Proxy to return PlaceholderPanel for missing IDs
  const registryWithFallback = new Proxy(registry, {
    get(target, prop) {
      if (typeof prop === 'string' && prop in target) {
        return target[prop as PanelId];
      }
      return PlaceholderPanel;
    },
  });

  return { registry: registryWithFallback, metaList, metaById };
}

const built = buildPanelRegistry(metaModules);

export const panelRegistry: Record<PanelId, ComponentType<PanelComponentProps>> = built.registry;
export const panelMetaList: readonly PanelMeta[] = built.metaList;
export const panelMetaById: Record<PanelId, PanelMeta> = built.metaById;
export const panelMetaPaths: readonly string[] = Object.keys(metaModules).sort();
