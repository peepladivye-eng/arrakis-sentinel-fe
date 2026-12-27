import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { ActionLogAdapter } from '../../../../connect/panels/extra/ActionLogAdapter';

export const id: PanelId = 'action-log';
export const component = ActionLogAdapter;
export const allowedRegions: readonly RegionId[] = ['left'];
