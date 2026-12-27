import { connectCopy } from '../../../config/copy/connect.en';
import { copy } from '../../../config/copy';
import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { EntityCard } from '../../../ui/panels/core/entity-card/EntityCard';
import { Badge, Panel } from '../../../ui/primitives';
import { connectRuntime } from '../../runtime';
import { mapEntityCardProps } from '../core/mappers';
import { RescueAdapter } from './RescueAdapter';

export function FieldUnitAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.tick);
  const selectedEntityId = connectRuntime.store.useStore((s) => s.selection.entityId);
  const frame = connectRuntime.store.getFrame();
  const frames = connectRuntime.getFrames();
  const isMock = connectRuntime.isActiveTapeMock();

  const unitId =
    selectedEntityId ??
    frame?.entities.find((entity) => entity.kind === 'harvester')?.id ??
    null;
  const entityProps = mapEntityCardProps(frame, frames, unitId, isMock);

  return (
    <Panel
      title={connectCopy.connect.fieldUnit.title}
      data-testid={`panel-${panelId}`}
      action={
        <div className="flex items-center gap-1.5">
          {isMock && <Badge tone="neutral">{copy.app.mockBadge}</Badge>}
          <Badge tone="water">{connectCopy.connect.fieldUnit.readOnlyBadge}</Badge>
        </div>
      }
      className="h-full w-full overflow-auto"
    >
      <div className="flex flex-col gap-3">
        <EntityCard {...entityProps} testId="field-unit-card" />
        <RescueAdapter />
      </div>
    </Panel>
  );
}
