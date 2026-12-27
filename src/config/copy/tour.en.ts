export const tourCopy = {
  tour: {
    ui: {
      title: 'Guided Demo Tour',
      mockBadge: 'MOCK',
      prevLabel: 'Prev',
      nextLabel: 'Next',
      prevAriaLabel: 'Previous tour step',
      nextAriaLabel: 'Next tour step',
      stepDotLabelPrefix: 'Go to step',
      tickLabelPrefix: 'T',
      progressAriaLabel: 'Tour step progress',
      emptyCaption: 'No tour step selected.',
    },
    chapters: {
      'cold-open': 'Policy Contrast',
      walkthrough: 'Scenario Walkthrough',
    },
    policies: {
      baseline: 'Baseline',
      sentinel_no_trust: 'Sentinel (no trust)',
      sentinel_full: 'Sentinel (full)',
    },
    labels: {
      coldOpenLoss: 'Baseline loss',
      coldOpenSave: 'Sentinel save',
      establishing: 'Overview',
      storm: 'Storm front',
      wormSurge: 'Worm surge',
      sensorSpoof: 'Sensor spoof',
      fraudBurst: 'Fraud burst',
      ledgerTamper: 'Ledger tamper',
      closeProof: 'Impact proof',
    },
    steps: {
      coldOpenLoss:
        'Mock replay — tick 205, Baseline: Harvester H1 enters the spoofed zone and is lost.',
      coldOpenSave:
        'Same scenario — tick 206, Sentinel (full): spoof detected, route rerouted, harvester saved.',
      establishing:
        'Day 1 overview: risk, water, routing, and integrity share one trust score (synthetic data).',
      storm:
        'Tick 120 — storm front enters from the north-east; water ledger forecasts p10-p90 drawdowns.',
      wormSurge:
        'Tick 150 — worm surge spikes near the richest field; thumper deploys and routes bend clear.',
      sensorSpoof:
        'Tick 200 — sensor S1 reports calm during danger; neighbour check drops trust and heals risk.',
      fraudBurst:
        'Tick 230 — phantom harvest and wash-trade burst flagged with reconciliation reason codes.',
      ledgerTamper:
        'Tick 260 — ledger tamper on block 255 breaks the hash chain and quarantines vendor V3.',
      closeProof:
        'End of 90 s tour: compare policies at the same tick and inspect simulated solari impact.',
    },
  },
} as const;

export default tourCopy;
