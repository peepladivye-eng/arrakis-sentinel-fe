import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { TimelineAdapter } from '../../../../connect/panels/core/TimelineAdapter';

export const id: PanelId = 'timeline';
export const component = TimelineAdapter;
export const allowedRegions: readonly RegionId[] = ['bottom'];
