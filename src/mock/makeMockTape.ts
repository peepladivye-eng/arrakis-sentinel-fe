import { useEffect, useState } from 'react';
import { runtimeConfig } from '../config/runtime.config';
import type { PolicyName } from '../api/types';

export interface MockTapeClock {
  readonly seed: number;
  readonly policy: PolicyName;
  readonly intervalMs: number;
  readonly contractVersion: string;
  getTick: () => number;
  subscribe: (listener: (tick: number) => void) => () => void;
  start: () => void;
  stop: () => void;
}

/**
 * Minimal mock clock for the scaffold phase.
 * Advances a tick every 250 ms (configurable via runtimeConfig.mockTickIntervalMs).
 * Contains no simulation or business logic.
 */
export function makeMockTape(intervalMs: number = runtimeConfig.mockTickIntervalMs): MockTapeClock {
  let tick = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  const listeners = new Set<(nextTick: number) => void>();

  const notify = () => {
    for (const listener of listeners) {
      listener(tick);
    }
  };

  const start = () => {
    if (timer !== null) return;
    timer = setInterval(() => {
      tick += 1;
      notify();
    }, intervalMs);
  };

  const stop = () => {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
  };

  const subscribe = (listener: (nextTick: number) => void) => {
    listeners.add(listener);
    listener(tick);
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    seed: 0,
    policy: 'sentinel_full',
    intervalMs,
    contractVersion: runtimeConfig.contractVersion,
    getTick: () => tick,
    subscribe,
    start,
    stop,
  };
}

export function useMockTick(clock: MockTapeClock): number {
  const [tick, setTick] = useState<number>(() => clock.getTick());

  useEffect(() => {
    const unsubscribe = clock.subscribe(setTick);
    clock.start();
    return () => {
      unsubscribe();
      clock.stop();
    };
  }, [clock]);

  return tick;
}
