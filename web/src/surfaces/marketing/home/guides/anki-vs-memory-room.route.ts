import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'anki-vs-memory-room',
  path: '/anki-vs-memory-room',
  label: 'Anki vs. Memory Rooms',
  title: 'Anki vs. Memory Rooms for coding interviews',
  load: () => import('./GuidePage').then((m) => ({ default: m.AnkiVsMemoryRoomPage })),
  analytics: 'guide',
  chrome: { sidebar: false, tabs: false, marketing: true },
  seo: {
    index: {
      key: 'anki-vs-memory-room',
      title: pageTitle('Anki vs memory rooms for coding interviews'),
      description:
        'Compare Anki flashcards and Memory Rooms with a Two Sum example. Practice explaining the lookup and writing the solution from memory.',
      summary: 'How to combine flashcards, visual clues and coding practice.',
      changefreq: 'monthly',
      priority: 0.7,
      section: 'product',
    },
  },
});
