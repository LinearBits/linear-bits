import type { NotebookQuizQuestion } from '@/lib/quiz/toNotebookQuizQuestions';

export type { NotebookQuizQuestion };

export type NotebookTone = 'pink' | 'blue' | 'orange' | 'green' | 'purple';

export type NotebookAnatomyLine = {
  code: string;
  note?: string;
  tone?: NotebookTone;
};

export type NotebookComicPanel = {
  speaker: 'a' | 'b';
  mood: 'happy' | 'smug' | 'worried';
  code: string;
  output: string;
  bubble: string;
};

export type NotebookLessonContent = {
  definition?: {
    keyword: string;
    examples: string[];
  };
  anatomy?: {
    title: string;
    lines: NotebookAnatomyLine[];
    caption: string;
  };
  nestedCircles?: {
    title: string;
    outer: string;
    chain: string[];
    aside: string;
    caption: string;
  };
  verbFlow?: {
    title: string;
    format: string;
    verbs: { verb: string; value: string; render: string; tone: NotebookTone }[];
    output: string;
    caption: string;
  };
  comic?: {
    title: string;
    panels: NotebookComicPanel[];
  };
  quiz?: {
    questions: NotebookQuizQuestion[];
  };
};
