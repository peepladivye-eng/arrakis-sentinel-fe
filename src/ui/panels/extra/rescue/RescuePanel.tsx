import { extraCopy } from '../../../../config/copy/extra.en';
import { RegistryIcon } from '../../../../icons/registry';
import { Badge, Panel, Stat } from '../../../primitives';

/* ---- Legacy types kept for backward compat ---- */
export interface RescueAssignment {
  readonly rescuerId: string;
  readonly rescuerLabel?: string;
  readonly harvesterId: string;
  readonly harvesterLabel?: string;
  readonly etaTicks: number;
  readonly deadlineTicks?: number;
}

export interface UnsavedHarvester {
  readonly harvesterId: string;
  readonly harvesterLabel?: string;
  readonly shortfallTicks: number;
  readonly etaTicks?: number;
  readonly deadlineTicks?: number;
}

export interface RescuePanelProps {
  readonly assignments: readonly RescueAssignment[];
  readonly unsaved: readonly UnsavedHarvester[];
  readonly dataSource?: 'mock' | 'measured';
  readonly title?: string;
  readonly className?: string;
}

/** @deprecated Use RescueDispatchPanel instead */
export function RescuePanel({ assignments, dataSource, title, className }: RescuePanelProps) {
  return (
    <RescueDispatchPanel
      targetUnit={assignments[0] ? {
        unitId: assignments[0].harvesterId,
        unitLabel: assignments[0].harvesterLabel ?? assignments[0].harvesterId,
        sectorLabel: '',
        statusNote: '',
        alertSeverity: 'assist_needed',
        crewCount: 0,
        distanceKm: 0,
        etaMinutes: assignments[0].etaTicks,
      } : null}
      dispatchStatus="idle"
      isMock={dataSource === 'mock'}
      title={title}
      className={className}
    />
  );
}

/* ---- New single-target dispatch card ---- */
export interface RescueTarget {
  unitId: string;
  unitLabel: string;
  sectorLabel: string;
  statusNote: string;
  alertSeverity: 'assist_needed' | 'critical';
  crewCount: number;
  distanceKm: number;
  etaMinutes: number;
}

export interface RescueDispatchProps {
  targetUnit?: RescueTarget | null;
  dispatchStatus: 'idle' | 'dispatched' | 'en_route';
  onDispatch?: () => void;
  isMock?: boolean;
  title?: string;
  className?: string;
  testId?: string;
}

const copy = extraCopy.extra.rescueDispatch;
const badgeCopy = extraCopy.extra.badges;

const STEPS: Array<{ key: 'idle' | 'dispatched' | 'en_route'; label: string; step: number }> = [
  { key: 'idle', label: copy.stepIdle, step: 1 },
  { key: 'dispatched', label: copy.stepDispatched, step: 2 },
  { key: 'en_route', label: copy.stepEnRoute, step: 3 },
];

function statusOrder(s: 'idle' | 'dispatched' | 'en_route'): number {
  if (s === 'idle') return 1;
  if (s === 'dispatched') return 2;
  return 3;
}

function statusFooter(s: 'idle' | 'dispatched' | 'en_route'): string {
  if (s === 'idle') return copy.idleStatus;
  if (s === 'dispatched') return copy.dispatchedStatus;
  return copy.enRouteStatus;
}

