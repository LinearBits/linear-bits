import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { BlockNode } from '@linearbits/shared/blocks/types';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import { Field, inputCls, btnCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import {
  BlockNotesEditor,
  blocksJsonFromPlain,
  plainTextFromBlocks,
} from '@linearbits/block-editor';
import { BLOCK_TYPES } from '@linearbits/block-editor/constants';
import { blocksFromJson } from '@linearbits/block-editor/serialize';
import { createBlock } from '@linearbits/block-editor/utils';

type FaqItem = { question: string; answer: string };
type FeatureItem = { title: string; body: string };

export type FlatBlockEntry = {
  node: BlockNode;
  depth: number;
  /** Position among the block's siblings, and how many siblings there are. */
  index: number;
  siblingCount: number;
};

function updateBlockData(
  root: BlockNode[],
  blockId: string,
  patch: Record<string, unknown>,
  replace: boolean,
): BlockNode[] {
  return root.map((node) => {
    if (node.id === blockId) {
      return { ...node, data: replace ? patch : { ...node.data, ...patch } };
    }
    if (node.children?.length) {
      return { ...node, children: updateBlockData(node.children, blockId, patch, replace) };
    }
    return node;
  });
}

function FaqEditor({
  items,
  onChange,
}: {
  items: FaqItem[];
  onChange: (items: FaqItem[]) => void;
}) {
  // FaqItem carries no stable id, and an index key let a remove rebind a focused
  // question/answer input to a different row's data. Synthesize one key per row,
  // kept in lockstep with add/remove (see AnimationsEditor.tsx for the same fix).
  const keysRef = useRef<string[]>(items.map(() => crypto.randomUUID()));
  if (keysRef.current.length !== items.length) {
    keysRef.current = items.map((_, i) => keysRef.current[i] ?? crypto.randomUUID());
  }
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div
          key={keysRef.current[index] ?? index}
          className="space-y-1 rounded-lg border border-edge p-2"
        >
          <Field label={`Question ${index + 1}`}>
            <input
              className={inputCls}
              value={item.question}
              onChange={(e) => {
                const next = [...items];
                next[index] = { ...item, question: e.target.value };
                onChange(next);
              }}
            />
          </Field>
          <Field label="Answer">
            <textarea
              className={inputCls}
              rows={2}
              value={item.answer}
              onChange={(e) => {
                const next = [...items];
                next[index] = { ...item, answer: e.target.value };
                onChange(next);
              }}
            />
          </Field>
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            aria-label={`Remove question ${index + 1}`}
            onClick={() => {
              keysRef.current = keysRef.current.filter((_, i) => i !== index);
              onChange(items.filter((_, i) => i !== index));
            }}
          >
            <Trash2Icon className="h-3 w-3" /> Remove
          </button>
        </div>
      ))}
      <button
        tabIndex={0}
        type="button"
        className={btnCls}
        onClick={() => {
          keysRef.current = [...keysRef.current, crypto.randomUUID()];
          onChange([...items, { question: '', answer: '' }]);
        }}
      >
        <PlusIcon className="h-3 w-3" /> Add question
      </button>
    </div>
  );
}

