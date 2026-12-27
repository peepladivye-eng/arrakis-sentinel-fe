import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { ImpactAdapter } from '../../../../connect/panels/extra/ImpactAdapter';

export const id: PanelId = 'impact';
export const component = ImpactAdapter;
export const allowedRegions: readonly RegionId[] = ['overlay'];
