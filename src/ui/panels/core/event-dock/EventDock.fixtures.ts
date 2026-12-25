import { coreCopy } from '../../../../config/copy/core.en';
import { createSeededRng, seededInt } from '../shared/seeded';
import type { EventDockItem } from './EventDock';

export function createEventDockFixture(seed = 2027): readonly EventDockItem[] {
  const rng = createSeededRng(seed);
  const wormCd = seededInt(rng, 2, 7);
  return [
    {
      type: 'storm_front',
      label: coreCopy.core.eventDock.events.storm_front,
      shortcutAction: 'injectStorm',
      icon: 'alert-triangle',
      tone: 'warn',
      cooldownTicks: 0,
      maxCooldownTicks: 12,
    },
    {
      type: 'worm_surge',
      label: coreCopy.core.eventDock.events.worm_surge,
      shortcutAction: 'injectWorm',
      icon: 'activity',
      tone: 'threat',
      cooldownTicks: wormCd,
      maxCooldownTicks: 10,
    },
    {
      type: 'fraud_burst',
      label: coreCopy.core.eventDock.events.fraud_burst,
      shortcutAction: 'injectFraud',
      icon: 'spice',
      tone: 'spice',
      cooldownTicks: 0,
      maxCooldownTicks: 10,
    },
    {
      type: 'sensor_spoof',
      label: coreCopy.core.eventDock.events.sensor_spoof,
      shortcutAction: 'injectSpoof',
      icon: 'layers',
      tone: 'warn',
      cooldownTicks: 4,
      maxCooldownTicks: 8,
    },
    {
      type: 'ledger_tamper',
      label: coreCopy.core.eventDock.events.ledger_tamper,
      shortcutAction: 'injectTamper',
      icon: 'shield-x',
      tone: 'threat',
      cooldownTicks: 0,
      maxCooldownTicks: 16,
    },
  ];
}

export const eventDockFixture: readonly EventDockItem[] = createEventDockFixture();
