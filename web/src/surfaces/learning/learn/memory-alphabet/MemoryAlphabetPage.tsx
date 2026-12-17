import { lazy, Suspense } from 'react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { breadcrumbNode, definedTermSetNode, webPageNode } from '@/lib/seo';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { LearnClusterBar } from '@/components/shared/LearnClusterScaffold';
import { ALL_PEGS } from './pegs';
import { prefetchMemoryAlphabetContent } from './prefetchMemoryAlphabetContent';
import './memory-alphabet-page.css';

const MemoryAlphabetContent = lazy(() =>
  prefetchMemoryAlphabetContent().then((m) => ({ default: m.MemoryAlphabetContent })),
);

export function MemoryAlphabetPage() {
  useSeoRoute('learn-memory-alphabet', ({ origin, route }) => [
    webPageNode(origin, {
      path: route.path,
      name: route.title,
      description: route.description,
      breadcrumb: [{ name: 'Memory Alphabet', path: route.path }],
    }),
    breadcrumbNode(origin, route.path, [{ name: 'Memory Alphabet', path: route.path }]),
    definedTermSetNode(
      origin,
      route.path,
      'Memory Alphabet Pegs',
      ALL_PEGS.flatMap((peg) => {
        const option = peg.options[0];
        return option
          ? [
              {
                term: `${peg.symbol} (${peg.label})`,
                definition: `${option.name}: ${option.why}`,
                category: peg.symbol >= '0' && peg.symbol <= '9' ? 'Digit peg' : 'Letter peg',
              },
            ]
          : [];
      }),
    ),
  ]);
  // Published outside the suspense boundary so the tab strip keeps a label
  // while the chunk loads.
  useAppHeader({ title: 'Memory alphabet' });
  return (
    <div className="ma-page ma-page--studio" data-testid="memory-alphabet-page">
      <LearnClusterBar cluster="visualize" activeTab="memory-alphabet" />
      <Suspense
        fallback={
          <div className="ma-page__loading" data-testid="memory-alphabet-loading" aria-hidden />
        }
      >
        <MemoryAlphabetContent />
      </Suspense>
    </div>
  );
}
