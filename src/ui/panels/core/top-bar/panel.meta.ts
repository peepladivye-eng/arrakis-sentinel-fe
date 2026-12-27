import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { TopBarAdapter } from '../../../../connect/panels/core/TopBarAdapter';

export const id: PanelId = 'top-bar';
export const component = TopBarAdapter;
export const allowedRegions: readonly RegionId[] = ['top'];
