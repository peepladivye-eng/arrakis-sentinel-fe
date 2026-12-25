import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { PlaceholderPanel } from '../../PlaceholderPanel';

export const id: PanelId = 'entity-card';
export const component = PlaceholderPanel;
export const allowedRegions: readonly RegionId[] = ['overlay'];
