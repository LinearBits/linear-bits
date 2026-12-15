import { platformFetchStatus } from '@linearbits/shared/api/client';

export interface PrereqEdgeReport {
  itemId: string;
  prereqId: string;
  learnersWith: number;
  learnersWithout: number;
  successWith: number;
  successWithout: number;
  lift: number;
  verdict: 'supported' | 'weak' | 'insufficient_data';
}

interface PrereqSuggestion {
  itemId: string;
  prereqId: string;
  lift: number;
  learners: number;
}

export interface PrereqAuditResponse {
  contractVersion: number;
  policyVersion: string;
  edges: PrereqEdgeReport[];
  suggestions: PrereqSuggestion[];
  weakCount: number;
  sampleSize: number;
  sampleTruncated: boolean;
}

export function fetchPrereqAudit() {
  return platformFetchStatus<PrereqAuditResponse>('/api/learning/prereq-audit');
}
