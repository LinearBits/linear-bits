/**
 * The study canvas's Similarity tab: one page holding the similarity tree
 * (`similarityTree`), seeded with the canvas's own problem as its root card.
 */
import * as Y from 'yjs';
import { addIdeaNote, IDEA_NOTE_LIMIT, ideaBoardMaps } from './ideaBoardDocument';
import { DEFAULT_PAGE_ID, IDEA_PAGE_LIMIT, ideaPagesMap, readIdeaPages } from './ideaBoardPages';
import { FAMILY_PROBLEMS, SIMILARITY_PAGE } from './problemCanvasFamilyIds';
import { TREE_NODE_SIZE, relinkTreeChildren, treeNodeId } from './similarityTree';

type CatalogLookup = (id: string) => { title: string } | undefined;

const SIMILARITY_TITLE = 'Similarity';

function writePage(doc: Y.Doc, id: string, title: string, order: number): void {
  const map = ideaPagesMap(doc);
  let page = map.get(id);
  if (!(page instanceof Y.Map)) {
    page = new Y.Map<unknown>();
    map.set(id, page);
  }
  page.set('title', title);
  page.set('order', order);
  if (page.get('deleted') === true) page.delete('deleted');
}

/**
 * Make sure the canvas has its Similarity tab and the tree's root card (the
 * canvas's problem). Returns an error to show, or null.
 */
export function ensureProblemCanvasSimilarityTab(
  doc: Y.Doc,
  itemId: string,
  getItem: CatalogLookup,
  onChanged?: () => void,
): string | null {
  const maps = ideaBoardMaps(doc);
  const pages = readIdeaPages(doc);
  const rootId = treeNodeId(itemId);
  const hasPage = pages.some((page) => page.id === SIMILARITY_PAGE);
  const needsRoot = !maps.notes.has(rootId);
  if (hasPage && !needsRoot) return null;
  if (!hasPage && pages.length + 1 > IDEA_PAGE_LIMIT)
    return 'Not enough page slots for the Similarity tab';
  if (needsRoot && maps.notes.size >= IDEA_NOTE_LIMIT)
    return 'Not enough card slots for the Similarity tab';

  const title =
    getItem(itemId)?.title ?? FAMILY_PROBLEMS.find((entry) => entry.id === itemId)?.title ?? itemId;
  doc.transact(() => {
    if (!hasPage) {
      const first = pages.find((page) => page.id !== SIMILARITY_PAGE);
      if (first) writePage(doc, first.id, first.title, 0);
      else writePage(doc, DEFAULT_PAGE_ID, 'Page 1', 0);
      writePage(doc, SIMILARITY_PAGE, SIMILARITY_TITLE, 1);
    }
    if (needsRoot) {
      const id = addIdeaNote(
        doc,
        { x: 0, y: 0 },
        'Study canvas',
        null,
        {
          kind: 'problem-tree',
          title: title.slice(0, 100),
          referenceId: itemId,
          color: 'rose',
          width: TREE_NODE_SIZE.width,
          height: TREE_NODE_SIZE.height,
          meta: { treeRoot: true },
        },
        rootId,
      );
      if (id) {
        maps.notes.get(id)?.set('page', SIMILARITY_PAGE);
        relinkTreeChildren(doc, id);
      }
    }
  }, 'problem-canvas-family-tabs');
  onChanged?.();
  return null;
}
