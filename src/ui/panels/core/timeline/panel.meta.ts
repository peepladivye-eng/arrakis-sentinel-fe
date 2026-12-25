import { createElement } from 'react';
import type { PanelId, RegionId } from '../../../../layout/layout.config';
import type { PanelComponentProps } from '../../PlaceholderPanel';
import { Timeline } from './Timeline';
import { timelineFixture } from './Timeline.fixtures';

function TimelineShellPanel({ panelId, tick }: PanelComponentProps) {
  return createElement(Timeline, {
    testId: `panel-${panelId}`,
    minTick: timelineFixture.minTick,
    maxTick: timelineFixture.maxTick,
    currentTick: Math.min(timelineFixture.maxTick, Math.max(timelineFixture.minTick, tick)),
    playing: timelineFixture.playing,
    markers: timelineFixture.markers,
    lane: timelineFixture.lane,
    isMock: true,
  });
}

export const id: PanelId = 'timeline';
export const component = TimelineShellPanel;
export const allowedRegions: readonly RegionId[] = ['bottom'];
