import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { EntityCard } from '../../../ui/panels/core/entity-card/EntityCard';
import { connectRuntime } from '../../runtime';
import { mapEntityCardProps } from './mappers';

export function EntityCardAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.tick);
  const selectedEntityId = connectRuntime.store.useStore((s) => s.selection.entityId);
  const frame = connectRuntime.store.getFrame();
  const frames = connectRuntime.getFrames();
  const isMock = connectRuntime.isActiveTapeMock();
  const props = mapEntityCardProps(frame, frames, selectedEntityId, isMock);

  return (
    <EntityCard
      testId={`panel-${panelId}`}
      {...props}
      onClose={() => connectRuntime.store.useStore.getState().selectEntity(null)}
    />
  );
}
