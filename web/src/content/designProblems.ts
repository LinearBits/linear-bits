import designProblems from '@linearbits/course-design/problem-atlas';

export type DesignLayout = 'pipeline' | 'tree' | 'balance' | 'cycle' | 'fanout' | 'grid';

type DesignIllustration =
  | 'interval'
  | 'tree'
  | 'grid'
  | 'balance'
  | 'cycle'
  | 'stream'
  | 'server'
  | 'snapshot';

type DesignAccent = 'blue' | 'violet' | 'amber' | 'mint' | 'pink';

export type DesignProblem = {
  id: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  family: string;
  layout: DesignLayout;
  illustration: DesignIllustration;
  accent: DesignAccent;
  labels: readonly [string, string, string, string, string, string];
};

export const DESIGN_PROBLEMS = designProblems as unknown as readonly DesignProblem[];
