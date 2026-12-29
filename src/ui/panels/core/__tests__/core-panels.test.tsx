import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TopBar } from '../top-bar/TopBar';
import { topBarFixture } from '../top-bar/TopBar.fixtures';
import { ThreatPanel } from '../threat-oracle/ThreatPanel';
import { threatPanelFixture } from '../threat-oracle/ThreatPanel.fixtures';
import { WaterPanel } from '../water-ledger/WaterPanel';
import { waterPanelFixture } from '../water-ledger/WaterPanel.fixtures';
import { IntegrityPanel } from '../integrity/IntegrityPanel';
import {
  createIntegrityPanelFixture,
  integrityPanelFixture,
} from '../integrity/IntegrityPanel.fixtures';
import { Timeline } from '../timeline/Timeline';
import { timelineFixture } from '../timeline/Timeline.fixtures';
import { EventDock } from '../event-dock/EventDock';
import { eventDockFixture } from '../event-dock/EventDock.fixtures';
import { EntityCard } from '../entity-card/EntityCard';
import { entityCardFixture } from '../entity-card/EntityCard.fixtures';
import { coreCopy } from '../../../../config/copy/core.en';
import { shellCopy } from '../../../../config/copy/shell.en';

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    ),
  );
}

describe('Core panels (Stream D)', () => {
  describe('TopBar', () => {
    it('renders fixture data, KPI chips, clock, speed, and policy callbacks', () => {
      const onTogglePlay = vi.fn();
      const onSpeedChange = vi.fn();
      const onPolicyChange = vi.fn();

      const { container } = render(
        <TopBar
          missionHealth={topBarFixture.missionHealth}
          kpis={topBarFixture.kpis}
          simTime={topBarFixture.simTime}
          tick={topBarFixture.tick}
          speed={topBarFixture.speed}
          playing={topBarFixture.playing}
          policy={topBarFixture.policy}
          role="planner"
          isMock
          onTogglePlay={onTogglePlay}
          onSpeedChange={onSpeedChange}
          onPolicyChange={onPolicyChange}
        />,
      );

      expect(screen.getByText('Arrakis Sentinel')).toBeInTheDocument();
      expect(screen.getByText('MOCK DATA')).toBeInTheDocument();
      expect(screen.getByText(topBarFixture.simTime)).toBeInTheDocument();
      expect(screen.getByTestId('mock-tick')).toHaveTextContent(String(topBarFixture.tick));
      expect(screen.getByText(coreCopy.core.topBar.spiceLabel)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Pause/i }));
      expect(onTogglePlay).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('button', { name: /4x/i }));
      expect(onSpeedChange).toHaveBeenCalledWith(4);

      fireEvent.click(screen.getByRole('button', { name: shellCopy.policy.conserve }));
      expect(onPolicyChange).toHaveBeenCalledWith('baseline');

      const focusable = getFocusableElements(container);
      // Play + 4 speeds + 3 policies = 8 focusable buttons in DOM order
      expect(focusable.length).toBe(8);
      expect(focusable[0]).toHaveAttribute('aria-label', expect.stringMatching(/Pause/i));
      expect(focusable[1]).toHaveTextContent('1x');
      expect(focusable[4]).toHaveTextContent('8x');
      expect(focusable[5]).toHaveTextContent(shellCopy.policy.conserve);
      expect(focusable[7]).toHaveTextContent(shellCopy.policy.extract);
    });

    it('renders empty and error states with retry', () => {
      const onRetry = vi.fn();
      const { rerender } = render(
        <TopBar
          missionHealth={0}
          kpis={[]}
          simTime="--"
          tick={0}
          speed={1}
          playing={false}
          policy="baseline"
          isEmpty
        />,
      );
      expect(screen.getByTestId('top-bar-empty')).toHaveTextContent(coreCopy.core.topBar.empty);

      rerender(
        <TopBar
          missionHealth={0}
          kpis={[]}
          simTime="--"
          tick={0}
          speed={1}
          playing={false}
          policy="baseline"
          error={coreCopy.core.topBar.error}
          onRetry={onRetry}
        />,
      );
      expect(screen.getByTestId('top-bar-error')).toHaveTextContent(coreCopy.core.topBar.error);
      fireEvent.click(screen.getByRole('button', { name: coreCopy.core.common.retry }));
      expect(onRetry).toHaveBeenCalledTimes(1);
    });
  });

  describe('ThreatPanel', () => {
    it('renders hotspots, storm ETA, calibration toggle, and focus order', () => {
      const onToggleCalibration = vi.fn();
      const onSelectHotspot = vi.fn();

      const { container } = render(
        <ThreatPanel
          hotspots={threatPanelFixture.hotspots}
          storm={threatPanelFixture.storm}
          calibrated={threatPanelFixture.calibrated}
          alerts={threatPanelFixture.alerts}
          onToggleCalibration={onToggleCalibration}
          onSelectHotspot={onSelectHotspot}
        />,
      );

      expect(screen.getByText('42 min')).toBeInTheDocument();
      expect(screen.getByText('D4')).toBeInTheDocument();
      expect(screen.getByText(/Worm risk/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Calibrated/i }));
      expect(onToggleCalibration).toHaveBeenCalledWith(false);

      const focusable = getFocusableElements(container);
      // Calibration toggle in header first, then hotspot rows in rank order
      expect(focusable.length).toBe(1 + threatPanelFixture.hotspots.length);
      expect(focusable[0]).toHaveTextContent(coreCopy.core.threat.calibrated);
      expect(focusable[1]).toHaveTextContent('D4');

      const firstHotspot = focusable[1];
      if (firstHotspot) fireEvent.click(firstHotspot);
      expect(onSelectHotspot).toHaveBeenCalledWith('hs-d4');
    });

    it('renders empty and error states', () => {
      const { rerender } = render(
        <ThreatPanel
          hotspots={[]}
          storm={{ active: false, etaMinutes: null }}
          calibrated={false}
        />,
      );
      expect(screen.getByTestId('threat-empty')).toHaveTextContent(coreCopy.core.threat.empty);
      expect(screen.getAllByText(coreCopy.core.threat.stormClear).length).toBeGreaterThan(0);

      rerender(
        <ThreatPanel
          hotspots={[]}
          storm={{ active: false, etaMinutes: null }}
          calibrated={false}
          error={coreCopy.core.threat.error}
        />,
      );
      expect(screen.getByTestId('threat-error')).toHaveTextContent(coreCopy.core.threat.error);
    });
  });

  describe('WaterPanel', () => {
    it('renders outpost rows with whiskers, shortage badges, and focus order', () => {
      const onSelectOutpost = vi.fn();
      const { container } = render(
        <WaterPanel outposts={waterPanelFixture} onSelectOutpost={onSelectOutpost} />,
      );

      expect(screen.getByText('Sietch Tabr')).toBeInTheDocument();
      const expectedShortages = waterPanelFixture.filter((o) => o.shortage).length;
      expect(screen.getAllByText(coreCopy.core.water.shortageBadge).length).toBe(expectedShortages);
      expect(screen.getAllByRole('img').length).toBe(waterPanelFixture.length);

      const focusable = getFocusableElements(container);
      expect(focusable.length).toBe(waterPanelFixture.length);
      expect(focusable[0]).toHaveTextContent('Sietch Tabr');

      const firstOutpost = focusable[0];
      if (firstOutpost) fireEvent.click(firstOutpost);
      expect(onSelectOutpost).toHaveBeenCalledWith(waterPanelFixture[0]?.id);
    });

    it('renders empty and error states', () => {
      const { rerender } = render(<WaterPanel outposts={[]} />);
      expect(screen.getByTestId('water-empty')).toHaveTextContent(coreCopy.core.water.empty);

      rerender(<WaterPanel outposts={[]} error={coreCopy.core.water.error} />);
      expect(screen.getByTestId('water-error')).toHaveTextContent(coreCopy.core.water.error);
    });
  });

  describe('IntegrityPanel', () => {
    it('marks ledger blocks compromised from firstBadIndex onward and renders reasons', () => {
      const onSelectBlock = vi.fn();
      const onSelectEntity = vi.fn();

      const { container } = render(
        <IntegrityPanel
          blocks={integrityPanelFixture.blocks}
          headHash={integrityPanelFixture.headHash}
          firstBadIndex={integrityPanelFixture.firstBadIndex}
          flaggedTransactions={integrityPanelFixture.flaggedTransactions}
          leaderboard={integrityPanelFixture.leaderboard}
          breakAlert={integrityPanelFixture.breakAlert}
          onSelectBlock={onSelectBlock}
          onSelectEntity={onSelectEntity}
        />,
      );

      expect(screen.getByTestId('ledger-block-411')).toHaveAttribute('data-state', 'ok');
      expect(screen.getByTestId('ledger-block-412')).toHaveAttribute('data-state', 'compromised');
      expect(screen.getByTestId('ledger-block-415')).toHaveAttribute('data-state', 'compromised');
      expect(screen.getByText('Phantom harvest')).toBeInTheDocument();
      expect(screen.getByText('Collusion ring')).toBeInTheDocument();
      expect(screen.getByText(/Ledger break at block 412/i)).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('ledger-block-412'));
      expect(onSelectBlock).toHaveBeenCalledWith(412);

      const focusable = getFocusableElements(container);
      // Blocks first, then leaderboard rows
      expect(focusable.length).toBe(
        integrityPanelFixture.blocks.length + integrityPanelFixture.leaderboard.length,
      );
      expect(focusable[0]).toHaveAttribute('data-testid', 'ledger-block-408');

      const lastRow = focusable[focusable.length - 1];
      if (lastRow) fireEvent.click(lastRow);
      expect(onSelectEntity).toHaveBeenCalledWith('ent-k7');
    });

    it('shows verified chain state, empty states, and error state', () => {
      const clean = createIntegrityPanelFixture(42, { broken: false });
      const { rerender } = render(
        <IntegrityPanel
          blocks={clean.blocks}
          headHash={clean.headHash}
          firstBadIndex={null}
          flaggedTransactions={[]}
          leaderboard={[]}
        />,
      );
      expect(screen.getByText(coreCopy.core.integrity.chainVerified)).toBeInTheDocument();
      expect(screen.getByTestId('integrity-flagged-empty')).toBeInTheDocument();
      expect(screen.getByTestId('integrity-leaderboard-empty')).toBeInTheDocument();
      expect(screen.getByTestId('ledger-block-415')).toHaveAttribute('data-state', 'ok');

      rerender(
        <IntegrityPanel
          blocks={[]}
          headHash=""
          firstBadIndex={null}
          flaggedTransactions={[]}
          leaderboard={[]}
        />,
      );
      expect(screen.getByTestId('integrity-empty')).toHaveTextContent(coreCopy.core.integrity.empty);

      rerender(
        <IntegrityPanel
          blocks={[]}
          headHash=""
          firstBadIndex={null}
          flaggedTransactions={[]}
          leaderboard={[]}
          error={coreCopy.core.integrity.error}
        />,
      );
      expect(screen.getByTestId('integrity-error')).toHaveTextContent(coreCopy.core.integrity.error);
    });
  });

  describe('Timeline', () => {
    it('renders scrubber, event markers, forecast-vs-actual lane, and focus order', () => {
      const onSeek = vi.fn();
      const onTogglePlay = vi.fn();
      const onStepBack = vi.fn();
      const onStepForward = vi.fn();
      const onSelectMarker = vi.fn();

      const { container } = render(
        <Timeline
          minTick={timelineFixture.minTick}
          maxTick={timelineFixture.maxTick}
          currentTick={timelineFixture.currentTick}
          playing={timelineFixture.playing}
          markers={timelineFixture.markers}
          lane={timelineFixture.lane}
          onSeek={onSeek}
          onTogglePlay={onTogglePlay}
          onStepBack={onStepBack}
          onStepForward={onStepForward}
          onSelectMarker={onSelectMarker}
        />,
      );

      expect(screen.getByRole('img', { name: coreCopy.core.timeline.laneHeading })).toBeInTheDocument();
      const slider = screen.getByRole('slider', { name: coreCopy.core.timeline.scrubberLabel });
      fireEvent.change(slider, { target: { value: '200' } });
      expect(onSeek).toHaveBeenCalledWith(200);

      fireEvent.click(screen.getByRole('button', { name: /Pause simulation/i }));
      expect(onTogglePlay).toHaveBeenCalledTimes(1);

      const focusable = getFocusableElements(container);
      // 3 transport buttons + 5 markers + 1 range input
      expect(focusable.length).toBe(3 + timelineFixture.markers.length + 1);
      expect(focusable[focusable.length - 1]).toBe(slider);
    });

    it('renders empty and error states', () => {
      const { rerender } = render(
        <Timeline minTick={0} maxTick={0} currentTick={0} playing={false} markers={[]} lane={[]} />,
      );
      expect(screen.getByTestId('timeline-empty')).toHaveTextContent(coreCopy.core.timeline.empty);

      rerender(
        <Timeline
          minTick={0}
          maxTick={100}
          currentTick={0}
          playing={false}
          markers={[]}
          lane={[]}
          error={coreCopy.core.timeline.error}
        />,
      );
      expect(screen.getByTestId('timeline-error')).toHaveTextContent(coreCopy.core.timeline.error);
    });
  });

  describe('EventDock', () => {
    it('renders five inject buttons with shortcut labels, cooldowns, and focus order', () => {
      const onInject = vi.fn();
      const { container } = render(<EventDock events={eventDockFixture} onInject={onInject} />);

      expect(screen.getByText('Shift+S')).toBeInTheDocument();
      expect(screen.getByText('Shift+W')).toBeInTheDocument();
      expect(screen.getByText('Shift+F')).toBeInTheDocument();
      expect(screen.getByText('Shift+X')).toBeInTheDocument();
      expect(screen.getByText('Shift+T')).toBeInTheDocument();

      // Worm and spoof are on cooldown in the fixture, so 3 enabled buttons remain focusable
      const focusable = getFocusableElements(container);
      expect(focusable.length).toBe(3);
      expect(focusable[0]).toHaveAttribute('aria-label', expect.stringMatching(/Storm/i));
      expect(focusable[1]).toHaveAttribute('aria-label', expect.stringMatching(/Fraud/i));
      expect(focusable[2]).toHaveAttribute('aria-label', expect.stringMatching(/Tamper/i));

      const stormBtn = focusable[0];
      if (stormBtn) fireEvent.click(stormBtn);
      expect(onInject).toHaveBeenCalledWith('storm_front');
    });

    it('disables all buttons in replay mode and renders empty/error states', () => {
      const { container, rerender } = render(<EventDock events={eventDockFixture} disabled />);
      expect(getFocusableElements(container).length).toBe(0);
      expect(screen.getByText(coreCopy.core.eventDock.disabledTapeHint)).toBeInTheDocument();

      rerender(<EventDock events={[]} />);
      expect(screen.getByTestId('event-dock-empty')).toHaveTextContent(coreCopy.core.eventDock.empty);

      rerender(<EventDock events={[]} error={coreCopy.core.eventDock.error} />);
      expect(screen.getByTestId('event-dock-error')).toHaveTextContent(coreCopy.core.eventDock.error);
    });
  });

  describe('EntityCard', () => {
    it('renders trust sparkline, reason codes, telemetry, and close focus', () => {
      const onClose = vi.fn();
      const { container } = render(<EntityCard entity={entityCardFixture} onClose={onClose} />);

      expect(screen.getByText(/Vendor K7/)).toBeInTheDocument();
      expect(screen.getByRole('img', { name: /Trust History/i })).toBeInTheDocument();
      expect(screen.getByText('Ledger break')).toBeInTheDocument();
      expect(screen.getByText('Phantom harvest')).toBeInTheDocument();
      expect(screen.getByText('Escrow freeze')).toBeInTheDocument();

      const focusable = getFocusableElements(container);
      expect(focusable.length).toBe(1);
      const closeBtn = focusable[0];
      if (closeBtn) fireEvent.click(closeBtn);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('renders empty reason codes, empty entity, and error states', () => {
      const { rerender } = render(
        <EntityCard entity={{ ...entityCardFixture, reasonCodes: [] }} />,
      );
      expect(screen.getByTestId('entity-card-reasons-empty')).toHaveTextContent(
        coreCopy.core.entityCard.reasonsEmpty,
      );

      rerender(<EntityCard entity={null} />);
      expect(screen.getByTestId('entity-card-empty')).toHaveTextContent(
        coreCopy.core.entityCard.empty,
      );

      rerender(<EntityCard entity={null} error={coreCopy.core.entityCard.error} />);
      expect(screen.getByTestId('entity-card-error')).toHaveTextContent(
        coreCopy.core.entityCard.error,
      );
    });
  });
});
