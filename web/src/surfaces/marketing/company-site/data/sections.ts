export interface Step {
  id: string;
  title: string;
  body: string;
}

export const STEPS: Step[] = [
  {
    id: 's1',
    title: 'Choose a role',
    body: 'Save a job in Linear Jobs. Look for the languages, systems, and skills the team uses.',
  },
  {
    id: 's2',
    title: 'Practice a likely question',
    body: 'Pick a related problem in LinearBits Learn. Step through the solution, then close your notes and explain why it works.',
  },
  {
    id: 's3',
    title: 'Prepare for the next round',
    body: 'Track the interview in Pipeline. Revisit the problems you found difficult and try solving them from memory.',
  },
];

export interface Faq {
  q: string;
  a: string;
}

export const FAQ: Faq[] = [
  {
    q: 'What can I do for free?',
    a: 'In LinearBits Learn, you can study lessons, explore Memory Rooms, and solve Easy problems. Your progress stays in this browser. In Linear Jobs, you can search for jobs and manage your applications.',
  },
  {
    q: 'What does Pro include?',
    a: 'Pro syncs your progress across devices and includes AI coaching and access to Medium and Hard problems in LinearBits Learn. In Linear Jobs, AI Apply lets you review matches first or submit applications automatically within your plan limits.',
  },
  {
    q: 'How do Memory Rooms work?',
    a: 'A Memory Room shows how an algorithm works through a visual scene. Walk through the steps, then use the scene to recall the solution as you write the code.',
  },
  {
    q: 'Is Linear ERP included in Pro?',
    a: 'No. You can use the same LinearBits account, but Linear ERP has its own workspace and subscription for business operations.',
  },
  {
    q: 'Does LinearBits sell my data?',
    a: 'No. We do not sell your personal data.',
  },
];
