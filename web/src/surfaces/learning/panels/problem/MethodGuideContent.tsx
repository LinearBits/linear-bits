import type { CodeVariant } from '@/domain/learn/codeVariants';

export function MethodGuideContent({
  variant,
  label,
  showTitle = true,
}: {
  variant: CodeVariant;
  label: string;
  showTitle?: boolean;
}) {
  return (
    <>
      {showTitle ? <strong>{label}</strong> : null}
      {variant.methodSummary ? (
        <p>{variant.methodSummary}</p>
      ) : (
        <p>
          Trace the same example through both solutions. Compare what each stores, where it repeats
          work, and how it branches. The reference Big-O does not describe this method.
        </p>
      )}
      {variant.methodTimeComplexity || variant.methodSpaceComplexity ? (
        <dl className="problem-learning-meta__method-complexity">
          {variant.methodTimeComplexity ? (
            <div>
              <dt>Time</dt>
              <dd>{variant.methodTimeComplexity}</dd>
            </div>
          ) : null}
          {variant.methodSpaceComplexity ? (
            <div>
              <dt>Space</dt>
              <dd>{variant.methodSpaceComplexity}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </>
  );
}
