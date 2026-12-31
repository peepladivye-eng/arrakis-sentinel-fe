import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { SourceErrorBanner } from '../app/source';
import { connectCopy } from '../config/copy/connect.en';
import { keymapConfig } from '../config/keymap.config';
import { layoutConfig, type PanelId } from '../layout/layout.config';
import { Shell } from '../layout/Shell';
import { PRESENTATION_DATA_ATTR } from '../ui/panels/extra/presentation-toggle/PresentationToggle';
import { IconButton, Kbd, Panel } from '../ui/primitives';
import { bindKeymap } from './keyboard';
import { connectRuntime, isSameOriginTapeUrl, type ConnectRuntime } from './runtime';
import { SentinelSceneRoot } from './scene/SentinelSceneRoot';
import { TourBarAdapter } from './tour';

export interface SentinelAppProps {
  runtime?: ConnectRuntime;
}

function ShortcutsOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-label={connectCopy.connect.shortcuts.title}
      data-testid="shortcuts-overlay"
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-bg/60 p-margin"
    >
      <Panel
        variant="raised"
        title={connectCopy.connect.shortcuts.title}
        action={
          <IconButton
            icon="close"
            label={connectCopy.connect.shortcuts.closeLabel}
            variant="ghost"
            size="sm"
            onClick={onClose}
          />
        }
        className="max-h-[80vh] w-full max-w-lg overflow-auto"
      >
        <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {keymapConfig.map((binding) => (
            <li
              key={binding.action}
              className="flex items-center justify-between gap-2 rounded border border-panel-border bg-surface-1 px-2.5 py-1.5 text-xs"
            >
              <span className="font-sans text-text">{binding.description}</span>
              <Kbd size="sm">{binding.key}</Kbd>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

/**
 * Wired Arrakis Sentinel command center:
 * - Loads default mock-sentinel_full.json.gz through TapeSource (or ?tape=/... for testing).
 * - Renders the full ref-driven 3D scene root + config-driven Shell + SourceErrorBanner.
 * - Binds keymapConfig shortcuts and presentation/role switches end to end.
 */
export function SentinelApp({ runtime = connectRuntime }: SentinelAppProps) {
  const role = runtime.store.useStore((s) => s.role.active);
  const tick = runtime.store.useStore((s) => s.clock.tick);
  const error = runtime.store.useStore((s) => s.clock.error);
  const presentationMode = runtime.store.useStore((s) => s.flags.presentationMode);
  const shortcutsOpen = runtime.store.useStore((s) => s.flags.shortcutsOpen);
  const impactOpen = runtime.store.useStore((s) => s.flags.impactOpen);
  const selectedEntityId = runtime.store.useStore((s) => s.selection.entityId);
  const tourSnapshot = useSyncExternalStore(
    runtime.tour.subscribe,
    runtime.tour.getState,
    runtime.tour.getState,
  );
  const focusedPanelId = useSyncExternalStore(
    runtime.subscribeFocusedPanel,
    runtime.getFocusedPanel,
    runtime.getFocusedPanel,
  );

  // Highlight the panel focused by the active tour step without editing UI components.
  useEffect(() => {
    if (!focusedPanelId) return;
    const selector = `[data-testid="panel-${focusedPanelId}"]`;
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return;
    el.setAttribute('data-tour-focus', 'true');
    el.classList.add('ring-2', 'ring-spice');
    return () => {
      el.removeAttribute('data-tour-focus');
      el.classList.remove('ring-2', 'ring-spice');
    };
  }, [focusedPanelId, role, impactOpen]);

  // Apply presentation mode attribute to documentElement.
  useEffect(() => {
    const el = document.documentElement;
    if (presentationMode) {
      el.setAttribute(PRESENTATION_DATA_ATTR, 'true');
    } else {
      el.removeAttribute(PRESENTATION_DATA_ATTR);
    }
  }, [presentationMode]);

  // Bind data-driven keymap shortcuts.
  useEffect(() => bindKeymap(runtime), [runtime]);

  // Auto-fly camera to entity centroid on first live frame.
  const autoFlownRef = useRef(false);
  useEffect(() => {
    if (autoFlownRef.current) return;
    const frame = runtime.store.getFrame();
    if (!frame || frame.entities.length === 0) return;
    autoFlownRef.current = true;
    let cx = 0, cz = 0;
    for (const e of frame.entities) { cx += e.pos[0]; cz += e.pos[1]; }
    cx /= frame.entities.length;
    cz /= frame.entities.length;
    // Brief delay so the terrain sampler is ready before computing ground Y
    setTimeout(() => { runtime.focusCell([Math.round(cx), Math.round(cz)], 40, 28); }, 500);
  }, [tick, runtime]);

  // Connect to live backend or load tape on mount.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTape = params.get('tape');
    // ?tape= override always loads a local tape (dev/test use)
    if (requestedTape && isSameOriginTapeUrl(requestedTape)) {
      void runtime.loadTapeUrl(requestedTape, 'sentinel_full').catch(() => {});
      return;
    }
    // Live mode: trigger source creation by setting the policy (connects WS)
    void runtime.loadPolicyTape('sentinel_full').catch(() => {});
  }, [runtime]);

  const visibleOverlays = useMemo<readonly PanelId[]>(() => {
    const list: PanelId[] = [];
    if (selectedEntityId !== null) list.push('entity-card');
    if (impactOpen) list.push('impact');
    return list;
  }, [impactOpen, selectedEntityId]);

  const tourBarPlacement = layoutConfig.regions.overlay.panels.find((p) => p.id === 'tour-bar');
  const showTourBar = Boolean(tourBarPlacement && (presentationMode || tourSnapshot.open));

  const errorCopy = connectCopy.connect.sourceError;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-bg text-text">
      <SentinelSceneRoot runtime={runtime} />
      <Shell role={role} tick={tick} visibleOverlays={visibleOverlays} />

      {showTourBar && tourBarPlacement && (
        <div
          data-region="tour-bar"
          className="pointer-events-none fixed inset-x-0 top-20 z-30 flex justify-center px-margin"
        >
          <div
            className="pointer-events-auto w-full"
            style={
              tourBarPlacement.widthPx !== undefined
                ? { maxWidth: `${tourBarPlacement.widthPx}px` }
                : undefined
            }
          >
            <TourBarAdapter runtime={runtime} />
          </div>
        </div>
      )}

      {error && (
        <div className="pointer-events-auto fixed inset-x-0 top-20 z-50 mx-auto max-w-xl px-margin">
          <SourceErrorBanner
            title={errorCopy.title}
            code={error.code}
            message={error.message}
            path={error.path}
            pathLabel={errorCopy.pathLabel}
            tapeVersion={error.tapeVersion}
            expectedMajor={error.expectedMajor}
            tapeVersionLabel={errorCopy.tapeVersionLabel}
            expectedVersionLabel={errorCopy.expectedMajorLabel}
            retryLabel={errorCopy.retryLabel}
            onRetry={() => {
              void runtime.loadPolicyTape('sentinel_full').catch(() => {
                // Keep banner visible if retry also fails.
              });
            }}
          />
        </div>
      )}

      {shortcutsOpen && (
        <ShortcutsOverlay
          onClose={() => runtime.store.useStore.getState().setFlag('shortcutsOpen', false)}
        />
      )}
    </div>
  );
}


