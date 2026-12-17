import { CurriculumCommandTable } from '@/shell/landing/CurriculumCommandTable';
import { TechniqueTargetDeck } from '@/shell/landing/TechniqueTargetDeck';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';

export function Products({ viewer }: { readonly viewer: LandingViewerState }) {
  return (
    <div id="products">
      <CurriculumCommandTable canOpenTech={viewer.canOpenTech} />
      <TechniqueTargetDeck viewer={viewer} />
    </div>
  );
}
