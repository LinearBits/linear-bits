import { UsersIcon } from 'lucide-react';
import { boardCapacity, sentence } from '../facts';
import { defineProFeature } from '../types';

export const liveBoards = defineProFeature({
  id: 'live-boards',
  group: 'career',
  icon: UsersIcon,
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
    )}.`,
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
    'Open Collaboration, name a board and choose Create board.',
    'Choose Copy invite link and send it to your guests.',
    'Draw, write and chat through the problem together.',
  ],
  open: { page: 'interviews', label: 'Open Collaboration' },
});
