import { isImeComposing } from '@/lib/utils/keyboard';
import { useId } from 'react';
import {
  BookMarkedIcon,
  FlaskConicalIcon,
  KeyRoundIcon,
  LightbulbIcon,
  ListChecksIcon,
  NotebookPenIcon,
  PlusIcon,
  ShieldAlertIcon,
  XIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { type BlockComponentProps, EditableContent, sanitizeInlineHtml } from '@/hooks/blockEditor';
import {
  CALLOUT_TONES,
  DEFAULT_CALLOUT_TITLES,
  type ArticleCalloutTone,
  calloutTone,
  htmlToPlainText,
} from './articleDocFormat';
import { linkifyMarkdown, listProp, prop } from './articleBlockFields';

const TONE_META: Readonly<
  Record<ArticleCalloutTone, { icon: LucideIcon; label: string; cls: string }>
> = {
  key: {
    icon: KeyRoundIcon,
    label: 'Key',
    cls: 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-600/50 dark:bg-emerald-950/30',
  },
  summary: {
    icon: ListChecksIcon,
    label: 'Summary',
    cls: 'border-teal-300 bg-teal-50/70 dark:border-teal-600/50 dark:bg-teal-950/30',
  },
  try: {
    icon: LightbulbIcon,
    label: 'Try',
    cls: 'border-amber-300 bg-amber-50/70 dark:border-amber-600/50 dark:bg-amber-950/30',
  },
  myth: {
    icon: ShieldAlertIcon,
    label: 'Myth',
    cls: 'border-orange-300 bg-orange-50/70 dark:border-orange-600/50 dark:bg-orange-950/30',
  },
  evidence: {
    icon: FlaskConicalIcon,
    label: 'Evidence',
    cls: 'border-sky-300 bg-sky-50/70 dark:border-sky-600/50 dark:bg-sky-950/30',
  },
  note: {
    icon: NotebookPenIcon,
    label: 'Note',
    cls: 'border-edge2 bg-panel2',
  },
};

function ItemsEditor({
  items,
  onChange,
  placeholder,
  addLabel,
  itemLabel,
  ordered = false,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  addLabel: string;
  itemLabel: string;
  ordered?: boolean;
}) {
  const baseId = useId();
  return (
    <div className="space-y-1.5">
      {items.map((item, index) => (
        <div key={`${baseId}-${index}`} className="group/item flex items-start gap-2">
          <span className="mt-1.5 w-5 flex-none text-end text-[12px] font-semibold text-ink3">
            {ordered ? `${index + 1}.` : '•'}
          </span>
          <EditableContent
            id={`${baseId}-${index}`}
            className="min-h-[1.6em] flex-1 rounded-md px-1.5 py-1 text-[14px] leading-relaxed outline-none focus:bg-panel"
            content={item}
            placeholder={placeholder}
            onInput={(event) => {
              const next = [...items];
              next[index] = sanitizeInlineHtml((event.currentTarget as HTMLElement).innerHTML);
              onChange(next);
            }}
            onBlur={(event) => {
              const html = sanitizeInlineHtml((event.currentTarget as HTMLElement).innerHTML);
              const linked = linkifyMarkdown(html);
              if (linked !== html) {
                const next = [...items];
                next[index] = linked;
                onChange(next);
              }
            }}
            onKeyDown={(event) => {
              if (isImeComposing(event)) return;
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                event.stopPropagation();
                const next = [...items];
                next.splice(index + 1, 0, '');
                onChange(next);
                window.requestAnimationFrame(() =>
                  document.getElementById(`${baseId}-${index + 1}`)?.focus(),
                );
              } else if (event.key === 'Backspace' && !htmlToPlainText(item) && items.length > 1) {
                event.preventDefault();
                event.stopPropagation();
                onChange(items.filter((_, i) => i !== index));
                window.requestAnimationFrame(() =>
                  document.getElementById(`${baseId}-${Math.max(0, index - 1)}`)?.focus(),
                );
              } else {
                event.stopPropagation();
              }
            }}
          />
          <button
            tabIndex={0}
            type="button"
            className="mt-1 rounded p-1 text-ink3 opacity-0 hover:bg-badbg hover:text-bad group-hover/item:opacity-100 focus:opacity-100"
            aria-label={`Remove ${itemLabel} ${index + 1}`}
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            <XIcon size={13} aria-hidden="true" />
          </button>
        </div>
      ))}
      <button
        tabIndex={0}
        type="button"
        className="ms-7 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[12px] font-semibold text-ink3 hover:bg-panelup hover:text-ink"
        onClick={() => onChange([...items, ''])}
      >
        <PlusIcon size={13} aria-hidden="true" /> {addLabel}
      </button>
    </div>
  );
}

