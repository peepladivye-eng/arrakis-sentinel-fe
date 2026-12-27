import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { WaterLedgerAdapter } from '../../../../connect/panels/core/WaterLedgerAdapter';

export const id: PanelId = 'water-ledger';
export const component = WaterLedgerAdapter;
export const allowedRegions: readonly RegionId[] = ['left'];
