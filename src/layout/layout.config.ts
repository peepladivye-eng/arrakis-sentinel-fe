export type RegionId =
  | 'top'
  | 'left'
  | 'center'
  | 'right'
  | 'bottom'
  | 'floating'
  | 'overlay';

export type PanelId =
  | 'top-bar'
  | 'threat-oracle'
  | 'water-ledger'
  | 'water-forecast'
  | 'integrity'
  | 'timeline'
  | 'event-dock'
  | 'entity-card'
  | 'entity-inspector'
  | 'impact'
  | 'impact'
  | 'policy-impact'
  | 'policy-frontier'
  | 'tape-replay'
  | 'rescue-dispatch'
  | 'ledger-editor'
  | 'auditor-tactical-map'
  | 'committed-ledger-strip'
  | 'fraud-reason-codes'
  | 'field-unit'
  | 'action-log'
  | 'tour-bar';

export interface PanelPlacement {
  id: PanelId;
  order: number;
  widthPx?: number;
  heightPx?: number;
  heightFraction?: number;
}

export interface RegionConfig {
  id: RegionId;
  widthPx?: number;
  heightPx?: number;
  visible: boolean;
  panels: readonly PanelPlacement[];
}

export interface LayoutConfig {
  referenceWidthPx: number;
  referenceHeightPx: number;
  /** When set, layouts below this viewport width use a mobile stacking arrangement. */
  mobileBreakpointPx?: number;
  regions: Record<RegionId, RegionConfig>;
}

/**
 * 1920x1080 default layout. All panel placement is data (AGENTS.md F2).
 */
export const layoutConfig: LayoutConfig = {
  referenceWidthPx: 1920,
  referenceHeightPx: 1080,
  regions: {
    top: {
      id: 'top',
      heightPx: 56,
      visible: true,
      panels: [{ id: 'top-bar', order: 0, heightPx: 56 }],
    },
    left: {
      id: 'left',
      widthPx: 340,
      visible: true,
      panels: [
        { id: 'threat-oracle', order: 0, heightFraction: 0.45 },
        { id: 'water-ledger', order: 1, heightFraction: 0.55 },
      ],
    },
    center: {
      id: 'center',
      visible: false,
      panels: [],
    },
    right: {
      id: 'right',
      widthPx: 360,
      visible: true,
      panels: [{ id: 'integrity', order: 0, heightFraction: 1 }],
    },
    bottom: {
      id: 'bottom',
      heightPx: 120,
      visible: true,
      panels: [{ id: 'timeline', order: 0, heightPx: 120 }],
    },
    floating: {
      id: 'floating',
      visible: true,
      panels: [{ id: 'event-dock', order: 0, widthPx: 360, heightPx: 88 }],
    },
    overlay: {
      id: 'overlay',
      visible: false,
      panels: [
        { id: 'entity-inspector', order: 0, widthPx: 320 },
        { id: 'impact', order: 1, widthPx: 640 },
        { id: 'tour-bar', order: 2, widthPx: 560 },
      ],
    },
  },
};
