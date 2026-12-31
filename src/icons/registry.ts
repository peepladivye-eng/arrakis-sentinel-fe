import { createElement, type ComponentType, type SVGProps } from 'react';

export type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

export type IconName =
  // Original set
  | 'play'
  | 'pause'
  | 'shield-check'
  | 'shield-x'
  | 'alert-triangle'
  | 'water'
  | 'spice'
  | 'activity'
  | 'layers'
  | 'close'
  // ui lane addition
  | 'crosshair'
  // main lane additions (foundation)
  | 'brand-dark'
  | 'brand-recessed'
  | 'brand-projector'
  | 'shield-trusted'
  | 'shield-degraded'
  | 'shield-compromised'
  | 'alert-info'
  | 'alert-warning'
  | 'alert-critical'
  | 'entity-harvester'
  | 'entity-carrier'
  | 'entity-outpost'
  | 'entity-refinery'
  | 'entity-depot'
  | 'entity-sensor'
  | 'north-arrow'
  | 'map-scale'
  | 'playback'
  | 'presentation'
  | 'source-tape'
  | 'clock-utc';

interface ParsedIcon {
  viewBox: string;
  paths: readonly string[];
}

const rawIcons = import.meta.glob<string>('./svg/*.svg', {
  eager: true,
  query: '?raw',
  import: 'default',
});

function extractViewBox(svgRaw: string): string {
  const match = svgRaw.match(/viewBox=["']([^"']+)["']/i);
  return match?.[1] ?? '0 0 16 16';
}

function extractPathData(svgRaw: string): string[] {
  const matches = svgRaw.matchAll(/<path[^>]*\bd=["']([^"']+)["'][^>]*\/?>/gi);
  return Array.from(matches, (m) => m[1] ?? '').filter((d) => d.length > 0);
}

function fileStem(filePath: string): string {
  const base = filePath.split('/').pop() ?? filePath;
  return base.replace(/\.svg$/i, '');
}

const parsedEntries: Array<[string, ParsedIcon]> = Object.entries(rawIcons)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([filePath, svgRaw]) => [
    fileStem(filePath),
    { viewBox: extractViewBox(svgRaw), paths: extractPathData(svgRaw) },
  ]);

const parsedByName: Readonly<Record<string, ParsedIcon>> = Object.fromEntries(parsedEntries);

function renderParsedIcon(name: string, parsed: ParsedIcon, props: SVGProps<SVGSVGElement>) {
  return createElement(
    'svg',
    {
      viewBox: parsed.viewBox,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'data-icon': name,
      ...props,
    },
    parsed.paths.map((d, idx) => createElement('path', { key: idx, d })),
  );
}

function createIconComponent(name: string, parsed: ParsedIcon): IconComponent {
  function SvgIcon(props: SVGProps<SVGSVGElement>) {
    return renderParsedIcon(name, parsed, props);
  }
  SvgIcon.displayName = `Icon(${name})`;
  return SvgIcon;
}

export const iconRegistry: Readonly<Record<string, IconComponent>> = Object.fromEntries(
  parsedEntries.map(([name, parsed]) => [name, createIconComponent(name, parsed)]),
);

export const iconNames: readonly string[] = Object.keys(iconRegistry);

export function getIcon(name: IconName | string): IconComponent | undefined {
  return iconRegistry[name];
}

export interface RegistryIconProps extends SVGProps<SVGSVGElement> {
  name: IconName | string;
}

export function RegistryIcon({ name, ...props }: RegistryIconProps) {
  const parsed = parsedByName[name];
  if (!parsed) return null;
  return renderParsedIcon(name, parsed, props);
}
