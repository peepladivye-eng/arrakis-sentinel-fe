import { useState } from 'react';
import {
  impactAssumptionsFixture,
  impactPoliciesFixture,
  ledgerBlocksFixture,
  paretoPlansFixture,
  replayEntriesFixture,
  replayWarningTickFixture,
  rescueAssignmentsFixture,
  rescueUnsavedFixture,
} from './extraFixtures';
import { ImpactPanel } from './impact/ImpactPanel';
import { LedgerEditor, type LedgerBlock } from './ledger-editor/LedgerEditor';
import { ParetoPanel } from './pareto/ParetoPanel';
import { PresentationToggle } from './presentation-toggle/PresentationToggle';
import { ReplayPanel } from './replay/ReplayPanel';
import { RescuePanel } from './rescue/RescuePanel';
import { RoleSwitch, type ExtraRole } from './role-switch/RoleSwitch';
import { Chip, Panel } from '../../primitives';

export function ExtraPanelsKitEntry() {
  const [role, setRole] = useState<ExtraRole>('planner');
  const [presentation, setPresentation] = useState<boolean>(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('p-balanced');
  const [judgeMode, setJudgeMode] = useState<boolean>(false);
  const [blocks, setBlocks] = useState<readonly LedgerBlock[]>(ledgerBlocksFixture);
  const [firstBadIndex, setFirstBadIndex] = useState<number | null>(null);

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
      <Panel title="Extra Controls (RoleSwitch & PresentationToggle)">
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
      />

      <div className="grid grid-cols-1 gap-margin lg:grid-cols-2">
        <ReplayPanel
          unitLabel="Harvester-04"
          entries={replayEntriesFixture}
          warningTick={replayWarningTickFixture}
          dataSource="mock"
        />
        <ReplayPanel unitLabel="Empty Replay" entries={[]} dataSource="mock" />
      </div>

      <div className="grid grid-cols-1 gap-margin lg:grid-cols-2">
        <ParetoPanel
          plans={paretoPlansFixture}
          selectedId={selectedPlanId}
          onSelect={(plan) => setSelectedPlanId(plan.id)}
          dataSource="mock"
        />
        <RescuePanel
          assignments={rescueAssignmentsFixture}
          unsaved={rescueUnsavedFixture}
          dataSource="mock"
        />
      </div>

      <LedgerEditor
        blocks={blocks}
        judgeMode={judgeMode}
        firstBadIndex={firstBadIndex}
        onEditBlock={handleEditBlock}
        onVerify={handleVerify}
        dataSource="mock"
      />
    </div>
  );
}

export const id = 'extra-panels';
export const title = 'Extra Panels (Stream E)';
export const order = 20;
export const component = ExtraPanelsKitEntry;
