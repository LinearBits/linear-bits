import { memo, useId, useMemo, useState } from 'react';
import { ALPHABET_TOOLS_TEXT } from './alphabetToolsText';
import { useMemoryAlphabetLocale } from './memoryAlphabetLocale';
import { PegPlate } from './PegPlate';
import { SPELL_LIMIT, spellWithPegs } from './pegs';
import { PegRehearsal } from './PegRehearsal';

export interface PegSpellerProps {
  choices: Readonly<Record<string, string>>;
  active?: boolean;
  /** Optional external preset injection (e.g., CS interview mnemonic packs). */
  presetWord?: { readonly value: string; readonly nonce: number } | undefined;
  /**
   * Clicking a gap sends the inspector to the peg that is still missing, and
   * hands over the rest of the word's gaps so answering one walks to the next
   * letter of THIS word rather than the next gap on the board.
   */
  onSelect: (pegId: string, queue?: readonly string[]) => void;
}

/**
 * Type anything; read it back in your own pictures.
 *
 * This is the page's proof, and it is why the whole thing is worth filling in:
 * a peg alphabet is abstract until "ZAC" comes back as a zigzag, an anchor and
 * a crown. It doubles as the sharpest to-do list on the page — every gap is a
 * peg you have not answered, and clicking one opens it in the inspector.
 */
export const PegSpeller = memo(function PegSpeller({
  choices,
  onSelect,
  active = true,
  presetWord,
}: PegSpellerProps) {
  const locale = useMemoryAlphabetLocale();
  const toolsText = ALPHABET_TOOLS_TEXT[locale.language];
  const [text, setText] = useState(presetWord?.value ?? '');
  const [seenPresetNonce, setSeenPresetNonce] = useState(presetWord?.nonce ?? 0);
  const [rehearsalRecall, setRehearsalRecall] = useState(false);
  if (presetWord && presetWord.nonce !== seenPresetNonce) {
    setSeenPresetNonce(presetWord.nonce);
    setText(presetWord.value);
    if (rehearsalRecall) setRehearsalRecall(false);
  }
  const inputId = useId();
  const spelled = useMemo(() => spellWithPegs(text, choices), [choices, text]);
  // De-duplicated: "BOOK" must not queue O twice, or answering it once would
  // leave a queue entry that is already filled.
  const gapIds = useMemo(
    () => [...new Set(spelled.flatMap((e) => (e.peg && !e.option ? [e.peg.id] : [])))],
    [spelled],
  );
  const gaps = gapIds.length;
  const canRehearse = !gaps && spelled.some((entry) => entry.option);
  const rehearsalKey = useMemo(
    () => JSON.stringify(spelled.map((entry) => [entry.char, entry.option?.id])),
    [spelled],
  );
  const [seenRehearsalKey, setSeenRehearsalKey] = useState(rehearsalKey);
  if (seenRehearsalKey !== rehearsalKey) {
    setSeenRehearsalKey(rehearsalKey);
    if (rehearsalRecall) setRehearsalRecall(false);
  }
  const recallHidden = canRehearse && rehearsalRecall;
  let pictureNumber = 0;

  return (
    <section
      className="peg-speller"
      aria-label={locale.speller.label}
      data-testid="peg-speller"
      data-recall-hidden={recallHidden ? '' : undefined}
      lang={locale.language}
      dir={locale.direction}
    >
      <label className="peg-speller__label" htmlFor={inputId}>
        {locale.speller.inputLabel}
      </label>
      <input
        id={inputId}
        className="peg-speller__input"
        type="text"
        value={recallHidden ? '•'.repeat(text.length) : text}
        readOnly={recallHidden}
        maxLength={SPELL_LIMIT}
        placeholder={locale.speller.placeholder}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          if (!recallHidden) setText(event.target.value);
        }}
      />

      {spelled.length ? (
        <>
          <ol className="peg-speller__strip">
            {spelled.map((entry) => {
              if (!entry.peg) {
                return (
                  <li key={entry.key} className="peg-speller__slot peg-speller__slot--none">
                    {/* The chip already prints the character, so only a space —
                        which has nothing to print — needs the label below. */}
                    <span className="peg-speller__blank">
                      {entry.char === ' ' ? '' : recallHidden ? '•' : entry.char}
                    </span>
                    {entry.char === ' ' ? (
                      <span className="peg-speller__char">{locale.speller.space}</span>
                    ) : null}
                  </li>
                );
              }
              const peg = entry.peg;
              const slotPictureNumber = entry.option ? ++pictureNumber : 0;
              return (
                <li key={entry.key} className="peg-speller__slot">
                  {entry.option ? (
                    <span
                      className="peg-speller__plate"
                      role="img"
                      aria-label={
                        recallHidden
                          ? `${toolsText.position} ${slotPictureNumber}`
                          : locale.speller.picture(entry.char, entry.option.name)
                      }
                    >
                      {active && <PegPlate option={entry.option} size="sm" />}
                    </span>
                  ) : (
                    <button
                      tabIndex={0}
                      type="button"
                      className="peg-speller__gap"
                      onClick={() => onSelect(peg.id, gapIds.slice(gapIds.indexOf(peg.id)))}
                      aria-label={locale.speller.missingPicture(entry.char)}
                    >
                      <span aria-hidden>?</span>
                    </button>
                  )}
                  <span className="peg-speller__char" aria-hidden={recallHidden ? true : undefined}>
                    {recallHidden ? '•' : entry.char}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="peg-speller__note">
            {gaps
              ? locale.speller.missing(gaps)
              : recallHidden
                ? toolsText.recallHiddenNote
                : locale.speller.complete}
          </p>
          {canRehearse && (
            <PegRehearsal
              key={rehearsalKey}
              active={active}
              onRecallChange={setRehearsalRecall}
              items={spelled.flatMap((entry) =>
                entry.option ? [{ symbol: entry.char, option: entry.option }] : [],
              )}
            />
          )}
        </>
      ) : (
        <p className="peg-speller__note">{locale.speller.empty}</p>
      )}
    </section>
  );
});
