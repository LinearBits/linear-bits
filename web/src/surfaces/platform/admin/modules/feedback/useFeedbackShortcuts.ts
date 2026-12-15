import { useEffect, useLayoutEffect, useRef } from 'react';
import { isFeedbackOpen } from '@linearbits/shared/feedback/types';
import { isTypingTarget } from '@admin/shell/moduleShortcuts';
import { TAG_INPUT_ID } from './ReportPanel';
import { MERGE_INPUT_ID } from './ReportDuplicates';
import { REPLY_COMPOSER_ID } from './SupportThread';
import { statusPatch, type FeedbackDetailTab, type FeedbackPageTab } from './feedbackPresentation';
import type { useFeedbackModel } from './useFeedbackModel';

type ShortcutState = Pick<
  ReturnType<typeof useFeedbackModel>,
  | 'visibleRows'
  | 'selected'
  | 'selectedId'
  | 'canTriage'
  | 'myId'
  | 'notifyOnStatus'
  | 'saving'
  | 'selectReport'
  | 'applyPatch'
> & {
  pageTab: FeedbackPageTab;
  filtersOpen: boolean;
  setDetailTab: (tab: FeedbackDetailTab) => void;
  openShortcuts: () => void;
  focusSearch: () => void;
};

/** Focuses an element after the render that un-hides its tab. */
function focusById(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

export function useFeedbackShortcuts(options: ShortcutState) {
  const shortcutState = useRef(options);
  useLayoutEffect(() => {
    shortcutState.current = options;
  }, [options]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      // A dialog or popover on screen owns the keyboard.
      if (document.querySelector('[aria-modal="true"], [role="dialog"]')) return;
      const state = shortcutState.current;
      if (state.filtersOpen) return;
      if (event.key === '?') {
        event.preventDefault();
        state.openShortcuts();
        return;
      }
      if (state.pageTab !== 'inbox') return;
      const record = state.selected;
      const writable = state.canTriage && !state.saving;
      switch (event.key) {
        case 'j':
        case 'k': {
          const rows = state.visibleRows;
          if (rows.length === 0) return;
          const at = rows.findIndex((row) => row.id === state.selectedId);
          const next =
            at < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, at + (event.key === 'j' ? 1 : -1)));
          const id = rows[next]?.id;
          if (id) state.selectReport(id);
          break;
        }
        case 'e':
          if (!record || !writable || !isFeedbackOpen(record.status)) return;
          void state.applyPatch(record.id, statusPatch('resolved', state.notifyOnStatus, record));
          break;
        case 'a':
          if (!record || !writable || !state.myId || record.assigneeProfileId === state.myId) {
            return;
          }
          void state.applyPatch(record.id, { assigneeProfileId: state.myId });
          break;
        case 't':
          if (!record || !writable) return;
          focusById(TAG_INPUT_ID);
          break;
        case 'm':
          if (!record || !writable || record.duplicateOf) return;
          state.setDetailTab('workflow');
          focusById(MERGE_INPUT_ID);
          break;
        case 'r':
          if (!record) return;
          state.setDetailTab('conversation');
          focusById(REPLY_COMPOSER_ID);
          break;
        case '/':
          state.focusSearch();
          break;
        default:
          return;
      }
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
