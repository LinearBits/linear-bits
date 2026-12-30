import { EyeOffIcon, Grid2x2Icon, LayersIcon, LayoutGridIcon, SearchIcon } from 'lucide-react';
import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import { ALPHABET_TOOLS_TEXT } from './alphabetToolsText';
import { memoryAlphabetStrings } from './memoryAlphabetLocale';
import {
  rovingIndex,
  type BoardMode,
  type PegFilter,
  type StudioText,
} from './memoryAlphabetContentModel';
import type { ConnectionFilter } from './memoryAlphabetTools';
import { ALL_PEGS } from './pegs';

const CONNECTION_SYSTEMS = ['shape', 'initial', 'rhyme', 'count', 'personal'] as const;

interface MemoryAlphabetContentToolbarProps {
  t: StudioText;
  language: MemoryAlphabetLanguage;
  boardMode: BoardMode;
  onBoardModeChange: (mode: BoardMode) => void;
  query: string;
  onQueryChange: (query: string) => void;
  matches: number;
  onFirstMatch: () => void;
  onClearSearch: () => void;
  filter: PegFilter;
  onFilterChange: (filter: PegFilter) => void;
  connection: ConnectionFilter;
  onConnectionChange: (connection: ConnectionFilter) => void;
  pictureSize: number;
  onPictureSizeChange: (size: number) => void;
  total: number;
}

/** Build board tools: board modes, search, kind filter, association and picture size. */
export function MemoryAlphabetContentToolbar({
  t,
  language,
  boardMode,
  onBoardModeChange,
  query,
  onQueryChange,
  matches,
  onFirstMatch,
  onClearSearch,
  filter,
  onFilterChange,
  connection,
  onConnectionChange,
  pictureSize,
  onPictureSizeChange,
  total,
}: MemoryAlphabetContentToolbarProps) {
  const toolsText = ALPHABET_TOOLS_TEXT[language];
  const boardModes = [
    { id: 'atlas', label: toolsText.atlas, hint: toolsText.atlasHint, icon: LayoutGridIcon },
    { id: 'chart', label: toolsText.chart, hint: toolsText.chartHint, icon: Grid2x2Icon },
    { id: 'focus', label: toolsText.focus, hint: toolsText.focusHint, icon: LayersIcon },
    { id: 'recall', label: toolsText.recallBoard, hint: toolsText.recallHint, icon: EyeOffIcon },
  ] as const;
  const filters = [
    { id: 'all', label: t.all },
    { id: 'number', label: t.numbers },
    { id: 'letter', label: t.letters },
    { id: 'gaps', label: t.gaps },
  ] as const;

  return (
    <div className="mas-library-tools">
      <div
        className="mas-board-modes"
        role="radiogroup"
        aria-label={toolsText.boardModes}
        onKeyDown={(event) => {
          const index = boardModes.findIndex((item) => item.id === boardMode);
          const next = rovingIndex(event.key, index, boardModes.length, language === 'ar', false);
          if (next === null) return;
          event.preventDefault();
          onBoardModeChange(boardModes[next]!.id);
          document.getElementById(`alphabet-board-${boardModes[next]!.id}`)?.focus();
        }}
      >
        {boardModes.map(({ id, label, hint, icon: Icon }) => (
          <button
            key={id}
            id={`alphabet-board-${id}`}
            type="button"
            role="radio"
            aria-checked={boardMode === id}
            tabIndex={boardMode === id ? 0 : -1}
            title={hint}
            onClick={() => onBoardModeChange(id)}
          >
            <Icon aria-hidden />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <label className="mas-search">
        <SearchIcon aria-hidden />
        <input
          type="search"
          aria-label={t.search}
          id="alphabet-search"
          name="alphabet-search"
          placeholder={t.searchPlaceholder}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey)
              return;
            if (event.key === 'Enter' && matches > 0) {
              event.preventDefault();
              onFirstMatch();
            } else if (
              event.key === 'Escape' &&
              (query || filter !== 'all' || connection !== 'all')
            ) {
              event.preventDefault();
              event.stopPropagation();
              onClearSearch();
            }
          }}
        />
        <span role="status" className="shrink-0 text-xs tabular-nums text-ink-3">
          {matches}/{ALL_PEGS.length}
        </span>
      </label>
      <div className="mas-filters" role="group" aria-label={t.library}>
        {filters.map((item) => (
          <button
            tabIndex={0}
            key={item.id}
            aria-pressed={filter === item.id}
            onClick={() => onFilterChange(item.id)}
          >
            {item.label}
            {item.id === 'gaps' ? <span>{ALL_PEGS.length - total}</span> : null}
          </button>
        ))}
      </div>
      <select
        id="alphabet-connection-filter"
        name="alphabet-connection-filter"
        className="mas-connection-filter"
        aria-label={toolsText.association}
        value={connection}
        onChange={(event) => onConnectionChange(event.target.value as ConnectionFilter)}
      >
        <option value="all">{toolsText.allTypes}</option>
        {CONNECTION_SYSTEMS.map((system) => (
          <option key={system} value={system}>
            {memoryAlphabetStrings(language).system[system]}
          </option>
        ))}
      </select>
      {boardMode === 'atlas' || boardMode === 'focus' ? (
        <label className="mas-picture-size" title={toolsText.size}>
          <span className="mas-clip">{toolsText.size}</span>
          <input
            id="alphabet-picture-size"
            name="alphabet-picture-size"
            aria-label={toolsText.size}
            type="range"
            min="64"
            max="168"
            step="8"
            value={pictureSize}
            aria-valuetext={`${pictureSize}px`}
            onChange={(event) => onPictureSizeChange(Number(event.target.value))}
          />
        </label>
      ) : null}
    </div>
  );
}
