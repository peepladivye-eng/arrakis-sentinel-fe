import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { PlaceholderPanel } from '../../PlaceholderPanel';

export const id: PanelId = 'committed-ledger-strip';
export const component = PlaceholderPanel;
export const allowedRegions: readonly RegionId[] = ['bottom', 'overlay'];
