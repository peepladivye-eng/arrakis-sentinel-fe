import { AssetIntegrityPanel } from './index';

export function AssetIntegrityKitEntry() {
  return (
    <div className="max-w-[360px]">
      <AssetIntegrityPanel
        integrityPct={82}
        status="watch"
        lowestEntityLabel="Refinery R-04"
        lowestEntityPct={61}
      />
    </div>
  );
}

export const id = 'core-asset-integrity';
export const title = 'Core: AssetIntegrityPanel';
export const order = 35;
export const component = AssetIntegrityKitEntry;
