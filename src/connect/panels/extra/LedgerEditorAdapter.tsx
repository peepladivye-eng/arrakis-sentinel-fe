import { useState } from 'react';
import { LedgerEditor } from '../../../ui/panels/extra/ledger-editor/LedgerEditor';
import { connectRuntime } from '../../runtime';
import { mapLedgerEditorProps } from './mappers';

export function LedgerEditorAdapter() {
  connectRuntime.store.useStore((s) => s.clock.tick);
  const judgeMode = connectRuntime.store.useStore((s) => s.flags.judgeMode);
  const [editedBlocks, setEditedBlocks] = useState<Record<number, string>>({});
  const [overrideFirstBad, setOverrideFirstBad] = useState<number | null>(null);

  const frame = connectRuntime.store.getFrame();
  const frames = connectRuntime.getFrames();
  const isMock = connectRuntime.isActiveTapeMock();
  const props = mapLedgerEditorProps(frame, frames, judgeMode, isMock, editedBlocks);

  return (
    <LedgerEditor
      {...props}
      firstBadIndex={overrideFirstBad ?? props.firstBadIndex}
      onEditBlock={(index, newPayload) => {
        setEditedBlocks((prev) => ({ ...prev, [index]: newPayload }));
      }}
      onVerify={() => {
        const editedIndices = Object.keys(editedBlocks)
          .map((k) => Number(k))
          .filter((n) => Number.isFinite(n))
          .sort((a, b) => a - b);
        setOverrideFirstBad(editedIndices[0] ?? props.firstBadIndex ?? null);
      }}
    />
  );
}
