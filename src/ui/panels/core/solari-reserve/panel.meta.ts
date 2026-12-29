import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { PlaceholderPanel } from '../../PlaceholderPanel';

export const id: PanelId = 'solari-reserve';
export const component = PlaceholderPanel;
export const allowedRegions: readonly RegionId[] = ['right'];
