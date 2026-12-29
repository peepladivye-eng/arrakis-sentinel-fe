import { layoutConfig, type LayoutConfig } from './layout.config';

export type RoleName = 'planner' | 'field' | 'auditor';

export const rolesConfig: Record<RoleName, LayoutConfig> = {
  planner: layoutConfig,

  /** Field Crew mobile layout – 390x844 (portrait handset). */
  field: {
    referenceWidthPx: 390,
    referenceHeightPx: 844,
    mobileBreakpointPx: 640,
    regions: {
      top:     { id: 'top',     heightPx: 56, visible: true,  panels: [{ id: 'top-bar', order: 0, heightPx: 56 }] },
      left:    { id: 'left',    visible: false, panels: [] },
      right:   { id: 'right',   visible: false, panels: [] },
      bottom:  { id: 'bottom',  heightPx: 72, visible: true,  panels: [{ id: 'timeline',       order: 0, heightPx: 72 }] },
      floating:{ id: 'floating',               visible: true,  panels: [{ id: 'rescue-dispatch', order: 0, widthPx: 360 }] },
      overlay: { id: 'overlay',                visible: false, panels: [{ id: 'entity-inspector', order: 0, widthPx: 320 }] },
    },
  },

  /**
   * Auditor workspace – 1920x1080 desktop.
   * Left: integrity + fraud-reason-codes.
   * Right: ledger-editor.
   * Bottom: tape-replay + committed-ledger-strip (replaces default bottom).
   * Floating: auditor-tactical-map (picture-in-picture).
   */
  auditor: {
    referenceWidthPx: 1920,
    referenceHeightPx: 1080,
    regions: {
      top:     { id: 'top',     heightPx: 56, visible: true,  panels: [{ id: 'top-bar', order: 0, heightPx: 56 }] },
      left:    { id: 'left',    widthPx: 420, visible: true,  panels: [
        { id: 'integrity',          order: 0, heightFraction: 0.5 },
        { id: 'fraud-reason-codes', order: 1, heightFraction: 0.5 },
      ]},
      right:   { id: 'right',   widthPx: 400, visible: true,  panels: [
        { id: 'ledger-editor', order: 0, heightFraction: 1 },
      ]},
      bottom:  { id: 'bottom',  heightPx: 220, visible: true, panels: [
        { id: 'tape-replay',           order: 0, heightFraction: 0.5 },
        { id: 'committed-ledger-strip', order: 1, heightFraction: 0.5 },
      ]},
      floating:{ id: 'floating', visible: true,  panels: [{ id: 'auditor-tactical-map', order: 0, widthPx: 320, heightPx: 240 }] },
      overlay: { id: 'overlay',  visible: false, panels: [{ id: 'entity-inspector', order: 0, widthPx: 320 }] },
    },
  },
};
