import { useState } from 'react';
import { copy } from '../config/copy';
import { Badge, Chip, Panel } from '../ui/primitives';
import { labEntries } from './labRegistry';

export function LabPage() {
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const requested = new URLSearchParams(window.location.search).get('lab');
      if (requested && labEntries.some((entry) => entry.id === requested)) {
        return requested;
      }
    }
    return labEntries[0]?.id ?? '';
  });
  const activeEntry = labEntries.find((entry) => entry.id === selectedId) ?? labEntries[0];
  const ActiveScene = activeEntry?.component;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-bg text-text">
      <div className="absolute inset-0">
        {ActiveScene ? (
          <ActiveScene />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Panel title={copy.lab.heading}>
              <p className="font-sans text-xs text-text-dim">{copy.lab.empty}</p>
            </Panel>
          </div>
        )}
      </div>

      <div className="pointer-events-none fixed inset-x-0 top-0 flex flex-col gap-margin p-margin">
        <Panel variant="default" className="pointer-events-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl text-text">{copy.lab.heading}</h1>
              <p className="font-sans text-xs text-text-dim">{copy.lab.subheading}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="warn" icon="alert-triangle">
                {copy.app.mockBadge}
              </Badge>
              {activeEntry && <Badge tone="water">SEED {activeEntry.seed}</Badge>}
              <a
                href="/kit"
                className="rounded border border-line bg-surface-2 px-3 py-1 font-mono text-xs text-text transition-colors duration-fast hover:border-spice hover:text-spice"
              >
                {copy.app.kitLinkLabel}
              </a>
              <a
                href="/"
                className="rounded border border-line bg-surface-2 px-3 py-1 font-mono text-xs text-text transition-colors duration-fast hover:border-spice hover:text-spice"
              >
                {copy.lab.backLabel}
              </a>
            </div>
          </div>

          {labEntries.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-panel-border pt-2">
              {labEntries.map((entry) => (
                <Chip
                  key={entry.id}
                  tone="water"
                  active={activeEntry?.id === entry.id}
                  onClick={() => setSelectedId(entry.id)}
                >
                  {entry.title}
                </Chip>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </main>
  );
}
