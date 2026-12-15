import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import type { EditorView } from '@codemirror/view';
import { autoSelectAndIndent, formatDocument } from '@/lib/editor/codeFormat';
import { collapseSections, expandSections } from '@/lib/editor/codeFold';

export interface UseRunQuickCodeActionsArgs {
  itemId: string;
  methodKey: string;
  lang: string;
  practiceAllowed: boolean;
  onLockedPractice: () => void;
  editorViewRef: MutableRefObject<EditorView | null>;
  languageAutocompleteEnabled: boolean;
  setAutocomplete: (enabled: boolean) => void;
  ghostEnabled: boolean;
  setGhost: (enabled: boolean) => void;
  referenceOpen: boolean;
  setReferenceOpen: (open: boolean) => void;
  showHarness: boolean;
  setShowHarness: (open: boolean) => void;
  copyCode: () => void | Promise<void>;
}

export function useRunQuickCodeActions({
  itemId,
  methodKey,
  lang,
  practiceAllowed,
  onLockedPractice,
  editorViewRef,
  languageAutocompleteEnabled,
  setAutocomplete,
  ghostEnabled,
  setGhost,
  referenceOpen,
  setReferenceOpen,
  showHarness,
  setShowHarness,
  copyCode,
}: UseRunQuickCodeActionsArgs) {
  const foldedRef = useRef(false);

  useEffect(() => {
    foldedRef.current = false;
  }, [itemId, methodKey]);

  const onFormat = useCallback(() => {
    const view = editorViewRef.current;
    if (view) formatDocument(view);
  }, [editorViewRef]);

  const onSmartIndent = useCallback(() => {
    const view = editorViewRef.current;
    if (view) autoSelectAndIndent(view);
  }, [editorViewRef]);

  const onFoldToggle = useCallback(() => {
    const view = editorViewRef.current;
    if (!view) return;
    if (foldedRef.current) {
      expandSections(view);
      foldedRef.current = false;
    } else {
      collapseSections(view, lang);
      foldedRef.current = true;
    }
  }, [editorViewRef, lang]);

  const onToggleCompletions = useCallback(() => {
    setAutocomplete(!languageAutocompleteEnabled);
  }, [languageAutocompleteEnabled, setAutocomplete]);

  const onToggleGhost = useCallback(() => {
    setGhost(!ghostEnabled);
  }, [ghostEnabled, setGhost]);

  const onToggleReference = useCallback(() => {
    if (!practiceAllowed) {
      onLockedPractice();
      return;
    }
    setReferenceOpen(!referenceOpen);
  }, [onLockedPractice, practiceAllowed, referenceOpen, setReferenceOpen]);

  const onToggleHarness = useCallback(() => {
    setShowHarness(!showHarness);
  }, [setShowHarness, showHarness]);

  const onCopyCode = useCallback(() => {
    void copyCode();
  }, [copyCode]);

  return {
    onFormat,
    onSmartIndent,
    onFoldToggle,
    onToggleCompletions,
    onToggleGhost,
    onToggleReference,
    onToggleHarness,
    onCopyCode,
  };
}
