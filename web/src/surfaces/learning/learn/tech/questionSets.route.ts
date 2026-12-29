import { defineRoute } from '@linearbits/sdk';

export default defineRoute({
  id: 'question-sets',
  path: '/learn/questions',
  label: 'Interview questions',
  title: 'Interview questions',
  load: () => import('./SharedQuestionsPage'),
  flags: { keys: ['tech'], feature: 'Interview questions' },
  disabledRedirect: 'library',
  core: 'tech',
  analytics: 'question_sets',
  chrome: { sidebar: 'immersive' },
  seo: { disallow: 'Shared interview questions and private responses' },
});
