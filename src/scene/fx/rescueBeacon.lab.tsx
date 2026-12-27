import { useMemo, useState } from 'react';
import { fxCopy } from '../../config/copy/fx.en';
import { fxConfig } from '../../config/fx.config';
import { buildFxLabFixtures, FX_LAB_SEED } from './fixtures';
import { FxLabStage } from './FxLabStage';
import { RescueBeacon } from './RescueBeacon';

export function RescueBeaconLab() {
  const fixtures = useMemo(() => buildFxLabFixtures(FX_LAB_SEED), []);
  const [progress, setProgress] = useState<number>(0.65);
  const [playing, setPlaying] = useState<boolean>(true);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  return (
    <FxLabStage
      title={fxCopy.fx.labs.rescueBeacon.panelTitle}
      progress={progress}
      onProgressChange={setProgress}
      playing={playing}
      onTogglePlaying={() => setPlaying((v) => !v)}
      onReset={() => setProgress(0.65)}
      reducedMotion={reducedMotion}
      onToggleReducedMotion={() => setReducedMotion((v) => !v)}
      expectedCalls={fxConfig.budget.expectedByEffect.rescueBeacon}
    >
      <RescueBeacon
        from={fixtures.rescueBeacon.from}
        to={fixtures.rescueBeacon.to}
        progress={progress}
        reducedMotion={reducedMotion}
      />
    </FxLabStage>
  );
}

export const id = fxCopy.fx.labs.rescueBeacon.id;
export const title = fxCopy.fx.labs.rescueBeacon.title;
export const order = 24;
export const seed = FX_LAB_SEED;
export const component = RescueBeaconLab;
