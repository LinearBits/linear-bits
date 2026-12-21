import { DicesIcon, HistoryIcon, Repeat2Icon } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import type { NavItem } from '@/lib/chrome/navTypes';
import { useNavRegistry } from '@/shell/navRegistryContext';
import { useSidebarCarriesMap } from '@/shell/sidebarViewer';
import { progressSnapshot } from '@/store/persistence/progress';
import { useDueCount } from '@/store/study';
import { pickLibraryItem } from '@/store/study/pickLibraryItem';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useIsPracticeBlocked } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { HeaderQuickButton, type HeaderQuickAction } from './HeaderQuickButton';
import { useContinueItem } from './useContinueItem';
import { useStartReview } from './useStartReview';

/** Menu destinations worth one click from anywhere, by nav registry id, best first. */
const SHORTCUT_IDS = ['code-to-pattern', 'scratch', 'dojo', 'swipe'] as const;
const MAX_SHORTCUTS = 3;

function findNavItem(items: readonly NavItem[], id: string): NavItem | undefined {
  for (const item of items) {
    const match = item.id === id ? item : item.menu && findNavItem(item.menu, id);
    if (match) return match;
  }
  return undefined;
}

/** Tech Prep's quick actions. Each one is left out where the page or sidebar already offers it. */
export function HeaderLearnActions() {
  const nav = useNavRegistry();
  const catalog = useLiveCatalog();
  const { route, hubPage, problemFocused, activeItemId, openProblem } = useWorkspaceNavigation();
  const sidebarShown = useSidebarCarriesMap();
  const isPracticeBlocked = useIsPracticeBlocked();
  const resume = useContinueItem();
  const dueCount = useDueCount();
  const startReview = useStartReview();
  const inLibrary = route === 'workspace' && !problemFocused && hubPage === 'gallery';

  const surprise = () => {
    const { stats } = progressSnapshot();
    const openId = problemFocused ? activeItemId : null;
    const pick = pickLibraryItem(
      catalog.items.filter((item) => item.id !== openId),
      {
        isSolved: ({ id }) => Boolean(stats[id]?.mastered || stats[id]?.runPassed),
        isBlocked: ({ id }) => isPracticeBlocked(id),
      },
    );
    if (pick) openProblem(pick.id);
  };

  const actions: HeaderQuickAction[] = [];
  if (resume && !sidebarShown) {
    actions.push({
      id: 'resume',
      label: 'Resume',
      detail: resume.item.title,
      description: `Resume ${resume.item.title}${resume.lock.ariaSuffix}`,
      icon: HistoryIcon,
      rank: 'primary',
      onSelect: resume.open,
    });
  }
  if (dueCount > 0 && !sidebarShown) {
    actions.push({
      id: 'review',
      label: 'Review',
      count: dueCount,
      description: `Review ${dueCount} due ${dueCount === 1 ? 'card' : 'cards'}`,
      icon: Repeat2Icon,
      rank: 'primary',
      onSelect: () => void startReview(),
    });
  }
  // The library has its own "Pick one", which also follows the filters.
  if (catalog.items.length > 0 && !inLibrary) {
    actions.push({
      id: 'surprise',
      label: 'Surprise me',
      description: 'Surprise me with an unsolved problem',
      icon: DicesIcon,
      rank: 'primary',
      onSelect: surprise,
    });
  }
  const shortcuts = SHORTCUT_IDS.flatMap((id) => {
    // Memory pages carry Code to Pattern as a tab.
    if (id === 'code-to-pattern' && route === 'learn-memory') return [];
    const item = findNavItem(nav.primary, id);
    return item && !item.active ? [item] : [];
  });
  for (const item of shortcuts.slice(0, MAX_SHORTCUTS)) {
    actions.push({
      id: item.id,
      label: item.label,
      description: item.description ? `${item.label}: ${item.description}` : item.label,
      icon: item.icon,
      onSelect: item.onSelect,
      onWarm: item.onWarm,
    });
  }

  return actions.map((action) => <HeaderQuickButton key={action.id} action={action} />);
}
