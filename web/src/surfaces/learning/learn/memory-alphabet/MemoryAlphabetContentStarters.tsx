import { useState } from 'react';
import { ArrowRightIcon, CheckIcon, SparklesIcon } from 'lucide-react';
import type { StudioText } from './memoryAlphabetContentModel';
import {
  MEMORY_ALPHABET_TEMPLATES,
  type MemoryAlphabetTemplateId,
} from './memoryAlphabetTemplates';
import { PegPlate } from './PegPlate';
import { ALL_PEGS, pegOption } from './pegs';

interface MemoryAlphabetContentStartersProps {
  t: StudioText;
  /** The Build tab is showing; preview plates render only then. */
  active: boolean;
  templateId: MemoryAlphabetTemplateId;
  onTemplateChange: (id: MemoryAlphabetTemplateId) => void;
  keepChoices: boolean;
  onKeepChoicesChange: (keep: boolean) => void;
  onApply: () => void;
}

/** The collapsible starter-set chooser under the Build board. */
export function MemoryAlphabetContentStarters({
  t,
  active,
  templateId,
  onTemplateChange,
  keepChoices,
  onKeepChoicesChange,
  onApply,
}: MemoryAlphabetContentStartersProps) {
  const [open, setOpen] = useState(false);
  const templateName = {
    classic: t.classic,
    'shape-first': t.shape,
    wordplay: t.wordplay,
    remix: t.remix,
    animals: t.animals,
    home: t.home,
    trip: t.trip,
    treats: t.treats,
  } satisfies Record<MemoryAlphabetTemplateId, string>;
  return (
    <details
      className="mas-starters"
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
      }}
    >
      <summary>
        <SparklesIcon aria-hidden />
        <strong>{t.starters}</strong>
        <span>{t.starterHint}</span>
      </summary>
      <div className="mas-template-options">
        {MEMORY_ALPHABET_TEMPLATES.map((item) => {
          const peg = ALL_PEGS.find((entry) => entry.id === item.previewPegId)!;
          const option = pegOption(peg, item.choices[peg.id]);
          return (
            <button
              tabIndex={0}
              key={item.id}
              className="mas-template"
              aria-pressed={item.id === templateId}
              onClick={() => onTemplateChange(item.id)}
            >
              {active && open && option ? <PegPlate option={option} size="sm" /> : null}
              <span>{templateName[item.id]}</span>
              {item.id === templateId ? <CheckIcon aria-hidden /> : null}
            </button>
          );
        })}
      </div>
      <div className="mas-template-apply">
        <label>
          <input
            id="alphabet-keep-choices"
            name="alphabet-keep-choices"
            type="checkbox"
            checked={keepChoices}
            onChange={(event) => onKeepChoicesChange(event.target.checked)}
          />
          {t.keep}
        </label>
        <button tabIndex={0} className="mas-button mas-button--primary" onClick={onApply}>
          {t.apply}
          <ArrowRightIcon aria-hidden />
        </button>
      </div>
    </details>
  );
}
