import { platformFetchResult, type PlatformResult } from './platformClient';

export type StudyListColor = 'blue' | 'emerald' | 'amber' | 'rose' | 'violet' | 'slate';

export interface StudyListRecord {
  id: string;
  title: string;
  description: string;
  color: StudyListColor;
  itemIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateStudyListInput {
  title: string;
  description?: string;
  color?: StudyListColor;
  itemIds?: string[];
}

export interface UpdateStudyListInput {
  title?: string;
  description?: string;
  color?: StudyListColor;
  itemIds?: string[];
}

export function fetchStudyLists(
  signal?: AbortSignal,
): Promise<PlatformResult<{ lists: StudyListRecord[] }>> {
  return platformFetchResult<{ lists: StudyListRecord[] }>(
    '/api/learning/lists',
    signal ? { signal } : {},
  );
}

export function createStudyListApi(
  input: CreateStudyListInput,
): Promise<PlatformResult<{ list: StudyListRecord }>> {
  return platformFetchResult<{ list: StudyListRecord }>('/api/learning/lists', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateStudyListApi(
  id: string,
  input: UpdateStudyListInput,
): Promise<PlatformResult<{ list: StudyListRecord }>> {
  return platformFetchResult<{ list: StudyListRecord }>(
    `/api/learning/lists/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  );
}

export function deleteStudyListApi(id: string): Promise<PlatformResult<{ ok: boolean }>> {
  return platformFetchResult<{ ok: boolean }>(`/api/learning/lists/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function mutateStudyListItemApi(
  id: string,
  itemId: string,
  action: 'add' | 'remove' | 'toggle' = 'toggle',
): Promise<PlatformResult<{ list: StudyListRecord }>> {
  return platformFetchResult<{ list: StudyListRecord }>(
    `/api/learning/lists/${encodeURIComponent(id)}/items`,
    {
      method: 'POST',
      body: JSON.stringify({ itemId, action }),
    },
  );
}
