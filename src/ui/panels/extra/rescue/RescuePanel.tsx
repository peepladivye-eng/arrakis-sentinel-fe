import { extraCopy } from '../../../../config/copy/extra.en';
import { RegistryIcon } from '../../../../icons/registry';
import { Badge, Panel, Stat } from '../../../primitives';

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

const copy = extraCopy.extra.rescue;
const badgeCopy = extraCopy.extra.badges;

export function RescuePanel({
  assignments,
  unsaved,
  dataSource,
  title = copy.title,
  className = '',
}: RescuePanelProps) {
  const action = dataSource ? (
    <Badge
      tone={dataSource === 'measured' ? 'trust' : 'warn'}
      icon={dataSource === 'measured' ? 'shield-check' : 'alert-triangle'}
    >
      {dataSource === 'measured' ? badgeCopy.measured : badgeCopy.mock}
    </Badge>
  ) : undefined;

  return (
    <Panel
      title={title}
      action={action}
      data-testid="panel-rescue-content"
      className={className}
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 rounded border border-panel-border bg-surface-2/40 p-3">
          <Stat
            label={copy.summary.assigned}
            value={assignments.length}
            tone={assignments.length > 0 ? 'trust' : 'default'}
            size="md"
          />
          <Stat
            label={copy.summary.unsaved}
            value={unsaved.length}
            tone={unsaved.length > 0 ? 'threat' : 'trust'}
            size="md"
          />
        </div>

        <section aria-label={copy.assignmentsHeading} className="flex flex-col gap-2">
          <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">
            {copy.assignmentsHeading}
          </h3>

          {assignments.length === 0 ? (
            <p className="rounded border border-panel-border bg-surface-2/20 px-3 py-2 font-sans text-xs text-text-dim">
              {copy.noAssignments}
            </p>
          ) : (
            <ul data-testid="rescue-assignments" className="flex flex-col gap-1.5">
              {assignments.map((item) => (
                <li
                  key={`${item.rescuerId}-${item.harvesterId}`}
                  data-testid={`rescue-assignment-${item.harvesterId}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-trust/40 bg-surface-2/50 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 font-mono text-text">
                    <RegistryIcon
                      name="shield-check"
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-trust"
                    />
                    <span>{item.rescuerLabel ?? item.rescuerId}</span>
                    <span className="text-text-dim">{copy.arrowLabel}</span>
                    <span className="text-spice">{item.harvesterLabel ?? item.harvesterId}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge tone="trust">
                      {copy.etaLabel} {item.etaTicks} {copy.tickUnit}
                    </Badge>
                    {item.deadlineTicks !== undefined && (
                      <span className="font-mono tabular-nums text-text-dim">
                        {copy.deadlineLabel} {item.deadlineTicks}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label={copy.unsavedHeading} className="flex flex-col gap-2">
          <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">
            {copy.unsavedHeading}
          </h3>

          {unsaved.length === 0 ? (
            <p className="rounded border border-trust/30 bg-surface-2/20 px-3 py-2 font-sans text-xs text-trust">
              {copy.allSaved}
            </p>
          ) : (
            <ul data-testid="rescue-unsaved" className="flex flex-col gap-1.5">
              {unsaved.map((item) => (
                <li
                  key={item.harvesterId}
                  data-testid={`rescue-unsaved-${item.harvesterId}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-threat/50 bg-threat/10 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 font-mono text-text">
                    <RegistryIcon
                      name="shield-x"
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-threat"
                    />
                    <span>{item.harvesterLabel ?? item.harvesterId}</span>
                  </div>

                  <Badge tone="threat" icon="alert-triangle">
                    {copy.shortfallPrefix} +{item.shortfallTicks} {copy.tickUnit}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Panel>
  );
}
