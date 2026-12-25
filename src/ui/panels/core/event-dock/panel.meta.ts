import { createElement } from 'react';
import type { PanelId, RegionId } from '../../../../layout/layout.config';
import type { PanelComponentProps } from '../../PlaceholderPanel';
import { EventDock } from './EventDock';
import { eventDockFixture } from './EventDock.fixtures';

function EventDockShellPanel({ panelId }: PanelComponentProps) {
  return createElement(EventDock, {
    testId: `panel-${panelId}`,
    events: eventDockFixture,
    disabled: true,
    isMock: true,
  });
}

export const id: PanelId = 'event-dock';
export const component = EventDockShellPanel;
export const allowedRegions: readonly RegionId[] = ['floating'];
