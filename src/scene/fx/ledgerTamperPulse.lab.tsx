import { useState } from 'react';
import { fxCopy } from '../../config/copy/fx.en';
import { fxConfig } from '../../config/fx.config';
import { FX_LAB_SEED } from './fixtures';
import { FxLabStage } from './FxLabStage';
import { LedgerTamperPulse } from './LedgerTamperPulse';

export function LedgerTamperPulseLab() {
  const [progress, setProgress] = useState<number>(fxConfig.lab.defaultProgress);
  const [playing, setPlaying] = useState<boolean>(true);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  return (
    <FxLabStage
      title={fxCopy.fx.labs.ledgerTamperPulse.panelTitle}
      progress={progress}
      onProgressChange={setProgress}
      playing={playing}
      onTogglePlaying={() => setPlaying((v) => !v)}
      onReset={() => setProgress(fxConfig.lab.defaultProgress)}
      reducedMotion={reducedMotion}
      onToggleReducedMotion={() => setReducedMotion((v) => !v)}
      expectedCalls={fxConfig.budget.expectedByEffect.ledgerTamperPulse}
    >
      <LedgerTamperPulse
        position={[0, 0, 0]}
        progress={progress}
        reducedMotion={reducedMotion}
      />
    </FxLabStage>
  );
}

export const id = fxCopy.fx.labs.ledgerTamperPulse.id;
export const title = fxCopy.fx.labs.ledgerTamperPulse.title;
export const order = 21;
export const seed = FX_LAB_SEED;
export const component = LedgerTamperPulseLab;
