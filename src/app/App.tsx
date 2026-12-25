import { useEffect, useMemo, useRef } from 'react';
import { KitPage } from '../kit/KitPage';
import { LabPage } from '../lab/LabPage';
import { Shell } from '../layout/Shell';
import { makeMockTape, useMockTick } from '../mock/makeMockTape';
import { SceneCanvas } from '../scene/SceneCanvas';

function MainCommandView() {
  const clock = useMemo(() => makeMockTape(), []);
  const tick = useMockTick(clock);
  const tickRef = useRef<number>(tick);

  useEffect(() => {
    tickRef.current = tick;
  }, [tick]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-bg text-text">
      <SceneCanvas tickRef={tickRef} />
      <Shell role="planner" tick={tick} />
    </div>
  );
}

export function App() {
  if (import.meta.env.DEV && window.location.pathname === '/kit') {
    return <KitPage />;
  }
  if (import.meta.env.DEV && window.location.pathname === '/lab') {
    return <LabPage />;
  }
  return <MainCommandView />;
}
