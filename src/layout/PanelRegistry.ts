import type { ComponentType } from 'react';
import type { PanelId } from './layout.config';
import { PlaceholderPanel, TopBarPanel, type PanelComponentProps } from '../ui/panels';

export const panelRegistry: Record<PanelId, ComponentType<PanelComponentProps>> = {
  'top-bar': TopBarPanel,
  'threat-oracle': PlaceholderPanel,
  'water-ledger': PlaceholderPanel,
  integrity: PlaceholderPanel,
  timeline: PlaceholderPanel,
  'event-dock': PlaceholderPanel,
  'entity-card': PlaceholderPanel,
  impact: PlaceholderPanel,
  'field-unit': PlaceholderPanel,
  'action-log': PlaceholderPanel,
};
