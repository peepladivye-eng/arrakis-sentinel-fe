import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KitPage } from '../kit/KitPage';
import { makeMockTape } from '../mock/makeMockTape';
import {
  Badge,
  Chip,
  Gauge,
  IconButton,
  Kbd,
  Panel,
  Sparkline,
  Stat,
  Whisker,
} from '../ui/primitives';

afterEach(() => {
  vi.useRealTimers();
});

describe('UI primitives', () => {
  it('renders all 9 primitives cleanly', () => {
    render(
      <Panel title="Demo">
        <Stat label="Spice" value={42} unit="t" tone="spice" />
        <Badge tone="trust" icon="shield-check">
          Verified
        </Badge>
        <Chip active tone="water">
          Water
        </Chip>
        <Whisker value={0.5} p10={0.3} p50={0.5} p90={0.7} label="Tank" />
        <Sparkline values={[1, 2, 3]} label="Trend" />
        <Gauge value={75} label="Health" />
        <Kbd>Space</Kbd>
        <IconButton icon="play" label="Play" />
      </Panel>,
    );

    expect(screen.getByText('Demo')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('Water')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Tank/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Trend' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Health/ })).toBeInTheDocument();
    expect(screen.getByText('Space')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });

  it('renders KitPage with all fixture sections', () => {
    render(<KitPage />);
    expect(screen.getByText('Primitive Component Kit')).toBeInTheDocument();
    expect(screen.getAllByText('MOCK DATA').length).toBeGreaterThan(0);
  });
});

describe('makeMockTape clock', () => {
  it('advances tick every 250 ms', () => {
    vi.useFakeTimers();
    const clock = makeMockTape(250);
    const seen: number[] = [];
    const unsubscribe = clock.subscribe((tick) => seen.push(tick));
    clock.start();

    vi.advanceTimersByTime(750);
    expect(clock.getTick()).toBe(3);
    expect(seen).toEqual([0, 1, 2, 3]);

    unsubscribe();
    clock.stop();
  });
});
