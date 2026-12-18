// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { useZodForm } from './useZodForm';

const ProfileSchema = z.object({
  displayName: z.string().min(2, 'Enter at least 2 characters'),
  email: z.string().email('Enter a valid email'),
});

describe('useZodForm', () => {
  it('validates fields with zod schema and reports typed errors', async () => {
    const { result } = renderHook(() => {
      const form = useZodForm(ProfileSchema, {
        defaultValues: { displayName: 'A', email: 'bad' },
      });
      // Subscribe to errors proxy before calling trigger().
      void form.formState.errors;
      return form;
    });
    await act(async () => {
      const valid = await result.current.trigger();
      expect(valid).toBe(false);
    });
    expect(result.current.formState.errors.displayName?.message).toBe(
      'Enter at least 2 characters',
    );
    expect(result.current.formState.errors.email?.message).toBe('Enter a valid email');
  });
});
