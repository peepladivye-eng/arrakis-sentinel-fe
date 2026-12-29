import { describe, expect, it } from 'vitest';
import { designBindings } from '../../../../config/designBindings.config';

const KNOWN_PANEL_IDS: readonly string[] = [
  'top-bar',
  'threat-oracle',
  'water-ledger',
  'integrity',
  'timeline',
  'event-dock',
  'entity-card',
  'impact',
  'field-unit',
  'action-log',
  'tour-bar',
  'layers-panel',
  'water-reserves',
  'asset-integrity',
  'solari-reserve',
  'map-nav',
  'map-key',
];

describe('designBindings', () => {
  it('every binding references a known panelId', () => {
    for (const binding of designBindings) {
      expect(KNOWN_PANEL_IDS, `panelId "${binding.panelId}" is not a known panel`).toContain(
        binding.panelId,
      );
    }
  });

  it('every binding has at least one field', () => {
    for (const binding of designBindings) {
      expect(
        binding.fields.length,
        `panelId "${binding.panelId}" has no fields`,
      ).toBeGreaterThan(0);
    }
  });

  it('every field has a non-empty displayLabel and fallback', () => {
    for (const binding of designBindings) {
      for (const field of binding.fields) {
        expect(
          field.displayLabel.length,
          `panelId "${binding.panelId}" field has empty displayLabel`,
        ).toBeGreaterThan(0);
        expect(
          typeof field.fallback,
          `panelId "${binding.panelId}" field "${field.displayLabel}" fallback must be string`,
        ).toBe('string');
      }
    }
  });

  it('fields with null snapshotPath all have a non-empty fallback', () => {
    for (const binding of designBindings) {
      for (const field of binding.fields) {
        if (field.snapshotPath === null) {
          expect(
            field.fallback.length,
            `panelId "${binding.panelId}" unbound field "${field.displayLabel}" must have a non-empty fallback`,
          ).toBeGreaterThan(0);
        }
      }
    }
  });
});
