/**
 * Map pad-ML echo clusters (`cluster:<id>`) into the same EchoGroup shape the
 * TypeAlong panel already renders. Static codeEchoes stays the offline /
 * concept-badge fallback; ML clusters are additive.
 */
import { isRecord } from '@/lib/utils/isRecord';
import type { EchoGroup, EchoMember } from './types';

/** One similar code-block hit from pad ML echoes. */
export interface PadEchoHit {
  problemId: string;
  blockId: string;
  cosine: number;
  clusterId: number;
}

/** Cluster-grouped echoes from `POST /api/learning/echoes`. */
export interface PadEchoCluster {
  clusterId: number;
  key: string;
  label: string;
  hits: PadEchoHit[];
  size: number;
}

export function padClustersToEchoGroups(clusters: PadEchoCluster[]): EchoGroup[] {
  // The rows come straight off `POST /api/learning/echoes` with no runtime
  // validation. One malformed cluster used to throw here, and the caller's catch
  // then dropped every ML group, so skip bad rows instead of failing the batch.
  if (!Array.isArray(clusters)) return [];
  const groups: EchoGroup[] = [];
  for (const cluster of clusters) {
    if (!isRecord(cluster) || !Array.isArray(cluster.hits)) continue;
    const members: EchoMember[] = [];
    const seen = new Set<string>();
    for (const hit of cluster.hits) {
      if (!isRecord(hit) || typeof hit.problemId !== 'string') continue;
      const problemId = hit.problemId.trim();
      if (!problemId || seen.has(problemId)) continue;
      seen.add(problemId);
      members.push({
        problemId,
        title: problemId,
        difficulty: 'Medium',
        lang: '',
        sectionIndex: 0,
        snippet: (typeof hit.blockId === 'string' ? hit.blockId.trim() : '') || problemId,
        level: 'statement',
      });
    }
    if (members.length === 0) continue;
    const clusterId = cluster.clusterId;
    const size = Number.isFinite(cluster.size) && cluster.size > 0 ? cluster.size : members.length;
    groups.push({
      key: (typeof cluster.key === 'string' && cluster.key) || `cluster:${clusterId}`,
      kind: 'statement',
      label: (typeof cluster.label === 'string' && cluster.label) || `Cluster ${clusterId}`,
      members,
      size,
    });
  }
  return groups;
}

/** Prefer concept/shape groups from the static index; append unique ML clusters. */
export function mergeEchoGroups(staticGroups: EchoGroup[], mlGroups: EchoGroup[]): EchoGroup[] {
  if (mlGroups.length === 0) return staticGroups;
  if (staticGroups.length === 0) return mlGroups;
  const seen = new Set(staticGroups.map((g) => g.key));
  const merged = [...staticGroups];
  for (const g of mlGroups) {
    if (seen.has(g.key)) continue;
    seen.add(g.key);
    merged.push(g);
  }
  return merged;
}
