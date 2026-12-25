import { copy } from '../config/copy';
import { Badge, Panel } from '../ui/primitives';
import { kitEntries } from './kitRegistry';

export function KitPage() {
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
              href="/lab"
              className="rounded border border-line bg-surface-2 px-3 py-1 font-mono text-xs text-text transition-colors duration-fast hover:border-water hover:text-water"
            >
              {copy.app.labLinkLabel}
            </a>
            <a
              href="/"
              className="rounded border border-line bg-surface-2 px-3 py-1 font-mono text-xs text-text transition-colors duration-fast hover:border-spice hover:text-spice"
            >
              {copy.kit.backLabel}
            </a>
          </div>
        </header>

        {kitEntries.length === 0 ? (
          <Panel title={copy.kit.heading}>
            <p className="font-sans text-xs text-text-dim">{copy.kit.empty}</p>
          </Panel>
        ) : (
          kitEntries.map((entry) => {
            const EntryComponent = entry.component;
            return (
              <section
                key={entry.id}
                data-testid={`kit-entry-${entry.id}`}
                className="flex flex-col gap-3"
              >
                <div className="flex items-center justify-between border-b border-line/60 pb-1">
                  <h2 className="font-mono text-xs uppercase tracking-wider text-text-dim">
                    {entry.title}
                  </h2>
                  <span className="font-mono text-xs text-text-dim">{entry.id}</span>
                </div>
                <EntryComponent />
              </section>
            );
          })
        )}
      </div>
    </main>
  );
}
