import type { Mesh } from 'three';

type SunProxyListener = (mesh: Mesh | null) => void;

let currentSunProxy: Mesh | null = null;
const listeners = new Set<SunProxyListener>();

/**
 * Registers the active SkyDome sun proxy mesh so `WorldPost` can drive `GodRaysEffect`
 * without modifying shared W0 files (`World.tsx` / `types.ts`).
 */
export function setActiveSunProxy(mesh: Mesh | null): void {
  if (currentSunProxy === mesh) return;
  currentSunProxy = mesh;
  listeners.forEach((listener) => listener(mesh));
}

export function getActiveSunProxy(): Mesh | null {
  return currentSunProxy;
}

export function subscribeActiveSunProxy(listener: SunProxyListener): () => void {
  listeners.add(listener);
  listener(currentSunProxy);
  return () => {
    listeners.delete(listener);
  };
}
