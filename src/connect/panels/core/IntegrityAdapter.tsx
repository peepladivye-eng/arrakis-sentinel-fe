import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { IntegrityPanel } from '../../../ui/panels/core/integrity/IntegrityPanel';
import { connectRuntime } from '../../runtime';
import { mapIntegrityPanelProps } from './mappers';

export function IntegrityAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.tick);

  const frame = connectRuntime.store.getFrame();
  const frames = connectRuntime.getFrames();
  const isMock = connectRuntime.isActiveTapeMock();
  const { activeAlerts: _activeAlerts, ...props } = mapIntegrityPanelProps(frame, frames, isMock);
  void _activeAlerts;

  return (
    <IntegrityPanel
      testId={`panel-${panelId}`}
      {...props}
      onSelectBlock={(blockIndex) => {
        connectRuntime.store.useStore.getState().seek(blockIndex);
        if (props.firstBadIndex !== null && blockIndex === props.firstBadIndex) {
          connectRuntime.playEventCamera('ledger_tamper');
        }
      }}
      onSelectEntity={(entityId) => {
        connectRuntime.store.useStore.getState().selectEntity(entityId);
        connectRuntime.focusEntity(entityId);
      }}
    />
  );
}
