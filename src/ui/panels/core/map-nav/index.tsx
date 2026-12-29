import { commandCenterCopy } from '../../../../config/copy/commandCenter.en';
import { RegistryIcon } from '../../../../icons/registry';
import { Panel } from '../../../primitives';

export interface MapNavPanelProps {
  scaleLabel?: string;
  testId?: string;
}

export function MapNavPanel({
  scaleLabel = `2 ${commandCenterCopy.mapNav.scaleUnit}`,
  testId = 'panel-map-nav',
}: MapNavPanelProps) {
  return (
    <Panel
      title={commandCenterCopy.mapNav.title}
      data-testid={testId}
      className="h-full w-full"
    >
      <div className="flex items-center gap-4">
        <div className="flex flex-col items-center gap-1">
          <RegistryIcon
            name="north-arrow"
            width={32}
            height={32}
            aria-label={commandCenterCopy.mapNav.northLabel}
          />
          <span className="font-mono text-xs text-text">{commandCenterCopy.mapNav.northLabel}</span>
        </div>
        <div className="flex flex-col gap-1">
          <RegistryIcon
            name="map-scale"
            width={80}
            height={16}
            aria-hidden="true"
          />
          <span className="font-mono text-xs tabular-nums text-text">{scaleLabel}</span>
        </div>
      </div>
    </Panel>
  );
}
