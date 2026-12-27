import { connectCopy } from '../../../config/copy/connect.en';
import { ReplayPanel } from '../../../ui/panels/extra/replay/ReplayPanel';
import { connectRuntime } from '../../runtime';
import { mapReplayPanelProps } from './mappers';

export function ReplayAdapter() {
  connectRuntime.store.useStore((s) => s.clock.tick);
  const selectedEntityId = connectRuntime.store.useStore((s) => s.selection.entityId);
  const frame = connectRuntime.store.getFrame();
  const frames = connectRuntime.getFrames();
  const isMock = connectRuntime.isActiveTapeMock();
  const props = mapReplayPanelProps(frame, frames, selectedEntityId, isMock);

  return <ReplayPanel {...props} title={connectCopy.connect.actionLog.replayTitle} />;
}
