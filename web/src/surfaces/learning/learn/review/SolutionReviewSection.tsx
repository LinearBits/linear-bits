import { useMemo, useState } from 'react';
import { reviewSolution } from '@/lib/codeanalysis';
import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';
import { SolutionReviewCard } from './SolutionReviewCard';
import {
  isOwnWork,
  latestRunDraft,
  referenceForLanguage,
  type LearnerDraft,
  type ReferenceVariant,
} from './solutionReviewSource';

export interface SolutionReviewSectionProps {
  itemId: string;
  /** Reference solution source, when the problem ships one. */
  reference?: string | undefined;
  language?: string | undefined;
  /** Language ports of the reference, so a learner working in one is matched to it. */
  alternateReferences?: readonly ReferenceVariant[] | undefined;
  /** The catalog's published time bound for the problem. */
  targetTime?: string | undefined;
  referenceApproachLabel?: string | undefined;
  /** The exact source from an accepted suite. */
  verifiedCode?: string | undefined;
  /** The current editor buffer, when the review is mounted in Run Studio. */
  readCurrentDraft?: (() => string) | undefined;
}

/** Reviews an accepted source or the learner's own Run Studio draft. */
export function SolutionReviewSection({
  itemId,
  reference,
  language,
  alternateReferences,
  targetTime,
  referenceApproachLabel,
  verifiedCode,
  readCurrentDraft,
}: SolutionReviewSectionProps) {
  const [reread, setReread] = useState<{
    itemId: string;
    language: string | undefined;
    verifiedCode: string | undefined;
    draft: Pick<LearnerDraft, 'code' | 'language'> | null;
  } | null>(null);
  const draft = useMemo(() => {
    if (
      reread?.itemId === itemId &&
      reread.verifiedCode === verifiedCode &&
      reread.language === language
    ) {
      return reread.draft;
    }
    return verifiedCode === undefined
      ? latestRunDraft(itemId)
      : { code: verifiedCode, language: normalizeProgrammingLanguage(language) };
  }, [itemId, language, reread, verifiedCode]);

  const review = useMemo(() => {
    if (!draft?.code.trim()) return null;
    const variants: ReferenceVariant[] = [
      ...(reference ? [{ text: reference, lang: language }] : []),
      ...(alternateReferences ?? []),
    ];
    if (variants.some((variant) => !isOwnWork(draft.code, variant.text))) return null;
    const matched = referenceForLanguage(variants, draft.language);
    return reviewSolution({
      code: draft.code,
      language: draft.language ?? language,
      targetTime,
      reference: matched?.text,
      ...(matched && matched.text === reference ? { referenceApproachLabel } : {}),
    });
  }, [alternateReferences, draft, language, reference, referenceApproachLabel, targetTime]);

  if (!review) return null;
  return (
    <SolutionReviewCard
      key={`${itemId}:${language ?? ''}`}
      itemId={itemId}
      review={review}
      runPassed={verifiedCode !== undefined && verifiedCode === draft?.code}
      onShowAccepted={
        verifiedCode !== undefined && draft?.code !== verifiedCode
          ? () => setReread(null)
          : undefined
      }
      onRefresh={() =>
        setReread({
          itemId,
          language,
          verifiedCode,
          draft: readCurrentDraft
            ? { code: readCurrentDraft(), language: normalizeProgrammingLanguage(language) }
            : latestRunDraft(itemId),
        })
      }
    />
  );
}
