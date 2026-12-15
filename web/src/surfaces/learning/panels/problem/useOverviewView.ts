import { useCallback, useEffect, useState } from 'react';
import { readStorageText, writeStorageText } from '@/store/persistence';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import type { OverviewView } from './OverviewViewSwitch';

function loadView(itemId: string): OverviewView {
  const saved = readStorageText(STORAGE_KEYS.OVERVIEW_VIEW(itemId), null);
  return saved === 'recall' ? 'recall' : 'animate';
}

/** Persisted Animate / Recall toggle for the overview two-column layout. */
export function useOverviewView(itemId: string) {
  const { canSave } = usePersonalizationAccess();
  const [view, setViewState] = useState<OverviewView>(() =>
    canSave ? loadView(itemId) : 'animate',
  );

  useEffect(() => {
    setViewState(canSave ? loadView(itemId) : 'animate');
  }, [itemId, canSave]);

  const setView = useCallback(
    (next: OverviewView) => {
      setViewState(next);
      if (canSave) writeStorageText(STORAGE_KEYS.OVERVIEW_VIEW(itemId), next);
    },
    [itemId, canSave],
  );

  return [view, setView] as const;
}
