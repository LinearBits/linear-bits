import { useWorkspaceNavigation } from '@/store/workspace';
import { resolveActiveHubPage } from '@/store/workspace/useAppNavigation';
import type { Frame, Player, ProblemPlugin } from '@/core';
import type { TrackId } from '@/content/taxonomy';
import type { Item } from '@/content/types';
import { LearningHubCanvasSlot } from '@/components/shared/surfaceSlots';
import { hubPageDef } from '@/lib/chrome/hubPages';
import { CourseSectionPath } from '@/components/shared/CourseSectionPath';
import { useAppLink } from '@/hooks/useAppLink';
import { useLiveCatalog } from '@/content/catalogStore';
import { LearningStudioShell } from './chrome/LearningStudioShell';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { pageTitle } from '@/lib/seo';

export interface LearningStudioProps {
  plugin: ProblemPlugin<any, any> | null | undefined;
  item: Item;
  inputId: string;
  setInputId: (id: string) => void;
  customInput: unknown;
  setCustomInput: (v: unknown) => void;
  frames: Frame<any>[];
  player: Player;
  frame: Frame<any> | undefined;
  pluginLoading: boolean;
  runtimeError: string | null;
  activeTrackId: TrackId | null;
  activeCategoryId: string | null;
  problemFocused: boolean;
  backToBrowse: () => void;
  goHome: () => void;
}

function StudioCourseSectionPath({ itemId }: { itemId: string }) {
  const { course, topic } = useLiveCatalog().breadcrumb(itemId);
  const appLink = useAppLink();
  return course ? <CourseSectionPath appLink={appLink} course={course} section={topic} /> : null;
}

/**
 * The Learning Studio — unified hub canvas hosting dashboard, library, plans,
 * and focused problem/lesson/quiz views.
 */
export function LearningStudio(props: LearningStudioProps) {
  const { hubPage } = useWorkspaceNavigation();
  const { item, problemFocused, backToBrowse } = props;

  const activePage = resolveActiveHubPage({
    hubPage,
    problemFocused,
    itemKind: item.kind,
  });

  const title = problemFocused ? item.title : hubPageDef(activePage).label;
  const documentTitle = problemFocused
    ? `${item.title} · Studio`
    : activePage === 'gallery'
      ? 'Library · Studio'
      : activePage === 'plans'
        ? 'Practice'
        : title;
  useDocumentTitle(pageTitle(documentTitle));

  return (
    <LearningStudioShell
      title={title}
      coursePath={<StudioCourseSectionPath itemId={item.id} />}
      problemFocused={problemFocused}
      {...(problemFocused ? { onBack: backToBrowse, backTitle: 'Back to learning' } : {})}
    >
      <LearningHubCanvasSlot
        plugin={props.plugin}
        item={props.item}
        inputId={props.inputId}
        setInputId={props.setInputId}
        customInput={props.customInput}
        setCustomInput={props.setCustomInput}
        frames={props.frames}
        player={props.player}
        frame={props.frame}
        pluginLoading={props.pluginLoading}
        runtimeError={props.runtimeError}
        problemFocused={props.problemFocused}
        backToBrowse={props.backToBrowse}
      />
    </LearningStudioShell>
  );
}
