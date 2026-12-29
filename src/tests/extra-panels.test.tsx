import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  escrowEntryFixture,
  impactPoliciesFixture,
  ledgerBlocksFixture,
  paretoPlansFixture,
  recordedEntryFixture,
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
  RescueDispatchPanel,
  RoleSwitch,
} from '../ui/panels/extra';
import { createRescueDispatchFixture } from '../ui/panels/extra/rescue/RescueDispatchPanel.fixtures';

afterEach(() => {
  document.documentElement.removeAttribute(PRESENTATION_DATA_ATTR);
});

describe('Stream E extra panels (presentational)', () => {
  it('ImpactPanel renders headline, policy table and MOCK/MEASURED badge', () => {
    const { rerender } = render(
      <ImpactPanel
        policies={impactPoliciesFixture}
        dataSource="mock"
        activePolicyId="sentinel_no_trust"
      />,
    );

    expect(screen.getByTestId('panel-impact-content')).toBeInTheDocument();
    expect(screen.getByTestId('impact-policy-table')).toBeInTheDocument();
    // Three rows in the table (one per policy)
    expect(screen.getAllByTestId(/^impact-row-/).length).toBe(3);
    expect(screen.getByText('MOCK')).toBeInTheDocument();

    rerender(
      <ImpactPanel
        policies={impactPoliciesFixture}
        dataSource="measured"
        activePolicyId="sentinel_no_trust"
      />,
    );
    expect(screen.getByText('MEASURED')).toBeInTheDocument();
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
  });

  it('RescueDispatchPanel renders target unit and dispatch button', () => {
    const onDispatch = vi.fn();
    const fixture = createRescueDispatchFixture();
    render(
      <RescueDispatchPanel
        targetUnit={fixture.targetUnit}
        dispatchStatus="idle"
        onDispatch={onDispatch}
        isMock
      />,
    );

    expect(screen.getByText('Harvester H-07')).toBeInTheDocument();
    expect(screen.getByText('ASSIST NEEDED')).toBeInTheDocument();
    const dispatchBtn = screen.getByTestId('dispatch-rescue-btn');
    expect(dispatchBtn).not.toBeDisabled();
    fireEvent.click(dispatchBtn);
    expect(onDispatch).toHaveBeenCalledTimes(1);
  });

  it('RescuePanel compat still renders without crashing', () => {
    render(
      <RescuePanel
        assignments={rescueAssignmentsFixture}
        unsaved={rescueUnsavedFixture}
        dataSource="mock"
      />,
    );
    expect(screen.getByTestId('panel-rescue-dispatch')).toBeInTheDocument();
  });

  it('LedgerEditor shows escrow form with hash-break banner and discard button', () => {
    const onDiscard = vi.fn();
    render(
      <LedgerEditor
        judgeMode={true}
        escrowEntry={escrowEntryFixture}
        recordedEntry={recordedEntryFixture}
        onDiscard={onDiscard}
        dataSource="mock"
      />,
    );

    expect(screen.getByTestId('panel-ledger-editor-content')).toBeInTheDocument();
    expect(screen.getByTestId('ledger-hash-banner')).toBeInTheDocument();
    // Mismatch: 52000 vs 50000
    expect(screen.getByTestId('ledger-hash-banner')).toHaveTextContent('Hash break detected');
    const discardBtn = screen.getByTestId('ledger-discard-btn');
    fireEvent.click(discardBtn);
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it('LedgerEditor block list: disables editing when judgeMode false, enables when true', () => {
    const onEditBlock = vi.fn();
    const { rerender } = render(
      <LedgerEditor blocks={ledgerBlocksFixture} judgeMode={false} onEditBlock={onEditBlock} />,
    );

    const lockedBtn = screen.getByTestId('ledger-edit-btn-255');
    expect(lockedBtn).toBeDisabled();

    rerender(
      <LedgerEditor
        blocks={ledgerBlocksFixture}
        judgeMode={true}
        firstBadIndex={255}
        onEditBlock={onEditBlock}
      />,
    );

    expect(screen.getByTestId('ledger-status-banner')).toBeInTheDocument();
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
