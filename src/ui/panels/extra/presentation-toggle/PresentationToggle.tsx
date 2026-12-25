import { useEffect, useState } from 'react';
import { extraCopy } from '../../../../config/copy/extra.en';
import '../../../../styles/presentation.css';
import { Chip } from '../../../primitives';

export const PRESENTATION_DATA_ATTR = 'data-presentation';

export interface PresentationToggleProps {
  readonly active?: boolean;
  readonly defaultActive?: boolean;
  readonly onToggle?: (active: boolean) => void;
  readonly target?: HTMLElement | null;
  readonly className?: string;
}

const copy = extraCopy.extra.presentationToggle;

export function PresentationToggle({
  active,
  defaultActive = false,
  onToggle,
  target,
  className = '',
}: PresentationToggleProps) {
  const [internalActive, setInternalActive] = useState<boolean>(defaultActive);
  const isControlled = active !== undefined;
  const isActive = isControlled ? active : internalActive;

  useEffect(() => {
    const el = target ?? document.documentElement;
    if (isActive) {
      el.setAttribute(PRESENTATION_DATA_ATTR, 'true');
    } else {
      el.removeAttribute(PRESENTATION_DATA_ATTR);
    }
  }, [isActive, target]);

  function handleClick() {
    const next = !isActive;
    if (!isControlled) {
      setInternalActive(next);
    }
    onToggle?.(next);
  }

  return (
    <div
      data-testid="presentation-toggle"
      data-presentation-accent={isActive ? 'true' : undefined}
      className={`inline-flex items-center ${className}`.trim()}
    >
      <Chip
        active={isActive}
        tone="spice"
        onClick={handleClick}
        className="whitespace-nowrap"
      >
        <span>{copy.label}</span>
        <span className="tabular-nums opacity-80">{copy.scaleLabel}</span>
      </Chip>
    </div>
  );
}
