import { zodResolver } from '@hookform/resolvers/zod';
import {
  useForm,
  type FieldValues,
  type Resolver,
  type UseFormProps,
  type UseFormReturn,
} from 'react-hook-form';
import type { z } from 'zod';

/**
 * Standard form hook backed by `react-hook-form` + `zod` (mirrors Supabase
 * Studio's form contract). Defaults to `mode: 'onBlur'` so users aren't
 * penalized before finishing a field, while re-validating on change after error.
 */
export function useZodForm<TSchema extends z.ZodType<FieldValues, FieldValues>>(
  schema: TSchema,
  options?: Omit<UseFormProps<z.infer<TSchema>>, 'resolver'>,
): UseFormReturn<z.infer<TSchema>> {
  return useForm<z.infer<TSchema>>({
    mode: 'onBlur',
    reValidateMode: 'onChange',
    ...options,
    resolver: zodResolver(schema as never) as unknown as Resolver<z.infer<TSchema>>,
  });
}
