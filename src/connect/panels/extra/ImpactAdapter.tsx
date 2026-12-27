import { connectCopy } from '../../../config/copy/connect.en';
import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { ImpactPanel } from '../../../ui/panels/extra/impact/ImpactPanel';
import { IconButton } from '../../../ui/primitives';
import { connectRuntime } from '../../runtime';
import { mapImpactPanelProps } from './mappers';

export function ImpactAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.tick);
  connectRuntime.store.useStore((s) => s.policy.active);

  const frame = connectRuntime.store.getFrame();
  const frames = connectRuntime.getFrames();
  const isMock = connectRuntime.isActiveTapeMock();
  const props = mapImpactPanelProps(frame, frames, isMock);

  return (
    <div data-testid={`panel-${panelId}`} className="relative h-full w-full">
      <div className="absolute right-3 top-3 z-10">
        <IconButton
          icon="close"
          label={connectCopy.connect.impact.closeLabel}
          variant="ghost"
          size="sm"
          onClick={() => connectRuntime.store.useStore.getState().setFlag('impactOpen', false)}
        />
      </div>
      <ImpactPanel {...props} className="h-full w-full overflow-auto" />
    </div>
  );
}
