import type { CSSProperties } from 'react';
import { panelRegistry } from './PanelRegistry';
import { rolesConfig, type RoleName } from './roles.config';
import type { PanelId, PanelPlacement, RegionConfig } from './layout.config';

export interface ShellProps {
  role: RoleName;
  tick: number;
  visibleOverlays?: readonly PanelId[];
}

function sortedPanels(region: RegionConfig): PanelPlacement[] {
  return [...region.panels].sort((a, b) => a.order - b.order);
}

function placementStyle(placement: PanelPlacement): CSSProperties {
  const style: CSSProperties = {};
  if (placement.widthPx !== undefined) {
    style.width = `${placement.widthPx}px`;
  }
  if (placement.heightPx !== undefined) {
    style.height = `${placement.heightPx}px`;
  }
  if (placement.heightFraction !== undefined) {
    style.flexGrow = placement.heightFraction;
    style.flexBasis = 0;
    style.minHeight = 0;
  }
  return style;
}

export function Shell({ role, tick, visibleOverlays }: ShellProps) {
  const config = rolesConfig[role];
  const { top, left, right, bottom, floating, overlay } = config.regions;
  const activeOverlayPanels = visibleOverlays
    ? sortedPanels(overlay).filter((placement) => visibleOverlays.includes(placement.id))
    : overlay.visible
      ? sortedPanels(overlay)
      : [];

  const renderPanel = (placement: PanelPlacement) => {
    const Component = panelRegistry[placement.id];
    return (
      <div
        key={placement.id}
        style={placementStyle(placement)}
        className="pointer-events-auto flex min-h-0 flex-col overflow-auto"
      >
        <Component panelId={placement.id} tick={tick} role={role} />
      </div>
    );
  };

  return (
    <div
      data-testid={`shell-${role}`}
      className="pointer-events-none fixed inset-0 flex flex-col gap-margin p-margin"
    >
      {top.visible && top.panels.length > 0 && (
        <header
          data-region="top"
          style={top.heightPx !== undefined ? { height: `${top.heightPx}px` } : undefined}
          className="flex w-full shrink-0 flex-col"
        >
          {sortedPanels(top).map(renderPanel)}
        </header>
      )}

      <div className="relative flex min-h-0 flex-1 gap-margin">
        {left.visible && left.panels.length > 0 && (
          <aside
            data-region="left"
            style={left.widthPx !== undefined ? { width: `${left.widthPx}px` } : undefined}
            className="flex h-full shrink-0 flex-col gap-margin"
          >
            {sortedPanels(left).map(renderPanel)}
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col justify-end gap-margin">
          {bottom.visible && bottom.panels.length > 0 && (
            <div
              data-region="bottom"
              style={bottom.heightPx !== undefined ? { height: `${bottom.heightPx}px` } : undefined}
              className="mx-auto flex w-full max-w-3xl shrink-0 flex-col"
            >
              {sortedPanels(bottom).map(renderPanel)}
            </div>
          )}
        </div>

        {right.visible && right.panels.length > 0 && (
          <aside
            data-region="right"
            style={right.widthPx !== undefined ? { width: `${right.widthPx}px` } : undefined}
            className="flex h-full shrink-0 flex-col gap-margin"
          >
            {sortedPanels(right).map(renderPanel)}
          </aside>
        )}

        {floating.visible && floating.panels.length > 0 && (
          <div
            data-region="floating"
            className="absolute bottom-0 right-0 flex flex-col gap-margin"
            style={right.visible && right.widthPx !== undefined ? { right: `${right.widthPx + 16}px` } : undefined}
          >
            {sortedPanels(floating).map(renderPanel)}
          </div>
        )}

        {activeOverlayPanels.length > 0 && (
          <div
            data-region="overlay"
            className="pointer-events-none absolute inset-0 flex items-center justify-center gap-margin"
          >
            {activeOverlayPanels.map((placement) => (
              <div
                key={placement.id}
                style={placementStyle(placement)}
                className="pointer-events-auto flex max-h-full min-h-0 flex-col overflow-auto"
              >
                {(() => {
                  const Component = panelRegistry[placement.id];
                  return <Component panelId={placement.id} tick={tick} role={role} />;
                })()}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
