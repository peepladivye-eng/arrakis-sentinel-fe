import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { AssetIntegrityPanel } from '../../../ui/panels/core/asset-integrity';
import type { IntegrityStatus } from '../../../ui/panels/core/asset-integrity';
import { connectRuntime } from '../../runtime';

export function AssetIntegrityAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.tick);

  const frame = connectRuntime.store.getFrame();
  
  if (!frame) {
    return <AssetIntegrityPanel integrityPct={null} status="ok" lowestEntityLabel={null} lowestEntityPct={null} testId={`panel-${panelId}`} />;
  }

  // Use mission_health as a proxy for overall integrity
  const integrityPct = frame.kpis.mission_health;
  
  // Determine status
  let status: IntegrityStatus = 'ok';
  if (integrityPct < 60) status = 'critical';
  else if (integrityPct < 80) status = 'watch';
  
  // Find entity with lowest trust/status
  const entities = frame.entities.filter((e) => e.trust !== undefined);
  let lowestEntity = entities[0];
  for (const e of entities) {
    if ((e.trust ?? 100) < (lowestEntity?.trust ?? 100)) {
      lowestEntity = e;
    }
  }
  
  const lowestEntityLabel = lowestEntity?.name ?? null;
  const lowestEntityPct = lowestEntity ? Math.round((lowestEntity.trust ?? 100)) : null;

  return (
    <AssetIntegrityPanel
      integrityPct={integrityPct}
      status={status}
      lowestEntityLabel={lowestEntityLabel}
      lowestEntityPct={lowestEntityPct}
      testId={`panel-${panelId}`}
    />
  );
}
