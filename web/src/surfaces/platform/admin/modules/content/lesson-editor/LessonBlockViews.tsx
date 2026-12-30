import { useId, type ReactNode } from 'react';
import type { NodeViewProps } from '@tiptap/react';
import { NodeViewWrapper } from '@tiptap/react';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import {
  CALLOUT_TONES,
  CALLOUT_TONE_LABEL,
  isCalloutTone,
  type LessonCodeRun,
} from './lessonBlocks';
import { LessonInlineField } from './LessonInlineField';
import { useLessonProblems } from './lessonUploadHelpers';

const COMMON_LANGS = [
  'ts',
  'tsx',
  'js',
  'jsx',
  'python',
  'java',
  'go',
  'rust',
  'cpp',
  'c',
  'csharp',
  'sql',
  'bash',
  'json',
  'text',
];

function liveNodeAttr<T>(
  node: NodeViewProps['node'],
  editor: NodeViewProps['editor'],
  getPos: NodeViewProps['getPos'],
  key: string,
): T | undefined {
  const pos = typeof getPos === 'function' ? getPos() : undefined;
  const live = typeof pos === 'number' ? editor.state.doc.nodeAt(pos) : null;
  return (live ?? node).attrs[key] as T | undefined;
}

export function LessonBlockFrame({
  title,
  onDelete,
  className = 'le-block',
  dataAttrs,
  headerExtra,
  children,
}: {
  title: string;
  onDelete: () => void;
  className?: string;
  dataAttrs?: Record<string, string>;
  headerExtra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <NodeViewWrapper className={`le-node ${className}`} {...dataAttrs}>
      <div className="le-block__head">
        <span className="le-block__title" data-drag-handle="">
          {title}
        </span>
        <div className="le-block__head-actions">
          {headerExtra}
          <button
            type="button"
            className="le-iconbtn"
            tabIndex={0}
            aria-label={`Remove ${title} block`}
            title={`Remove ${title} block`}
            onClick={onDelete}
          >
            <Trash2Icon size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      {children}
    </NodeViewWrapper>
  );
}

export function LessonCalloutView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const tone = isCalloutTone(node.attrs.tone) ? node.attrs.tone : 'note';
  const title = typeof node.attrs.title === 'string' ? node.attrs.title : '';
  const textHtml = typeof node.attrs.textHtml === 'string' ? node.attrs.textHtml : '';

  return (
    <LessonBlockFrame
      title="Callout"
      className="le-callout"
      dataAttrs={{ 'data-tone': tone }}
      onDelete={deleteNode}
    >
      <div className="le-bar">
        <label className="le-field">
          <span className="le-label">Tone</span>
          <select
            className="le-select"
            aria-label="Callout tone"
            value={tone}
            onChange={(event) => updateAttributes({ tone: event.target.value })}
          >
            {CALLOUT_TONES.map((option) => (
              <option key={option} value={option}>
                {CALLOUT_TONE_LABEL[option]}
              </option>
            ))}
          </select>
        </label>
        <input
          className="le-input"
          aria-label="Callout title"
          value={title}
          placeholder="Title (optional)"
          onChange={(event) => updateAttributes({ title: event.target.value })}
        />
      </div>
      <LessonInlineField
        value={textHtml}
        placeholder="Callout text…"
        ariaLabel="Callout text"
        onChange={(next) => updateAttributes({ textHtml: next })}
      />
    </LessonBlockFrame>
  );
}

export function LessonCodeView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const langListId = useId();
  const lang = typeof node.attrs.lang === 'string' ? node.attrs.lang : '';
  const code = typeof node.attrs.code === 'string' ? node.attrs.code : '';
  const caption = typeof node.attrs.caption === 'string' ? node.attrs.caption : '';
  const id = typeof node.attrs.id === 'string' ? node.attrs.id : '';
  const run = (node.attrs.run ?? null) as LessonCodeRun | null;

  return (
    <LessonBlockFrame title="Code" onDelete={deleteNode}>
      {run || id ? (
        <div className="le-note">
          {`${run ? 'Runnable challenge' : 'Tracked block'}${id ? ` · id: ${id}` : ''}`}
        </div>
      ) : null}
      <label className="le-field">
        <span className="le-label">Language</span>
        <input
          className="le-input le-input--sm"
          aria-label="Code language"
          list={langListId}
          value={lang}
          placeholder="language (e.g. python)"
          onChange={(event) => updateAttributes({ lang: event.target.value })}
        />
      </label>
      <datalist id={langListId}>
        {COMMON_LANGS.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
      <textarea
        className="le-textarea"
        aria-label="Code body"
        value={code}
        placeholder="Paste or type code…"
        spellCheck={false}
        rows={Math.min(Math.max(code.split('\n').length, 3), 20)}
        onChange={(event) => updateAttributes({ code: event.target.value })}
      />
      <input
        className="le-input"
        aria-label="Code caption"
        value={caption}
        placeholder="Caption (optional)"
        onChange={(event) => updateAttributes({ caption: event.target.value })}
      />
    </LessonBlockFrame>
  );
}

