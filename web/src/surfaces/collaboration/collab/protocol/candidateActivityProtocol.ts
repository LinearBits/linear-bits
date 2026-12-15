export const CANDIDATE_ACTIVITY_TAG = '__candidateActivity' as const;

export type CandidateActivityKind = 'board' | 'code' | 'canvas' | 'quiz';

export interface CandidateActivityOp {
  [CANDIDATE_ACTIVITY_TAG]: CandidateActivityKind;
  nodeId?: string;
}

export interface HostCandidateActivity {
  id: string;
  peerId: string;
  peerName: string;
  kind: CandidateActivityKind;
  at: number;
  nodeId?: string;
}

const KINDS = new Set<CandidateActivityKind>(['board', 'code', 'canvas', 'quiz']);

export function isCandidateActivityOp(value: unknown): value is CandidateActivityOp {
  if (!value || typeof value !== 'object') return false;
  const raw = value as Record<string, unknown>;
  if (!KINDS.has(raw[CANDIDATE_ACTIVITY_TAG] as CandidateActivityKind)) return false;
  return raw.nodeId === undefined || typeof raw.nodeId === 'string';
}

export function candidateActivityLabel(activity: HostCandidateActivity): string {
  const verb: Record<CandidateActivityKind, string> = {
    board: 'worked on the board',
    code: 'edited code',
    canvas: 'organized the workspace',
    quiz: 'submitted a response',
  };
  return `${activity.peerName} ${verb[activity.kind]}`;
}
