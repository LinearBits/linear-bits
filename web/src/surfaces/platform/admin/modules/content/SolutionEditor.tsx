import { useRef } from 'react';
import { PlusIcon, StarIcon, Trash2Icon } from 'lucide-react';
import type { ApiContentSolution } from '@linearbits/shared/api/types';
import { Field, btnCls, dangerCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';

const LANGUAGES = [
  'go',
  'python',
  'java',
  'typescript',
  'javascript',
  'cpp',
  'rust',
  'sql',
] as const;

interface SolutionEditorProps {
  solutions: ApiContentSolution[];
  onChange: (next: ApiContentSolution[]) => void;
}

export function SolutionEditor({ solutions, onChange }: SolutionEditorProps) {
  // Stable row identity: a key built from language/file remounted the row on
  // every keystroke in the File field, dropping focus after one character.
  const keysRef = useRef<string[]>(solutions.map(() => crypto.randomUUID()));
  if (keysRef.current.length !== solutions.length) {
    keysRef.current = solutions.map((_, i) => keysRef.current[i] ?? crypto.randomUUID());
  }

  const add = () => {
    keysRef.current = [...keysRef.current, crypto.randomUUID()];
    onChange([
      ...solutions,
      {
        language: 'go',
        file: 'solution',
        code: '',
        isPrimary: solutions.length === 0,
        sortOrder: solutions.length,
      },
    ]);
  };

  const update = (idx: number, patch: Partial<ApiContentSolution>) => {
    onChange(solutions.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const setPrimary = (idx: number) => {
    onChange(solutions.map((s, i) => ({ ...s, isPrimary: i === idx })));
  };

  const remove = (idx: number) => {
    keysRef.current = keysRef.current.filter((_, i) => i !== idx);
    const next = solutions.filter((_, i) => i !== idx);
    if (next.length && !next.some((s) => s.isPrimary)) {
      next[0] = { ...next[0]!, isPrimary: true };
    }
    onChange(next.map((s, i) => ({ ...s, sortOrder: i })));
  };

  return (
    <div className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface)_50%,transparent)] p-3">
      <div className="mb-2 flex items-center justify-between">
        <h4 className="text-xs font-semibold text-ink">Solutions ({solutions.length})</h4>
        <button tabIndex={0} type="button" className={btnCls} onClick={add}>
          <PlusIcon className="h-3.5 w-3.5" /> Solution
        </button>
      </div>

      {!solutions.length ? (
        <p className="text-xs text-ink3">No solutions yet. Add language variants here.</p>
      ) : null}

      <ul className="space-y-3">
        {solutions.map((sol, idx) => (
          <li
            key={keysRef.current[idx] ?? idx}
            className="space-y-2 border-t border-edge pt-3 first:border-0 first:pt-0"
          >
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
              <Field label="Language">
                <select
                  className={inputCls}
                  value={sol.language}
                  onChange={(e) => update(idx, { language: e.target.value })}
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="File">
                <input
                  className={inputCls}
                  value={sol.file}
                  onChange={(e) => update(idx, { file: e.target.value })}
                  placeholder="solution"
                />
              </Field>
              <button
                tabIndex={0}
                type="button"
                className={cn(
                  btnCls,
                  'self-end',
                  sol.isPrimary &&
                    'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] text-accent',
                )}
                onClick={() => setPrimary(idx)}
                title="Mark primary"
                aria-pressed={Boolean(sol.isPrimary)}
              >
                <StarIcon className={cn('h-3.5 w-3.5', sol.isPrimary && 'fill-current')} />
                Primary
              </button>
              <button
                tabIndex={0}
                type="button"
                className={cn(dangerCls, 'self-end')}
                onClick={() => remove(idx)}
                aria-label="Remove solution"
              >
                <Trash2Icon className="h-3.5 w-3.5" />
              </button>
            </div>
            {sol.file.toLowerCase().startsWith('variants/') ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Method ID">
                  <input
                    className={inputCls}
                    value={sol.approachId ?? ''}
                    onChange={(e) => update(idx, { approachId: e.target.value })}
                    placeholder="e.g. hash-set-lookup"
                  />
                </Field>
                <Field label="Method label">
                  <input
                    className={inputCls}
                    value={sol.approachLabel ?? ''}
                    onChange={(e) => update(idx, { approachLabel: e.target.value })}
                    placeholder="e.g. Hash set lookup"
                  />
                </Field>
              </div>
            ) : null}
            <Field label="Code">
              <textarea
                className={cn(inputCls, 'min-h-[120px] font-mono')}
                value={sol.code}
                onChange={(e) => update(idx, { code: e.target.value })}
                spellCheck={false}
              />
            </Field>
            <Field label="Method explanation">
              <textarea
                className={cn(inputCls, 'min-h-[64px]')}
                value={sol.methodSummary ?? ''}
                onChange={(e) => update(idx, { methodSummary: e.target.value })}
                placeholder="Explain this method and when to choose it."
              />
            </Field>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Method time complexity">
                <input
                  className={inputCls}
                  value={sol.methodTimeComplexity ?? ''}
                  onChange={(e) => update(idx, { methodTimeComplexity: e.target.value })}
                  placeholder="O(n)"
                />
              </Field>
              <Field label="Method space complexity">
                <input
                  className={inputCls}
                  value={sol.methodSpaceComplexity ?? ''}
                  onChange={(e) => update(idx, { methodSpaceComplexity: e.target.value })}
                  placeholder="O(1)"
                />
              </Field>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
