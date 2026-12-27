import type { TemplateVariable } from '@linearbits/shared/templates';

const answers = (...values: readonly string[]) => values.map((value) => ({ value }));

export const TOPIC: TemplateVariable = {
  key: 'topic',
  label: 'Topic',
  placeholder: 'binary search on a rotated array',
  sources: ['lesson'],
};

export const PROBLEM: TemplateVariable = {
  key: 'problem',
  label: 'Problem',
  placeholder: 'Longest Substring Without Repeating Characters',
  sources: ['lesson'],
};

export const LANGUAGE: TemplateVariable = {
  key: 'language',
  label: 'Language',
  type: 'choice',
  defaultValue: 'Java',
  remember: true,
  options: answers(
    'Java',
    'Python',
    'Go',
    'TypeScript',
    'JavaScript',
    'C++',
    'C#',
    'Kotlin',
    'Rust',
    'SQL',
  ),
};

export const DIFFICULTY: TemplateVariable = {
  key: 'difficulty',
  label: 'Difficulty',
  type: 'choice',
  defaultValue: 'medium',
  options: [
    { value: 'easy', label: 'Easy' },
    { value: 'medium', label: 'Medium' },
    { value: 'hard', label: 'Hard' },
  ],
};

export const GOAL: TemplateVariable = {
  key: 'goal',
  label: 'Goal',
  placeholder: 'pass a backend interview in six weeks',
  remember: true,
  options: answers(
    'pass a coding interview',
    'understand it well enough to teach it',
    'use it at work this week',
    'finish my course',
  ),
};

export const LEVEL: TemplateVariable = {
  key: 'level',
  label: 'What you know already',
  type: 'choice',
  defaultValue: 'some',
  options: [
    { value: 'none', label: 'New to it' },
    { value: 'some', label: 'Know the basics' },
    { value: 'most', label: 'Use it often' },
  ],
};

export const CODE: TemplateVariable = {
  key: 'code',
  label: 'Your code',
  type: 'longText',
  placeholder: 'Paste the function you are working on',
};

export const minutes = (defaultValue: string): TemplateVariable => ({
  key: 'minutes',
  label: 'Minutes',
  type: 'number',
  defaultValue,
  options: answers('15', '30', '45', '60'),
});

export const TONE: TemplateVariable = {
  key: 'tone',
  label: 'Tone',
  type: 'choice',
  defaultValue: 'friendly',
  options: [
    { value: 'friendly', label: 'Friendly' },
    { value: 'formal', label: 'Formal' },
    { value: 'direct', label: 'Direct' },
  ],
};

export const ROLE: TemplateVariable = {
  key: 'role',
  label: 'Role',
  placeholder: 'Senior Backend Engineer',
};

export const COMPANY: TemplateVariable = {
  key: 'company',
  label: 'Company',
  placeholder: 'Northwind',
};
