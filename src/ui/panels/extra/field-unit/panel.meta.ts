import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { FieldUnitAdapter } from '../../../../connect/panels/extra/FieldUnitAdapter';

export const id: PanelId = 'field-unit';
export const component = FieldUnitAdapter;
export const allowedRegions: readonly RegionId[] = ['left'];
