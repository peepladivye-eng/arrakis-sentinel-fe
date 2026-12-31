import { useState } from 'react';
import { EntityCard } from './EntityCard';
import { entityCardFixture } from './EntityCard.fixtures';

export function EntityCardKitEntry() {
  const [open, setOpen] = useState(true);
  return (
    <div className="max-w-[340px]">
      <EntityCard
        entity={open ? entityCardFixture : null}
        isMock
        onClose={open ? () => setOpen(false) : undefined}
      />
    </div>
  );
}

export const id = 'core-entity-card';
export const title = 'Core: EntityInspector';
export const order = 70;
export const component = EntityCardKitEntry;
