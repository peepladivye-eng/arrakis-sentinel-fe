import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  impactAssumptionsFixture,
  impactPoliciesFixture,
  ledgerBlocksFixture,
  paretoPlansFixture,
  replayEntriesFixture,
  replayWarningTickFixture,
  rescueAssignmentsFixture,
  rescueUnsavedFixture,
} from '../ui/panels/extra/extraFixtures';
import {
  ImpactPanel,
  LedgerEditor,
  PRESENTATION_DATA_ATTR,
  ParetoPanel,
  PresentationToggle,
  ReplayPanel,
  RescuePanel,
  RoleSwitch,
} from '../ui/panels/extra';

afterEach(() => {
  document.documentElement.removeAttribute(PRESENTATION_DATA_ATTR);
});

describe('Stream E extra panels (presentational)', () => {
  it('ImpactPanel renders three policy columns, paired 95% CI, assumptions, and MOCK/MEASURED badge', () => {
    const { rerender } = render(
      <ImpactPanel
        policies={impactPoliciesFixture}
        assumptions={impactAssumptionsFixture}
        dataSource="mock"
      />,
    );

    expect(screen.getByTestId('impact-col-baseline')).toBeInTheDocument();
    expect(screen.getByTestId('impact-col-sentinel_no_trust')).toBeInTheDocument();
    expect(screen.getByTestId('impact-col-sentinel_full')).toBeInTheDocument();
    expect(screen.getByText('[+71,400, +109,900] sol')).toBeInTheDocument();
    expect(screen.getByTestId('impact-assumptions')).toHaveTextContent('Spice price (P)');
    expect(screen.getByText('MOCK')).toBeInTheDocument();

    rerender(
      <ImpactPanel
        policies={impactPoliciesFixture}
        assumptions={impactAssumptionsFixture}
        dataSource="measured"
      />,
    );
    expect(screen.getByText('MEASURED')).toBeInTheDocument();
    expect(screen.queryByText('MOCK')).not.toBeInTheDocument();
  });

  it('ReplayPanel renders 24-tick pre-loss rows and chart, and shows "no warning available" when empty', () => {
    const { rerender } = render(
      <ReplayPanel
        unitLabel="Harvester-04"
        entries={replayEntriesFixture}
        warningTick={replayWarningTickFixture}
        dataSource="mock"
      />,
    );

    expect(screen.getByTestId('replay-chart')).toBeInTheDocument();
    expect(screen.getByTestId('replay-rows').querySelectorAll('tr')).toHaveLength(24);
    expect(screen.getByTestId('replay-headline')).toHaveTextContent(`t${replayWarningTickFixture}`);

    rerender(<ReplayPanel unitLabel="Harvester-04" entries={[]} />);
    expect(screen.getByTestId('replay-headline')).toHaveTextContent('no warning available');
    expect(screen.queryByTestId('replay-chart')).not.toBeInTheDocument();
  });

  it('ParetoPanel plots points and calls onSelect when clicked', () => {
    const onSelect = vi.fn();
    render(
      <ParetoPanel
        plans={paretoPlansFixture}
        selectedId="p-balanced"
        onSelect={onSelect}
        dataSource="mock"
      />,
    );

    expect(screen.getByTestId('pareto-scatter')).toBeInTheDocument();
    expect(screen.getByTestId('pareto-selected')).toHaveTextContent('Balanced');

    const aggressivePoint = screen.getByTestId('pareto-point-p-agg');
    fireEvent.click(aggressivePoint);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(paretoPlansFixture[4]);
  });

  it('RescuePanel renders assignments and unsaved harvesters with shortfall in ticks', () => {
    render(
      <RescuePanel
        assignments={rescueAssignmentsFixture}
        unsaved={rescueUnsavedFixture}
        dataSource="mock"
      />,
    );

    expect(screen.getByTestId('rescue-assignment-harv-04')).toHaveTextContent('Carryall-01');
    expect(screen.getByTestId('rescue-assignment-harv-07')).toHaveTextContent('ETA 4 ticks');
    expect(screen.getByTestId('rescue-unsaved-harv-09')).toHaveTextContent('Shortfall +2 ticks');
  });

  it('LedgerEditor disables editing when judgeMode is false and enables editing when true', () => {
    const onEditBlock = vi.fn();
    const { rerender } = render(
      <LedgerEditor blocks={ledgerBlocksFixture} judgeMode={false} onEditBlock={onEditBlock} />,
    );

    const lockedBtn = screen.getByTestId('ledger-edit-btn-255');
    expect(lockedBtn).toBeDisabled();
    expect(screen.getByTestId('ledger-locked-hint')).toBeInTheDocument();

    rerender(
      <LedgerEditor
        blocks={ledgerBlocksFixture}
        judgeMode={true}
        firstBadIndex={255}
        onEditBlock={onEditBlock}
      />,
    );

    expect(screen.getByTestId('ledger-status-banner')).toHaveTextContent(/Chain break detected at block .*255/);
    const unlockedBtn = screen.getByTestId('ledger-edit-btn-255');
    expect(unlockedBtn).toBeEnabled();
    fireEvent.click(unlockedBtn);

    const input = screen.getByTestId('ledger-edit-input-255');
    fireEvent.change(input, { target: { value: 'SALE 99.0t spice tampered' } });
    fireEvent.click(screen.getByTestId('ledger-save-btn-255'));

    expect(onEditBlock).toHaveBeenCalledWith(255, 'SALE 99.0t spice tampered');
  });

  it('RoleSwitch renders roles with demo notice and emits selection changes', () => {
    const onChange = vi.fn();
    render(<RoleSwitch value="planner" onChange={onChange} />);

    expect(screen.getByTestId('role-switch')).toHaveTextContent('DEMO ONLY');
    fireEvent.click(screen.getByRole('button', { name: 'Auditor' }));
    expect(onChange).toHaveBeenCalledWith('auditor');
  });

  it('PresentationToggle sets and clears data-presentation attribute on documentElement', () => {
    render(<PresentationToggle />);

    expect(document.documentElement.hasAttribute(PRESENTATION_DATA_ATTR)).toBe(false);
    const button = screen.getByRole('button', { name: /Presentation/i });
    fireEvent.click(button);
    expect(document.documentElement.getAttribute(PRESENTATION_DATA_ATTR)).toBe('true');

    fireEvent.click(button);
    expect(document.documentElement.hasAttribute(PRESENTATION_DATA_ATTR)).toBe(false);
  });
});
