import type { MemoryAlphabetChoices } from '@/store/user-prefs/memoryAlphabetPrefs';
import { AlphabetSection } from './AlphabetSection';
import type { BoardMode, StudioText } from './memoryAlphabetContentModel';
import type { ConnectionFilter } from './memoryAlphabetTools';
import { LETTER_PEGS, NUMBER_PEGS, type Peg } from './pegs';

interface MemoryAlphabetContentStagesProps {
  t: StudioText;
  shownByKind: Readonly<Record<'number' | 'letter', readonly Peg[]>>;
  choices: MemoryAlphabetChoices;
  previewChoices: MemoryAlphabetChoices;
  pickerOpen: boolean;
  selectedId: string;
  onSelect: (id: string, keyboard: boolean) => void;
  query: string;
  connection: ConnectionFilter;
  boardMode: BoardMode;
  active: boolean;
  connectNumbersAction: { label: string; onClick: () => void };
}

/** The numbers and letters sections of the Build board. */
export function MemoryAlphabetContentStages({
  t,
  shownByKind,
  choices,
  previewChoices,
  pickerOpen,
  selectedId,
  onSelect,
  query,
  connection,
  boardMode,
  active,
  connectNumbersAction,
}: MemoryAlphabetContentStagesProps) {
  return (
    <div className="mas-stages">
      {(
        [
          { kind: 'number', title: t.numbers, allPegs: NUMBER_PEGS },
          { kind: 'letter', title: t.letters, allPegs: LETTER_PEGS },
        ] as const
      ).map(({ kind, title, allPegs }) => (
        <AlphabetSection
          key={kind}
          kind={kind}
          title={title}
          pegs={shownByKind[kind]}
          allPegs={allPegs}
          choices={choices}
          previewChoices={previewChoices}
          chooseLabel={t.choose}
          chosenLabel={t.chosen}
          pickerOpen={pickerOpen}
          selectedId={selectedId}
          onSelect={onSelect}
          query={query}
          connection={connection}
          hideNames={boardMode === 'recall'}
          active={active}
          layout={boardMode === 'focus' ? 'stack' : 'grid'}
          density={boardMode === 'chart' ? 'chart' : 'atlas'}
          {...(kind === 'number' ? { action: connectNumbersAction } : {})}
        />
      ))}
    </div>
  );
}
