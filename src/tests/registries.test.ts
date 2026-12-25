import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { configModuleKeys } from '../config';
import { copyModulePaths, mergeCopyModules } from '../config/copy';
import { iconNames, iconRegistry } from '../icons/registry';
import { kitEntries } from '../kit/kitRegistry';
import { labEntries } from '../lab/labRegistry';
import {
  buildPanelRegistry,
  panelMetaList,
  panelMetaPaths,
  panelRegistry,
} from '../layout/PanelRegistry';
import { PlaceholderPanel } from '../ui/panels/PlaceholderPanel';

const rootDir = path.resolve(__dirname, '..', '..');

function findFiles(dir: string, suffix: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findFiles(full, suffix));
    } else if (entry.name.endsWith(suffix)) {
      results.push(full);
    }
  }
  return results;
}

describe('glob registries', () => {
  it('PanelRegistry collects every panel.meta.ts on disk', () => {
    const diskMetaFiles = findFiles(path.join(rootDir, 'src', 'ui', 'panels'), 'panel.meta.ts');
    expect(panelMetaPaths.length).toBe(diskMetaFiles.length);
    expect(panelMetaList.length).toBe(diskMetaFiles.length);

    for (const meta of panelMetaList) {
      expect(panelRegistry[meta.id]).toBe(meta.component);
      expect(meta.allowedRegions.length).toBeGreaterThan(0);
    }
  });

  it('PanelRegistry rejects duplicate panel ids', () => {
    expect(() =>
      buildPanelRegistry({
        './a/panel.meta.ts': { id: 'top-bar', component: PlaceholderPanel, allowedRegions: ['top'] },
        './b/panel.meta.ts': { id: 'top-bar', component: PlaceholderPanel, allowedRegions: ['top'] },
      }),
    ).toThrow(/Duplicate panel id/);
  });

  it('copy merge collects src/config/copy/*.en.ts with no duplicate keys', () => {
    const diskCopyFiles = findFiles(path.join(rootDir, 'src', 'config', 'copy'), '.en.ts');
    expect(copyModulePaths.length).toBe(diskCopyFiles.length);
    expect(diskCopyFiles.length).toBeGreaterThan(0);

    const { duplicates } = mergeCopyModules({
      './copy/a.en.ts': { default: { shared: { ok: 'one', dup: 'a' } } },
      './copy/b.en.ts': { default: { shared: { other: 'two', dup: 'b' } } },
    });
    expect(duplicates).toEqual(['shared.dup']);
  });

  it('iconRegistry collects every src/icons/svg/*.svg file as a component', () => {
    const diskSvgs = findFiles(path.join(rootDir, 'src', 'icons', 'svg'), '.svg').map((f) =>
      path.basename(f, '.svg'),
    );
    expect(iconNames.length).toBe(diskSvgs.length);
    for (const name of diskSvgs) {
      expect(typeof iconRegistry[name]).toBe('function');
    }
  });

  it('config index collects *.config.ts modules', () => {
    const diskConfigs = findFiles(path.join(rootDir, 'src', 'config'), '.config.ts')
      .map((f) => path.basename(f, '.config.ts'))
      .sort((a, b) => a.localeCompare(b));
    expect(configModuleKeys).toEqual(diskConfigs);
  });

  it('kit and lab pages collect primitives.kit.tsx and placeholder.lab.tsx', () => {
    expect(kitEntries.some((entry) => entry.id === 'primitives')).toBe(true);
    expect(labEntries.some((entry) => entry.id === 'placeholder')).toBe(true);
  });
});
