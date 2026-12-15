import { useMemo, useState } from 'react';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useMlGate, useMlTool } from '@/hooks/useMlInsight';
import {
  AUTOTAG_TOP_K,
  appendToTagList,
  autotagDocument,
  pickAutotagTags,
  splitTagList,
  type AutotagDocument,
} from '@/lib/content/autotag';

/** The ML mark for these suggestions, for hosts whose layer reaches hooks but not design. */
export { MlBadge as AutotagMlBadge } from '@linearbits/design/components/MlBadge';

const SETTLE_MS = 700;

/**
 * Up to `limit` topic tags the gateway's `autotag` tool is confident about for
 * `doc`, minus `exclude`, as suggestions a surface offers for one click — never
 * applied on its own. The gateway answers it with the learner's own AI provider
 * key (or the platform key for staff).
 *
 * One request per settled document: edits are debounced, `autotagDocument`
 * already folds whitespace-only changes and short text into "no document", and
 * mlApi caches by body. While the next edit settles, the previous answer stays
 * up so chips do not blink per keystroke. Guests, an unresolved session and any
 * gateway refusal (no AI key, provider error, meter spent) read as `[]`.
 */
export function useAutotagSuggestions(
  doc: AutotagDocument | null,
  {
    exclude = [],
    limit = 3,
    normalize,
  }: {
    exclude?: readonly string[];
    limit?: number;
    normalize?: (tag: string) => string | null;
  } = {},
): string[] {
  const { gate } = useMlGate('tools');
  const key = doc ? JSON.stringify(doc) : '';
  const settledKey = useDebouncedValue(key, SETTLE_MS);
  const ask = key !== '' && settledKey === key;
  const payload = useMemo(
    () => (ask ? { ...(JSON.parse(key) as AutotagDocument), top_k: AUTOTAG_TOP_K } : null),
    [ask, key],
  );
  const state = useMlTool('autotag', payload);

  // The last confident answer, held across the debounce window. Derived during
  // render (guarded) so a refusal or a closed gate clears it in the same pass.
  const [held, setHeld] = useState<unknown>(null);
  const drop = !doc || gate !== 'open' || state.status === 'unavailable';
  const answer = drop ? null : state.status === 'ready' ? state.data : held;
  if (answer !== held) setHeld(answer);

  const excludeKey = exclude.join('\0');
  return useMemo(
    () =>
      pickAutotagTags(answer, {
        exclude: excludeKey ? excludeKey.split('\0') : [],
        limit,
        ...(normalize ? { normalize } : {}),
      }),
    [answer, excludeKey, limit, normalize],
  );
}

/**
 * The same suggestions for a comma-separated tags field (Articles Studio's
 * editor, which reaches `lib` only through hooks): the document is the title
 * plus prose fields, tags already typed are excluded, and `append` returns the
 * field with one more tag on the end.
 */
export function useTagFieldSuggestions(
  title: string,
  body: readonly string[],
  field: string,
): { tags: string[]; append: (tag: string) => string } {
  const bodyKey = body.join('\u0001');
  const doc = useMemo(() => autotagDocument(title, bodyKey.split('\u0001')), [title, bodyKey]);
  const tags = useAutotagSuggestions(doc, { exclude: splitTagList(field) });
  return { tags, append: (tag) => appendToTagList(field, tag) };
}
