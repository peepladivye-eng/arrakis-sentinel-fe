import { useMemo, useState } from 'react';
import { fxCopy } from '../../config/copy/fx.en';
import { fxConfig } from '../../config/fx.config';
import { Badge } from '../../ui/primitives';
import { buildSeededFraudLinks, FX_LAB_SEED } from './fixtures';
import { FraudRingLinks } from './FraudRingLinks';
import { FxLabStage } from './FxLabStage';

export function FraudRingLinksLab() {
  const allLinks = useMemo(() => buildSeededFraudLinks(FX_LAB_SEED, 7, 8), []);
  const [progress, setProgress] = useState<number>(1);
  const [playing, setPlaying] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const visibleCount = Math.max(0, Math.round(allLinks.length * progress));
  const visibleLinks = useMemo(() => allLinks.slice(0, visibleCount), [allLinks, visibleCount]);

  return (
    <FxLabStage
      title={fxCopy.fx.labs.fraudRingLinks.panelTitle}
      progress={progress}
      onProgressChange={setProgress}
      playing={playing}
      onTogglePlaying={() => setPlaying((v) => !v)}
      onReset={() => setProgress(1)}
      reducedMotion={reducedMotion}
      onToggleReducedMotion={() => setReducedMotion((v) => !v)}
      expectedCalls={fxConfig.budget.expectedByEffect.fraudRingLinks}
      extraControls={
        <>
          <Badge tone="threat">{fxCopy.fx.badges.instanced}</Badge>
          <span className="font-mono text-xs text-text-dim">
            {fxCopy.fx.controls.links}: {visibleLinks.length}/{allLinks.length}
          </span>
        </>
      }
    >
      <group position={[10, 0, -6]}>
        <FraudRingLinks links={visibleLinks} reducedMotion={reducedMotion} />
      </group>
    </FxLabStage>
  );
}

export const id = fxCopy.fx.labs.fraudRingLinks.id;
export const title = fxCopy.fx.labs.fraudRingLinks.title;
export const order = 22;
export const seed = FX_LAB_SEED;
export const component = FraudRingLinksLab;
