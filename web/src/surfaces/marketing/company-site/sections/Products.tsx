import { CurriculumCommandTable } from '@/shell/landing/CurriculumCommandTable';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';

export function Products({ viewer }: { readonly viewer: LandingViewerState }) {
  return (
    <div id="products">
      <CurriculumCommandTable canOpenTech={viewer.canOpenTech} />
    </div>
  );
}