function FeatureGridEditor({
  columns,
  items,
  onChange,
}: {
  columns: number;
  items: FeatureItem[];
  onChange: (columns: number, items: FeatureItem[]) => void;
}) {
  // Same fix as FaqEditor above: FeatureItem has no stable id, so an index key let
  // a remove rebind a focused title/body input to a different row's data.
  const keysRef = useRef<string[]>(items.map(() => crypto.randomUUID()));
  if (keysRef.current.length !== items.length) {
    keysRef.current = items.map((_, i) => keysRef.current[i] ?? crypto.randomUUID());
  }
  return (
    <div className="space-y-2">
      <Field label="Columns">
        <select
          className={inputCls}
          value={columns}
          onChange={(e) => onChange(Number(e.target.value), items)}
        >
          <option value={2}>2 columns</option>
          <option value={3}>3 columns</option>
        </select>
      </Field>
      {items.map((item, index) => (
        <div
          key={keysRef.current[index] ?? index}
          className="space-y-1 rounded-lg border border-edge p-2"
        >
          <Field label={`Feature ${index + 1} title`}>
            <input
              className={inputCls}
              value={item.title}
              onChange={(e) => {
                const next = [...items];
                next[index] = { ...item, title: e.target.value };
                onChange(columns, next);
              }}
            />
          </Field>
          <Field label="Body">
            <textarea
              className={inputCls}
              rows={2}
              value={item.body}
              onChange={(e) => {
                const next = [...items];
                next[index] = { ...item, body: e.target.value };
                onChange(columns, next);
              }}
            />
          </Field>
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            aria-label={`Remove feature ${index + 1}`}
            onClick={() => {
              keysRef.current = keysRef.current.filter((_, i) => i !== index);
              onChange(
                columns,
                items.filter((_, i) => i !== index),
              );
            }}
          >
            <Trash2Icon className="h-3 w-3" /> Remove
          </button>
        </div>
      ))}
      <button
        tabIndex={0}
        type="button"
        className={btnCls}
        onClick={() => {
          keysRef.current = [...keysRef.current, crypto.randomUUID()];
          onChange(columns, [...items, { title: '', body: '' }]);
        }}
      >
        <PlusIcon className="h-3 w-3" /> Add feature
      </button>
    </div>
  );
}

/** Whether the blocks hold more than plain paragraphs: a plain-text edit would drop it. */
function blocksHaveFormatting(json: string): boolean {
  return blocksFromJson(json).some(
    (block) =>
      block.type !== BLOCK_TYPES.PARAGRAPH || /<(?!br\s*\/?>)[a-z]/i.test(block.content || ''),
  );
}

