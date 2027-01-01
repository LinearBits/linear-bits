import { createMemoryStore } from '@/store/createSyncStore';

export const learnFirstRunTourActive = createMemoryStore(false);
export const learnFirstRunTourPending = createMemoryStore(false);
export const learnInterviewSetupActive = createMemoryStore(false);
