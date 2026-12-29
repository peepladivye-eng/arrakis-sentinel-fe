import { describe, expect, it } from 'vitest';
import { layoutConfig } from '../../../../layout/layout.config';
import { rolesConfig } from '../../../../layout/roles.config';

const VALID_REGION_IDS = ['top', 'left', 'right', 'bottom', 'floating', 'overlay'] as const;

describe('layoutConfig', () => {
  it('every region in layoutConfig has a valid regionId', () => {
    for (const regionId of Object.keys(layoutConfig.regions)) {
      expect(VALID_REGION_IDS).toContain(regionId);
    }
  });

  it('every panel placement in layoutConfig has a non-empty id and valid order', () => {
    for (const [regionId, region] of Object.entries(layoutConfig.regions)) {
      for (const panel of region.panels) {
        expect(panel.id.length, `region "${regionId}" panel id is empty`).toBeGreaterThan(0);
        expect(typeof panel.order, `region "${regionId}" panel "${panel.id}" order`).toBe('number');
      }
    }
  });

  it('every role in rolesConfig has the same set of regionIds as the base layout', () => {
    const baseRegionIds = new Set(Object.keys(layoutConfig.regions));
    for (const [roleName, roleLayout] of Object.entries(rolesConfig)) {
      const roleRegionIds = new Set(Object.keys(roleLayout.regions));
      for (const id of baseRegionIds) {
        expect(roleRegionIds, `role "${roleName}" missing region "${id}"`).toContain(id);
      }
    }
  });

  it('every panel id in layoutConfig is a non-empty string', () => {
    for (const region of Object.values(layoutConfig.regions)) {
      for (const panel of region.panels) {
        expect(typeof panel.id).toBe('string');
        expect(panel.id.length).toBeGreaterThan(0);
      }
    }
  });
});
