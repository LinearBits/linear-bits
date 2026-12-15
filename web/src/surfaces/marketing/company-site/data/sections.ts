export interface Step {
  id: string;
  title: string;
  body: string;
}

export const STEPS: Step[] = [
  {
    id: 's1',
    title: 'Pick your interview tracks',
    body: 'Start with Data Structures, System Design, the 160-skill Full-Stack Tech Hub, or Company Loops calibrated to your target role.',
  },
  {
    id: 's2',
    title: 'Lock it in with Memory System',
    body: 'Walk visual Memory Rooms, explore Big O City, and rebuild solutions from recall on a spaced schedule — free to begin, no card required.',
  },
  {
    id: 's3',
    title: 'Turn prep into offers',
    body: 'Move straight into Job Search, ATS Résumés, Cover Letters, and Interview Pipeline — while Linear ERP stays cleanly separate at /erp.',
  },
];

export interface Faq {
  q: string;
  a: string;
}

export const FAQ: Faq[] = [
  {
    q: 'What is included for free?',
    a: 'All Easy coding problems, core lessons, topic checkpoints, interactive Memory Rooms, Big O City exploration, and starter Job Search & résumé tools stay free — no card required.',
  },
  {
    q: 'How does Tech Prep Pro billing work?',
    a: 'One unified Pro subscription ($7/wk, $17/mo, or $79/yr via Stripe checkout) unlocks every Medium and Hard coding problem, Full-Stack practice sets, cloud sync, AI coaching, Collaboration boards, and managed AI Apply across Learn and Career tools.',
  },
  {
    q: 'What is the Full-Stack Tech Hub?',
    a: 'Available at linearbits.com/learn/tech, it covers 160+ topics across Frontend, Backend, Databases, Infrastructure, and AI/ML with 800 flashcards, 30-second TL;DR theory drills, 16 tech comparisons, 8 reference stacks, and an ADR builder.',
  },
  {
    q: 'Why is Linear ERP separate at /erp?',
    a: 'Linear ERP is our independent business suite (Point of Sale, Inventory, Purchasing, Accounting & Finance, and HR starting at $5/mo). Keeping it at /erp means technical interview prep on linearbits.com stays clean and focused while sharing the same LinearBits account.',
  },
  {
    q: 'Do you sell my data?',
    a: 'Never. Your learning history, résumés, job pipeline, and business records stay private by default, and we never run a data-brokerage business.',
  },
];
