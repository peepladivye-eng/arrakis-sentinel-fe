import { RescuePanel } from '../../../ui/panels/extra/rescue/RescuePanel';
import { connectRuntime } from '../../runtime';
import { mapRescuePanelProps } from './mappers';

export function RescueAdapter() {
  connectRuntime.store.useStore((s) => s.clock.tick);
  const frame = connectRuntime.store.getFrame();
  const isMock = connectRuntime.isActiveTapeMock();
  const props = mapRescuePanelProps(frame, isMock);

  return <RescuePanel {...props} />;
}
