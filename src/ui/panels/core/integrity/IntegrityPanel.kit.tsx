import { IntegrityPanel } from './IntegrityPanel';
import { createIntegrityPanelFixture } from './IntegrityPanel.fixtures';

export function IntegrityPanelKitEntry() {
  const fixture = createIntegrityPanelFixture();
  return (
    <div className="max-w-[380px]">
      <IntegrityPanel
        blocks={fixture.blocks}
        headHash={fixture.headHash}
        firstBadIndex={fixture.firstBadIndex}
        flaggedTransactions={fixture.flaggedTransactions}
        fraudPatterns={fixture.fraudPatterns}
        monitoredCount={fixture.monitoredCount}
        flaggedCount={fixture.flaggedCount}
        breakAlert={fixture.breakAlert}
        isMock
      />
    </div>
  );
}

export const id = 'core-integrity';
export const title = 'Core: IntegrityPanel';
export const order = 30;
export const component = IntegrityPanelKitEntry;
