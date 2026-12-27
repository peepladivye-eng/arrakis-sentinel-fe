import { useState } from 'react';
import { connectCopy } from '../../../config/copy/connect.en';
import { copy } from '../../../config/copy';
import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { Badge, Chip, Panel } from '../../../ui/primitives';
import { connectRuntime } from '../../runtime';
import { LedgerEditorAdapter } from './LedgerEditorAdapter';
import { ParetoAdapter } from './ParetoAdapter';
import { ReplayAdapter } from './ReplayAdapter';
import { RescueAdapter } from './RescueAdapter';

type AuditorTab = 'ledger' | 'replay' | 'pareto' | 'rescue';

export function ActionLogAdapter({ panelId }: PanelComponentProps) {
  const [tab, setTab] = useState<AuditorTab>('ledger');
  const isMock = connectRuntime.isActiveTapeMock();
  const tabs = connectCopy.connect.actionLog.tabs;

  return (
    <Panel
      title={connectCopy.connect.actionLog.title}
      data-testid={`panel-${panelId}`}
      action={isMock ? <Badge tone="neutral">{copy.app.mockBadge}</Badge> : undefined}
      className="h-full w-full overflow-auto"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['ledger', 'replay', 'pareto', 'rescue'] as const).map((key) => (
            <Chip key={key} active={tab === key} tone="trust" onClick={() => setTab(key)}>
              {tabs[key]}
            </Chip>
          ))}
        </div>
        {tab === 'ledger' && <LedgerEditorAdapter />}
        {tab === 'replay' && <ReplayAdapter />}
        {tab === 'pareto' && <ParetoAdapter />}
        {tab === 'rescue' && <RescueAdapter />}
      </div>
    </Panel>
  );
}
