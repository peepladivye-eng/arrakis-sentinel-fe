import { useMemo, useState } from 'react';
import { fxCopy } from '../../config/copy/fx.en';
import { fxConfig } from '../../config/fx.config';
import { Chip } from '../../ui/primitives';
import { buildFxLabFixtures, FX_LAB_SEED } from './fixtures';
import { FxLabStage } from './FxLabStage';
import { SpoofGlitch } from './SpoofGlitch';

export function SpoofGlitchLab() {
  const fixtures = useMemo(() => buildFxLabFixtures(FX_LAB_SEED), []);
  const [progress, setProgress] = useState<number>(fixtures.spoofGlitch.intensity);
  const [flagged, setFlagged] = useState<boolean>(fixtures.spoofGlitch.flagged);
  const [playing, setPlaying] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  return (
    <FxLabStage
      title={fxCopy.fx.labs.spoofGlitch.panelTitle}
      progress={progress}
      onProgressChange={setProgress}
      playing={playing}
      onTogglePlaying={() => setPlaying((v) => !v)}
      onReset={() => setProgress(fixtures.spoofGlitch.intensity)}
      reducedMotion={reducedMotion}
      onToggleReducedMotion={() => setReducedMotion((v) => !v)}
      expectedCalls={fxConfig.budget.expectedByEffect.spoofGlitch}
      extraControls={
        <>
          <Chip active={flagged} tone="threat" onClick={() => setFlagged((v) => !v)}>
            {fxCopy.fx.controls.flagged}
          </Chip>
          <span className="font-mono text-xs text-text-dim">
            {fxCopy.fx.controls.intensity}: {progress.toFixed(2)}
          </span>
        </>
      }
    >
      <SpoofGlitch
        position={[0, 0, 0]}
        intensity={progress}
        flagged={flagged}
        reducedMotion={reducedMotion}
      />
    </FxLabStage>
  );
}

export const id = fxCopy.fx.labs.spoofGlitch.id;
export const title = fxCopy.fx.labs.spoofGlitch.title;
export const order = 20;
export const seed = FX_LAB_SEED;
export const component = SpoofGlitchLab;
