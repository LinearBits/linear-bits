import { describe, expect, it } from 'vitest';
import {
  loadMemoryLanguageQuizDialog,
  registerMemoryLanguageQuizDialog,
  resetMemoryLanguageQuizDialogForTests,
} from './memoryLanguageQuizHost';

describe('memoryLanguageQuizHost', () => {
  it('rejects until a dialog is registered', async () => {
    resetMemoryLanguageQuizDialogForTests();
    await expect(loadMemoryLanguageQuizDialog()).rejects.toThrow(
      'Memory language quiz dialog is not registered',
    );
  });

  it('loads the registered dialog module', async () => {
    function Dialog() {
      return null;
    }
    registerMemoryLanguageQuizDialog(async () => ({ default: Dialog }));
    await expect(loadMemoryLanguageQuizDialog()).resolves.toEqual({ default: Dialog });
    resetMemoryLanguageQuizDialogForTests();
  });
});
