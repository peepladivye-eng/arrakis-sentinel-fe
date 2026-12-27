export const connectCopy = {
  connect: {
    sourceError: {
      title: 'Tape Load Error',
      pathLabel: 'FIELD PATH',
      tapeVersionLabel: 'TAPE VERSION',
      expectedMajorLabel: 'EXPECTED MAJOR',
      retryLabel: 'Retry default tape',
    },
    shortcuts: {
      title: 'Keyboard Shortcuts',
      closeLabel: 'Close shortcuts overlay',
    },
    fieldUnit: {
      title: 'Field Unit View',
      readOnlyBadge: 'READ ONLY',
      empty: 'No harvester telemetry available.',
      selectedHint: 'Assigned unit telemetry',
    },
    actionLog: {
      title: 'Auditor Workspace',
      tabs: {
        ledger: 'Ledger',
        replay: 'Black-Box Replay',
        pareto: 'Pareto',
        rescue: 'Rescue',
      },
      replayTitle: 'Pre-Loss Replay (24 ticks)',
    },
    impact: {
      closeLabel: 'Close impact panel',
      defaultAssumptions: {
        spicePriceLabel: 'Spice price (P)',
        spicePriceValue: '1,200 sol/t',
        replacementLabel: 'Replacement value (M)',
        replacementValue: '42,000 sol',
        shortageLabel: 'Shortage penalty',
        shortageValue: '650 sol/h',
        horizonLabel: 'Mock tape horizon',
        horizonValue: 'Seed 2027 · 288 ticks',
        recyclingLabel: 'Water recycling index',
        recyclingValue: '0.92',
        riskBlendLabel: 'Robust risk blend (rho)',
        riskBlendValue: '0.50',
      },
    },
    ledger: {
      deliveryPrefix: 'TX',
      tamperedSummary: 'TAMPER DETECTED — replica mismatch',
      verifiedSummary: 'HASH CHAIN OK — telemetry committed',
    },
  },
} as const;

export type ConnectCopy = typeof connectCopy;
export default connectCopy;
