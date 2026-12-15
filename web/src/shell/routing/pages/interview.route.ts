import { defineRoute } from '@linearbits/sdk';

/**
 * The standalone live interview canvas: its own page so entry points can open it in a separate
 * browser tab. Both the interview product switch and the canvas toggle must be on.
 */
export default defineRoute({
  id: 'interview',
  path: '/interview',
  label: 'Collaboration board',
  load: () => import('./InterviewCanvasRoute').then((m) => ({ default: m.InterviewCanvasRoute })),
  eager: true,
  redirects: [{ from: '/ideas' }, { from: '/board' }],
  flags: { keys: ['interview', 'interview_canvas'], feature: 'Interview canvas' },
  plan: { feature: 'canvas', wall: false },
  sync: true,
  core: 'interview',
  analytics: 'interview_canvas',
  chrome: { sidebar: false },
  seo: {
    disallow: [
      { reason: 'live interview canvas — session workspace' },
      { path: '/ideas', reason: 'legacy alias of the interview ideas board' },
      { path: '/board', reason: 'legacy alias of the interview ideas board' },
    ],
  },
});
