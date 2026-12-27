import type { PanelId, RegionId } from '../../../../layout/layout.config';
import { EventDockAdapter } from '../../../../connect/panels/core/EventDockAdapter';

export const id: PanelId = 'event-dock';
export const component = EventDockAdapter;
export const allowedRegions: readonly RegionId[] = ['floating'];
