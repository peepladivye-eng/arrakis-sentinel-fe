import { createElement } from 'react';
import type { PanelId, RegionId } from '../../../../layout/layout.config';
import type { PanelComponentProps } from '../../PlaceholderPanel';
import { IntegrityPanel } from './IntegrityPanel';
import { integrityPanelFixture } from './IntegrityPanel.fixtures';

function IntegrityShellPanel({ panelId }: PanelComponentProps) {
  return createElement(IntegrityPanel, {
    testId: `panel-${panelId}`,
    blocks: integrityPanelFixture.blocks,
    headHash: integrityPanelFixture.headHash,
    firstBadIndex: integrityPanelFixture.firstBadIndex,
    flaggedTransactions: integrityPanelFixture.flaggedTransactions,
    leaderboard: integrityPanelFixture.leaderboard,
    breakAlert: integrityPanelFixture.breakAlert,
    isMock: true,
  });
}

export const id: PanelId = 'integrity';
export const component = IntegrityShellPanel;
export const allowedRegions: readonly RegionId[] = ['right'];
