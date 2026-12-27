import { useMemo, useState } from 'react';
import { fxCopy } from '../../config/copy/fx.en';
import { fxConfig } from '../../config/fx.config';
import { buildFxLabFixtures, FX_LAB_SEED } from './fixtures';
import { FxLabStage } from './FxLabStage';
import { QuarantineDome } from './QuarantineDome';

export function QuarantineDomeLab() {
  const fixtures = useMemo(() => buildFxLabFixtures(FX_LAB_SEED), []);
  const [progress, setProgress] = useState<number>(fxConfig.lab.defaultProgress);
  const [playing, setPlaying] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  return (
    <FxLabStage
      title={fxCopy.fx.labs.quarantineDome.panelTitle}
      progress={progress}
      onProgressChange={setProgress}
      playing={playing}
      onTogglePlaying={() => setPlaying((v) => !v)}
      onReset={() => setProgress(fxConfig.lab.defaultProgress)}
      reducedMotion={reducedMotion}
      onToggleReducedMotion={() => setReducedMotion((v) => !v)}
      expectedCalls={fxConfig.budget.expectedByEffect.quarantineDome}
    >
      <QuarantineDome
        position={[0, 0, 0]}
        radius={fixtures.quarantineDome.radius}
        progress={progress}
        reducedMotion={reducedMotion}
      />
    </FxLabStage>
  );
}

export const id = fxCopy.fx.labs.quarantineDome.id;
export const title = fxCopy.fx.labs.quarantineDome.title;
export const order = 23;
export const seed = FX_LAB_SEED;
export const component = QuarantineDomeLab;
