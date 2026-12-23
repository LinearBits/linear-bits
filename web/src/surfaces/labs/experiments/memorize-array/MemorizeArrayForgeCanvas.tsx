import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCheckIcon, CopyIcon, SparklesIcon } from 'lucide-react';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import {
  ARRAY_MEMORY_FAMILIES,
  ARRAY_MEMORY_FAMILIES_BY_ID,
  ARRAY_MEMORY_PROBLEMS,
  type ArrayMemoryFamilyId,
} from '@/content/memorizeArrayData';
import {
  ARRAY_CITY_CAST,
  ARRAY_STORY_FORGE_MASTER_PROMPT,
  STORY_FORGE_NESTED_CANVASES,
  buildArrayStoryForgePrompt,
  storyForgePromptStats,
  type StoryForgeMode,
} from './arrayStoryForgePrompt';
import {
  CanvasIntro,
  ProblemPicker,
  type MemorizeArrayCanvasesProps,
} from './MemorizeArrayCanvasShared';

export function ForgeCanvas(props: MemorizeArrayCanvasesProps) {
  const { activeProblemId, onSelectProblem, onOpenCanvas } = props;
  const active =
    ARRAY_MEMORY_PROBLEMS.find(({ id }) => id === activeProblemId) ?? ARRAY_MEMORY_PROBLEMS[0]!;
  const [mode, setMode] = useState<StoryForgeMode>('problem');
  const [familyId, setFamilyId] = useState<ArrayMemoryFamilyId>(active.family);
  const [brief, setBrief] = useState('');
  const { copied, copy: copyToClipboard } = useCopyFeedback(1600);
  const [showMasterOnly, setShowMasterOnly] = useState(false);

  useEffect(() => {
    setFamilyId(active.family);
  }, [active.family]);

  const prompt = useMemo(() => {
    if (showMasterOnly) return ARRAY_STORY_FORGE_MASTER_PROMPT;
    return buildArrayStoryForgePrompt({
      mode,
      problemId: activeProblemId,
      familyId,
      creativeBrief: brief,
    });
  }, [activeProblemId, brief, familyId, mode, showMasterOnly]);

  const stats = useMemo(() => storyForgePromptStats(prompt), [prompt]);

  const copyPrompt = useCallback(async () => {
    await copyToClipboard(prompt);
  }, [prompt, copyToClipboard]);

  return (
    <div className="memory-canvas memory-canvas--forge">
      <CanvasIntro
        eyebrow="Canvas 04.5 · nested story forge"
        title="Prompt another AI to invent Array City stories"
        description="Build a memory-science prompt for city, district, or one landmark — then feed it to any model and paste the best beats back into Array City."
        action={
          <button
            tabIndex={0}
            type="button"
            className="memory-forge-copy"
            onClick={() => void copyPrompt()}
          >
            {copied ? <CheckCheckIcon size={15} /> : <CopyIcon size={15} />}
            {copied ? 'Copied' : 'Copy prompt'}
          </button>
        }
      />

      <div className="memory-forge-layout">
        <aside className="memory-forge-sidebar">
          <section>
            <h3>Nested canvases</h3>
            <ol className="memory-forge-nest">
              {STORY_FORGE_NESTED_CANVASES.map((layer) => (
                <li key={layer.id}>
                  <strong>{layer.title}</strong>
                  <span>{layer.purpose}</span>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <h3>Scope</h3>
            <div className="memory-filter" role="group" aria-label="Forge prompt scope">
              {(
                [
                  ['problem', 'One landmark'],
                  ['district', 'One district'],
                  ['city', 'Whole city'],
                ] as const
              ).map(([id, label]) => (
                <button
                  tabIndex={0}
                  key={id}
                  type="button"
                  data-active={mode === id || undefined}
                  onClick={() => setMode(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {mode !== 'city' ? (
            <section>
              <h3>District</h3>
              <div className="memory-filter" role="group" aria-label="Forge district">
                {ARRAY_MEMORY_FAMILIES.map((family) => (
                  <button
                    tabIndex={0}
                    key={family.id}
                    type="button"
                    data-active={familyId === family.id || undefined}
                    onClick={() => setFamilyId(family.id)}
                  >
                    {family.shortTitle}
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {mode === 'problem' ? (
            <section>
              <ProblemPicker
                problems={props.problems}
                value={activeProblemId}
                onChange={onSelectProblem}
              />
            </section>
          ) : null}

          <section>
            <label className="memory-private-note">
              <span>
                <SparklesIcon size={14} /> Optional creative brief
              </span>
              <textarea
                value={brief}
                placeholder="Tone, personal anchors, animals you love, things you hate forgetting…"
                onChange={(event) => setBrief(event.target.value)}
              />
            </label>
          </section>

          <section className="memory-forge-cast">
            <h3>Shared cast</h3>
            <ul>
              {ARRAY_CITY_CAST.map((entry) => {
                const family = ARRAY_MEMORY_FAMILIES_BY_ID[entry.family];
                return (
                  <li key={entry.family} data-active={familyId === entry.family || undefined}>
                    <strong>{entry.mascot}</strong>
                    <span>
                      {family.shortTitle} · {entry.signatureProp}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="memory-forge-actions">
            <button tabIndex={0} type="button" onClick={() => setShowMasterOnly((value) => !value)}>
              {showMasterOnly ? 'Show filled assignment' : 'Show master prompt only'}
            </button>
            <button tabIndex={0} type="button" onClick={() => onOpenCanvas('story')}>
              Open Array City
            </button>
          </section>
        </aside>

        <article className="memory-forge-prompt">
          <header>
            <div>
              <p>Ready to paste into another AI</p>
              <h2>{showMasterOnly ? 'Master story prompt' : `Filled ${mode} prompt`}</h2>
            </div>
            <div className="memory-forge-stats">
              <span>{stats.words.toLocaleString()} words</span>
              <span>{stats.chars.toLocaleString()} chars</span>
              <span>{stats.problems} landmarks in catalog</span>
            </div>
          </header>
          <textarea
            className="memory-forge-prompt__body"
            value={prompt}
            readOnly
            spellCheck={false}
            aria-label="Array story forge prompt"
          />
          <footer>
            <p>
              Tip: ask the model for landmark + nested mechanism canvases, then keep only the beats
              that encode recognition, invariant, and the first code move.
            </p>
            <button
              tabIndex={0}
              type="button"
              className="memory-forge-copy"
              onClick={() => void copyPrompt()}
            >
              {copied ? <CheckCheckIcon size={15} /> : <CopyIcon size={15} />}
              {copied ? 'Copied' : 'Copy prompt'}
            </button>
          </footer>
        </article>
      </div>
    </div>
  );
}
