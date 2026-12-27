import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { ThreatOracleAdapter } from '../../../../connect/panels/core/ThreatOracleAdapter';

export const id: PanelId = 'threat-oracle';
export const component = ThreatOracleAdapter;
export const allowedRegions: readonly RegionId[] = ['left'];