function TextBlockDataEditor({
  data,
  onChange,
}: {
  data: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const hasRichJson = typeof data.blocksJson === 'string' && data.blocksJson.trim().length > 0;
  const [mode, setMode] = useState<'block' | 'plain'>(hasRichJson ? 'block' : 'plain');
  const bodyText = String(data.body ?? '');
  const editorJson = useMemo(() => {
    if (typeof data.blocksJson === 'string' && data.blocksJson.trim()) {
      return data.blocksJson;
    }
    return blocksJsonFromPlain(bodyText);
  }, [data.blocksJson, bodyText]);
  // A plain-text edit rewrites the blocks from the text alone.
  const [confirmPlain, setConfirmPlain] = useState(false);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink2">Text format</span>
        <div className="inline-flex rounded-lg border border-edge bg-surface p-0.5">
          <button
            tabIndex={0}
            type="button"
            aria-pressed={mode === 'block'}
            onClick={() => setMode('block')}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-all ${
              mode === 'block' ? 'bg-accent text-accent-contrast' : 'text-ink3 hover:text-ink'
            }`}
          >
            Block Editor
          </button>
          <button
            tabIndex={0}
            type="button"
            aria-pressed={mode === 'plain'}
            onClick={() => {
              if (mode === 'plain') return;
              if (hasRichJson && blocksHaveFormatting(editorJson)) setConfirmPlain(true);
              else setMode('plain');
            }}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-all ${
              mode === 'plain' ? 'bg-accent text-accent-contrast' : 'text-ink3 hover:text-ink'
            }`}
          >
            Plain text
          </button>
        </div>
      </div>

      {mode === 'block' ? (
        <div
          aria-label="Rich block editor"
          className="rounded-lg border border-edge bg-panel p-2 text-ink"
        >
          <BlockNotesEditor
            value={editorJson}
            flushOnBlur
            onChange={(nextJson) => {
              onChange({
                body: plainTextFromBlocks(nextJson),
                blocksJson: nextJson,
              });
            }}
          />
        </div>
      ) : (
        <Field label="Body">
          <textarea
            className={inputCls}
            rows={6}
            value={bodyText}
            onChange={(e) => {
              const nextBody = e.target.value;
              onChange({
                body: nextBody,
                blocksJson: blocksJsonFromPlain(nextBody),
              });
            }}
          />
        </Field>
      )}
      <ConfirmDialog
        open={confirmPlain}
        onClose={() => setConfirmPlain(false)}
        title="Edit this block as plain text?"
        description="Plain text keeps only the words. Your first edit there removes this block’s headings, lists, code, images and formatting."
        confirmLabel="Edit as plain text"
        destructive
        onConfirm={() => setMode('plain')}
      />
    </div>
  );
}
export function BlockDataForm({
  node,
  onChange,
  onValidityChange,
  onRequestClose,
}: {
  node: BlockNode;
  onChange: (patch: Record<string, unknown>, mode?: 'merge' | 'replace') => void;
  onValidityChange?: (valid: boolean) => void;
  onRequestClose?: () => void;
}) {
  const d = node.data;

  if (node.pluginId === 'hero') {
    return (
      <div className="space-y-2">
        <Field label="Title">
          <input
            className={inputCls}
            value={String(d.title ?? '')}
            onChange={(e) => onChange({ title: e.target.value })}
          />
        </Field>
        <Field label="Subtitle">
          <textarea
            className={inputCls}
            rows={2}
            value={String(d.subtitle ?? '')}
            onChange={(e) => onChange({ subtitle: e.target.value })}
          />
        </Field>
        <Field label="CTA label">
          <input
            className={inputCls}
            value={String(d.ctaLabel ?? '')}
            onChange={(e) => onChange({ ctaLabel: e.target.value })}
          />
        </Field>
        <Field label="CTA href">
          <input
            className={inputCls}
            value={String(d.ctaHref ?? '')}
            onChange={(e) => onChange({ ctaHref: e.target.value })}
          />
        </Field>
      </div>
    );
  }

  if (node.pluginId === 'text') {
    return <TextBlockDataEditor data={d} onChange={onChange} />;
  }

  if (node.pluginId === 'cta') {
    return (
      <div className="space-y-2">
        <Field label="Label">
          <input
            className={inputCls}
            value={String(d.label ?? '')}
            onChange={(e) => onChange({ label: e.target.value })}
          />
        </Field>
        <Field label="Href">
          <input
            className={inputCls}
            value={String(d.href ?? '')}
            onChange={(e) => onChange({ href: e.target.value })}
          />
        </Field>
        <Field label="Variant">
          <select
            className={inputCls}
            value={d.variant === 'secondary' ? 'secondary' : 'primary'}
            onChange={(e) => onChange({ variant: e.target.value })}
          >
            <option value="primary">Primary</option>
            <option value="secondary">Secondary</option>
          </select>
        </Field>
      </div>
    );
  }

  if (node.pluginId === 'codeSnippet') {
    return (
      <div className="space-y-2">
        <Field label="Language">
          <input
            className={inputCls}
            value={String(d.language ?? '')}
            onChange={(e) => onChange({ language: e.target.value })}
          />
        </Field>
        <Field label="Code">
          <textarea
            className={inputCls}
            rows={8}
            value={String(d.code ?? '')}
            onChange={(e) => onChange({ code: e.target.value })}
          />
        </Field>
      </div>
    );
  }

  if (node.pluginId === 'image') {
    return (
      <div className="space-y-2">
        <Field label="Image URL">
          <input
            className={inputCls}
            value={String(d.src ?? '')}
            onChange={(e) => onChange({ src: e.target.value })}
          />
        </Field>
        <Field label="Alt text">
          <input
            className={inputCls}
            value={String(d.alt ?? '')}
            onChange={(e) => onChange({ alt: e.target.value })}
          />
        </Field>
      </div>
    );
  }

  if (node.pluginId === 'faq') {
    const items = Array.isArray(d.items)
      ? (d.items as FaqItem[]).map((row) => ({
          question: String(row.question ?? ''),
          answer: String(row.answer ?? ''),
        }))
      : [];
    return <FaqEditor items={items} onChange={(next) => onChange({ items: next })} />;
  }

  if (node.pluginId === 'featureGrid') {
    const items = Array.isArray(d.items)
      ? (d.items as FeatureItem[]).map((row) => ({
          title: String(row.title ?? ''),
          body: String(row.body ?? ''),
        }))
      : [];
    const columns = Number(d.columns) === 2 ? 2 : 3;
    return (
      <FeatureGridEditor
        columns={columns}
        items={items}
        onChange={(cols, next) => onChange({ columns: cols, items: next })}
      />
    );
  }

  if (node.pluginId === 'container') {
    return (
      <Field label="Padding">
        <select
          className={inputCls}
          value={String(d.padding ?? 'normal')}
          onChange={(e) => onChange({ padding: e.target.value })}
        >
          <option value="normal">Normal</option>
          <option value="none">None</option>
        </select>
      </Field>
    );
  }

  return (
    <RawJsonBlockEditor
      data={d}
      onChange={(next) => onChange(next, 'replace')}
      onValidityChange={onValidityChange}
      onRequestClose={onRequestClose}
    />
  );
}

