import { commandCenterCopy } from '../../../../config/copy/commandCenter.en';
import { Panel, Stat } from '../../../primitives';

export interface SolariReservePanelProps {
  amount: number | null;
  testId?: string;
}

export function SolariReservePanel({
  amount,
  testId = 'panel-solari-reserve',
}: SolariReservePanelProps) {
  return (
    <Panel
      title={commandCenterCopy.solariReserve.title}
      data-testid={testId}
      className="h-full w-full"
    >
      <Stat
        label=""
        value={
          amount !== null
            ? amount.toLocaleString('en-US', { maximumFractionDigits: 0 })
            : '—'
        }
        unit={commandCenterCopy.solariReserve.unit}
        tone="spice"
        size="lg"
      />
    </Panel>
  );
}
