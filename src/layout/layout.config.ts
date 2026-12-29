export type RegionId = 'top' | 'left' | 'right' | 'bottom' | 'floating' | 'overlay';

export type PanelId =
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
  | 'map-key';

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
  regions: Record<RegionId, RegionConfig>;
}

/**
 * 1920x1080 layout configuration matching docs/PLAN.md section 7.
 * All panel placement is data (AGENTS.md F2).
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
        { id: 'threat-oracle', order: 0, heightFraction: 0.35 },
        { id: 'layers-panel', order: 1, heightFraction: 0.65 },
      ],
    },
    right: {
      id: 'right',
      widthPx: 360,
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
      heightPx: 160,
      visible: true,
      panels: [
        { id: 'map-key',  order: 0, heightPx: 40 },
        { id: 'timeline', order: 1, heightPx: 120 },
      ],
    },
    floating: {
      id: 'floating',
      visible: true,
      panels: [{ id: 'event-dock', order: 0, widthPx: 1200, heightPx: 88 }],
    },
    overlay: {
      id: 'overlay',
      visible: false,
      panels: [
        { id: 'entity-card', order: 0, widthPx: 320 },
        { id: 'impact', order: 1, widthPx: 640 },
        { id: 'tour-bar', order: 2, widthPx: 560 },
      ],
    },
  },
};
