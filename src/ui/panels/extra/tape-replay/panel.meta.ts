import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { PlaceholderPanel } from '../../PlaceholderPanel';

export const id: PanelId = 'tape-replay';
export const component = PlaceholderPanel;
export const allowedRegions: readonly RegionId[] = ['bottom', 'overlay'];
