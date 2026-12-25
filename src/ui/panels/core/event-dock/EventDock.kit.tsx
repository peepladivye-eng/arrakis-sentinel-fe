import { useState } from 'react';
import { EventDock, type InjectEventType } from './EventDock';
import { eventDockFixture } from './EventDock.fixtures';

export function EventDockKitEntry() {
  const [lastInjected, setLastInjected] = useState<InjectEventType | null>(null);

  return (
    <div className="max-w-[400px]">
      <EventDock
        events={eventDockFixture}
        lastInjectedType={lastInjected}
        onInject={setLastInjected}
      />
    </div>
  );
}

export const id = 'core-event-dock';
export const title = 'Core: EventDock';
export const order = 60;
export const component = EventDockKitEntry;
