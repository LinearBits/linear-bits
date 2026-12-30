import { useEffect, useRef, useState } from 'react';
import type { BlockNode } from '@linearbits/shared/blocks/types';
import { TiptapBlockNotesEditor } from '@/components/shared/TiptapBlockEditor';
import { Field, inputCls } from '@admin/shell/forms/adminFormUi';
import {
  FaqEditor,
  FeatureGridEditor,
  RawJsonBlockEditor,
  TextBlockDataEditor,
  type FaqItem,
  type FeatureItem,
} from './BlockFieldEditors';
import { blockEditorJsonToPageNodes, pageNodesToBlockEditorJson } from './blockEditorSerialize';
import {
  addChildBlock,
  findBlockInRoot,
  flattenBlockTree,
  insertAfterBlock,
  moveBlockInRoot,
  patchBlockInRoot,
  removeBlockFromRoot,
} from './blockTreeOps';

export {
  addChildBlock,
  blockEditorJsonToPageNodes,
  findBlockInRoot,
  flattenBlockTree,
  insertAfterBlock,
  moveBlockInRoot,
  pageNodesToBlockEditorJson,
  patchBlockInRoot,
  removeBlockFromRoot,
};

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
    <TiptapBlockNotesEditor
      value={json}
      readOnly={readOnly}
      flushOnBlur
      ariaLabel="Block editor"
      onChange={(nextJson) => {
        const nextRoot = blockEditorJsonToPageNodes(nextJson, makeId);
        emittedRef.current = nextRoot;
        setJson(nextJson);
        onChange(nextRoot);
      }}
    />
  );
}
