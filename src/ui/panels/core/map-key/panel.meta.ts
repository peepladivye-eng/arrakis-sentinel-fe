import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { MapKeyAdapter } from '../../../../connect/panels/core/MapKeyAdapter';

export const id: PanelId = 'map-key';
export const component = MapKeyAdapter;
export const allowedRegions: readonly RegionId[] = ['bottom'];
