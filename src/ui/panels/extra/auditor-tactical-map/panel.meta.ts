import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { PlaceholderPanel } from '../../PlaceholderPanel';

export const id: PanelId = 'auditor-tactical-map';
export const component = PlaceholderPanel;
export const allowedRegions: readonly RegionId[] = ['floating', 'overlay'];