function RawJsonBlockEditor({
  data,
  onChange,
  onValidityChange,
  onRequestClose,
}: {
  data: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
  onValidityChange?: ((valid: boolean) => void) | undefined;
  onRequestClose?: (() => void) | undefined;
}) {
  // Depend on the serialized VALUE, not the `data` object identity. Keyed on
  // identity, any parent re-render that rebuilt the draft (a resolved
  // getAdminPage/listAdminPages promise, say) handed down an equal-but-new
  // object and reset the field mid-edit: the textarea kept the operator's
  // invalid JSON while jsonError cleared, so a broken block rendered as valid.
  const serialized = useMemo(() => JSON.stringify(data, null, 2), [data]);
  const [raw, setRaw] = useState(serialized);
  const [jsonError, setJsonError] = useState('');
  const previousSerialized = useRef(serialized);
  const errorId = useId();
  useEffect(() => {
    if (previousSerialized.current === serialized) return;
    previousSerialized.current = serialized;
    setRaw(serialized);
    setJsonError('');
    onValidityChange?.(true);
  }, [onValidityChange, serialized]);

  return (
    <Field label="JSON data">
      <textarea
        className={`${inputCls} font-mono text-xs`}
        rows={8}
        value={raw}
        aria-invalid={Boolean(jsonError)}
        aria-describedby={jsonError ? errorId : undefined}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          event.nativeEvent.stopImmediatePropagation();
          if (event.currentTarget.getAttribute('aria-invalid') !== 'true') onRequestClose?.();
        }}
        onChange={(e) => {
          const next = e.target.value;
          setRaw(next);
          try {
            const parsed = JSON.parse(next) as unknown;
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
              setJsonError('JSON data must be an object');
              onValidityChange?.(false);
              return;
            }
            onChange(parsed as Record<string, unknown>);
            setJsonError('');
            onValidityChange?.(true);
          } catch {
            setJsonError('Invalid JSON — fix before leaving this field');
            onValidityChange?.(false);
          }
        }}
      />
      {jsonError ? (
        <p id={errorId} className="mt-1 text-[10px] text-bad" role="alert">
          {jsonError}
        </p>
      ) : null}
    </Field>
  );
}

/** Depth-first outline order, with each block's sibling position read on the same walk. */
export function flattenBlockTree(root: BlockNode[]): FlatBlockEntry[] {
  const out: FlatBlockEntry[] = [];
  const visit = (nodes: BlockNode[], depth: number) => {
    nodes.forEach((node, index) => {
      out.push({ node, depth, index, siblingCount: nodes.length });
      if (node.children?.length) visit(node.children, depth + 1);
    });
  };
  visit(root, 0);
  return out;
}

export function findBlockInRoot(root: BlockNode[], blockId: string): BlockNode | null {
  for (const node of root) {
    if (node.id === blockId) return node;
    if (node.children?.length) {
      const found = findBlockInRoot(node.children, blockId);
      if (found) return found;
    }
  }
  return null;
}

