import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { SolariReservePanel } from '../../../ui/panels/core/solari-reserve';
import { connectRuntime } from '../../runtime';

export function SolariReserveAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.tick);

  const frame = connectRuntime.store.getFrame();
  
  if (!frame) {
    return <SolariReservePanel amount={null} testId={`panel-${panelId}`} />;
  }

  // Get solari amount from kpis_solari (optional field)
  const amount = frame.kpis_solari?.net_profit ?? null;

  return (
    <SolariReservePanel
      amount={amount}
      testId={`panel-${panelId}`}
    />
  );
}
