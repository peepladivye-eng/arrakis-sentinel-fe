import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { EntityCardAdapter } from '../../../../connect/panels/core/EntityCardAdapter';

export const id: PanelId = 'entity-card';
export const component = EntityCardAdapter;
export const allowedRegions: readonly RegionId[] = ['overlay'];
