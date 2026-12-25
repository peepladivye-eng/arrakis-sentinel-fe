import { extraCopy } from '../../../../config/copy/extra.en';
import { RegistryIcon } from '../../../../icons/registry';
import { Badge, Panel, Stat, type StatTone } from '../../../primitives';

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
  readonly assumptions: readonly ImpactAssumption[];
  readonly dataSource: ImpactDataSource;
  readonly title?: string;
  readonly currencyUnit?: string;
  readonly shortageUnit?: string;
  readonly className?: string;
}

const copy = extraCopy.extra.impact;
const badgeCopy = extraCopy.extra.badges;

const policyToneMap: Record<ImpactPolicyId, StatTone> = {
  baseline: 'default',
  sentinel_no_trust: 'warn',
  sentinel_full: 'trust',
};

function formatSigned(value: number): string {
  const rounded = Math.round(value);
  const abs = Math.abs(rounded).toLocaleString('en-US');
  if (rounded > 0) return `+${abs}`;
  if (rounded < 0) return `-${abs}`;
  return '0';
}

function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

function formatDecimal(value: number): string {
  return Number.isInteger(value) ? value.toString() : value.toFixed(1);
}

export function ImpactPanel({
  policies,
  assumptions,
  dataSource,
  title = copy.title,
  currencyUnit = copy.units.solari,
  shortageUnit = copy.units.hours,
  className = '',
}: ImpactPanelProps) {
  const isMeasured = dataSource === 'measured';
  const sourceBadge = (
    <Badge
      tone={isMeasured ? 'trust' : 'warn'}
      icon={isMeasured ? 'shield-check' : 'alert-triangle'}
    >
      {isMeasured ? badgeCopy.measured : badgeCopy.mock}
    </Badge>
  );

  return (
    <Panel
      title={title}
      action={sourceBadge}
      data-testid="panel-impact-content"
      className={className}
    >
      <div className="flex flex-col gap-4">
        <div
          className="grid grid-cols-1 gap-3 md:grid-cols-3"
          data-testid="impact-policy-columns"
        >
          {policies.map((entry) => {
            const heading = entry.label ?? copy.policies[entry.policy];
            const isFull = entry.policy === 'sentinel_full';
            const isBaseline = entry.policy === 'baseline';
            const ciText = entry.lossAvoidedCi95
              ? `[${formatSigned(entry.lossAvoidedCi95.low)}, ${formatSigned(entry.lossAvoidedCi95.high)}] ${currencyUnit}`
              : isBaseline
                ? copy.baselineRef
                : undefined;

            return (
              <div
                key={entry.policy}
                data-testid={`impact-col-${entry.policy}`}
                className={`flex flex-col gap-3 rounded-lg border p-3 ${
                  isFull
                    ? 'border-trust/50 bg-surface-2/80'
                    : 'border-line bg-surface-2/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-panel-border pb-2">
                  <span className="font-mono text-xs font-medium uppercase tracking-wider text-text">
                    {heading}
                  </span>
                  {isFull && (
                    <RegistryIcon
                      name="shield-check"
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 text-trust"
                    />
                  )}
                </div>

                <Stat
                  label={copy.metrics.netProfit}
                  value={formatSigned(entry.netProfit)}
                  unit={currencyUnit}
                  tone={policyToneMap[entry.policy]}
                  size="lg"
                />

                <Stat
                  label={copy.metrics.lossAvoided}
                  value={isBaseline ? '0' : formatSigned(entry.lossAvoided)}
                  unit={currencyUnit}
                  delta={ciText}
                  tone={entry.lossAvoided > 0 ? 'trust' : entry.lossAvoided < 0 ? 'threat' : 'default'}
                  size="md"
                />

                <div className="grid grid-cols-2 gap-2 border-t border-panel-border pt-2">
                  <Stat
                    label={copy.metrics.harvestersLost}
                    value={formatDecimal(entry.harvestersLost)}
                    tone={entry.harvestersLost > 0 ? 'threat' : 'trust'}
                    size="sm"
                  />
                  <Stat
                    label={copy.metrics.harvestersSaved}
                    value={formatDecimal(entry.harvestersSaved)}
                    tone={entry.harvestersSaved > 0 ? 'trust' : 'default'}
                    size="sm"
                  />
                  <Stat
                    label={copy.metrics.fraudLoss}
                    value={formatNumber(entry.fraudLoss)}
                    unit={currencyUnit}
                    tone={entry.fraudLoss > 0 ? 'warn' : 'trust'}
                    size="sm"
                  />
                  <Stat
                    label={copy.metrics.shortageExposure}
                    value={formatDecimal(entry.shortageExposure)}
                    unit={shortageUnit}
                    tone={entry.shortageExposure > 0 ? 'water' : 'trust'}
                    size="sm"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <section
          aria-label={copy.assumptionsHeading}
          className="rounded-lg border border-panel-border bg-surface-2/30 p-3"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">
              {copy.assumptionsHeading}
            </h3>
            <span className="font-sans text-xs text-text-dim">{copy.syntheticNote}</span>
          </div>
          <ul
            data-testid="impact-assumptions"
            className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2"
          >
            {assumptions.map((item) => (
              <li
                key={item.id}
                className="flex items-baseline justify-between gap-2 border-b border-panel-border/60 pb-1 text-xs"
              >
                <span className="font-sans text-text-dim">{item.label}</span>
                <span className="font-mono tabular-nums text-text">{item.value}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Panel>
  );
}
