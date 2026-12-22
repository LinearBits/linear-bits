// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { formatRunnableInput } from '@/lib/run';
import { CUSTOM_CASE_ID } from './runStudioShared';
import { useRunSavedCases } from './useRunSavedCases';

const OFFICIAL = '[1]';

/** The buffer rules of useRunStudioDraft that saved cases lean on. */
function useHost(initialCustom: string, initialCase: string) {
  const [caseId, setCaseId] = useState(initialCase);
  const [methodKey, setMethodKey] = useState('python');
  const [buffers, setBuffers] = useState<Record<string, string>>({ python: initialCustom });
  const customText = buffers[methodKey] ?? OFFICIAL;
  const setCustomText = (text: string) => setBuffers((all) => ({ ...all, [methodKey]: text }));
  const saved = useRunSavedCases({
    itemId: 'prep-two-sum',
    methodKey,
    ownerKey: 'me',
    canSave: true,
    caseId,
    inputText: caseId === CUSTOM_CASE_ID ? customText : OFFICIAL,
    customText,
    selectCase: setCaseId,
    onCustomChange: setCustomText,
    onLabPick: (value) => {
      setCustomText(formatRunnableInput(value));
      setCaseId(CUSTOM_CASE_ID);
    },
  });
  return { caseId, customText, saved, setMethodKey };
}

const mount = (custom = '7', caseId = CUSTOM_CASE_ID) =>
  renderHook(() => useHost(custom, caseId)).result;

describe('useRunSavedCases', () => {
  beforeEach(() => localStorage.clear());

  it('sets the Custom input aside for a kept case and hands it back', () => {
    const host = mount('7');
    act(() => host.current.saved.add());
    act(() => host.current.saved.changeInput('8'));
    expect(host.current.saved.active?.input).toBe('8');

    act(() => host.current.saved.select(CUSTOM_CASE_ID));
    expect(host.current.saved.active).toBeNull();
    expect(host.current.customText).toBe('7');
    expect(host.current.saved.cases[0]?.input).toBe('8');
  });

  it('gives back a blank Custom input as blank', () => {
    const host = mount('', 'case-1');
    act(() => host.current.saved.add());
    act(() => host.current.saved.select(CUSTOM_CASE_ID));
    expect(host.current.customText).toBe('');
  });

  it('leaves a kept case alone when an input is picked on an official case after it', () => {
    const host = mount('7');
    act(() => host.current.saved.add());
    act(() => host.current.saved.select('case-1'));
    act(() => host.current.saved.pickLab(9));
    expect(host.current.saved.active).toBeNull();

    act(() => host.current.saved.changeInput('10'));
    expect(host.current.saved.cases[0]?.input).toBe('7');
  });

  it('keeps the newest Custom input, not one set aside earlier', () => {
    const host = mount('7');
    act(() => host.current.saved.add());
    const keptId = `saved:${host.current.saved.cases[0]!.id}`;
    act(() => host.current.saved.select('case-1'));
    act(() => host.current.saved.pickLab(9));
    act(() => host.current.saved.select(keptId));
    act(() => host.current.saved.select(CUSTOM_CASE_ID));
    expect(host.current.customText).toBe('9');
  });

  it('knows its own text after a reload with no official case to land on', () => {
    const first = mount('7');
    act(() => first.current.saved.add());
    act(() => first.current.saved.changeInput('[1,2]'));

    const again = mount('[\n  1,\n  2\n]');
    expect(again.current.saved.active?.input).toBe('[1,2]');
    act(() => again.current.saved.select(CUSTOM_CASE_ID));
    expect(again.current.customText).toBe('7');
  });

  it('keeps each method’s Custom input and the kept case apart across a language switch', () => {
    const host = mount('7');
    act(() => host.current.saved.add());
    act(() => host.current.saved.changeInput('8'));

    act(() => host.current.setMethodKey('go'));
    expect(host.current.saved.active).toBeNull();
    act(() => host.current.saved.changeInput('5'));
    expect(host.current.saved.cases[0]?.input).toBe('8');

    act(() => host.current.setMethodKey('python'));
    expect(host.current.saved.active?.input).toBe('8');
    act(() => host.current.saved.select(CUSTOM_CASE_ID));
    expect(host.current.customText).toBe('7');

    act(() => host.current.setMethodKey('go'));
    expect(host.current.customText).toBe('5');
  });

  it('goes back to the Custom input when the open case is deleted', () => {
    const host = mount('7');
    act(() => host.current.saved.add());
    act(() => host.current.saved.changeInput('8'));
    act(() => host.current.saved.remove(host.current.saved.cases[0]!.id));
    expect(host.current.saved.cases).toEqual([]);
    expect(host.current.customText).toBe('7');
  });
});
