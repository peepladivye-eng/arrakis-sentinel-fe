import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { TopBarPanel } from './TopBarPanel';

export const id: PanelId = 'top-bar';
export const component = TopBarPanel;
export const allowedRegions: readonly RegionId[] = ['top'];
