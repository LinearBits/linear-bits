import { useId } from 'react';
import {
  CheckIcon,
  ChevronDownIcon,
  DicesIcon,
  HistoryIcon,
  Repeat2Icon,
  RotateCcwIcon,
  TimerIcon,
  type LucideIcon,
} from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import type { NavItem } from '@/lib/chrome/navTypes';
import { useNavRegistry } from '@/shell/navRegistryContext';
import {
  focusTimerPhase,
  resetFocusTimer,
  startFocusTimer,
  useFocusTimer,
} from '@/store/focusTimer';
import { progressSnapshot } from '@/store/persistence/progress';
import { useDueCount } from '@/store/study';
import { pickLibraryItem } from '@/store/study/pickLibraryItem';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useIsPracticeBlocked } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { FOCUS_PRESETS, FocusTimerChip } from './HeaderFocusTimer';
import { HeaderMenuPanel } from './HeaderMenuPanel';
import { HeaderQuickButton } from './HeaderQuickButton';
import { useContinueItem } from './useContinueItem';
import { useHeaderSplitMenu } from './useHeaderSplitMenu';
import { useStartReview } from './useStartReview';
import './headerQuickActions.css';

const BREAK_MINUTES = 5;

interface StartAction {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Accessible name and tooltip of the main button. */
  description: string;
  /** Second line of the menu row. */
  hint: string;
  /** Beside the label on the main button while there is room. */
  detail?: string;
  count?: number;
  onSelect: () => void;
}

function findNavItem(items: readonly NavItem[], id: string): NavItem | undefined {
  for (const item of items) {
    const match = item.id === id ? item : item.menu && findNavItem(item.menu, id);
    if (match) return match;
  }
  return undefined;
}

/** What Tech Prep suggests doing next, best first. */
function useStartActions(): StartAction[] {
  const nav = useNavRegistry();
  const catalog = useLiveCatalog();
  const { route, hubPage, problemFocused, activeItemId, openProblem } = useWorkspaceNavigation();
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

  const actions: StartAction[] = [];
  if (resume) {
    actions.push({
      id: 'resume',
      label: 'Resume',
      detail: resume.item.title,
      hint: resume.item.title,
      description: `Resume ${resume.item.title}${resume.lock.ariaSuffix}`,
      icon: HistoryIcon,
      onSelect: resume.open,
    });
  }
  if (dueCount > 0) {
    const cards = `${dueCount} due ${dueCount === 1 ? 'card' : 'cards'}`;
    actions.push({
      id: 'review',
      label: 'Review',
      count: dueCount,
      hint: cards,
      description: `Review ${cards}`,
      icon: Repeat2Icon,
      onSelect: () => void startReview(),
    });
  }
  // The library has its own "Pick one", which also follows the filters.
  if (catalog.items.length > 0 && !inLibrary) {
    actions.push({
      id: 'surprise',
      label: 'Surprise me',
      hint: 'A problem you have not solved yet',
      description: 'Surprise me with an unsolved problem',
      icon: DicesIcon,
      onSelect: surprise,
    });
  }
  const swipe = findNavItem(nav.primary, 'swipe');
  if (swipe && !swipe.active) {
    actions.push({
      id: 'swipe',
      label: swipe.label,
      hint: swipe.description ?? 'Practice with flashcards',
      description: swipe.label,
      icon: swipe.icon,
      onSelect: swipe.onSelect,
    });
  }
  return actions;
}

/**
 * Tech Prep's header action: the best next step as one button, and everything
 * else worth starting (reviews, a random problem, a focus block) in its menu.
 */
