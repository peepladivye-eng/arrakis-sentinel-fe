import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { SolariReserveAdapter } from '../../../../connect/panels/core/SolariReserveAdapter';

export const id: PanelId = 'solari-reserve';
export const component = SolariReserveAdapter;
export const allowedRegions: readonly RegionId[] = ['right'];
