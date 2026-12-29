import { extraCopy } from '../../../../config/copy/extra.en';
import { RegistryIcon } from '../../../../icons/registry';
import { Badge, Panel, Stat } from '../../../primitives';

export type ImpactPolicyId = 'baseline' | 'sentinel_no_trust' | 'sentinel_full';
export type ImpactDataSource = 'mock' | 'measured';

export interface PairedInterval {
  readonly low: number;
  readonly high: number;
}

export interface PolicyImpactMetrics {
  readonly policy: ImpactPolicyId;
  readonly label?: string;
  readonly netProfit: number;
  readonly grossYield: number;
  readonly projectedCost: number;
  readonly waterKl: number;
  readonly deltaVsBase?: number;
  readonly lossAvoided: number;
  readonly lossAvoidedCi95?: PairedInterval | null;
  readonly harvestersLost: number;
  readonly harvestersSaved: number;
  readonly fraudLoss: number;
  readonly shortageExposure: number;
}

export interface ImpactAssumption {
  readonly id: string;
  readonly label: string;
  readonly value: string;
}

export interface ImpactPanelProps {
  readonly policies: readonly [PolicyImpactMetrics, PolicyImpactMetrics, PolicyImpactMetrics];
  readonly assumptions?: readonly ImpactAssumption[];
  readonly dataSource: ImpactDataSource;
  readonly activePolicyId?: ImpactPolicyId;
  readonly title?: string;
  readonly currencyUnit?: string;
  readonly className?: string;
}

const copy = extraCopy.extra.impact;
const badgeCopy = extraCopy.extra.badges;

function formatLarge(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

function formatSigned(value: number): string {
  const rounded = Math.round(value);
  const abs = Math.abs(rounded).toLocaleString('en-US');
  if (rounded > 0) return `+${abs}`;
  if (rounded < 0) return `-${abs}`;
  return '0';
}

export function ImpactPanel({
  policies,
  dataSource,
  activePolicyId = 'sentinel_no_trust',
  title = copy.title,
  currencyUnit = copy.units.solari,
  className = '',
}: ImpactPanelProps) {
  const isMeasured = dataSource === 'measured';
  const activePolicy = policies.find((p) => p.policy === activePolicyId) ?? policies[1];
  const basePolicy = policies[0];

  const deltaVsBase =
    activePolicy.deltaVsBase !== undefined
      ? activePolicy.deltaVsBase
      : activePolicy.netProfit - basePolicy.netProfit;

  const baseLabel = basePolicy.label ?? copy.policies[basePolicy.policy];

  const headerAction = (
    <div className="flex items-center gap-1.5">
      <Badge tone={isMeasured ? 'trust' : 'warn'} icon={isMeasured ? 'shield-check' : 'alert-triangle'}>
        {isMeasured ? badgeCopy.measured : badgeCopy.mock}
      </Badge>
      <Badge tone="trust" icon="shield-check">{badgeCopy.activePolicy}</Badge>
    </div>
  );

  return (
    <Panel title={title} action={headerAction} data-testid="panel-impact-content" className={className}>
      <div className="flex flex-col gap-4">
        {/* Headline */}
        <div className="flex flex-col gap-1 rounded border border-line bg-surface-2/50 px-3 py-3">
          <div className="flex items-baseline justify-between gap-2">
            <Stat
              label={copy.netRecovery}
              value={formatLarge(activePolicy.netProfit)}
              unit={currencyUnit}
              tone="trust"
              size="lg"
            />
            <Badge tone="trust" icon="shield-check">
              {activePolicy.label ?? copy.policies[activePolicy.policy]}
            </Badge>
          </div>
          {deltaVsBase !== 0 && (
            <span className="font-mono text-xs text-trust tabular-nums">
              {formatSigned(deltaVsBase)} {currencyUnit} vs {baseLabel}
            </span>
          )}
        </div>

        {/* Gross yield + projected cost */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded border border-line bg-surface-2/40 px-3 py-2">
            <Stat label={copy.grossYield} value={formatLarge(activePolicy.grossYield)} unit={currencyUnit} tone="spice" size="md" />
          </div>
          <div className="rounded border border-line bg-surface-2/40 px-3 py-2">
            <Stat label={copy.projectedCost} value={formatLarge(activePolicy.projectedCost)} unit={currencyUnit} tone="default" size="md" />
          </div>
        </div>

        {/* Policy comparison table */}
        <div className="overflow-x-auto rounded border border-line">
          <table className="w-full border-collapse text-left font-mono text-xs" data-testid="impact-policy-table">
            <thead className="bg-surface-2 text-text-dim">
              <tr>
                <th className="border-b border-line px-2 py-1.5 font-medium">{copy.policyCol}</th>
                <th className="border-b border-line px-2 py-1.5 font-medium text-right">{copy.netSolCol}</th>
                <th className="border-b border-line px-2 py-1.5 font-medium text-right">{copy.deltaVsBase}</th>
                <th className="border-b border-line px-2 py-1.5 font-medium text-right">{copy.waterCol}</th>
              </tr>
            </thead>
            <tbody>
              {policies.map((entry) => {
                const isActive = entry.policy === activePolicyId;
                const isBase = entry.policy === basePolicy.policy;
                const delta = isBase ? null : entry.netProfit - basePolicy.netProfit;
                return (
                  <tr
                    key={entry.policy}
                    data-testid={`impact-row-${entry.policy}`}
                    className={`border-b border-line/50 last:border-b-0 ${isActive ? 'bg-trust/8' : ''}`}
                  >
                    <td className="px-2 py-1.5">
                      <span className="flex items-center gap-1.5">
                        {isActive && (
                          <RegistryIcon name="shield-check" aria-hidden="true" className="h-3 w-3 shrink-0 text-trust" />
                        )}
                        <span className={isActive ? 'text-trust' : 'text-text'}>
                          {entry.label ?? copy.policies[entry.policy]}
                        </span>
                      </span>
                    </td>
                    <td className="px-2 py-1.5 tabular-nums text-right text-text">
                      {formatLarge(entry.netProfit)}
                    </td>
                    <td className={`px-2 py-1.5 tabular-nums text-right ${delta !== null && delta > 0 ? 'text-trust' : delta !== null && delta < 0 ? 'text-threat' : 'text-text-dim'}`}>
                      {delta !== null ? formatSigned(delta) : '—'}
                    </td>
                    <td className="px-2 py-1.5 tabular-nums text-right text-water">
                      {entry.waterKl.toFixed(1)} kL
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="px-2 py-1 font-sans text-xs text-text-dim">Net recovery = gross yield − projected cost</p>
        </div>
      </div>
    </Panel>
  );
}
