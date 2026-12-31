import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { AssetIntegrityAdapter } from '../../../../connect/panels/core/AssetIntegrityAdapter';

export const id: PanelId = 'asset-integrity';
export const component = AssetIntegrityAdapter;
export const allowedRegions: readonly RegionId[] = ['right'];
