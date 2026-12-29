export type CopyTree = {
  [key: string]: string | CopyTree;
};

export interface CopyModuleExport {
  default?: CopyTree;
}

export interface CopySchema {
  app: {
    title: string;
    mockBadge: string;
    tickLabel: string;
    roleLabel: string;
    placeholderHint: string;
    kitLinkLabel: string;
    labLinkLabel: string;
  };
  roles: Record<string, string>;
  policy: {
    label: string;
    conserve: string;
    balanced: string;
    extract: string;
  };
  header: {
    missionClock: string;
    sourceLabel: string;
    tapeBadge: string;
    liveBadge: string;
    presentationMode: string;
    qualityLabel: string;
    roleLabel: string;
  };
  panels: Record<string, string>;
  kit: {
    heading: string;
    subheading: string;
    backLabel: string;
    empty: string;
    sections: Record<string, string>;
  };
  lab: {
    heading: string;
    subheading: string;
    backLabel: string;
    empty: string;
  };
  scene: {
    canvasLabel: string;
  };
}

function isPlainObject(value: unknown): value is CopyTree {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeInto(target: CopyTree, source: CopyTree, prefix: string, duplicates: string[]): void {
  for (const [key, value] of Object.entries(source)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (!(key in target)) {
      target[key] = isPlainObject(value) ? { ...value } : value;
      continue;
    }

    const existing = target[key];
    if (isPlainObject(existing) && isPlainObject(value)) {
      const cloned: CopyTree = { ...existing };
      mergeInto(cloned, value, path, duplicates);
      target[key] = cloned;
    } else {
      duplicates.push(path);
    }
  }
}

export function mergeCopyModules(modules: Record<string, CopyModuleExport>): {
  merged: CopyTree;
  duplicates: string[];
} {
  const merged: CopyTree = {};
  const duplicates: string[] = [];

  for (const [, mod] of Object.entries(modules).sort(([a], [b]) => a.localeCompare(b))) {
    if (mod.default && isPlainObject(mod.default)) {
      mergeInto(merged, mod.default, '', duplicates);
    }
  }

  return { merged, duplicates };
}

const copyModules = import.meta.glob<CopyModuleExport>('./copy/*.en.ts', {
  eager: true,
});

const { merged, duplicates } = mergeCopyModules(copyModules);
if (duplicates.length > 0) {
  throw new Error(`Duplicate copy keys detected across src/config/copy/*.en.ts: ${duplicates.join(', ')}`);
}

export const copy: CopySchema = merged as unknown as CopySchema;
export const copyModulePaths: readonly string[] = Object.keys(copyModules).sort();
