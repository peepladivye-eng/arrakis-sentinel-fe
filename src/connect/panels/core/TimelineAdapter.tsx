import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { Timeline } from '../../../ui/panels/core/timeline/Timeline';
import { connectRuntime } from '../../runtime';
import { mapTimelineProps } from './mappers';

export function TimelineAdapter({ panelId, tick }: PanelComponentProps) {
  const clock = connectRuntime.store.useStore((s) => s.clock);
  const frame = connectRuntime.store.getFrame();
  const frames = connectRuntime.getFrames();
  const isMock = connectRuntime.isActiveTapeMock();
  const { markerMeta, ...props } = mapTimelineProps(frame, frames, clock, tick, isMock);

  return (
    <Timeline
      testId={`panel-${panelId}`}
      {...props}
      onSeek={(nextTick) => connectRuntime.store.useStore.getState().scrub(nextTick)}
      onTogglePlay={() => connectRuntime.store.useStore.getState().togglePlay()}
      onStepBack={() => connectRuntime.store.useStore.getState().stepBack()}
      onStepForward={() => connectRuntime.store.useStore.getState().step(1)}
      onSelectMarker={(markerId) => {
        const meta = markerMeta[markerId];
        if (!meta) return;
        const storeState = connectRuntime.store.useStore.getState();
        storeState.seek(meta.tick);
        storeState.selectEntity(meta.entityId);
        // Defer camera focus slightly to read the sought frame's entity position if needed.
        const sought = connectRuntime.getFrames()[meta.tick] ?? connectRuntime.store.getFrame();
        const targetEntity = sought?.entities.find((e) => e.id === meta.entityId);
        if (targetEntity) {
          connectRuntime.focusCell(targetEntity.pos);
        }
        connectRuntime.playEventCamera(markerId);
      }}
    />
  );
}
