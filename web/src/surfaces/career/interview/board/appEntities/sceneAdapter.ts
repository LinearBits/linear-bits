/**
 * Scene Book spreads: one problem's illustrated spread in the Scene Book. The
 * book index (21 KB) loads on first use; the spread's prose never does — the
 * card shows the topic masthead, the problem's label and its approved scene.
 * The spread is as open as its problem, so the problem's verdict gates it.
 */
import { BookImageIcon } from 'lucide-react';
import { getLiveCatalog } from '@/content/catalogStore';
import { publicProblemPreviewAsset } from '@/content/publicProblemPreviewAssets';
import { memoryHubPath } from '@/lib/navigation/memoryHubRoute';
import { parseSceneHash, sceneHashBody } from '@/lib/navigation/sceneRoute';
import type { AppEntityAdapter } from './appEntityTypes';
import { humanizeId, rankByText } from './appEntityText';

const loadBook = () =>
  Promise.all([
    import('@/surfaces/learning/learn/scenes/sceneBookIndex'),
    import('@/surfaces/learning/learn/scenes/sceneBookTopicMeta'),
  ]).then(([index, meta]) => ({ ...index, ...meta }));

export const sceneAdapter: AppEntityAdapter = {
  type: 'scene',
  label: 'Scene',
  icon: BookImageIcon,
  color: 'mint',
  load: async (id) => {
    const book = await loadBook();
    const entry = book.resolveSceneBookProblemId(id);
    if (!entry) return null;
    const topicId = book.SCENE_BOOK_TOPIC_BY_PROBLEM[entry];
    const topic = book.SCENE_BOOK_TOPIC_META.find((meta) => meta.id === topicId);
    const item = getLiveCatalog().getItem(id) ?? getLiveCatalog().getItem(entry);
    return {
      view: {
        title: item?.title ?? humanizeId(entry),
        subtitle: topic ? `Scene Book · ${topic.title}` : 'Scene Book',
        blurb: topic?.blurb,
        facts: [item?.difficulty ?? '', ...(item?.tags.slice(0, 2) ?? [])].filter(Boolean),
        thumb: publicProblemPreviewAsset(item?.id ?? entry)?.imageUrl,
      },
      gate: item ? { type: 'catalog', itemId: item.id } : { type: 'open' },
    };
  },
  href: (id) => {
    const body = sceneHashBody(id);
    return body ? `${memoryHubPath('rooms')}#${body}` : memoryHubPath('rooms');
  },
  search: async (query, limit) => {
    const book = await loadBook();
    const catalog = getLiveCatalog();
    const entries = book.SCENE_BOOK_PROBLEM_INDEX.map((id) => ({
      id,
      title: catalog.getItem(id)?.title ?? humanizeId(id),
      topic: book.SCENE_BOOK_TOPIC_BY_PROBLEM[id] ?? '',
    }));
    return rankByText(entries, query, (entry) => [entry.title, entry.topic], limit).map(
      (entry) => ({
        type: 'scene' as const,
        id: entry.id,
        title: entry.title,
        detail: `Scene Book · ${humanizeId(entry.topic)}`,
      }),
    );
  },
  // `/learn/scenes#p/{problemId}`
  parseUrl: (url) => parseSceneHash(url.hash, url.pathname)?.problemId ?? null,
};
