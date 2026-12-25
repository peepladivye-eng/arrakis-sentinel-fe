import { Badge, Chip } from '../../../primitives';
import { coreCopy } from '../../../../config/copy/core.en';

export interface PanelEmptyStateProps {
  message: string;
  testId?: string;
}

export function PanelEmptyState({ message, testId }: PanelEmptyStateProps) {
  return (
    <div
      data-testid={testId}
      role="status"
      className="flex min-h-[48px] items-center justify-center rounded border border-dashed border-line bg-surface-1/60 px-3 py-2 text-center font-sans text-xs text-text-dim"
    >
      {message}
    </div>
  );
}

export interface PanelErrorStateProps {
  message: string;
  onRetry?: () => void;
  testId?: string;
}

export function PanelErrorState({ message, onRetry, testId }: PanelErrorStateProps) {
  return (
    <div
      data-testid={testId}
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded border border-threat/50 bg-threat/10 px-3 py-2"
    >
      <div className="flex min-w-0 items-center gap-2">
        <Badge tone="threat" icon="shield-x">
          {coreCopy.core.common.errorPrefix}
        </Badge>
        <span className="font-sans text-xs text-text">{message}</span>
      </div>
      {onRetry && (
        <Chip tone="threat" onClick={onRetry}>
          {coreCopy.core.common.retry}
        </Chip>
      )}
    </div>
  );
}
