import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { WaterReservesAdapter } from '../../../../connect/panels/core/WaterReservesAdapter';

export const id: PanelId = 'water-reserves';
export const component = WaterReservesAdapter;
export const allowedRegions: readonly RegionId[] = ['right'];
