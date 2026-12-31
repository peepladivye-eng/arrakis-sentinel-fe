import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { MapNavAdapter } from '../../../../connect/panels/core/MapNavAdapter';

export const id: PanelId = 'map-nav';
export const component = MapNavAdapter;
export const allowedRegions: readonly RegionId[] = ['right'];
