import {
  TOUR_POLICIES,
  type TourConfig,
  type TourPolicy,
  type TourValidationIssue,
  type TourValidationOptions,
  type TourValidationResult,
} from './types.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTourPolicy(value: string): value is TourPolicy {
  return (TOUR_POLICIES as readonly string[]).includes(value);
}

/**
 * Walks a dot-separated key path inside a nested copy dictionary.
 * Returns the string value if present, otherwise undefined.
 */
export function resolveCopyKey(
  copyTree: Readonly<Record<string, unknown>>,
  dottedKey: string,
): string | undefined {
  if (!dottedKey || dottedKey.trim().length === 0) return undefined;

  const segments = dottedKey.split('.');
  let cursor: unknown = copyTree;

  for (const segment of segments) {
    if (!segment || !isRecord(cursor) || !(segment in cursor)) {
      return undefined;
    }
    cursor = cursor[segment];
  }

  return typeof cursor === 'string' && cursor.trim().length > 0 ? cursor : undefined;
}

/**
 * Validates a data-defined tour config without importing runtime registries or copy directly.
 * Checks step ordering (strictly increasing ticks), positive durations, policy validity,
 * optional allowlists (camera paths, focus panels), and caption copy key existence.
 */
export function validateTourConfig(
  config: TourConfig,
  options: TourValidationOptions = {},
): TourValidationResult {
  const issues: TourValidationIssue[] = [];
  const { copy, cameraPaths, focusPanels, requireGlobalIncreasingTicks = false } = options;

  if (!config.id || config.id.trim().length === 0) {
    issues.push({ path: 'id', message: 'Tour id must be a non-empty string.' });
  }

  if (!Number.isFinite(config.targetDurationSec) || config.targetDurationSec <= 0) {
    issues.push({
      path: 'targetDurationSec',
      message: 'targetDurationSec must be a positive finite number.',
    });
  }

  if (!Array.isArray(config.steps) || config.steps.length === 0) {
    issues.push({ path: 'steps', message: 'Tour must contain at least one step.' });
    return { valid: false, totalDurationSec: 0, issues };
  }

  const cameraPathSet = cameraPaths ? new Set(cameraPaths) : null;
  const focusPanelSet = focusPanels ? new Set(focusPanels) : null;
  const seenIds = new Set<string>();

  let totalDurationSec = 0;
  let prevTick: number | null = null;
  let prevChapter: string | undefined;

  config.steps.forEach((step, index) => {
    const basePath = `steps[${index}]`;

    if (step.id !== undefined) {
      if (step.id.trim().length === 0) {
        issues.push({ path: `${basePath}.id`, message: 'Step id must not be blank.' });
      } else if (seenIds.has(step.id)) {
        issues.push({ path: `${basePath}.id`, message: `Duplicate step id "${step.id}".` });
      } else {
        seenIds.add(step.id);
      }
    }

    if (!Number.isInteger(step.atTick) || step.atTick < 0) {
      issues.push({
        path: `${basePath}.atTick`,
        message: `atTick must be a non-negative integer (got ${String(step.atTick)}).`,
      });
    } else {
      const sameChapter = requireGlobalIncreasingTicks || step.chapter === prevChapter;
      if (prevTick !== null && sameChapter && step.atTick <= prevTick) {
        issues.push({
          path: `${basePath}.atTick`,
          message: `atTick (${step.atTick}) must be strictly greater than previous tick (${prevTick})${
            step.chapter ? ` in chapter "${step.chapter}"` : ''
          }.`,
        });
      }
      prevTick = step.atTick;
      prevChapter = step.chapter;
    }

    if (!Number.isFinite(step.durationSec) || step.durationSec <= 0) {
      issues.push({
        path: `${basePath}.durationSec`,
        message: `durationSec must be a positive finite number (got ${String(step.durationSec)}).`,
      });
    } else {
      totalDurationSec += step.durationSec;
    }

    if (!step.cameraPath || step.cameraPath.trim().length === 0) {
      issues.push({
        path: `${basePath}.cameraPath`,
        message: 'cameraPath must be a non-empty string.',
      });
    } else if (cameraPathSet && !cameraPathSet.has(step.cameraPath)) {
      issues.push({
        path: `${basePath}.cameraPath`,
        message: `Unknown cameraPath "${step.cameraPath}".`,
      });
    }

    if (step.focusPanel !== null) {
      if (step.focusPanel.trim().length === 0) {
        issues.push({
          path: `${basePath}.focusPanel`,
          message: 'focusPanel must be a non-empty string or null.',
        });
      } else if (focusPanelSet && !focusPanelSet.has(step.focusPanel)) {
        issues.push({
          path: `${basePath}.focusPanel`,
          message: `Unknown focusPanel "${step.focusPanel}".`,
        });
      }
    }

    if (!isTourPolicy(step.policy)) {
      issues.push({
        path: `${basePath}.policy`,
        message: `Invalid policy "${String(step.policy)}".`,
      });
    }

    if (!step.caption || step.caption.trim().length === 0) {
      issues.push({
        path: `${basePath}.caption`,
        message: 'caption copy key must be a non-empty string.',
      });
    } else if (copy && resolveCopyKey(copy, step.caption) === undefined) {
      issues.push({
        path: `${basePath}.caption`,
        message: `Missing copy key "${step.caption}".`,
      });
    }
  });

  return {
    valid: issues.length === 0,
    totalDurationSec,
    issues,
  };
}
