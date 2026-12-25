import { createElement } from 'react';
import type { PanelId, RegionId } from '../../../../layout/layout.config';
import type { PanelComponentProps } from '../../PlaceholderPanel';
import { WaterPanel } from './WaterPanel';
import { waterPanelFixture } from './WaterPanel.fixtures';

function WaterLedgerShellPanel({ panelId }: PanelComponentProps) {
  return createElement(WaterPanel, {
    testId: `panel-${panelId}`,
    outposts: waterPanelFixture,
    isMock: true,
  });
}

export const id: PanelId = 'water-ledger';
export const component = WaterLedgerShellPanel;
export const allowedRegions: readonly RegionId[] = ['left'];
