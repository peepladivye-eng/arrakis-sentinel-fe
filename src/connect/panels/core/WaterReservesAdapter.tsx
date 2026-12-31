import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { WaterReservesPanel } from '../../../ui/panels/core/water-reserves';
import type { WaterStatus } from '../../../ui/panels/core/water-reserves';
import { connectRuntime } from '../../runtime';

export function WaterReservesAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.tick);

  const frame = connectRuntime.store.getFrame();
  
  if (!frame) {
    return <WaterReservesPanel volumeKl={null} status="stable" reserveFloorKl={null} testId={`panel-${panelId}`} />;
  }

  // Aggregate water from all outposts
  const outposts = frame.entities.filter((e) => e.kind === 'outpost');
  const totalWaterKl = outposts.reduce((sum, o) => sum + ((o.tank_l ?? 0) / 1000), 0);
  const totalCapKl = outposts.reduce((sum, o) => sum + ((o.cap_l ?? 0) / 1000), 0);
  
  // Determine status based on percentage
  const pct = totalCapKl > 0 ? (totalWaterKl / totalCapKl) * 100 : 100;
  let status: WaterStatus = 'stable';
  if (pct < 20) status = 'critical';
  else if (pct < 35) status = 'low';
  
  // Reserve floor is 20% of capacity
  const reserveFloorKl = totalCapKl * 0.2;

  return (
    <WaterReservesPanel
      volumeKl={totalWaterKl}
      status={status}
      reserveFloorKl={reserveFloorKl}
      testId={`panel-${panelId}`}
    />
  );
}
