/** Solo learning surfaces — Learning Studio, Play mode, Code Studio. */
export { LearningStudio, type LearningStudioProps } from './LearningStudio';
export {
  CodeStudioProvider,
  CodeStudioBody,
  CodeStudioFooter,
  CodeStudioToolbar,
} from './CodeStudio';
export {
  useCodeStudioContent,
  useCodeStudioDraft,
  useCodeStudioEditor,
  useCodeStudioPhase,
} from './hooks/useCodeStudio';
export { STUDIO_TABS, isTabAvailable, type StudioTab } from '@/lib/canvas/studioTabs';
export { LearningStudioShell } from './chrome/LearningStudioShell';
export { StudioGallery } from './browser/StudioBrowser';
