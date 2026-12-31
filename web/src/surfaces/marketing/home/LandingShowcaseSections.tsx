import { CurriculumCommandTable } from '@/shell/landing/CurriculumCommandTable';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import { RecallEngineShowcase } from '../company-site/showcase/RecallEngineShowcase';
import { MemoryLanguageShowcase } from '../company-site/showcase/MemoryLanguageShowcase';
import { InterviewPrepShowcase } from '../company-site/showcase/InterviewPrepShowcase';
import { AnimationStudioShowcase } from '../company-site/showcase/AnimationStudioShowcase';
import { WorkShowcaseReel } from '../company-site/showcase/WorkShowcaseReel';
import { PlatformFeatureBento } from '../company-site/showcase/PlatformFeatureBento';

export function LandingShowcaseSections({ viewer }: { readonly viewer: LandingViewerState }) {
  return (
    <>
      <RecallEngineShowcase viewer={viewer} />
      <MemoryLanguageShowcase viewer={viewer} />
      <InterviewPrepShowcase viewer={viewer} />
      <AnimationStudioShowcase viewer={viewer} />
      <WorkShowcaseReel viewer={viewer} />
      <CurriculumCommandTable canOpenTech={viewer.canOpenTech} />
      <PlatformFeatureBento viewer={viewer} />
    </>
  );
}
