import { commandCenterCopy } from '../../../../config/copy/commandCenter.en';
import { RegistryIcon } from '../../../../icons/registry';
import { Panel } from '../../../primitives';

export interface MapKeyItem {
  iconName?: string;
  label: string;
}

export interface MapKeyPanelProps {
  items: MapKeyItem[];
  sectorLabel?: string;
  testId?: string;
}

export function MapKeyPanel({
  items,
  sectorLabel = '',
  testId = 'panel-map-key',
}: MapKeyPanelProps) {
  return (
    <Panel
      variant="transparent"
      data-testid={testId}
      className="h-full w-full"
    >
      <div className="flex items-center gap-4 overflow-x-auto">
        <span
          className="shrink-0 font-mono text-xs uppercase"
          style={{ color: 'var(--semantic-text-secondary)' }}
        >
          {commandCenterCopy.mapKey.title}
        </span>
        {sectorLabel && (
          <span
            className="shrink-0 font-mono text-xs"
            style={{ color: 'var(--semantic-text-secondary)' }}
          >
            {commandCenterCopy.mapKey.sectorPrefix} {sectorLabel}
          </span>
        )}
        {items.map((item) => (
          <span key={item.label} className="flex shrink-0 items-center gap-1">
            {item.iconName && (
              <RegistryIcon
                name={item.iconName}
                width={14}
                height={14}
                aria-hidden="true"
              />
            )}
            <span className="font-sans text-xs text-text">{item.label}</span>
          </span>
        ))}
      </div>
    </Panel>
  );
}
