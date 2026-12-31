import { WaterPanel } from './WaterPanel';
import { createWaterPanelFixture } from './WaterPanel.fixtures';

export function WaterPanelKitEntry() {
  const fixture = createWaterPanelFixture();
  return (
    <div className="max-w-[420px]">
      <WaterPanel
        reserveKl={fixture.reserveKl}
        reserveStatus={fixture.reserveStatus}
        forecastPoints={fixture.forecastPoints}
        watchKl={fixture.watchKl}
        floorKl={fixture.floorKl}
        horizonHours={fixture.horizonHours}
        isMock
      />
    </div>
  );
}

export const id = 'core-water-forecast';
export const title = 'Core: WaterForecast';
export const order = 20;
export const component = WaterPanelKitEntry;
