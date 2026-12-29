import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { PlaceholderPanel } from '../../PlaceholderPanel';

export const id: PanelId = 'asset-integrity';
export const component = PlaceholderPanel;
export const allowedRegions: readonly RegionId[] = ['right'];
