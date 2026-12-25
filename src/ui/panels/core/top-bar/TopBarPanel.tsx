import { copy } from '../../../../config/copy';
import type { PanelComponentProps } from '../../PlaceholderPanel';
import { TopBar } from './TopBar';
import { topBarFixture } from './TopBar.fixtures';

export function TopBarPanel({ panelId, tick, role }: PanelComponentProps) {
  const actionsSlot = import.meta.env.DEV ? (
    <div className="hidden items-center gap-1.5 2xl:flex">
      <a
        href="/kit"
        className="rounded border border-line bg-surface-2 px-2 py-0.5 font-mono text-xs text-text transition-colors duration-fast hover:border-spice hover:text-spice"
      >
        {copy.app.kitLinkLabel}
      </a>
      <a
        href="/lab"
        className="rounded border border-line bg-surface-2 px-2 py-0.5 font-mono text-xs text-text transition-colors duration-fast hover:border-water hover:text-water"
      >
        {copy.app.labLinkLabel}
      </a>
    </div>
  ) : undefined;

  return (
    <TopBar
      testId={`panel-${panelId}`}
      tickTestId="mock-tick"
      missionHealth={topBarFixture.missionHealth}
      kpis={topBarFixture.kpis}
      simTime={topBarFixture.simTime}
      tick={tick}
      speed={topBarFixture.speed}
      playing={topBarFixture.playing}
      policy={topBarFixture.policy}
      role={role}
      isMock
      actionsSlot={actionsSlot}
    />
  );
}