type StepAttr = { title: string; caption: string };

export function LessonStepsView({
  node,
  editor,
  getPos,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const readSteps = (): StepAttr[] => {
    const raw = liveNodeAttr<unknown>(node, editor, getPos, 'steps');
    return Array.isArray(raw) && raw.length ? (raw as StepAttr[]) : [{ title: '', caption: '' }];
  };
  const steps = readSteps();

  const setStep = (index: number, patch: Partial<StepAttr>) => {
    const next = readSteps().map((entry, idx) => (idx === index ? { ...entry, ...patch } : entry));
    updateAttributes({ steps: next });
  };

  return (
    <LessonBlockFrame title="Steps" onDelete={deleteNode}>
      <div className="le-rows">
        {steps.map((step, index) => (
          <div key={index} className="le-row" data-role="step">
            <input
              className="le-input le-input--sm"
              aria-label={`Step ${index + 1} title`}
              value={step.title}
              placeholder="Title (optional)"
              onChange={(event) => setStep(index, { title: event.target.value })}
            />
            <LessonInlineField
              value={step.caption}
              placeholder="Describe this step…"
              ariaLabel={`Step ${index + 1} caption`}
              onChange={(next) => setStep(index, { caption: next })}
            />
            <button
              type="button"
              className="le-iconbtn"
              tabIndex={0}
              aria-label={`Remove step ${index + 1}`}
              title="Remove step"
              onClick={() =>
                updateAttributes({ steps: readSteps().filter((_, idx) => idx !== index) })
              }
            >
              <Trash2Icon size={14} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="le-addbtn"
        tabIndex={0}
        onClick={() => updateAttributes({ steps: [...readSteps(), { title: '', caption: '' }] })}
      >
        <PlusIcon size={14} aria-hidden="true" />
        <span>Add step</span>
      </button>
    </LessonBlockFrame>
  );
}

export function LessonKeyPointsView({
  node,
  editor,
  getPos,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const readPoints = (): string[] => {
    const raw = liveNodeAttr<unknown>(node, editor, getPos, 'points');
    return Array.isArray(raw) && raw.length ? (raw as string[]) : [''];
  };
  const points = readPoints();

  return (
    <LessonBlockFrame title="Key points" onDelete={deleteNode}>
      <div className="le-rows">
        {points.map((point, index) => (
          <div key={index} className="le-row" data-role="point">
            <LessonInlineField
              value={point}
              placeholder="Key takeaway…"
              ariaLabel={`Key point ${index + 1}`}
              onChange={(next) =>
                updateAttributes({
                  points: readPoints().map((item, idx) => (idx === index ? next : item)),
                })
              }
            />
            <button
              type="button"
              className="le-iconbtn"
              tabIndex={0}
              aria-label={`Remove point ${index + 1}`}
              title="Remove point"
              onClick={() =>
                updateAttributes({ points: readPoints().filter((_, idx) => idx !== index) })
              }
            >
              <Trash2Icon size={14} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="le-addbtn"
        tabIndex={0}
        onClick={() => updateAttributes({ points: [...readPoints(), ''] })}
      >
        <PlusIcon size={14} aria-hidden="true" />
        <span>Add point</span>
      </button>
    </LessonBlockFrame>
  );
}

export function LessonProblemRefView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const listId = useId();
  const problems = useLessonProblems();
  const itemId = typeof node.attrs.itemId === 'string' ? node.attrs.itemId : '';
  const note = typeof node.attrs.note === 'string' ? node.attrs.note : '';

  return (
    <LessonBlockFrame title="Problem link" onDelete={deleteNode}>
      {problems.length ? (
        <datalist id={listId}>
          {problems.map((item) => (
            <option key={item.id} value={item.id} label={item.title} />
          ))}
        </datalist>
      ) : null}
      <label className="le-field">
        <span className="le-label">Item id</span>
        <input
          className="le-input"
          aria-label="Problem item id"
          list={problems.length ? listId : undefined}
          value={itemId}
          placeholder="item id (e.g. two-sum)"
          onChange={(event) => updateAttributes({ itemId: event.target.value })}
        />
      </label>
      <label className="le-field">
        <span className="le-label">Note</span>
        <input
          className="le-input"
          aria-label="Problem link note"
          value={note}
          placeholder="Note shown under the link (optional)"
          onChange={(event) => updateAttributes({ note: event.target.value })}
        />
      </label>
    </LessonBlockFrame>
  );
}

export function LessonTableView({
  node,
  editor,
  getPos,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const withHeadings = node.attrs.withHeadings === true;
  const readRows = (): string[][] => {
    const raw = liveNodeAttr<unknown>(node, editor, getPos, 'rows');
    return Array.isArray(raw) && raw.length
      ? raw.map((row) => (Array.isArray(row) && row.length ? (row as string[]) : ['']))
      : [
          ['Column 1', 'Column 2'],
          ['', ''],
        ];
  };
  const rows = readRows();
  const colCount = Math.max(1, ...rows.map((r) => r.length));

  const setCell = (rIdx: number, cIdx: number, html: string) => {
    const current = readRows();
    const width = Math.max(1, ...current.map((r) => r.length));
    const next = current.map((row, ri) =>
      ri === rIdx
        ? Array.from({ length: width }, (_, ci) => (ci === cIdx ? html : (row[ci] ?? '')))
        : row,
    );
    updateAttributes({ rows: next });
  };

  return (
    <LessonBlockFrame
      title="Table"
      onDelete={deleteNode}
      headerExtra={
        <label className="le-check">
          <input
            type="checkbox"
            checked={withHeadings}
            onChange={(event) => updateAttributes({ withHeadings: event.target.checked })}
          />
          <span>Header row</span>
        </label>
      }
    >
      <div className="le-table-wrap">
        <table className="le-table">
          <tbody>
            {rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                className={withHeadings && rIdx === 0 ? 'le-table__head-row' : undefined}
              >
                {Array.from({ length: colCount }, (_, cIdx) => (
                  <td key={cIdx}>
                    <LessonInlineField
                      value={row[cIdx] ?? ''}
                      placeholder={withHeadings && rIdx === 0 ? 'Heading…' : 'Cell…'}
                      ariaLabel={`Row ${rIdx + 1} column ${cIdx + 1}`}
                      onChange={(next) => setCell(rIdx, cIdx, next)}
                    />
                  </td>
                ))}
                <td className="le-table__row-act">
                  <button
                    type="button"
                    className="le-iconbtn"
                    tabIndex={0}
                    aria-label={`Remove row ${rIdx + 1}`}
                    onClick={() => {
                      const current = readRows();
                      const width = Math.max(1, ...current.map((r) => r.length));
                      const next = current.filter((_, ri) => ri !== rIdx);
                      updateAttributes({ rows: next.length ? next : [Array(width).fill('')] });
                    }}
                  >
                    <Trash2Icon size={13} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="le-table__controls">
        <button
          type="button"
          className="le-addbtn"
          tabIndex={0}
          onClick={() => {
            const current = readRows();
            const width = Math.max(1, ...current.map((r) => r.length));
            updateAttributes({ rows: [...current, Array(width).fill('')] });
          }}
        >
          <PlusIcon size={14} aria-hidden="true" />
          <span>Add row</span>
        </button>
        <button
          type="button"
          className="le-addbtn"
          tabIndex={0}
          onClick={() => updateAttributes({ rows: readRows().map((row) => [...row, '']) })}
        >
          <PlusIcon size={14} aria-hidden="true" />
          <span>Add column</span>
        </button>
        {colCount > 1 ? (
          <button
            type="button"
            className="le-addbtn"
            tabIndex={0}
            onClick={() => {
              const current = readRows();
              const width = Math.max(1, ...current.map((r) => r.length));
              updateAttributes({
                rows: current.map((row) => row.slice(0, Math.max(1, width - 1))),
              });
            }}
          >
            <span>Drop column</span>
          </button>
        ) : null}
      </div>
    </LessonBlockFrame>
  );
}
