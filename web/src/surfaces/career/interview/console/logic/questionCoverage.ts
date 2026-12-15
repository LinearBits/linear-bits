import type { InterviewQuestion, QuestionCategory } from '@/platform/api/interviewApi';

interface CategoryCoverage {
  category: QuestionCategory;
  total: number;
  asked: number;
}

export interface Coverage {
  total: number;
  asked: number;
  pending: number;
  percent: number;
  byCategory: CategoryCoverage[];
  pendingQuestions: InterviewQuestion[];
}

export function computeCoverage(questions: InterviewQuestion[]): Coverage {
  const total = questions.length;
  const asked = questions.reduce((count, q) => (q.asked ? count + 1 : count), 0);
  const pending = total - asked;
  const percent = total === 0 ? 0 : Math.round((asked / total) * 100);

  const groups = new Map<QuestionCategory, CategoryCoverage>();
  for (const q of questions) {
    const entry = groups.get(q.category);
    if (entry) {
      entry.total += 1;
      if (q.asked) entry.asked += 1;
    } else {
      groups.set(q.category, {
        category: q.category,
        total: 1,
        asked: q.asked ? 1 : 0,
      });
    }
  }

  const byCategory = Array.from(groups.values()).sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return a.category < b.category ? -1 : a.category > b.category ? 1 : 0;
  });

  const pendingQuestions = questions.filter((q) => !q.asked);

  return { total, asked, pending, percent, byCategory, pendingQuestions };
}
