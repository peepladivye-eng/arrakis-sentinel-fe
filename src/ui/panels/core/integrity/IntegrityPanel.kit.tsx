import { useState } from 'react';
import { IntegrityPanel } from './IntegrityPanel';
import { integrityPanelFixture } from './IntegrityPanel.fixtures';

export function IntegrityPanelKitEntry() {
  const [selectedEntity, setSelectedEntity] = useState<string | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<number | null>(
    integrityPanelFixture.firstBadIndex,
  );

  return (
    <div className="flex flex-col gap-2 max-w-[360px]">
      <IntegrityPanel
        blocks={integrityPanelFixture.blocks}
        headHash={integrityPanelFixture.headHash}
        firstBadIndex={integrityPanelFixture.firstBadIndex}
        flaggedTransactions={integrityPanelFixture.flaggedTransactions}
        leaderboard={integrityPanelFixture.leaderboard}
        breakAlert={integrityPanelFixture.breakAlert}
        onSelectBlock={setSelectedBlock}
        onSelectEntity={setSelectedEntity}
      />
      {(selectedBlock !== null || selectedEntity !== null) && (
        <span className="font-mono text-xs text-text-dim">
          {selectedBlock !== null ? `BLK ${selectedBlock}` : ''}{' '}
          {selectedEntity ?? ''}
        </span>
      )}
    </div>
  );
}

export const id = 'core-integrity-panel';
export const title = 'Core: IntegrityPanel';
export const order = 40;
export const component = IntegrityPanelKitEntry;
