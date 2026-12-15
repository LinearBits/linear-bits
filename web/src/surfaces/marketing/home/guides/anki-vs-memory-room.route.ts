import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'anki-vs-memory-room',
  path: '/anki-vs-memory-room',
  label: 'Anki vs a room',
  title: 'Anki vs a memory room for DSA',
  load: () => import('./GuidePage').then((m) => ({ default: m.AnkiVsMemoryRoomPage })),
  analytics: 'guide',
  chrome: { sidebar: false, tabs: false, marketing: true },
  seo: {
    index: {
      key: 'anki-vs-memory-room',
      title: pageTitle('Anki vs a memory room'),
      description:
        'A card can name a pattern. A memory room makes you write the move notes-away, on the same spacing ladder you already trust.',
      summary:
        'FSRS schedules when to ask. A LinearBits room is the cue and the rebuild. Keep cards for names; put algorithm moves in a room you can walk.',
      changefreq: 'monthly',
      priority: 0.7,
      section: 'product',
    },
  },
});
