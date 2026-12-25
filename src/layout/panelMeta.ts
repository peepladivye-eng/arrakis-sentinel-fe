import type { ComponentType } from 'react';
import type { PanelId, RegionId } from '../layout/layout.config';
import type { PanelComponentProps } from '../ui/panels/PlaceholderPanel';

export interface PanelMeta {
  id: PanelId;
  component: ComponentType<PanelComponentProps>;
  allowedRegions: readonly RegionId[];
}
