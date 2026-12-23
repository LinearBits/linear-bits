import { useEffect } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  mergeCatalogItemAccess,
  usePracticeAccess,
} from '@/surfaces/learning/learn/premium/practiceAccess';
import type { IdeaNote } from './ideaBoardDocument';
import { candidatePolicy } from './ideaBoardViewer';
import type { IdeaNodeEnv } from './ideaNodeTypes';
import { referenceProblemOf, setReferenceAccess } from './ideaReferenceAccess';

/**
 * Runs the reference-solution access check once per problem with a reference
 * card anywhere on the board (every page), so a card nobody has scrolled to
 * yet still exports, copies and summarises with the right verdict. Renders
 * nothing; loaded only on boards that hold a reference card.
 */
export default function IdeaReferenceAccessProbe({
  notes,
  env,
}: {
  notes: readonly IdeaNote[];
  env: IdeaNodeEnv;
}) {
  const hostHides = candidatePolicy(env).hideSolutions;
  const problems = [
    ...new Set(
      notes
        .filter((note) => note.kind === 'code' && note.meta.reference === true)
        .map(referenceProblemOf)
        .filter(Boolean),
    ),
  ];
  return (
    <>
      {problems.map((problem) => (
        <ProblemProbe key={problem} problem={problem} hostHides={hostHides} />
      ))}
    </>
  );
}

function ProblemProbe({ problem, hostHides }: { problem: string; hostHides: boolean }) {
  const runtime = useAppRuntime();
  const access = mergeCatalogItemAccess(usePracticeAccess(), useCatalogItemAccess(problem));
  const resolved = access.state !== 'resolving';
  const open = !hostHides && access.state === 'open';
  useEffect(() => {
    // Until the check resolves (and after the board drops it), it reads as hidden.
    setReferenceAccess(problem, resolved ? open : null, runtime);
    return () => setReferenceAccess(problem, null, runtime);
  }, [problem, resolved, open, runtime]);
  return null;
}