export function addChildBlock(
  root: BlockNode[],
  containerId: string,
  child: BlockNode,
): BlockNode[] {
  return root.map((node) => {
    if (node.id === containerId) {
      return { ...node, children: [...(node.children ?? []), child] };
    }
    if (node.children?.length) {
      return { ...node, children: addChildBlock(node.children, containerId, child) };
    }
    return node;
  });
}

/**
 * Splice `node` in directly after `afterId`, at whatever depth `afterId` lives.
 * Returns `root` untouched when `afterId` is absent, so callers decide the
 * fallback (append at the end) rather than silently losing the block.
 */
export function insertAfterBlock(root: BlockNode[], afterId: string, node: BlockNode): BlockNode[] {
  const idx = root.findIndex((n) => n.id === afterId);
  if (idx >= 0) {
    const copy = [...root];
    copy.splice(idx + 1, 0, node);
    return copy;
  }
  return root.map((n) =>
    n.children?.length ? { ...n, children: insertAfterBlock(n.children, afterId, node) } : n,
  );
}

export function patchBlockInRoot(
  root: BlockNode[],
  blockId: string,
  patch: Record<string, unknown>,
  replace = false,
): BlockNode[] {
  return updateBlockData(root, blockId, patch, replace);
}

export function removeBlockFromRoot(root: BlockNode[], blockId: string): BlockNode[] {
  return root
    .filter((n) => n.id !== blockId)
    .map((n) =>
      n.children?.length ? { ...n, children: removeBlockFromRoot(n.children, blockId) } : n,
    );
}

