import { useState } from 'react';
import { RescueDispatchPanel } from './RescuePanel';
import { createRescueDispatchFixture } from './RescueDispatchPanel.fixtures';

export function RescueDispatchKitEntry() {
  const fixture = createRescueDispatchFixture();
  const [status, setStatus] = useState<'idle' | 'dispatched' | 'en_route'>(fixture.dispatchStatus);
  return (
    <div className="max-w-[380px]">
      <RescueDispatchPanel
        targetUnit={fixture.targetUnit}
        dispatchStatus={status}
        onDispatch={() => setStatus('dispatched')}
        isMock
      />
    </div>
  );
}

export const id = 'extra-rescue-dispatch';
export const title = 'Extra: RescueDispatch';
export const order = 70;
export const component = RescueDispatchKitEntry;
