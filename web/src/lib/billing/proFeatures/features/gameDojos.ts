import { Gamepad2Icon } from 'lucide-react';
import { defineProFeature } from '../types';

export const gameDojos = defineProFeature({
  id: 'game-dojos',
  group: 'practice',
  icon: Gamepad2Icon,
  title: 'Game Dojos',
  tagline: 'Play short pattern games until you recognize the move under pressure.',
  entitlement: { kind: 'flag', key: 'games' },
  free: 'Memory Rooms, quizzes and every written lesson.',
  pro: 'Every Game Dojo, including the games built for most problems.',
  details: [
    {
      title: 'One pattern at a time',
      body: 'Each game drills a single algorithm move with a clear win condition.',
    },
    {
      title: 'Inside the problem',
      body: 'Where a problem has its own game, play it from the problem’s page, before or after you solve it.',
    },
    {
      title: 'Saved results',
      body: 'Your results save to your account with the rest of your learning.',
    },
  ],
  steps: [
    'Open Game Dojos and pick a pattern.',
    'Play a round and read the results.',
    'Solve a problem that uses the same move.',
  ],
  open: { page: 'dojo', label: 'Open Game Dojos' },
});
