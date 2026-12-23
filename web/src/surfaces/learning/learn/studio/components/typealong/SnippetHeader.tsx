import { type ReactNode } from 'react';
import {
  KeyboardIcon,
  LightbulbIcon,
  ListOrderedIcon,
  LockIcon,
  RotateCcwIcon,
  TextQuoteIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { PROGRAMMING_LANGUAGES } from '@/lib/programmingLanguage';
import { resolveLanguageMeta } from '@/lib/editor/languageCatalog';
import { EnlargeToggle, useEnlargeable } from '@/components/shared/Enlargeable';
import {
  patchPrefs,
  restartSession,
  useTypeAlongPrefs,
  useTypeAlongSessionSelector,
} from '@/store/typealong/typeAlongSession';
import { useProgrammingLanguage } from '@/store/user-prefs/programmingLanguage';
import { CodeLanguageDock } from '@/shell/chrome/CodeLanguageDock';
import { useProCodeInsights } from '@/surfaces/learning/learn/premium/useProCodeInsights';
import { TypeAlongPracticeChip } from './TypeAlongPractice';
import { useMemoryRoomNotes } from './useMemoryRoomNotes';

function SnipToggle({
  pressed,
  onClick,
  title,
  label,
  children,
  locked = false,
  planName,
}: {
  pressed?: boolean;
  onClick: () => void;
  title: string;
  label: string;
  children: ReactNode;
  locked?: boolean;
  /** The plan that opens a locked toggle, named in its label. */
  planName?: string;
}) {
  return (
    <Tooltip label={title}>
      <button
        tabIndex={0}
        type="button"
        role="switch"
        aria-checked={pressed ?? false}
        aria-label={locked && planName ? `${label} — ${planName}` : label}
        className={cn('tal-snippet__tog', pressed && 'tal-snippet__tog--on')}
        onClick={onClick}
      >
        {children}
        {locked ? <LockIcon aria-hidden="true" /> : null}
      </button>
    </Tooltip>
  );
}

function SnippetLanguageDock({
  lang,
  lockedLanguages,
  requestSolutionLanguageAccess,
}: {
  lang: string | undefined;
  lockedLanguages: string[];
  requestSolutionLanguageAccess: (title: string) => boolean;
}) {
  const [, setProgrammingLanguage] = useProgrammingLanguage();

  return (
    <CodeLanguageDock
      className="tal-snippet__lang-dock"
      languages={PROGRAMMING_LANGUAGES}
      lang={lang}
      lockedLanguages={lockedLanguages}
      onSelect={(next) => {
        if (
          lockedLanguages.includes(next) &&
          !requestSolutionLanguageAccess(resolveLanguageMeta(next).title)
        ) {
          return;
        }
        setProgrammingLanguage(next);
      }}
    />
  );
}

export function SnippetHeader({
  sessionId,
  itemId,
  lang,
  languageSelect,
  lockedLanguages,
  requestSolutionLanguageAccess,
  codeShapeSlot,
  typeAlong,
  lineNumbers,
  onLineNumbersChange,
}: {
  sessionId: string;
  itemId: string;
  lang: string | undefined;
  languageSelect?: boolean;
  lockedLanguages: string[];
  requestSolutionLanguageAccess: (title: string) => boolean;
  codeShapeSlot?: ReactNode;
  /** False when the `typealong` flag is off: the drill's own toggles go. */
  typeAlong: boolean;
  lineNumbers?: boolean | undefined;
  onLineNumbersChange?: ((enabled: boolean) => void) | undefined;
}) {
  const prefs = useTypeAlongPrefs();
  const showLineNumbers = lineNumbers ?? prefs.lineNumbers;
  const codeInsights = useProCodeInsights();
  // Line notes (doodle notes or memory room cues) show while they are on and
  // this source yields some; otherwise the pane shows section notes. Line
  // notes stay open to everyone, so a viewer without code insights loads the
  // notes to know whether the toggle still has something to show.
  const source = useTypeAlongSessionSelector(sessionId, (session) => session?.state.source);
  const memoryNotes = useMemoryRoomNotes(
    itemId,
    source,
    prefs.sectionNotes || !codeInsights.allowed,
  );
  const hasMemoryCues = prefs.sectionNotes && !!memoryNotes?.size;
  const notesLocked = !codeInsights.allowed && memoryNotes?.size === 0;
  const canEnlarge = useEnlargeable() !== null;

  return (
    <header
      className="tal-snippet__head"
      aria-label={typeAlong ? 'Type-along options' : 'Snippet options'}
    >
      <span className="tal-snippet__brand">
        {typeAlong ? (
          <>
            <KeyboardIcon className="h-3 w-3" aria-hidden />
            <span>Type-along</span>
          </>
        ) : null}
        {languageSelect ? (
          <SnippetLanguageDock
            lang={lang}
            lockedLanguages={lockedLanguages}
            requestSolutionLanguageAccess={requestSolutionLanguageAccess}
          />
        ) : lang ? (
          <span className="tal-snippet__lang">{lang}</span>
        ) : null}
      </span>
      <div className="tal-snippet__togs" role="toolbar" aria-label="Snippet toggles">
        {codeShapeSlot}
        {typeAlong ? (
          <>
            <SnipToggle
              pressed={!notesLocked && prefs.sectionNotes}
              onClick={() => {
                if (notesLocked) codeInsights.requestAccess();
                else patchPrefs({ sectionNotes: !prefs.sectionNotes });
              }}
              title={
                hasMemoryCues
                  ? 'Line notes: on'
                  : notesLocked
                    ? `In-code notes are a ${codeInsights.planName} feature`
                    : `In-code notes: ${prefs.sectionNotes ? 'on' : 'off'}`
              }
              label={
                hasMemoryCues
                  ? 'Hide line notes'
                  : `${prefs.sectionNotes ? 'Hide' : 'Show'} in-code notes`
              }
              locked={notesLocked}
              planName={codeInsights.planName}
            >
              <TextQuoteIcon className="h-3 w-3" aria-hidden />
              <span>Notes</span>
            </SnipToggle>
            <SnipToggle
              pressed={codeInsights.allowed && prefs.explain}
              onClick={() => {
                if (codeInsights.requestAccess()) patchPrefs({ explain: !prefs.explain });
              }}
              title={
                !codeInsights.allowed
                  ? `Line explanations are a ${codeInsights.planName} feature`
                  : prefs.explain
                    ? 'Line explain: on'
                    : 'Line explain: off'
              }
              label={prefs.explain ? 'Disable line explanations' : 'Enable line explanations'}
              locked={!codeInsights.allowed}
              planName={codeInsights.planName}
            >
              <LightbulbIcon className="h-3 w-3" aria-hidden />
              <span>Explain</span>
            </SnipToggle>
          </>
        ) : null}
        <SnipToggle
          pressed={showLineNumbers}
          onClick={() =>
            onLineNumbersChange
              ? onLineNumbersChange(!showLineNumbers)
              : patchPrefs({ lineNumbers: !showLineNumbers })
          }
          title={showLineNumbers ? 'Line numbers: on' : 'Line numbers: off'}
          label={showLineNumbers ? 'Hide line numbers' : 'Show line numbers'}
        >
          <ListOrderedIcon className="h-3 w-3" aria-hidden />
        </SnipToggle>
        {typeAlong ? <TypeAlongPracticeChip sessionId={sessionId} /> : null}
        {typeAlong ? (
          <Tooltip label="Restart this snippet">
            <button
              tabIndex={0}
              type="button"
              className="tal-snippet__tog"
              aria-label="Restart type-along"
              onClick={() => restartSession(sessionId)}
            >
              <RotateCcwIcon className="h-3 w-3" aria-hidden />
            </button>
          </Tooltip>
        ) : null}
        {canEnlarge ? (
          <>
            <span className="tal-snippet__sep" aria-hidden />
            <EnlargeToggle
              className="tal-snippet__tog tal-snippet__enlarge"
              enlargeLabel={typeAlong ? 'Enlarge type-along' : 'Enlarge code'}
            />
          </>
        ) : null}
      </div>
    </header>
  );
}
