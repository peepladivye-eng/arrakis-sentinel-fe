import { useState } from 'react';
import { TopBar, type TopBarPolicy, type TopBarSpeed } from './TopBar';
import { topBarFixture } from './TopBar.fixtures';

export function TopBarKitEntry() {
  const [playing, setPlaying] = useState(topBarFixture.playing);
  const [speed, setSpeed] = useState<TopBarSpeed>(topBarFixture.speed);
  const [policy, setPolicy] = useState<TopBarPolicy>(topBarFixture.policy);

  return (
    <div className="flex flex-col gap-3">
      <div className="h-[52px] w-full">
        <TopBar
          missionHealth={topBarFixture.missionHealth}
          kpis={topBarFixture.kpis}
          simTime={topBarFixture.simTime}
          tick={topBarFixture.tick}
          speed={speed}
          playing={playing}
          policy={policy}
          role="planner"
          onTogglePlay={() => setPlaying((prev) => !prev)}
          onSpeedChange={setSpeed}
          onPolicyChange={setPolicy}
        />
      </div>
    </div>
  );
}

export const id = 'core-top-bar';
export const title = 'Core: TopBar';
export const order = 10;
export const component = TopBarKitEntry;
