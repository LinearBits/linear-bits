import type { BlockNode } from '@linearbits/shared/blocks/types';
import {
  BLOCK_TYPES,
  blocksFromJson,
  blocksJsonFromPlain,
  createBlock,
  plainTextFromBlocks,
} from '@/components/shared/tiptapBlockCompat';
import { escapeHtml } from '@/lib/utils/escapeHtml';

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
        preservedSummary: preservedNodeSummary(node),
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
        body,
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
      const parsedContent = stripInlineTags(block.content || '');
      const initialSummary =
        typeof block.props.preservedSummary === 'string'
          ? block.props.preservedSummary
          : preservedNodeSummary(preserved);
      const nextData =
        pluginId === 'cta' && parsedContent !== initialSummary
          ? { ...preserved.data, heading: parsedContent }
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
