import { coreCopy } from '../../../../config/copy/core.en';
import { createSeededRng, seededInt } from '../shared/seeded';
import type { TopBarKpi, TopBarPolicy, TopBarSpeed } from './TopBar';

export interface TopBarFixture {
  missionHealth: number;
  kpis: readonly TopBarKpi[];
  simTime: string;
  tick: number;
  speed: TopBarSpeed;
  playing: boolean;
  policy: TopBarPolicy;
}

export function createTopBarFixture(seed = 2027): TopBarFixture {
  const rng = createSeededRng(seed);
  const spice = seededInt(rng, 118, 184);
  const activeHarvesters = seededInt(rng, 7, 10);
  const waterMinDays = (1.4 + rng() * 1.9).toFixed(1);
  const flagged = seededInt(rng, 1, 5);

  return {
    missionHealth: 84,
    kpis: [
      {
        id: 'spice',
        label: coreCopy.core.topBar.spiceLabel,
        value: `${spice}${coreCopy.core.common.tonnesSuffix}`,
        tone: 'spice',
      },
      {
        id: 'harvesters',
        label: coreCopy.core.topBar.harvestersLabel,
        value: `${activeHarvesters}/10`,
        tone: 'trust',
      },
      {
        id: 'waterMin',
        label: coreCopy.core.topBar.waterMinLabel,
        value: `${waterMinDays}${coreCopy.core.common.daysSuffix}`,
        tone: 'water',
      },
      {
        id: 'flagged',
        label: coreCopy.core.topBar.flaggedLabel,
        value: flagged,
        tone: flagged > 2 ? 'threat' : 'warn',
      },
    ],
    simTime: 'D2 14:30',
    tick: 154,
    speed: 1,
    playing: true,
    policy: 'sentinel_full',
  };
}

export const topBarFixture: TopBarFixture = createTopBarFixture();