export function HeaderStartMenu() {
  const actions = useStartActions();
  const timer = useFocusTimer();
  const timerSet = focusTimerPhase(timer, Date.now()) !== 'idle';
  const menuId = useId();
  const focusLabelId = useId();

  const [main, ...secondary] = actions;
  const review = secondary.find((action) => action.id === 'review');
  const rest = secondary.filter((action) => action.id !== 'review');
  const rowCount = rest.length + FOCUS_PRESETS.length + (timerSet ? 1 : 0);
  const menu = useHeaderSplitMenu(rowCount, {
    align: 'left',
    panelWidth: 264,
    expandOnHover: false,
  });

  const choose = (run: () => void) => () => {
    menu.close();
    menu.caretRef.current?.focus();
    run();
  };

  return (
    <>
      <div ref={menu.shellRef} className="app-header-start" onBlur={menu.onMenuBlur}>
        <HeaderQuickButton
          action={
            main
              ? { ...main, rank: 'primary' }
              : {
                  id: 'focus',
                  label: 'Focus',
                  description: `Focus, start ${timer.minutes} minute timer`,
                  icon: TimerIcon,
                  rank: 'primary',
                  onSelect: () => startFocusTimer(timer.minutes),
                }
          }
        />
        <button
          ref={menu.caretRef}
          type="button"
          tabIndex={0}
          className="app-header-quick__btn app-header-quick__caret"
          aria-label="More to start"
          title="More to start"
          aria-haspopup="menu"
          aria-expanded={menu.open}
          aria-controls={menu.open ? menuId : undefined}
          onClick={menu.onCaretClick}
          onKeyDown={menu.onCaretKeyDown}
        >
          <ChevronDownIcon aria-hidden="true" />
        </button>
      </div>

      {review ? <HeaderQuickButton action={{ ...review, rank: 'secondary' }} /> : null}
      <FocusTimerChip onCleared={() => menu.caretRef.current?.focus()} />

      <HeaderMenuPanel
        open={menu.open && Boolean(menu.panelStyle)}
        ref={menu.panelRef}
        id={menuId}
        aria-label="More to start"
        className="app-header-memory-menu"
        style={menu.panelStyle}
        onKeyDown={menu.onMenuKeyDown}
      >
        {rest.map(({ id, label, hint, count, icon: Icon, onSelect }, index) => (
          <button
            key={id}
            type="button"
            data-header-menu-item
            role="menuitem"
            tabIndex={index === menu.focusIndex ? 0 : -1}
            className="app-header-memory-menu__row"
            onClick={choose(onSelect)}
          >
            <Icon className="app-header-memory-menu__icon" aria-hidden />
            <span className="app-header-memory-menu__copy">
              <span className="app-header-memory-menu__label">{label}</span>
              <span className="app-header-memory-menu__desc">{hint}</span>
            </span>
            {count ? (
              <span className="app-header-quick__count" aria-hidden="true">
                {count}
              </span>
            ) : null}
          </button>
        ))}
        <div role="group" aria-labelledby={focusLabelId} className="app-header-start__focus">
          <span id={focusLabelId} className="app-header-start__focus-label">
            <TimerIcon aria-hidden="true" />
            Focus timer
          </span>
          <div className="app-header-start__presets">
            {FOCUS_PRESETS.map(({ minutes, label }, index) => {
              const current = timerSet && timer.minutes === minutes;
              return (
                <button
                  key={minutes}
                  type="button"
                  data-header-menu-item
                  role="menuitem"
                  tabIndex={rest.length + index === menu.focusIndex ? 0 : -1}
                  className="app-header-start__preset"
                  data-active={current ? '' : undefined}
                  aria-label={`${label}, ${minutes} minutes`}
                  title={label}
                  onClick={choose(() => startFocusTimer(minutes))}
                >
                  {current ? <CheckIcon aria-hidden="true" /> : null}
                  {minutes === BREAK_MINUTES ? 'Break' : `${minutes}m`}
                </button>
              );
            })}
          </div>
          {timerSet ? (
            <button
              type="button"
              data-header-menu-item
              role="menuitem"
              tabIndex={menu.focusIndex === rowCount - 1 ? 0 : -1}
              className="app-header-start__reset"
              onClick={choose(resetFocusTimer)}
            >
              <RotateCcwIcon aria-hidden="true" />
              Reset timer
            </button>
          ) : null}
        </div>
      </HeaderMenuPanel>
    </>
  );
}
