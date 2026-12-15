import { useMemo } from 'react';
import { ScribbleExplainerDialog } from '../scribble/ScribbleExplainerDialog';
import { buildSpecExplainer } from '../scribble/spec/buildSpecExplainer';
import type { ScribbleSpec } from '../scribble/spec/scribbleSpec';

/** A lesson's doodles or animation, in the problem doodle dialog. Lazy: loads on first open. */
export default function LessonDoodleDialog({
  spec,
  autoPlay,
  onClose,
}: {
  spec: ScribbleSpec;
  autoPlay: boolean;
  onClose: () => void;
}) {
  const explainer = useMemo(() => buildSpecExplainer(spec, { autoPlay }), [spec, autoPlay]);
  return <ScribbleExplainerDialog explainer={explainer} onClose={onClose} />;
}
