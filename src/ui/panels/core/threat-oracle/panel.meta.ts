import { createElement } from 'react';
import type { PanelId, RegionId } from '../../../../layout/layout.config';
import type { PanelComponentProps } from '../../PlaceholderPanel';
import { ThreatPanel } from './ThreatPanel';
import { threatPanelFixture } from './ThreatPanel.fixtures';

function ThreatOracleShellPanel({ panelId }: PanelComponentProps) {
  return createElement(ThreatPanel, {
    testId: `panel-${panelId}`,
    hotspots: threatPanelFixture.hotspots,
    storm: threatPanelFixture.storm,
    calibrated: threatPanelFixture.calibrated,
    alerts: threatPanelFixture.alerts,
    isMock: true,
  });
}

export const id: PanelId = 'threat-oracle';
export const component = ThreatOracleShellPanel;
export const allowedRegions: readonly RegionId[] = ['left'];