export function RescueDispatchPanel({
  targetUnit = null,
  dispatchStatus,
  onDispatch,
  isMock = false,
  title = copy.title,
  className = '',
  testId = 'panel-rescue-dispatch',
}: RescueDispatchProps) {
  const action = (
    <div className="flex items-center gap-1.5">
      {isMock && <Badge tone="neutral">{badgeCopy.mock}</Badge>}
    </div>
  );
  const activeStep = statusOrder(dispatchStatus);
  const canDispatch = dispatchStatus === 'idle' && targetUnit !== null;

  return (
    <Panel title={title} action={action} data-testid={testId} className={className}>
      <div className="flex flex-col gap-3">

        {/* Target unit card */}
        {targetUnit ? (
          <div className="rounded border border-line bg-surface-2/50 px-3 py-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-xs uppercase tracking-wide text-text-dim">{copy.targetLabel}</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-text">{targetUnit.unitLabel}</div>
                {targetUnit.sectorLabel && (
                  <div className="font-sans text-xs text-text-dim">{targetUnit.sectorLabel}</div>
                )}
                {targetUnit.statusNote && (
                  <div className="font-sans text-xs text-text-dim">{targetUnit.statusNote}</div>
                )}
              </div>
              <Badge
                tone={targetUnit.alertSeverity === 'critical' ? 'threat' : 'warn'}
                icon={targetUnit.alertSeverity === 'critical' ? 'shield-x' : 'alert-triangle'}
              >
                {targetUnit.alertSeverity === 'critical' ? copy.criticalAlert : copy.assistNeeded}
              </Badge>
            </div>
          </div>
        ) : (
          <div className="rounded border border-line bg-surface-2/40 px-3 py-2 font-sans text-xs text-text-dim">
            {copy.noTarget}
          </div>
        )}

        {/* Stats grid */}
        {targetUnit && (
          <div className="grid grid-cols-3 gap-2 rounded border border-line bg-surface-2/40 px-3 py-2">
            <Stat
              label={copy.crewLabel}
              value={targetUnit.crewCount > 0 ? `${targetUnit.crewCount} ${copy.onboardSuffix}` : '—'}
              size="sm"
            />
            <Stat
              label={copy.distanceLabel}
              value={targetUnit.distanceKm > 0 ? `${targetUnit.distanceKm.toFixed(1)} ${copy.kmSuffix}` : '—'}
              size="sm"
            />
            <Stat
              label={copy.etaTravelLabel}
              value={targetUnit.etaMinutes > 0 ? `${targetUnit.etaMinutes} ${copy.minSuffix}` : '—'}
              size="sm"
            />
          </div>
        )}

        {/* Status tracker stepper */}
        <div aria-label={copy.statusTrackerLabel}>
          <div className="mb-1.5 font-mono text-xs uppercase tracking-wide text-text-dim">{copy.statusTrackerLabel}</div>
          <div className="relative flex items-center justify-between">
            {/* Connector line */}
            <div className="absolute left-0 right-0 top-3 h-px bg-line" aria-hidden="true" />
            {STEPS.map(({ key, label, step }) => {
              const isActive = step === activeStep;
              const isDone = step < activeStep;
              return (
                <div key={key} className="relative flex flex-col items-center gap-1" style={{ zIndex: 1 }}>
                  <div
                    className={`flex h-6 w-6 items-center justify-center rounded-full border font-mono text-xs font-bold ${
                      isActive
                        ? 'border-spice bg-spice text-bg'
                        : isDone
                        ? 'border-trust bg-trust/20 text-trust'
                        : 'border-line bg-surface-2 text-text-dim'
                    }`}
                    aria-current={isActive ? 'step' : undefined}
                  >
                    {step}
                  </div>
                  <span className={`font-sans text-xs ${isActive ? 'text-spice' : isDone ? 'text-trust' : 'text-text-dim'}`}>
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Dispatch button */}
        <button
          type="button"
          disabled={!canDispatch}
          onClick={canDispatch ? onDispatch : undefined}
          data-testid="dispatch-rescue-btn"
          className="flex w-full items-center justify-between rounded border border-spice/60 bg-spice/20 px-4 py-2.5 font-mono text-sm font-semibold text-spice transition-colors duration-fast ease-out hover:bg-spice/30 disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-2 disabled:text-text-dim focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]"
          aria-disabled={!canDispatch}
        >
          <span>{copy.dispatchButton}</span>
          <RegistryIcon name="activity" aria-hidden="true" className="h-4 w-4" />
        </button>

        {/* Status footer */}
        <p className="font-sans text-xs text-text-dim">{statusFooter(dispatchStatus)}</p>
      </div>
    </Panel>
  );
}
