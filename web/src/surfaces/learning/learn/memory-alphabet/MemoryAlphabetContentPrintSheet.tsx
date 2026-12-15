import type { MemoryAlphabetChoiceApi } from '@/store/user-prefs/memoryAlphabetPrefs';
import { PegPlate } from './PegPlate';
import { ALL_PEGS, pegOption } from './pegs';

interface MemoryAlphabetContentPrintSheetProps {
  title: string;
  choices: MemoryAlphabetChoiceApi['choices'];
  hooks: MemoryAlphabetChoiceApi['hooks'];
  /** Render the plate art; only while printing, since it is every peg at once. */
  plates: boolean;
}

/** The print-only sheet of every peg, its chosen picture and its hook. */
export function MemoryAlphabetContentPrintSheet({
  title,
  choices,
  hooks,
  plates,
}: MemoryAlphabetContentPrintSheetProps) {
  return (
    <div className="mas-print" aria-hidden="true">
      <p className="mas-print__title">{title}</p>
      <div>
        {ALL_PEGS.map((peg) => {
          const option = pegOption(peg, choices[peg.id]);
          return (
            <article key={peg.id}>
              <strong>{peg.symbol}</strong>
              {plates && option ? <PegPlate option={option} size="sm" eager /> : null}
              <h2>{option?.name ?? '—'}</h2>
              <p>{option?.why}</p>
              {hooks[peg.id]?.text ? (
                <p>
                  <b>{hooks[peg.id]?.text}</b>
                  <br />
                  {hooks[peg.id]?.scene}
                </p>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}
