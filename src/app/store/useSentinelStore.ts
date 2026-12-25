import { createSentinelStore } from './createSentinelStore';

export const sentinelStore = createSentinelStore();

export const useSentinelStore = sentinelStore.useStore;
export const getFrame = sentinelStore.getFrame;
export const getPrevFrame = sentinelStore.getPrevFrame;
export const getFrameTimestamps = sentinelStore.getFrameTimestamps;
export const subscribeFrame = sentinelStore.subscribeFrame;
