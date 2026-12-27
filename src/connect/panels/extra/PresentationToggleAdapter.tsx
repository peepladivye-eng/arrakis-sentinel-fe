import { PresentationToggle } from '../../../ui/panels/extra/presentation-toggle/PresentationToggle';
import { connectRuntime } from '../../runtime';

export function PresentationToggleAdapter() {
  const active = connectRuntime.store.useStore((s) => s.flags.presentationMode);
  return (
    <PresentationToggle
      active={active}
      onToggle={(next) => connectRuntime.store.useStore.getState().setFlag('presentationMode', next)}
    />
  );
}
