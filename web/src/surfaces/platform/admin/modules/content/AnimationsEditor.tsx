import { useRef } from 'react';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, StarIcon, Trash2Icon } from 'lucide-react';
import type { ApiProblemAnimation } from '@linearbits/shared/api/types';
import { Field, btnCls, dangerCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { getPluginMeta } from '@/core/pluginMetaSummary';

interface AnimationsEditorProps {
  problemId: string;
  animations: ApiProblemAnimation[];
  onChange: (next: ApiProblemAnimation[]) => void;
}

/** Renumbers sortOrder to match array order — the ordering is the source of truth. */
function resequence(list: ApiProblemAnimation[]): ApiProblemAnimation[] {
  return list.map((a, i) => ({ ...a, sortOrder: i }));
}

/**
 * A blank id is not "no variant": the save path substitutes the problem's own id,
 * which silently turns the row into a duplicate of the default. Both cases block
 * the save instead.
 */
export function animationsError(animations: ApiProblemAnimation[]): string | null {
  if (animations.some((a) => !a.animationId.trim())) {
    return 'Every animation variant needs an ID — remove the row instead of blanking it.';
  }
  const ids = animations.map((a) => a.animationId.trim());
  const duplicate = ids.find((id, i) => ids.indexOf(id) !== i);
  return duplicate ? `Duplicate animation ID: ${duplicate}` : null;
}

function rowError(animations: ApiProblemAnimation[], idx: number): string | null {
  const id = animations[idx]?.animationId.trim() ?? '';
  if (!id) return 'Required';
  return animations.findIndex((a) => a.animationId.trim() === id) === idx ? null : 'Duplicate';
}

/** An id this build's animation manifest does not know loads nothing for learners. */
function rowWarning(animations: ApiProblemAnimation[], idx: number): string | null {
  const id = animations[idx]?.animationId.trim() ?? '';
  return id && !getPluginMeta(id) ? 'Not in the animation manifest — check the ID' : null;
}

export function AnimationsEditor({ problemId, animations, onChange }: AnimationsEditorProps) {
  // React key stability: animationId is the field being typed into and can be
  // transiently blank/duplicate mid-edit (see animationsError/rowError above), so
  // it's not a safe key, and the API gives rows no other stable id. Keying by array
  // index instead let a move/remove silently rebind a focused input to a different
  // row's data. Synthesize one id per row and keep it in lockstep with every
  // mutation below — a ref, not state, since the parent's onChange already drives
  // the re-render this needs to be current for.
  const keysRef = useRef<string[]>(animations.map(() => crypto.randomUUID()));
  if (keysRef.current.length !== animations.length) {
    keysRef.current = animations.map((_, i) => keysRef.current[i] ?? crypto.randomUUID());
  }

  const add = () => {
    keysRef.current = [...keysRef.current, crypto.randomUUID()];
    onChange(
      resequence([
        ...animations,
        { animationId: '', label: '', isDefault: animations.length === 0, sortOrder: 0 },
      ]),
    );
  };

  const update = (idx: number, patch: Partial<ApiProblemAnimation>) => {
    onChange(animations.map((a, i) => (i === idx ? { ...a, ...patch } : a)));
  };

  const setDefault = (idx: number) => {
    onChange(animations.map((a, i) => ({ ...a, isDefault: i === idx })));
  };

  const move = (idx: number, dir: -1 | 1) => {
    const next = animations.slice();
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target]!, next[idx]!];
    const nextKeys = keysRef.current.slice();
    [nextKeys[idx], nextKeys[target]] = [nextKeys[target]!, nextKeys[idx]!];
    keysRef.current = nextKeys;
    onChange(resequence(next));
  };

  const remove = (idx: number) => {
    keysRef.current = keysRef.current.filter((_, i) => i !== idx);
    const next = animations.filter((_, i) => i !== idx);
    if (next.length && !next.some((a) => a.isDefault)) next[0] = { ...next[0]!, isDefault: true };
    onChange(resequence(next));
  };

  return (
    <div className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface)_50%,transparent)] p-3">
      <div className="mb-2 flex items-center justify-between">
        <h4 className="text-xs font-semibold text-ink">Animation variants ({animations.length})</h4>
        <button tabIndex={0} type="button" className={btnCls} onClick={add}>
          <PlusIcon className="h-3.5 w-3.5" /> Variant
        </button>
      </div>

      {!animations.length ? (
        <p className="text-xs text-ink3">
          No variants recorded — the problem uses its single self-referencing animation.
        </p>
      ) : null}

      <ul className="space-y-3">
        {animations.map((a, idx) => {
          const issue = rowError(animations, idx);
          const warning = issue ? null : rowWarning(animations, idx);
          return (
            <li
              key={keysRef.current[idx] ?? idx}
              className="grid gap-2 border-t border-edge pt-3 first:border-0 first:pt-0 sm:grid-cols-[1fr_1fr_auto_auto_auto_auto]"
            >
              <Field
                label="Animation ID"
                {...(issue ? { error: issue } : warning ? { hint: warning } : {})}
              >
                <input
                  className={cn(inputCls, 'font-mono text-xs')}
                  value={a.animationId}
                  onChange={(e) => update(idx, { animationId: e.target.value })}
                  placeholder={problemId}
                  spellCheck={false}
                />
              </Field>
              <Field label="Label">
                <input
                  className={inputCls}
                  value={a.label ?? ''}
                  onChange={(e) => update(idx, { label: e.target.value })}
                  placeholder="e.g. Recursive"
                />
              </Field>
              <button
                tabIndex={0}
                type="button"
                className={cn(
                  btnCls,
                  'self-end',
                  a.isDefault &&
                    'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] text-accent',
                )}
                onClick={() => setDefault(idx)}
                aria-label="Mark default variant"
                aria-pressed={Boolean(a.isDefault)}
              >
                <StarIcon className={cn('h-3.5 w-3.5', a.isDefault && 'fill-current')} />
              </button>
              <button
                tabIndex={0}
                type="button"
                className={cn(btnCls, 'self-end')}
                onClick={() => move(idx, -1)}
                disabled={idx === 0}
                aria-label="Move up"
              >
                <ArrowUpIcon className="h-3.5 w-3.5" />
              </button>
              <button
                tabIndex={0}
                type="button"
                className={cn(btnCls, 'self-end')}
                onClick={() => move(idx, 1)}
                disabled={idx === animations.length - 1}
                aria-label="Move down"
              >
                <ArrowDownIcon className="h-3.5 w-3.5" />
              </button>
              <button
                tabIndex={0}
                type="button"
                className={cn(dangerCls, 'self-end')}
                onClick={() => remove(idx)}
                aria-label="Remove variant"
              >
                <Trash2Icon className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
