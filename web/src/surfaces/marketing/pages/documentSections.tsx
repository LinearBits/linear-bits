import type { BlockNode } from '@linearbits/shared/blocks/types';
import type { DocumentSection } from '@linearbits/design/ui/DocumentReader';
import { LEGAL_PAGE_LIST } from '@/lib/navigation/legalPages';

const DOCUMENTS = new Set(['help', 'subprocessors', ...LEGAL_PAGE_LIST.map(({ slug }) => slug)]);

export function documentSections(slug: string, nodes: readonly BlockNode[]) {
  if (!DOCUMENTS.has(slug) || nodes.length === 0) return null;
  const introduction = [];
  const sections: DocumentSection[] = [];
  const ids = new Set<string>();
  for (const node of nodes) {
    if (
      node.pluginId !== 'text' ||
      node.children?.length ||
      node.data?.blocksJson ||
      typeof node.data?.body !== 'string' ||
      !node.id ||
      ids.has(node.id)
    )
      return null;
    ids.add(node.id);
    const body = node.data.body;
    const heading =
      !node.id.endsWith('-intro') && /^([^\r\n]{1,110})\r?\n[ \t]*\r?\n([\s\S]+)$/.exec(body);
    if (!heading || !heading[1]?.trim()) {
      if (sections.length) return null;
      introduction.push(
        <p className="whitespace-pre-wrap leading-7 text-foreground-light" key={node.id}>
          {body}
        </p>,
      );
      continue;
    }
    sections.push({
      id: `section-${node.id}`,
      title: heading[1],
      content: <p className="whitespace-pre-wrap leading-7 text-foreground-light">{heading[2]}</p>,
    });
  }
  return sections.length ? { introduction, sections } : null;
}
