import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { LayersPanelAdapter } from '../../../../connect/panels/core/LayersPanelAdapter';

export const id: PanelId = 'layers-panel';
export const component = LayersPanelAdapter;
export const allowedRegions: readonly RegionId[] = ['left'];
