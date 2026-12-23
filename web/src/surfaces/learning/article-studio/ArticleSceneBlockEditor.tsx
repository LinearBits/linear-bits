import { useId, useState } from 'react';
import { ChevronDownIcon, DoorOpenIcon } from 'lucide-react';
import type { BlockComponentProps } from '@/hooks/blockEditor';
import { ARTICLE_BLOCK } from './articleDocFormat';
import { field, fieldBase, label, prop } from './articleBlockFields';
import { safeArticleAssetSrc } from './shared';

const CAST = [
  { id: 'tya', label: 'Tya' },
  { id: 'leo', label: 'Leo' },
  { id: 'ness', label: 'Ness' },
  { id: 'link', label: 'Link' },
  { id: 'bruno', label: 'Bruno' },
] as const;

const SETTINGS = ['hall', 'study', 'workshop', 'archive', 'observatory', 'gallery'] as const;

function stopNumber(
  props: BlockComponentProps & { blocks?: readonly { type: string }[]; blockIndex?: number },
) {
  const own = props.block.props?.stop;
  if (typeof own === 'number') return own;
  const before = (props.blocks ?? [])
    .slice(0, props.blockIndex ?? 0)
    .filter((block) => block.type === ARTICLE_BLOCK.SCENE).length;
  return before + 1;
}

/** The memory-room block in the editor: its art, cast and setting, then the room's beats. */
export function SceneBlock(
  props: BlockComponentProps & { blocks?: readonly { type: string }[]; blockIndex?: number },
) {
  const { block, onUpdate } = props;
  const [open, setOpen] = useState(!prop(block, 'room'));
  const id = useId();
  const stop = stopNumber(props);
  const set = (key: string, value: string) =>
    onUpdate({ props: { ...block.props, [key]: value || undefined } });
  const art = safeArticleAssetSrc(prop(block, 'art'));
  const text = (key: string, title: string, rows = 2) => (
    <label className={label}>
      <span>{title}</span>
      <textarea
        className={`${field} resize-y normal-case tracking-normal font-normal`}
        rows={rows}
        value={prop(block, key)}
        onChange={(event) => set(key, event.target.value)}
        aria-label={`Room ${stop} ${key}`}
      />
    </label>
  );
  return (
    <div
      className="my-2 overflow-hidden rounded-xl border border-amber-300/70 bg-amber-50/60 dark:border-amber-500/40 dark:bg-amber-950/20"
      contentEditable={false}
      data-article-block="scene"
    >
      <div className="flex items-start gap-3 p-3">
        <div className="relative h-[72px] w-[128px] flex-none overflow-hidden rounded-lg bg-panel2">
          {art ? <img src={art} alt="" className="h-full w-full object-cover" /> : null}
          <span className="absolute start-1.5 top-1.5 rounded-md bg-black/60 px-1.5 text-[11px] font-bold text-white">
            {String(stop).padStart(2, '0')}
          </span>
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            <DoorOpenIcon size={13} aria-hidden="true" /> Memory room · stop {stop}
          </span>
          <input
            className={`${field} text-[15px] font-semibold`}
            value={prop(block, 'room')}
            placeholder="Room name — e.g. Library threshold"
            onChange={(event) => set('room', event.target.value)}
            aria-label={`Room ${stop} name`}
          />
          <div className="flex flex-wrap gap-1.5">
            <select
              className={fieldBase}
              value={prop(block, 'cast') || 'tya'}
              onChange={(event) => set('cast', event.target.value)}
              aria-label={`Room ${stop} cast`}
            >
              {CAST.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.label}
                </option>
              ))}
            </select>
            <select
              className={fieldBase}
              value={prop(block, 'supportCast')}
              onChange={(event) => set('supportCast', event.target.value)}
              aria-label={`Room ${stop} support cast`}
            >
              <option value="">No support</option>
              {CAST.map((member) => (
                <option key={member.id} value={member.id}>
                  + {member.label}
                </option>
              ))}
            </select>
            <select
              className={`${fieldBase} capitalize`}
              value={prop(block, 'setting') || 'hall'}
              onChange={(event) => set('setting', event.target.value)}
              aria-label={`Room ${stop} setting`}
            >
              {SETTINGS.map((setting) => (
                <option key={setting} value={setting}>
                  {setting}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button
          tabIndex={0}
          type="button"
          className="flex-none rounded-md p-1.5 text-ink3 hover:bg-warnbg hover:text-ink"
          aria-expanded={open}
          aria-controls={id}
          aria-label={open ? `Collapse room ${stop}` : `Edit room ${stop}`}
          onClick={() => setOpen((value) => !value)}
        >
          <ChevronDownIcon
            size={16}
            className={
              open
                ? 'rotate-180 transition motion-reduce:transition-none'
                : 'transition motion-reduce:transition-none'
            }
            aria-hidden="true"
          />
        </button>
      </div>
      {open ? (
        <div
          id={id}
          className="grid gap-3 border-t border-amber-200/70 p-3 sm:grid-cols-2 dark:border-amber-500/20"
        >
          <label className={`${label} sm:col-span-2`}>
            <span>Art (path or URL)</span>
            <input
              className={`${field} normal-case tracking-normal font-normal`}
              value={prop(block, 'art')}
              placeholder="/articles/scenes/<series>/<slug>-01.webp"
              onChange={(event) => set('art', event.target.value)}
              aria-label={`Room ${stop} art`}
            />
          </label>
          {text('beat', 'Beat', 1)}
          {text('probe', 'Probe — the inference question', 2)}
          {text('action', 'Action — what physically happens')}
          {text('meaning', 'Meaning — what it cues')}
          {text('connection', 'Connection — how it advances the argument')}
          {text('interaction', 'Interaction — what the support actor does')}
        </div>
      ) : (
        <p className="border-t border-amber-200/70 px-3 py-2 text-[13px] text-ink2 dark:border-amber-500/20">
          <strong className="font-semibold">Probe:</strong>{' '}
          {prop(block, 'probe') || <em className="text-ink3">Ask what the scene implies.</em>}
        </p>
      )}
    </div>
  );
}
