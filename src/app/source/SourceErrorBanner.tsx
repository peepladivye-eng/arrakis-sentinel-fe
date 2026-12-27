import { Badge, Panel } from '../../ui/primitives';

export interface SourceErrorBannerProps {
  title: string;
  code: string;
  message: string;
  path?: string;
  pathLabel?: string;
  tapeVersion?: string;
  expectedMajor?: number;
  expectedVersionLabel?: string;
  tapeVersionLabel?: string;
  retryLabel?: string;
  onRetry?: () => void;
  className?: string;
}

/**
 * Presentational error notice for invalid tapes or broken snapshot sources.
 * Uses only primitives and typed local props (AGENTS.md F1, F3, S2).
 */
export function SourceErrorBanner({
  title,
  code,
  message,
  path,
  pathLabel = 'FIELD PATH',
  tapeVersion,
  expectedMajor,
  expectedVersionLabel = 'EXPECTED MAJOR',
  tapeVersionLabel = 'TAPE VERSION',
  retryLabel = 'Retry',
  onRetry,
  className = '',
}: SourceErrorBannerProps) {
  return (
    <div role="alert" data-testid="source-error-banner" className={className}>
      <Panel
        variant="raised"
        title={title}
        action={<Badge tone="threat">{code}</Badge>}
        className="border-threat/50"
      >
        <p className="text-sm text-text">{message}</p>
        {(path !== undefined || tapeVersion !== undefined || expectedMajor !== undefined) && (
          <div className="mt-2 flex flex-wrap gap-2 font-mono text-xs text-text-dim">
            {path !== undefined && (
              <span data-testid="source-error-path">
                {pathLabel}: {path}
              </span>
            )}
            {tapeVersion !== undefined && (
              <span data-testid="source-error-tape-version">
                {tapeVersionLabel}: {tapeVersion}
              </span>
            )}
            {expectedMajor !== undefined && (
              <span data-testid="source-error-expected-major">
                {expectedVersionLabel}: {expectedMajor}
              </span>
            )}
          </div>
        )}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded border border-threat/50 bg-threat/15 px-3 py-1 font-mono text-xs font-medium uppercase tracking-wider text-threat transition-colors duration-base ease-out hover:bg-threat/25"
          >
            {retryLabel}
          </button>
        )}
      </Panel>
    </div>
  );
}