/** The house-callout block in the editor: tone, title, body and points. */
export function CalloutBlock({ block, onUpdate }: BlockComponentProps) {
  const tone = calloutTone(block);
  const meta = TONE_META[tone];
  const Icon = meta.icon;
  const bodyId = useId();
  const setProps = (patch: Record<string, unknown>) =>
    onUpdate({ props: { ...block.props, ...patch } });
  return (
    <div
      className={`my-2 rounded-xl border p-3 ${meta.cls}`}
      contentEditable={false}
      data-article-block="callout"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="me-1 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink2">
          <Icon size={14} aria-hidden="true" /> House callout
        </span>
        <div className="inline-flex flex-wrap gap-1" role="group" aria-label="Callout tone">
          {CALLOUT_TONES.map((option) => (
            <button
              tabIndex={0}
              key={option}
              type="button"
              aria-pressed={option === tone}
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                option === tone ? 'bg-ink text-bg' : 'text-ink3 hover:bg-panelup hover:text-ink'
              }`}
              onClick={() => {
                const title = prop(block, 'title');
                const isDefault = !title || title === DEFAULT_CALLOUT_TITLES[tone];
                setProps({
                  tone: option,
                  ...(isDefault ? { title: DEFAULT_CALLOUT_TITLES[option] } : {}),
                  ...(option === 'summary' && !prop(block, 'anchorId')
                    ? { anchorId: 'what-to-remember' }
                    : {}),
                });
              }}
            >
              {TONE_META[option].label}
            </button>
          ))}
        </div>
      </div>
      <input
        className="mt-2 w-full bg-transparent text-[16px] font-semibold text-ink outline-none placeholder:text-ink3"
        value={prop(block, 'title')}
        placeholder={DEFAULT_CALLOUT_TITLES[tone]}
        onChange={(event) => setProps({ title: event.target.value })}
        aria-label="Callout title"
      />
      <EditableContent
        id={bodyId}
        className="mt-1 min-h-[1.6em] rounded-md px-0.5 py-0.5 text-[14px] leading-relaxed text-ink outline-none"
        content={block.content || ''}
        placeholder="Write the callout. Shift+Enter starts a new paragraph."
        onInput={(event) =>
          onUpdate({ content: sanitizeInlineHtml((event.currentTarget as HTMLElement).innerHTML) })
        }
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !isImeComposing(event)) {
            event.preventDefault();
            document.execCommand('insertLineBreak');
          }
          event.stopPropagation();
        }}
      />
      <div className="mt-2">
        <ItemsEditor
          items={listProp(block, 'items')}
          onChange={(items) => setProps({ items })}
          placeholder="A point to remember"
          addLabel="Add point"
          itemLabel="point"
        />
      </div>
    </div>
  );
}

/** The sources block in the editor: one citation per line, linked as it is left. */
export function SourcesBlock({ block, onUpdate }: BlockComponentProps) {
  const items = listProp(block, 'items');
  return (
    <div
      className="my-2 rounded-xl border border-edge bg-panel2 p-3"
      contentEditable={false}
      data-article-block="sources"
    >
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink2">
        <BookMarkedIcon size={14} aria-hidden="true" /> Sources · {items.length}
      </span>
      <p className="mt-1 text-[12px] text-ink3">
        One citation per line. Type <code>[title](https://…)</code> to link the primary paper.
      </p>
      <div className="mt-2">
        <ItemsEditor
          items={items.length ? items : ['']}
          onChange={(next) => onUpdate({ props: { ...block.props, items: next } })}
          placeholder="Author, A. (Year). Title. Journal."
          addLabel="Add source"
          itemLabel="source"
          ordered
        />
      </div>
    </div>
  );
}
