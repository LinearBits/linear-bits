import type { CheckpointDef } from './types';
import { arraysCheckpoint } from './arrays';
import { backtrackingCheckpoint } from './backtracking';
import { graphsCheckpoint } from './graphs';
import { coreTopicCheckpoints } from './coreTopics';
import { foundationTopicCheckpoints } from './foundationTopics';
import { getOfflineSnapshotSync } from '../loadOfflineSnapshot';
import { allPatternQuests, toCheckpointDef } from '../patternQuests';
import { releaseCourseCheckpoints } from './releaseCourses';
import { loadCommunityCheckpoints } from '../community';

export type { CheckpointDef } from './types';

/** Bootstrap checkpoint registry (authoring / seed input). */
const ALL: CheckpointDef[] = [
  graphsCheckpoint,
  backtrackingCheckpoint,
  arraysCheckpoint,
  ...coreTopicCheckpoints,
  ...foundationTopicCheckpoints,
  ...releaseCourseCheckpoints,
  ...allPatternQuests().map((q) => toCheckpointDef(q) as CheckpointDef),
  ...loadCommunityCheckpoints(),
];

const CHECKPOINTS: Record<string, CheckpointDef> = Object.fromEntries(ALL.map((c) => [c.id, c]));

export function getCheckpoint(id: string): CheckpointDef | undefined {
  const fromSnap = getOfflineSnapshotSync()?.checkpoints?.[id];
  if (fromSnap) return fromSnap;
  return CHECKPOINTS[id];
}

export function hasCheckpoint(id: string): boolean {
  return getCheckpoint(id) !== undefined;
}

export const CHECKPOINT_LIST: CheckpointDef[] = ALL;
