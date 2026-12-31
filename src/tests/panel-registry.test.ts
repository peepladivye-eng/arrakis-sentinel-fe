import { describe, it, expect } from 'vitest';
import { panelRegistry, panelMetaList } from '../layout/PanelRegistry';

import { rolesConfig } from '../layout/roles.config';
import { PlaceholderPanel } from '../ui/panels/PlaceholderPanel';

describe('PanelRegistry', () => {
  it('provides a component for every panel ID in layout config', () => {
    const allPanelIds = new Set<string>();
    for (const roleConfig of Object.values(rolesConfig)) {
      for (const region of Object.values(roleConfig.regions)) {
        for (const placement of region.panels) {
          allPanelIds.add(placement.id);
        }
      }
    }

    const missing: string[] = [];
    const usingPlaceholder: string[] = [];

    for (const panelId of allPanelIds) {
      const component = panelRegistry[panelId as keyof typeof panelRegistry];
      if (!component) {
        missing.push(panelId);
      } else if (component === PlaceholderPanel) {
        usingPlaceholder.push(panelId);
      }
    }

    expect(missing).toEqual([]);
    
    // Log panels using placeholder (OK if intended, but should be tracked)
    if (usingPlaceholder.length > 0) {
      console.log(`Panels using PlaceholderPanel: ${usingPlaceholder.join(', ')}`);
    }
  });

  it('exports panel metadata for all registered panels', () => {
    expect(panelMetaList.length).toBeGreaterThan(0);
    for (const meta of panelMetaList) {
      expect(meta.id).toBeTruthy();
      expect(meta.component).toBeTruthy();
      expect(meta.allowedRegions).toBeInstanceOf(Array);
    }
  });
});