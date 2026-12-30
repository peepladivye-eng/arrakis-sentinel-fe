import type { TourConfig } from '../tour/types.ts';

/**
 * 90-second guided demo tour script defined purely as data.
 * Aligns with the real backend tape beats (docs/CONTRACT.md) — storm 120, worm surge 150,
 *   sensor spoof SEN-10 at 200, fraud flags from 230, ledger break at block 255 raised at 260.
 * Opens on a cold-open contrast (baseline loses Harvester H1 at tick 205, then sentinel_full
 * saves it), then walks chronologically through the scenario.
 */
export const tourConfig: TourConfig = {
  id: 'arrakis-sentinel-90s',
  version: '1.0.0',
  targetDurationSec: 90,
  steps: [
    {
      id: 'cold-open-loss',
      chapter: 'cold-open',
      atTick: 205,
      durationSec: 10,
      cameraPath: 'harvesterChase',
      focusPanel: 'threat-oracle',
      caption: 'tour.steps.coldOpenLoss',
      policy: 'baseline',
    },
    {
      id: 'cold-open-save',
      chapter: 'cold-open',
      atTick: 206,
      durationSec: 10,
      cameraPath: 'riskReveal',
      focusPanel: 'threat-oracle',
      caption: 'tour.steps.coldOpenSave',
      policy: 'sentinel_full',
    },
    {
      id: 'establishing',
      chapter: 'walkthrough',
      atTick: 24,
      durationSec: 10,
      cameraPath: 'establishingOrbit',
      focusPanel: 'top-bar',
      caption: 'tour.steps.establishing',
      policy: 'sentinel_full',
    },
    {
      id: 'storm',
      chapter: 'walkthrough',
      atTick: 120,
      durationSec: 11,
      cameraPath: 'establishingOrbit',
      focusPanel: 'threat-oracle',
      caption: 'tour.steps.storm',
      policy: 'sentinel_full',
    },
    {
      id: 'worm-surge',
      chapter: 'walkthrough',
      atTick: 150,
      durationSec: 11,
      cameraPath: 'riskReveal',
      focusPanel: 'threat-oracle',
      caption: 'tour.steps.wormSurge',
      policy: 'sentinel_full',
    },
    {
      id: 'sensor-spoof',
      chapter: 'walkthrough',
      atTick: 200,
      durationSec: 11,
      cameraPath: 'harvesterChase',
      focusPanel: 'asset-integrity',
      caption: 'tour.steps.sensorSpoof',
      policy: 'sentinel_full',
    },
    {
      id: 'fraud-burst',
      chapter: 'walkthrough',
      atTick: 230,
      durationSec: 10,
      cameraPath: 'ledgerShock',
      focusPanel: 'asset-integrity',
      caption: 'tour.steps.fraudBurst',
      policy: 'sentinel_full',
    },
    {
      id: 'ledger-tamper',
      chapter: 'walkthrough',
      atTick: 260,
      durationSec: 10,
      cameraPath: 'ledgerShock',
      focusPanel: 'asset-integrity',
      caption: 'tour.steps.ledgerTamper',
      policy: 'sentinel_full',
    },
    {
      id: 'close-proof',
      chapter: 'walkthrough',
      atTick: 280,
      durationSec: 7,
      cameraPath: 'establishingOrbit',
      focusPanel: 'impact',
      caption: 'tour.steps.closeProof',
      policy: 'sentinel_full',
    },
  ],
};

export const tourTotalDurationSec = tourConfig.steps.reduce(
  (sum, step) => sum + step.durationSec,
  0,
);

