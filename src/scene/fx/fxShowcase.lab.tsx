import { useMemo, useState } from 'react';
import { fxCopy } from '../../config/copy/fx.en';
import { fxConfig } from '../../config/fx.config';
import { Chip } from '../../ui/primitives';
import { buildFxLabFixtures, FX_LAB_SEED } from './fixtures';
import { FraudRingLinks } from './FraudRingLinks';
import { FxLabStage } from './FxLabStage';
import { LedgerTamperPulse } from './LedgerTamperPulse';
import { QuarantineDome } from './QuarantineDome';
import { RescueBeacon } from './RescueBeacon';
import { SpoofGlitch } from './SpoofGlitch';

export function FxShowcaseLab() {
  const fixtures = useMemo(() => buildFxLabFixtures(FX_LAB_SEED), []);
  const [progress, setProgress] = useState<number>(fxConfig.lab.defaultProgress);
  const [playing, setPlaying] = useState<boolean>(true);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const [showSpoof, setShowSpoof] = useState(true);
  const [showTamper, setShowTamper] = useState(true);
  const [showRing, setShowRing] = useState(true);
  const [showDome, setShowDome] = useState(true);
  const [showRescue, setShowRescue] = useState(true);

  const expected = fxConfig.budget.expectedByEffect;
  const expectedCalls =
    (showSpoof ? expected.spoofGlitch : 0) +
    (showTamper ? expected.ledgerTamperPulse : 0) +
    (showRing ? expected.fraudRingLinks : 0) +
    (showDome ? expected.quarantineDome : 0) +
    (showRescue ? expected.rescueBeacon : 0);

  return (
    <FxLabStage
      title={fxCopy.fx.labs.showcase.panelTitle}
      progress={progress}
      onProgressChange={setProgress}
      playing={playing}
      onTogglePlaying={() => setPlaying((v) => !v)}
      onReset={() => setProgress(fxConfig.lab.defaultProgress)}
      reducedMotion={reducedMotion}
      onToggleReducedMotion={() => setReducedMotion((v) => !v)}
      expectedCalls={expectedCalls}
      extraControls={
        <>
          <Chip active={showSpoof} tone="warn" onClick={() => setShowSpoof((v) => !v)}>
            {fxCopy.fx.toggles.spoofGlitch}
          </Chip>
          <Chip active={showTamper} tone="threat" onClick={() => setShowTamper((v) => !v)}>
            {fxCopy.fx.toggles.ledgerTamperPulse}
          </Chip>
          <Chip active={showRing} tone="threat" onClick={() => setShowRing((v) => !v)}>
            {fxCopy.fx.toggles.fraudRingLinks}
          </Chip>
          <Chip active={showDome} tone="warn" onClick={() => setShowDome((v) => !v)}>
            {fxCopy.fx.toggles.quarantineDome}
          </Chip>
          <Chip active={showRescue} tone="trust" onClick={() => setShowRescue((v) => !v)}>
            {fxCopy.fx.toggles.rescueBeacon}
          </Chip>
        </>
      }
    >
      {showSpoof && (
        <SpoofGlitch
          position={fixtures.spoofGlitch.position}
          intensity={fixtures.spoofGlitch.intensity}
          flagged={fixtures.spoofGlitch.flagged}
          reducedMotion={reducedMotion}
        />
      )}
      {showTamper && (
        <LedgerTamperPulse
          position={fixtures.ledgerTamperPulse.position}
          progress={progress}
          reducedMotion={reducedMotion}
        />
      )}
      {showRing && (
        <FraudRingLinks links={fixtures.fraudRingLinks} reducedMotion={reducedMotion} />
      )}
      {showDome && (
        <QuarantineDome
          position={fixtures.quarantineDome.position}
          radius={fixtures.quarantineDome.radius}
          progress={progress}
          reducedMotion={reducedMotion}
        />
      )}
      {showRescue && (
        <RescueBeacon
          from={fixtures.rescueBeacon.from}
          to={fixtures.rescueBeacon.to}
          progress={progress}
          reducedMotion={reducedMotion}
        />
      )}
    </FxLabStage>
  );
}

export const id = fxCopy.fx.labs.showcase.id;
export const title = fxCopy.fx.labs.showcase.title;
export const order = 19;
export const seed = FX_LAB_SEED;
export const component = FxShowcaseLab;
