import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { PlaceholderPanel } from '../../PlaceholderPanel';

export const id: PanelId = 'fraud-reason-codes';
export const component = PlaceholderPanel;
export const allowedRegions: readonly RegionId[] = ['left', 'overlay'];
