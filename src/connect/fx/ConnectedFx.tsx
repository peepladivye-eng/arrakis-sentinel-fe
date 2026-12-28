import { useMemo } from 'react';
import type { Snapshot } from '../../api/types';
import type { HeightSampler } from '../../scene/entities/types';
import {
  FraudRingLinks,
  LedgerTamperPulse,
  QuarantineDome,
  RescueBeacon,
  SpoofGlitch,
} from '../../scene/fx';
import { mapFxFromSnapshot } from './mapFxFromSnapshot';

export interface ConnectedFxProps {
  snapshot: Snapshot | null;
  gridSize: number;
  sampleHeight?: HeightSampler;
  reducedMotion?: boolean;
}

/**
 * Connects scripted snapshot events to presentational scene FX components.
 * All progress values are derived purely from event tick age in the snapshot.
 */
export function ConnectedFx({
  snapshot,
  gridSize,
  sampleHeight,
  reducedMotion = false,
}: ConnectedFxProps) {
  const fxState = useMemo(
    () => mapFxFromSnapshot(snapshot, gridSize, sampleHeight),
    [snapshot, gridSize, sampleHeight],
  );

  return (
    <group name="connected-event-fx">
      {fxState.spoofs.map((item) => (
        <SpoofGlitch
          key={item.id}
          position={item.position}
          intensity={item.intensity}
          flagged={item.flagged}
          reducedMotion={reducedMotion}
        />
      ))}
      {fxState.tamperPulses.map((item) => (
        <LedgerTamperPulse
          key={item.id}
          position={item.position}
          progress={item.progress}
          reducedMotion={reducedMotion}
        />
      ))}
      {fxState.fraudLinks.length > 0 && (
        <FraudRingLinks links={fxState.fraudLinks} reducedMotion={reducedMotion} />
      )}
      {fxState.quarantineDomes.map((item) => (
        <QuarantineDome
          key={item.id}
          position={item.position}
          radius={item.radius}
          progress={item.progress}
          reducedMotion={reducedMotion}
        />
      ))}
      {fxState.rescueBeacons.map((item) => (
        <RescueBeacon
          key={item.id}
          from={item.from}
          to={item.to}
          progress={item.progress}
          reducedMotion={reducedMotion}
        />
      ))}
    </group>
  );
}
