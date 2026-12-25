import { layoutConfig, type LayoutConfig } from './layout.config';

export type RoleName = 'planner' | 'field' | 'auditor';

export const rolesConfig: Record<RoleName, LayoutConfig> = {
  planner: layoutConfig,
  field: {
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
        panels: [{ id: 'field-unit', order: 0, heightFraction: 1 }],
      },
      right: {
        id: 'right',
        widthPx: 360,
        visible: false,
        panels: [],
      },
      bottom: {
        id: 'bottom',
        heightPx: 120,
        visible: true,
        panels: [{ id: 'timeline', order: 0, heightPx: 120 }],
      },
      floating: {
        id: 'floating',
        visible: false,
        panels: [],
      },
      overlay: {
        id: 'overlay',
        visible: false,
        panels: [{ id: 'entity-card', order: 0, widthPx: 320 }],
      },
    },
  },
  auditor: {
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
        panels: [{ id: 'action-log', order: 0, heightFraction: 1 }],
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
        visible: false,
        panels: [],
      },
      overlay: {
        id: 'overlay',
        visible: false,
        panels: [{ id: 'impact', order: 0, widthPx: 640 }],
      },
    },
  },
};
