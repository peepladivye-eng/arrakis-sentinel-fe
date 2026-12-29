import { commandCenterCopy } from '../../../../config/copy/commandCenter.en';
import { RegistryIcon } from '../../../../icons/registry';
import { Badge, Panel } from '../../../primitives';

export interface LayerToggle {
  id: string;
  label: string;
  iconName: string;
  enabled: boolean;
}

export interface LayersPanelProps {
  layers: LayerToggle[];
  activeCount: number;
  onToggle?: (id: string) => void;
  testId?: string;
}

export function LayersPanel({
  layers,
  activeCount,
  onToggle,
  testId = 'panel-layers',
}: LayersPanelProps) {
  const action = (
    <Badge tone={activeCount > 0 ? 'spice' : 'neutral'}>
      {activeCount} {commandCenterCopy.layers.countSuffix}
    </Badge>
  );

  return (
    <Panel
      title={commandCenterCopy.layers.title}
      action={action}
      data-testid={testId}
      className="h-full w-full"
    >
      <ul className="flex flex-col gap-1">
        {layers.map((layer) => (
          <li key={layer.id}>
            <button
              type="button"
              onClick={() => onToggle?.(layer.id)}
              className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left transition-colors duration-fast hover:bg-surface-2"
              aria-pressed={layer.enabled}
            >
              <span className="flex items-center gap-2">
                <RegistryIcon
                  name={layer.iconName}
                  width={16}
                  height={16}
                  aria-hidden="true"
                />
                <span className="font-sans text-xs text-text">{layer.label}</span>
              </span>
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  background: layer.enabled
                    ? 'var(--semantic-accent-interactive)'
                    : 'var(--semantic-border-subtle)',
                }}
                aria-hidden="true"
              />
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
