import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  loadMemoryLanguageQuizDialog,
  registerMemoryLanguageQuizDialog,
  resetMemoryLanguageQuizDialogForTests,
} from './memoryLanguageQuizHost';

describe('memoryLanguageQuizHost', () => {
  it('rejects until a dialog is registered', async () => {
    const runtime = createTestRuntime();
    resetMemoryLanguageQuizDialogForTests(runtime);
    await expect(loadMemoryLanguageQuizDialog(runtime)).rejects.toThrow(
      'Memory language quiz dialog is not registered',
    );
  });

  it('loads the registered dialog module', async () => {
    const runtime = createTestRuntime();
    function Dialog() {
      return null;
    }
    registerMemoryLanguageQuizDialog(async () => ({ default: Dialog }), runtime);
    await expect(loadMemoryLanguageQuizDialog(runtime)).resolves.toEqual({ default: Dialog });
    resetMemoryLanguageQuizDialogForTests(runtime);
  });
});
