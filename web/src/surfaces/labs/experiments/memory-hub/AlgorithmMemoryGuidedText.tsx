import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { capSeedMarkKeys, markKey, seedImportantWordIndexes } from '@/lib/problem/briefGuidedTerms';
import { useBriefGuidedMarks, useBriefGuidedMode } from '@/store/user-prefs/briefGuidedPrefs';
import { BriefGuidedText } from '@/surfaces/learning/panels/problem/BriefGuidedText';

type GuideSeed = {
  pointIndex: number;
  text: string;
};

type AlgorithmMemoryGuideContextValue = {
  guided: boolean;
  marks: ReadonlySet<string>;
  seedKeys: ReadonlySet<string>;
  toggleMark: (key: string) => void;
  undoLastMark: () => void;
  canUndo: boolean;
};

const AlgorithmMemoryGuideContext = createContext<AlgorithmMemoryGuideContextValue | null>(null);
const EMPTY_MARKS: ReadonlySet<string> = new Set<string>([]);
const EMPTY_SEEDS: ReadonlySet<string> = new Set<string>([]);
const noopToggle = () => undefined;

export const ALGORITHM_MEMORY_GUIDE_POINTS = {
  cue: 0,
  invariant: 1,
  move0: 2,
  move1: 3,
  move2: 4,
  move3: 5,
  check0: 6,
  check1: 7,
  check2: 8,
  pitfall: 9,
} as const;

export function AlgorithmMemoryGuideProvider({
  scopeId,
  seeds,
  children,
}: {
  scopeId: string;
  seeds: readonly GuideSeed[];
  children: ReactNode;
}) {
  const [guided] = useBriefGuidedMode();
  const { marks, touched, canUndo, toggleMark, undoLastMark, seedMarks } =
    useBriefGuidedMarks(scopeId);
  const seedKeyList = useMemo(
    () =>
      capSeedMarkKeys(
        seeds.flatMap(({ pointIndex, text }) =>
          seedImportantWordIndexes(text).map((wordIndex) => markKey(pointIndex, wordIndex)),
        ),
        10,
      ),
    [seeds],
  );
  const seedKeys = useMemo(() => new Set(seedKeyList), [seedKeyList]);

  useEffect(() => {
    if (!guided || touched) return;
    seedMarks(seedKeyList);
  }, [guided, seedKeyList, seedMarks, touched]);

  const value = useMemo(
    () => ({ guided, marks, seedKeys, toggleMark, undoLastMark, canUndo }),
    [guided, marks, seedKeys, toggleMark, undoLastMark, canUndo],
  );

  return (
    <AlgorithmMemoryGuideContext.Provider value={value}>
      <div
        className="algorithm-memory-guide-root"
        data-guided={guided ? 'true' : undefined}
        onKeyDown={(e) => {
          if (!guided || !canUndo) return;
          const mod = e.metaKey || e.ctrlKey;
          if (!mod || e.key.toLowerCase() !== 'z' || e.shiftKey || e.altKey) return;
          const target = e.target as HTMLElement | null;
          if (target?.closest('input, textarea, [contenteditable="true"]')) return;
          e.preventDefault();
          undoLastMark();
        }}
      >
        {children}
      </div>
    </AlgorithmMemoryGuideContext.Provider>
  );
}

export function AlgorithmMemoryGuidedText({
  text,
  pointIndex,
  className,
}: {
  text: string;
  pointIndex: number;
  className?: string;
}) {
  const guide = useContext(AlgorithmMemoryGuideContext);

  return (
    <BriefGuidedText
      text={text}
      pointIndex={pointIndex}
      guided={guide?.guided ?? false}
      marks={guide?.marks ?? EMPTY_MARKS}
      seedKeys={guide?.seedKeys ?? EMPTY_SEEDS}
      onToggle={guide?.toggleMark ?? noopToggle}
      {...(className ? { className } : {})}
    />
  );
}
