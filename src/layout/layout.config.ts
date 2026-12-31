export type RegionId = 'top' | 'left' | 'right' | 'bottom' | 'floating' | 'overlay';

export type PanelId =
  // Original + main lane additions
  | 'top-bar'
  | 'threat-oracle'
  | 'water-ledger'
  | 'integrity'
  | 'timeline'
  | 'event-dock'
  | 'entity-card'
  | 'impact'
  | 'field-unit'
  | 'action-log'
  | 'tour-bar'
  | 'layers-panel'
  | 'water-reserves'
  | 'asset-integrity'
  | 'solari-reserve'
  | 'map-nav'
  | 'map-key'
  // ui lane additions
  | 'water-forecast'
  | 'entity-inspector'
  | 'policy-impact'
  | 'policy-frontier'
  | 'tape-replay'
  | 'rescue-dispatch'
  | 'ledger-editor'
  | 'auditor-tactical-map'
  | 'committed-ledger-strip'
  | 'fraud-reason-codes';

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
      heightPx: 52,
      visible: true,
      panels: [{ id: 'top-bar', order: 0, heightPx: 52 }],
    },
    left: {
      id: 'left',
      widthPx: 280,
      visible: true,
      panels: [
        { id: 'threat-oracle', order: 0, heightFraction: 0.35 },
        { id: 'layers-panel',  order: 1, heightFraction: 0.65 },
      ],
    },
    right: {
      id: 'right',
      widthPx: 300,
      visible: true,
      panels: [
        { id: 'water-reserves',  order: 0, heightFraction: 0.25 },
        { id: 'asset-integrity', order: 1, heightFraction: 0.25 },
        { id: 'solari-reserve',  order: 2, heightFraction: 0.25 },
        { id: 'map-nav',         order: 3, heightFraction: 0.25 },
      ],
    },
    bottom: {
      id: 'bottom',
      heightPx: 140,
      visible: true,
      panels: [
        { id: 'map-key',  order: 0, heightPx: 40 },
        { id: 'timeline', order: 1, heightPx: 120 },
      ],
    },
    floating: {
      id: 'floating',
      visible: false,
      panels: [{ id: 'event-dock', order: 0, widthPx: 600, heightPx: 72 }],
    },
    overlay: {
      id: 'overlay',
      visible: false,
      panels: [
        { id: 'entity-inspector', order: 0, widthPx: 320 },
        { id: 'impact',           order: 1, widthPx: 640 },
        { id: 'tour-bar',         order: 2, widthPx: 560 },
      ],
    },
  },
};
