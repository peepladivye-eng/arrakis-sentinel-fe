import type { RescueTarget } from './RescuePanel';

export interface RescueDispatchFixture {
  targetUnit: RescueTarget;
  dispatchStatus: 'idle' | 'dispatched' | 'en_route';
}

export function createRescueDispatchFixture(): RescueDispatchFixture {
  return {
    targetUnit: {
      unitId: 'harv-h07',
      unitLabel: 'Harvester H-07',
      sectorLabel: 'Sector E-06',
      statusNote: 'Immobilised in dune drift',
      alertSeverity: 'assist_needed',
      crewCount: 4,
      distanceKm: 2.8,
      etaMinutes: 8,
    },
    dispatchStatus: 'idle',
  };
}

export const rescueDispatchFixture: RescueDispatchFixture = createRescueDispatchFixture();
