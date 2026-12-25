import { useState } from 'react';
import { EntityCard } from './EntityCard';
import { entityCardFixture } from './EntityCard.fixtures';

export function EntityCardKitEntry() {
  const [open, setOpen] = useState(true);

  return (
    <div className="max-w-[320px]">
      <EntityCard
        entity={open ? entityCardFixture : null}
        onClose={open ? () => setOpen(false) : undefined}
      />
    </div>
  );
}

export const id = 'core-entity-card';
export const title = 'Core: EntityCard';
export const order = 70;
export const component = EntityCardKitEntry;
