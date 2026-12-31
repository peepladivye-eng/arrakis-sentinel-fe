import { keymapConfig, type KeyBinding } from '../config/keymap.config';
import { cycleQualityTier } from '../config/quality.config';
import type { RoleName } from '../layout/roles.config';
import type { ConnectRuntime } from './runtime';

const ROLE_ORDER: readonly RoleName[] = ['planner', 'field', 'auditor'];
const SCRUB_STEP_TICKS = 10;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

/**
 * Matches a browser KeyboardEvent against a data-driven KeyBinding from keymap.config.ts.
 */
export function matchKeyBinding(event: KeyboardEvent, binding: KeyBinding): boolean {
  const parts = binding.key.split('+');
  const expectedKey = parts[parts.length - 1] ?? '';
  const needsShift = parts.includes('Shift');
  const needsCtrl = parts.includes('Ctrl');
  const needsAlt = parts.includes('Alt');

  if (event.ctrlKey !== needsCtrl || event.altKey !== needsAlt) {
    return false;
  }

  if (expectedKey === 'Space') {
    return event.code === 'Space' && event.shiftKey === needsShift;
  }

  if (expectedKey === '?') {
    return event.key === '?';
  }

  if (expectedKey === '[' || expectedKey === ']') {
    return event.key === expectedKey;
  }

  if (expectedKey.startsWith('Arrow')) {
    return event.key === expectedKey && event.shiftKey === needsShift;
  }

  if (event.shiftKey !== needsShift) {
    return false;
  }

  return event.key.toLowerCase() === expectedKey.toLowerCase();
}

export function executeKeyAction(action: string, runtime: ConnectRuntime): boolean {
  const state = runtime.store.useStore.getState();

  switch (action) {
    case 'togglePlay':
      state.togglePlay();
      return true;
    case 'speed1x':
      state.setSpeed(1);
      return true;
    case 'speed2x':
      state.setSpeed(2);
      return true;
    case 'speed4x':
      state.setSpeed(4);
      return true;
    case 'speed8x':
      state.setSpeed(8);
      return true;
    case 'stepBack':
      state.stepBack();
      return true;
    case 'stepForward':
      state.step(1);
      return true;
    case 'scrubBack': {
      const target = Math.max(state.clock.minTick, state.clock.tick - SCRUB_STEP_TICKS);
      state.scrub(target);
      return true;
    }
    case 'scrubForward': {
      const max = Math.max(state.clock.minTick, state.clock.maxTick);
      const target = Math.min(max, state.clock.tick + SCRUB_STEP_TICKS);
      state.scrub(target);
      return true;
    }
    case 'toggleRiskLayer':
      state.toggleLayer('risk');
      return true;
    case 'toggleTrustLayer':
      state.toggleLayer('trust');
      return true;
    case 'toggleWaterLayer':
      state.toggleLayer('water');
      return true;
    case 'cyclePolicy':
      void state.cyclePolicy().catch(() => {
        // Error state is already stored in clock.error and rendered by SourceErrorBanner.
      });
      return true;
    case 'togglePresentation':
      state.toggleFlag('presentationMode');
      return true;
    case 'cycleRole': {
      const idx = ROLE_ORDER.indexOf(state.role.active);
      const next = ROLE_ORDER[(idx + 1) % ROLE_ORDER.length] ?? 'planner';
      state.setRole(next);
      return true;
    }
    case 'toggleDemoMode':
      state.toggleFlag('demoMode');
      return true;
    case 'toggleTour':
      runtime.tour.toggle();
      return true;
    case 'toggleImpact':
      state.toggleFlag('impactOpen');
      return true;
    case 'flyToEntity': {
      const selectedId = state.selection.entityId;
      if (selectedId) {
        return runtime.focusEntity(selectedId);
      }
      const firstHarvester = runtime.store.getFrame()?.entities.find((e) => e.kind === 'harvester');
      if (firstHarvester) {
        state.selectEntity(firstHarvester.id);
        return runtime.focusEntity(firstHarvester.id);
      }
      return false;
    }
    case 'cycleQuality':
      state.setQualityTier(cycleQualityTier(state.flags.qualityTier));
      return true;
    case 'toggleShortcuts':
      state.toggleFlag('shortcutsOpen');
      return true;
    case 'injectStorm':
      runtime.getActiveSource()?.inject?.('storm_front', {});
      return true;
    case 'injectWorm':
      runtime.getActiveSource()?.inject?.('worm_surge', {});
      return true;
    case 'injectFraud':
      runtime.getActiveSource()?.inject?.('fraud_burst', {});
      return true;
    case 'injectSpoof':
      runtime.getActiveSource()?.inject?.('sensor_spoof', {});
      return true;
    case 'injectTamper':
      runtime.getActiveSource()?.inject?.('ledger_tamper', {});
      return true;
    default:      return false;
  }
}

export function bindKeymap(runtime: ConnectRuntime, target: Window = window): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (isTypingTarget(event.target)) return;

    for (const binding of keymapConfig) {
      if (matchKeyBinding(event, binding)) {
        const handled = executeKeyAction(binding.action, runtime);
        if (handled) {
          event.preventDefault();
        }
        return;
      }
    }
  };

  target.addEventListener('keydown', onKeyDown);
  return () => {
    target.removeEventListener('keydown', onKeyDown);
  };
}
