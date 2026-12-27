import { useState } from 'react';
import { ParetoPanel } from '../../../ui/panels/extra/pareto/ParetoPanel';
import { connectRuntime } from '../../runtime';
import { mapParetoPanelProps } from './mappers';

export function ParetoAdapter() {
  connectRuntime.store.useStore((s) => s.clock.tick);
  const [selectedPlanId, setSelectedPlanId] = useState<string | undefined>(undefined);

  const frame = connectRuntime.store.getFrame();
  const isMock = connectRuntime.isActiveTapeMock();
  const props = mapParetoPanelProps(frame, selectedPlanId, isMock);

  return (
    <ParetoPanel
      {...props}
      onSelect={(plan) => {
        setSelectedPlanId(plan.id);
      }}
    />
  );
}
