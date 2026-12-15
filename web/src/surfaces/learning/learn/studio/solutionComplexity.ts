import { isPrimaryChainVariant, type CodeVariant } from '@/domain/learn/codeVariants';

type ComplexityFields = {
  timeComplexity?: string | undefined;
  spaceComplexity?: string | undefined;
};

export function solutionComplexity(
  code: CodeVariant | undefined,
  problem: ComplexityFields | null,
): { time: string | undefined; space: string | undefined } {
  const reference = code && isPrimaryChainVariant(code) ? problem : null;
  return {
    time: code?.methodTimeComplexity?.trim() || reference?.timeComplexity?.trim() || undefined,
    space: code?.methodSpaceComplexity?.trim() || reference?.spaceComplexity?.trim() || undefined,
  };
}