export function moveBlockInRoot(
  root: BlockNode[],
  blockId: string,
  direction: -1 | 1,
): BlockNode[] {
  const idx = root.findIndex((n) => n.id === blockId);
  if (idx >= 0) {
    const next = idx + direction;
    if (next < 0 || next >= root.length) return root;
    const copy = [...root];
    const [item] = copy.splice(idx, 1);
    copy.splice(next, 0, item!);
    return copy;
  }
  return root.map((n) =>
    n.children?.length ? { ...n, children: moveBlockInRoot(n.children, blockId, direction) } : n,
  );
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Block content is the editable's innerHTML: the text `a < b && c` is stored as
 * `a &lt; b &amp;&amp; c`. Page fields hold the text, so page values go in
 * escaped and come out parsed.
 */
function stripInlineTags(raw: string): string {
  const html = raw.replace(/<br\s*\/?>/gi, '\n');
  return (new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '')
    .replace(/\u00a0/g, ' ')
    .trim();
}

function preservedNodeSummary(node: BlockNode): string {
  switch (node.pluginId) {
    case 'cta':
      return String(node.data.heading ?? node.data.label ?? 'Call to action');
    case 'faq': {
      const count = Array.isArray(node.data.items) ? node.data.items.length : 0;
      return `FAQ (${count} ${count === 1 ? 'question' : 'questions'})`;
    }
    case 'featureGrid': {
      const count = Array.isArray(node.data.items) ? node.data.items.length : 0;
      return `Feature grid (${count} ${count === 1 ? 'feature' : 'features'})`;
    }
    case 'container': {
      const count = node.children?.length ?? 0;
      return `Container (${count} ${count === 1 ? 'block' : 'blocks'})`;
    }
    default:
      return `${node.pluginId} block`;
  }
}

/**
 * Converts a page's `BlockNode[]` root into a `BlockEditor` JSON document so an
 * operator can compose or edit an entire page inside `BlockNotesEditor` without
 * losing structured page blocks (`hero`, `cta`, `faq`, `featureGrid`, `container`).
 */
export function pageNodesToBlockEditorJson(root: readonly BlockNode[]): string {
  const blocks = [];
  for (const node of root) {
    if (node.pluginId === 'hero') {
      blocks.push(
        createBlock(BLOCK_TYPES.HEADING_1, escapeHtml(String(node.data.title ?? 'Headline')), {
          pagePluginId: 'hero',
          pageNodeId: node.id,
          preservedPageData: node.data,
          subtitle: String(node.data.subtitle ?? ''),
          ctaLabel: String(node.data.ctaLabel ?? ''),
          ctaHref: String(node.data.ctaHref ?? '/'),
        }),
      );
      continue;
    }
    if (node.pluginId === 'text') {
      const group =
        typeof node.data.blocksJson === 'string' && node.data.blocksJson.trim()
          ? blocksFromJson(node.data.blocksJson)
          : blocksFromJson(blocksJsonFromPlain(String(node.data.body ?? '')));
      // The section's first block carries its node id back, so editing keeps it.
      const [first, ...rest] = group;
      if (first) blocks.push({ ...first, props: { ...first.props, pageNodeId: node.id } }, ...rest);
      continue;
    }
    if (node.pluginId === 'codeSnippet') {
      blocks.push(
        createBlock(BLOCK_TYPES.CODE, escapeHtml(String(node.data.code ?? '')), {
          language: String(node.data.language ?? 'javascript'),
          pageNodeId: node.id,
        }),
      );
      continue;
    }
    if (node.pluginId === 'image') {
      blocks.push(
        createBlock(BLOCK_TYPES.IMAGE, escapeHtml(String(node.data.alt ?? '')), {
          url: String(node.data.src ?? ''),
          alt: String(node.data.alt ?? ''),
          pageNodeId: node.id,
        }),
      );
      continue;
    }
    blocks.push(
      createBlock(BLOCK_TYPES.CALLOUT, escapeHtml(preservedNodeSummary(node)), {
        pagePluginId: node.pluginId,
        pageNodeId: node.id,
        preservedPageNode: node,
      }),
    );
  }
  if (blocks.length === 0) {
    blocks.push(createBlock(BLOCK_TYPES.PARAGRAPH, ''));
  }
  return JSON.stringify(blocks);
}

/**
 * Converts a `BlockEditor` JSON document into valid page `BlockNode[]` nodes,
 * preserving structured `hero`, `cta`, `faq`, `featureGrid`, `container`, and
 * custom plugin blocks alongside `text`, `codeSnippet`, and `image` blocks.
 */
export function blockEditorJsonToPageNodes(
  json: string,
  makeId: (pluginId: string) => string = (pluginId) =>
    `${pluginId}-${Math.random().toString(36).slice(2, 9)}`,
): BlockNode[] {
  const editorBlocks = blocksFromJson(json);
  const nodes: BlockNode[] = [];
  let textBuffer: typeof editorBlocks = [];
  // A duplicated hero or preserved block carries its original's node ids, and
  // the server refuses a page that holds one id twice.
  const usedIds = new Set<string>();
  const claimId = (id: string, pluginId: string): string => {
    const base = id && !usedIds.has(id) ? id : makeId(pluginId);
    let next = base;
    for (let n = 2; usedIds.has(next); n += 1) next = `${base}-${n}`;
    usedIds.add(next);
    return next;
  };
  // A section's node id: the one it was loaded with, or one made from its first
  // editor block's id. Minting a new one on every change churned the ids (and
  // the inspector's selection) with each keystroke.
  const nodeIdOf = (block: (typeof editorBlocks)[number] | undefined, pluginId: string) => {
    const loaded = block?.props?.pageNodeId;
    if (typeof loaded === 'string' && loaded) return loaded;
    return block?.id ? `${pluginId}-${block.id}` : '';
  };
  const withUniqueIds = (node: BlockNode): BlockNode => ({
    ...node,
    id: claimId(node.id, node.pluginId),
    ...(node.children ? { children: node.children.map(withUniqueIds) } : {}),
  });

  const flushTextBuffer = () => {
    if (textBuffer.length === 0) return;
    const owner = textBuffer.find((block) => typeof block.props?.pageNodeId === 'string');
    const serialized = JSON.stringify(
      textBuffer.map((block) => {
        if (!block.props || !('pageNodeId' in block.props)) return block;
        const { pageNodeId: _nodeId, ...props } = block.props;
        return { ...block, props };
      }),
    );
    const body = plainTextFromBlocks(serialized);
    nodes.push({
      id: claimId(nodeIdOf(owner ?? textBuffer[0], 'text'), 'text'),
      pluginId: 'text',
      data: {
        body: body || 'Content section',
        blocksJson: serialized,
      },
    });
    textBuffer = [];
  };

  for (const block of editorBlocks) {
    if (block.props?.pagePluginId === 'hero') {
      flushTextBuffer();
      const preservedData =
        block.props.preservedPageData && typeof block.props.preservedPageData === 'object'
          ? (block.props.preservedPageData as Record<string, unknown>)
          : {};
      const nodeId = claimId(
        typeof block.props.pageNodeId === 'string' ? block.props.pageNodeId : '',
        'hero',
      );
      nodes.push({
        id: nodeId,
        pluginId: 'hero',
        data: {
          ...preservedData,
          title: stripInlineTags(block.content || '') || String(preservedData.title ?? 'Headline'),
          subtitle: String(block.props?.subtitle ?? preservedData.subtitle ?? ''),
          ctaLabel: String(block.props?.ctaLabel ?? preservedData.ctaLabel ?? ''),
          ctaHref: String(block.props?.ctaHref ?? preservedData.ctaHref ?? '/'),
        },
      });
      continue;
    }
    if (block.props?.preservedPageNode && typeof block.props.preservedPageNode === 'object') {
      flushTextBuffer();
      const preserved = block.props.preservedPageNode as BlockNode;
      const pluginId = preserved.pluginId || String(block.props.pagePluginId ?? 'custom');
      const nextData =
        pluginId === 'cta' && stripInlineTags(block.content || '')
          ? { ...preserved.data, heading: stripInlineTags(block.content || '') }
          : { ...preserved.data };
      nodes.push(withUniqueIds({ ...preserved, pluginId, data: nextData }));
      continue;
    }
    if (block.type === BLOCK_TYPES.CODE) {
      flushTextBuffer();
      nodes.push({
        id: claimId(nodeIdOf(block, 'codeSnippet'), 'codeSnippet'),
        pluginId: 'codeSnippet',
        data: {
          language: String(block.props?.language ?? 'text'),
          code: stripInlineTags(block.content || ''),
        },
      });
      continue;
    }
    if (block.type === BLOCK_TYPES.IMAGE && block.props?.url) {
      flushTextBuffer();
      nodes.push({
        id: claimId(nodeIdOf(block, 'image'), 'image'),
        pluginId: 'image',
        data: {
          src: String(block.props.url),
          alt: stripInlineTags(block.content || '') || String(block.props?.alt ?? 'Illustration'),
        },
      });
      continue;
    }
    textBuffer.push(block);
  }
  flushTextBuffer();

  return nodes;
}

/**
 * The whole page in one block editor. The editor keeps its own document: the
 * page is rebuilt from it on every change, and rebuilding the document from
 * that page again (new block ids each time) remounted the block being typed
 * in. It is rebuilt only when the page changes from elsewhere.
 */
export function PageBlockComposer({
  root,
  readOnly,
  makeId,
  onChange,
}: {
  root: BlockNode[];
  readOnly: boolean;
  makeId: (pluginId: string) => string;
  onChange: (root: BlockNode[]) => void;
}) {
  const [json, setJson] = useState(() => pageNodesToBlockEditorJson(root));
  const emittedRef = useRef(root);

  useEffect(() => {
    if (root === emittedRef.current) return;
    emittedRef.current = root;
    setJson(pageNodesToBlockEditorJson(root));
  }, [root]);

  return (
    <BlockNotesEditor
      value={json}
      readOnly={readOnly}
      flushOnBlur
      onChange={(nextJson) => {
        const nextRoot = blockEditorJsonToPageNodes(nextJson, makeId);
        emittedRef.current = nextRoot;
        setJson(nextJson);
        onChange(nextRoot);
      }}
    />
  );
}
