import type { IconName } from '../../../../icons/registry';
import type { BadgeTone } from '../../../primitives';
import { coreCopy } from '../../../../config/copy/core.en';

export type CoreAlertSeverity = 'info' | 'warn' | 'critical';
export type CoreEntityStatus = 'ok' | 'degraded' | 'quarantined' | 'lost';

export function severityTone(severity: CoreAlertSeverity): BadgeTone {
  switch (severity) {
    case 'critical':
      return 'threat';
    case 'warn':
      return 'warn';
    case 'info':
      return 'water';
  }
}

export function severityIcon(severity: CoreAlertSeverity): IconName {
  switch (severity) {
    case 'critical':
      return 'shield-x';
    case 'warn':
      return 'alert-triangle';
    case 'info':
      return 'activity';
  }
}

export function trustTone(trust: number): 'trust' | 'warn' | 'threat' {
  if (trust >= 0.6) return 'trust';
  if (trust >= 0.35) return 'warn';
  return 'threat';
}

export function trustIcon(trust: number): IconName {
  if (trust >= 0.6) return 'shield-check';
  if (trust >= 0.35) return 'alert-triangle';
  return 'shield-x';
}

export function statusTone(status: CoreEntityStatus): BadgeTone {
  switch (status) {
    case 'ok':
      return 'trust';
    case 'degraded':
      return 'warn';
    case 'quarantined':
    case 'lost':
      return 'threat';
  }
}

export function statusIcon(status: CoreEntityStatus): IconName {
  switch (status) {
    case 'ok':
      return 'shield-check';
    case 'degraded':
      return 'alert-triangle';
    case 'quarantined':
    case 'lost':
      return 'shield-x';
  }
}

export function reasonLabel(code: string): string {
  const map: Record<string, string> = coreCopy.core.reasons;
  return map[code] ?? code.replace(/_/g, ' ');
}

export function healthTone(health: number): 'trust' | 'warn' | 'threat' {
  if (health >= 70) return 'trust';
  if (health >= 40) return 'warn';
  return 'threat';
}

export function shortHash(hash: string, length = 8): string {
  return hash.length <= length ? hash : hash.slice(0, length);
}

export function formatMinutes(minutes: number): string {
  return `${Math.round(minutes)} ${coreCopy.core.common.minutesSuffix}`;
}
