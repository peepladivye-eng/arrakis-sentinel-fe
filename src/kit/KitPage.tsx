import { useState } from 'react';
import { copy } from '../config/copy.en';
import {
  Badge,
  Chip,
  Gauge,
  IconButton,
  Kbd,
  Panel,
  Sparkline,
  Stat,
  Whisker,
} from '../ui/primitives';
import { kitFixtures } from './fixtures';

export function KitPage() {
  const [activeChip, setActiveChip] = useState<string>('spice');
  const [activeIcon, setActiveIcon] = useState<string>('play');

  return (
    <main className="h-screen w-screen overflow-y-auto bg-bg p-margin text-text">
      <div className="mx-auto flex max-w-6xl flex-col gap-margin pb-8">
        <header className="flex items-center justify-between border-b border-line pb-3">
          <div>
            <h1 className="font-display text-3xl text-text">{copy.kit.heading}</h1>
            <p className="font-sans text-xs text-text-dim">{copy.kit.subheading}</p>
          </div>
          <div className="flex items-center gap-3">
            <Badge tone="warn" icon="alert-triangle">
              {copy.app.mockBadge}
            </Badge>
            <a
              href="/"
              className="rounded border border-line bg-surface-2 px-3 py-1 font-mono text-xs text-text transition-colors duration-fast hover:border-spice hover:text-spice"
            >
              {copy.kit.backLabel}
            </a>
          </div>
        </header>

        <section className="grid grid-cols-1 gap-margin md:grid-cols-3">
          <Panel title={`${copy.kit.sections.panel} (default)`} variant="default">
            <p className="font-sans text-xs text-text-dim">Surface-1 translucent panel with blur.</p>
          </Panel>
          <Panel
            title={`${copy.kit.sections.panel} (raised)`}
            variant="raised"
            action={<Badge tone="trust">OK</Badge>}
          >
            <p className="font-sans text-xs text-text-dim">Raised surface-2 panel with action slot.</p>
          </Panel>
          <Panel title={`${copy.kit.sections.panel} (transparent)`} variant="transparent">
            <p className="font-sans text-xs text-text-dim">Transparent layout container variant.</p>
          </Panel>
        </section>

        <Panel title={copy.kit.sections.stat}>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {kitFixtures.statTones.map((tone, i) => (
              <Stat
                key={tone}
                label={tone}
                value={120 + i * 37}
                unit={tone === 'water' ? 'kL' : 't'}
                delta={i % 2 === 0 ? '+4.2%' : '-1.8%'}
                tone={tone}
                size={i === 1 ? 'lg' : i === 0 ? 'sm' : 'md'}
              />
            ))}
          </div>
        </Panel>

        <div className="grid grid-cols-1 gap-margin md:grid-cols-2">
          <Panel title={copy.kit.sections.badge}>
            <div className="flex flex-wrap gap-2">
              {kitFixtures.badgeTones.map((tone) => (
                <Badge
                  key={tone}
                  tone={tone}
                  icon={
                    tone === 'trust'
                      ? 'shield-check'
                      : tone === 'threat'
                        ? 'shield-x'
                        : tone === 'warn'
                          ? 'alert-triangle'
                          : tone === 'water'
                            ? 'water'
                            : tone === 'spice'
                              ? 'spice'
                              : undefined
                  }
                >
                  {tone}
                </Badge>
              ))}
            </div>
          </Panel>

          <Panel title={copy.kit.sections.chip}>
            <div className="flex flex-wrap gap-2">
              {kitFixtures.badgeTones.map((tone) => (
                <Chip
                  key={tone}
                  tone={tone}
                  active={activeChip === tone}
                  onClick={() => setActiveChip(tone)}
                >
                  {tone}
                </Chip>
              ))}
              <Chip disabled>disabled</Chip>
            </div>
          </Panel>
        </div>

        <div className="grid grid-cols-1 gap-margin md:grid-cols-2">
          <Panel title={copy.kit.sections.whisker}>
            <div className="flex flex-col gap-3">
              {kitFixtures.whiskers.map((w) => (
                <div key={w.label} className="flex flex-col gap-1">
                  <span className="font-mono text-xs text-text-dim">{w.label}</span>
                  <Whisker
                    value={w.value}
                    p10={w.p10}
                    p50={w.p50}
                    p90={w.p90}
                    tone={w.tone}
                    label={w.label}
                  />
                </div>
              ))}
            </div>
          </Panel>

          <Panel title={copy.kit.sections.sparkline}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1">
                <span className="font-mono text-xs text-text-dim">rising</span>
                <Sparkline values={kitFixtures.sparklineSeries.rising} tone="trust" label="Rising" />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-mono text-xs text-text-dim">falling</span>
                <Sparkline
                  values={kitFixtures.sparklineSeries.falling}
                  tone="threat"
                  label="Falling"
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-mono text-xs text-text-dim">flat (no area)</span>
                <Sparkline
                  values={kitFixtures.sparklineSeries.flat}
                  tone="spice"
                  showArea={false}
                  label="Flat"
                />
              </div>
            </div>
          </Panel>
        </div>

        <div className="grid grid-cols-1 gap-margin md:grid-cols-3">
          <Panel title={copy.kit.sections.gauge} className="md:col-span-2">
            <div className="flex flex-wrap items-center justify-around gap-4">
              {kitFixtures.gauges.map((g) => (
                <Gauge key={g.label} label={g.label} value={g.value} tone={g.tone} />
              ))}
            </div>
          </Panel>

          <Panel title={`${copy.kit.sections.kbd} & ${copy.kit.sections.iconButton}`}>
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                {kitFixtures.keys.map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {kitFixtures.iconNames.map((icon, idx) => (
                  <IconButton
                    key={icon}
                    icon={icon}
                    label={icon}
                    variant={idx % 3 === 0 ? 'accent' : idx % 3 === 1 ? 'surface' : 'ghost'}
                    active={activeIcon === icon}
                    onClick={() => setActiveIcon(icon)}
                  />
                ))}
                <IconButton icon="close" label="disabled" disabled />
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </main>
  );
}
