import { MapNavPanel } from './index';

export function MapNavKitEntry() {
  return (
    <div className="max-w-[360px]">
      <MapNavPanel scaleLabel="2 km" />
    </div>
  );
}

export const id = 'core-map-nav';
export const title = 'Core: MapNavPanel';
export const order = 45;
export const component = MapNavKitEntry;
