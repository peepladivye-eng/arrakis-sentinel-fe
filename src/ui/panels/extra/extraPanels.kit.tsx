import { useState } from 'react';
import {
  escrowEntryFixture,
  impactAssumptionsFixture,
  impactPoliciesFixture,
  ledgerBlocksFixture,
  paretoPlansFixture,
  recordedEntryFixture,
  replayEntriesFixture,
  replayWarningTickFixture,
} from './extraFixtures';
import { ImpactPanel } from './impact/ImpactPanel';
import { LedgerEditor, type LedgerBlock } from './ledger-editor/LedgerEditor';
import { ParetoPanel } from './pareto/ParetoPanel';
import { PresentationToggle } from './presentation-toggle/PresentationToggle';
import { ReplayPanel } from './replay/ReplayPanel';
import { RescueDispatchPanel } from './rescue/RescuePanel';
import { createRescueDispatchFixture } from './rescue/RescueDispatchPanel.fixtures';
import { TapeReplayPanel } from './tape-replay/TapeReplayPanel';
import { createTapeReplayFixture } from './tape-replay/TapeReplayPanel.fixtures';
import { RoleSwitch, type ExtraRole } from './role-switch/RoleSwitch';
import { Chip, Panel } from '../../primitives';

export function ExtraPanelsKitEntry() {
  const [role, setRole] = useState<ExtraRole>('planner');
  const [presentation, setPresentation] = useState<boolean>(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('p-balanced');
  const [judgeMode, setJudgeMode] = useState<boolean>(true);
  const [blocks, setBlocks] = useState<readonly LedgerBlock[]>(ledgerBlocksFixture);
  const [firstBadIndex, setFirstBadIndex] = useState<number | null>(null);
  const [dispatchStatus, setDispatchStatus] = useState<'idle' | 'dispatched' | 'en_route'>('idle');
  const [tapeSelected, setTapeSelected] = useState<string>('tape-04');

  const rescueFixture = createRescueDispatchFixture();
  const tapeFixture = createTapeReplayFixture();

  function handleEditBlock(index: number, newPayload: string) {
    setBlocks((prev) =>
      prev.map((block) =>
        block.index === index
          ? { ...block, payloadSummary: newPayload, edited: true, valid: false }
          : block,
      ),
    );
  }

  function handleVerify() {
    const firstBad = blocks.find((b) => !b.valid);
    setFirstBadIndex(firstBad ? firstBad.index : null);
  }

  return (
    <div className="flex flex-col gap-margin">
      <Panel title="Extra Controls">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <RoleSwitch value={role} onChange={setRole} />
          <div className="flex items-center gap-3">
            <Chip active={judgeMode} tone="spice" onClick={() => setJudgeMode((v) => !v)}>
              {judgeMode ? 'Judge mode: ON' : 'Judge mode: OFF'}
            </Chip>
            <PresentationToggle active={presentation} onToggle={setPresentation} />
          </div>
        </div>
      </Panel>

      <ImpactPanel
        policies={impactPoliciesFixture}
        assumptions={impactAssumptionsFixture}
        dataSource="mock"
        activePolicyId="sentinel_no_trust"
      />

      <div className="grid grid-cols-1 gap-margin lg:grid-cols-2">
        <TapeReplayPanel
          tapes={tapeFixture.tapes}
          selectedTapeId={tapeSelected}
          onSelectTape={setTapeSelected}
          durationHHMM={tapeFixture.durationHHMM}
          entityCount={tapeFixture.entityCount}
          alertCount={tapeFixture.alertCount}
          hashVerified={tapeFixture.hashVerified}
          hashShort={tapeFixture.hashShort}
          isMock
        />
        <RescueDispatchPanel
          targetUnit={rescueFixture.targetUnit}
          dispatchStatus={dispatchStatus}
          onDispatch={() => setDispatchStatus('dispatched')}
          isMock
        />
      </div>

      <div className="grid grid-cols-1 gap-margin lg:grid-cols-2">
        <ReplayPanel
          unitLabel="Harvester-04"
          entries={replayEntriesFixture}
          warningTick={replayWarningTickFixture}
          dataSource="mock"
        />
        <ParetoPanel
          plans={paretoPlansFixture}
          selectedId={selectedPlanId}
          onSelect={(plan) => setSelectedPlanId(plan.id)}
          dataSource="mock"
        />
      </div>

      <LedgerEditor
        blocks={blocks}
        judgeMode={judgeMode}
        firstBadIndex={firstBadIndex}
        escrowEntry={escrowEntryFixture}
        recordedEntry={recordedEntryFixture}
        onEditBlock={handleEditBlock}
        onVerify={handleVerify}
        dataSource="mock"
      />
    </div>
  );
}

export const id = 'extra-panels';
export const title = 'Extra Panels';
export const order = 20;
export const component = ExtraPanelsKitEntry;
