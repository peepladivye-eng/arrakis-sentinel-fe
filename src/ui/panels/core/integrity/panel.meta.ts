import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { IntegrityAdapter } from '../../../../connect/panels/core/IntegrityAdapter';

export const id: PanelId = 'integrity';
export const component = IntegrityAdapter;
export const allowedRegions: readonly RegionId[] = ['right'];
