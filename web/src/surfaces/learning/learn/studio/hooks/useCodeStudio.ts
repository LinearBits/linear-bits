import { useContext } from 'react';
import { useRecallTimerLabel } from './useCodeStudioTimer';
import type {
  CodeStudioContentContextValue,
  CodeStudioDraftContextValue,
  CodeStudioEditorContextValue,
  CodeStudioPhaseContextValue,
} from './codeStudioContextStore';
import {
  CodeStudioClockContext,
  CodeStudioContentContext,
  CodeStudioDraftContext,
  CodeStudioEditorContext,
  CodeStudioPhaseContext,
} from './codeStudioContextStore';

const MISSING = 'CodeStudio components must be used within CodeStudioProvider';

export function useCodeStudioContent(): CodeStudioContentContextValue {
  const ctx = useContext(CodeStudioContentContext);
  if (!ctx) throw new Error(MISSING);
  return ctx;
}

export function useCodeStudioContentOptional(): CodeStudioContentContextValue | null {
  return useContext(CodeStudioContentContext);
}

export function useCodeStudioPhase(): CodeStudioPhaseContextValue {
  const ctx = useContext(CodeStudioPhaseContext);
  if (!ctx) throw new Error(MISSING);
  return ctx;
}

export function useCodeStudioDraft(): CodeStudioDraftContextValue {
  const ctx = useContext(CodeStudioDraftContext);
  if (!ctx) throw new Error(MISSING);
  return ctx;
}

export function useCodeStudioEditor(): CodeStudioEditorContextValue {
  const ctx = useContext(CodeStudioEditorContext);
  if (!ctx) throw new Error(MISSING);
  return ctx;
}

export function useCodeStudioClockLabel(): string {
  return useRecallTimerLabel(useContext(CodeStudioClockContext));
}
