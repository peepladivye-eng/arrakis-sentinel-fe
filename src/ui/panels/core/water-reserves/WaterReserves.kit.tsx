import { WaterReservesPanel } from './index';

export function WaterReservesKitEntry() {
  return (
    <div className="max-w-[360px]">
      <WaterReservesPanel volumeKl={68.4} status="stable" reserveFloorKl={40.0} />
    </div>
  );
}

export const id = 'core-water-reserves';
export const title = 'Core: WaterReservesPanel';
export const order = 30;
export const component = WaterReservesKitEntry;
