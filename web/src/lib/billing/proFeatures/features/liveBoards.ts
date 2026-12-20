import { Users } from 'lucide-react';
import { boardCapacity, sentence } from '../facts';
import { defineProFeature } from '../types';

export const liveBoards = defineProFeature({
  id: 'live-boards',
  group: 'career',
  icon: Users,
  title: 'Live boards',
  tagline: 'Practice interviews with other people on a shared canvas.',
  entitlement: { kind: 'allowance', meter: 'interview_boards' },
  free: (facts) => {
    const capacity = boardCapacity(facts.free('interview_boards'), facts.free('board_guests'));
    return capacity ? `${sentence(capacity)}.` : 'A live board to practice with others.';
  },
  pro: (facts) =>
    `${sentence(
      boardCapacity(facts.pro('interview_boards'), facts.pro('board_guests')) ??
        'more live boards and guests',
    )}. Saved Study Canvas versions are in pilot.`,
  details: [
    {
      title: 'More boards at once',
      body: 'Keep a board for each study partner or interview without closing the last one.',
    },
    {
      title: 'Room for a panel',
      body: 'Invite more guests to a board for group practice.',
    },
  ],
  steps: [
    'Open Interviews and create a board.',
    'Share the invite link with your guests.',
    'Draw, write and talk through the problem together.',
  ],
  open: { page: 'interviews', label: 'Open Interviews' },
});
