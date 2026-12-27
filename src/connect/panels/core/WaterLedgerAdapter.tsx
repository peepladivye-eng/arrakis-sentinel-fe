import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { WaterPanel } from '../../../ui/panels/core/water-ledger/WaterPanel';
import { connectRuntime } from '../../runtime';
import { mapWaterPanelProps } from './mappers';

export function WaterLedgerAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.tick);
  const selectedEntityId = connectRuntime.store.useStore((s) => s.selection.entityId);

  const frame = connectRuntime.store.getFrame();
  const isMock = connectRuntime.isActiveTapeMock();
  const props = mapWaterPanelProps(frame, selectedEntityId, isMock);

  return (
    <WaterPanel
      testId={`panel-${panelId}`}
      {...props}
      onSelectOutpost={(outpostId) => {
        connectRuntime.store.useStore.getState().selectEntity(outpostId);
        connectRuntime.focusEntity(outpostId);
      }}
    />
  );
}
