import { commandCenterCopy } from '../../../../config/copy/commandCenter.en';
import { MapKeyPanel } from './index';

export function MapKeyKitEntry() {
  return (
    <div className="w-full">
      <MapKeyPanel
        sectorLabel="07"
        items={[
          { iconName: 'map-scale', label: commandCenterCopy.mapKey.items.route },
          { iconName: 'shield-trusted', label: commandCenterCopy.mapKey.items.trustRing },
          { iconName: 'alert-warning', label: commandCenterCopy.mapKey.items.upperBound },
          { iconName: 'playback', label: commandCenterCopy.mapKey.items.cameraPath },
        ]}
      />
    </div>
  );
}

export const id = 'core-map-key';
export const title = 'Core: MapKeyPanel';
export const order = 50;
export const component = MapKeyKitEntry;
