import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { BoxesIcon, PuzzleIcon, TextCursorInputIcon, TimerIcon } from 'lucide-react';
import { MiniTabs } from '@/components/shared/nodeui';
import { useCodeStudioContentOptional } from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';

export type AssembleMode = 'blocks' | 'blanks' | 'parsons';

function ModeTabLabel({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center justify-center gap-1">
      {icon}
      <span>{children}</span>
    </span>
  );
}

const MODES: { v: AssembleMode; label: ReactNode }[] = [
  {
    v: 'blocks',
    label: (
      <ModeTabLabel
        icon={
          <span className="inline-flex items-center gap-0.5" aria-hidden>
            <BoxesIcon className="h-3 w-3 shrink-0" />
            <TimerIcon className="h-3 w-3 shrink-0" />
          </span>
        }
      >
        Blocks · Rush
      </ModeTabLabel>
    ),
  },
  {
    v: 'blanks',
    label: (
      <ModeTabLabel icon={<TextCursorInputIcon className="h-3 w-3 shrink-0" aria-hidden />}>
        Fill blanks
      </ModeTabLabel>
    ),
  },
  {
    // Single-Parsons "Structure" drill — former standalone `reassemble` panel.
    v: 'parsons',
    label: (
      <ModeTabLabel icon={<PuzzleIcon className="h-3 w-3 shrink-0" aria-hidden />}>
        Structure
      </ModeTabLabel>
    ),
  },
];

const AssembleModeContext = createContext<{
  mode: AssembleMode;
  setMode: (mode: AssembleMode) => void;
  solved: boolean;
  markSolved: () => void;
} | null>(null);

export function AssembleModeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<AssembleMode>('blocks');
  const [solved, setSolved] = useState(false);
  // The provider outlives a change of solution method (no key), and so do the
  // drills under it: "Solved" must clear when the puzzle's code changes, not
  // only when the drill type does, or a freshly shuffled board reads Solved.
  const content = useCodeStudioContentOptional();
  const puzzleKey = `${content?.active ?? ''}|${content?.reference ?? ''}`;
  useEffect(() => {
    setSolved(false);
  }, [mode, puzzleKey]);
  const markSolved = useCallback(() => setSolved(true), []);
  const value = useMemo(() => ({ mode, setMode, solved, markSolved }), [mode, solved, markSolved]);
  return <AssembleModeContext.Provider value={value}>{children}</AssembleModeContext.Provider>;
}

export function useAssembleMode() {
  const ctx = useContext(AssembleModeContext);
  if (!ctx) throw new Error('useAssembleMode requires AssembleModeProvider');
  return ctx;
}

export function AssembleModeTabs() {
  const { mode, setMode } = useAssembleMode();
  return <MiniTabs value={mode} options={MODES} onChange={setMode} label="Assemble drill" />;
}
