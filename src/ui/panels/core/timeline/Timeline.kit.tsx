import { useState } from 'react';
import { Timeline } from './Timeline';
import { timelineFixture } from './Timeline.fixtures';

export function TimelineKitEntry() {
  const [currentTick, setCurrentTick] = useState(timelineFixture.currentTick);
  const [playing, setPlaying] = useState(timelineFixture.playing);

  return (
    <div className="h-[120px] max-w-3xl">
      <Timeline
        minTick={timelineFixture.minTick}
        maxTick={timelineFixture.maxTick}
        currentTick={currentTick}
        playing={playing}
        markers={timelineFixture.markers}
        lane={timelineFixture.lane}
        onSeek={setCurrentTick}
        onTogglePlay={() => setPlaying((prev) => !prev)}
        onStepBack={() => setCurrentTick((t) => Math.max(timelineFixture.minTick, t - 1))}
        onStepForward={() => setCurrentTick((t) => Math.min(timelineFixture.maxTick, t + 1))}
        onSelectMarker={(markerId) => {
          const marker = timelineFixture.markers.find((m) => m.id === markerId);
          if (marker) setCurrentTick(marker.tick);
        }}
      />
    </div>
  );
}

export const id = 'core-timeline';
export const title = 'Core: Timeline';
export const order = 50;
export const component = TimelineKitEntry;
