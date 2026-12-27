import { countLabel } from '@/lib/utils/plural';

/** English copy for the Planning Poker stage. The games locale stays in the arcade. */

const band = (label: string, blurb: string, example: string) => ({ label, blurb, example });

export const pokerStrings = {
  title: 'Planning Poker',
  backlog: 'Backlog',
  showBacklog: 'Show backlog',
  hideBacklog: 'Hide backlog',
  addStory: 'Add story',
  storyPlaceholder: 'Story title or ticket #…',
  noStories: 'No stories yet — add one to start estimating.',
  currentStory: 'Now estimating',
  noActiveStory: 'Pick a story to estimate',
  storiesEstimated: (done: number, total: number) => `${done} / ${total} estimated`,
  removeStory: 'Remove',
  editStory: 'Rename',
  save: 'Save',
  cancel: 'Cancel',
  clearEstimate: 'Clear',
  exportResults: 'Copy results',
  exported: 'Copied!',
  summaryTitle: 'Planning Poker results',
  summaryEmpty: '_No stories estimated yet._',
  summaryTotal: (points: number, count: number) =>
    `**Total points:** ${points} across ${countLabel(count, 'story', 'stories')}`,
  deck: 'Deck',
  pickCard: 'Pick your card',
  waitingVotes: (voted: number, total: number) => `${voted} of ${total} voted`,
  spectatingHint: "You're observing — sit back and watch the estimates roll in.",
  waitingHost: 'Waiting for the facilitator to set up the session…',
  reveal: 'Reveal cards',
  noVotesYet: 'No votes yet',
  revote: 'Vote again',
  nextStory: 'Next story',
  autoReveal: 'Auto-reveal',
  autoRevealHint: 'Flip the cards automatically once everyone has voted.',
  startTimer: 'Start 60s timer',
  cancelTimer: 'Cancel timer',
  timeUp: "Time's up!",
  results: 'Results',
  average: 'Average',
  median: 'Median',
  range: 'Range',
  agreement: 'Agreement',
  consensus: 'Consensus!',
  suggested: 'Suggested',
  useValue: (v: string) => `Use ${v}`,
  useAndNext: (v: string) => `Use ${v} & next story`,
  distribution: 'Votes',
  agreementConsensus: 'Unanimous',
  agreementStrong: 'Strong',
  agreementMixed: 'Mixed',
  agreementScattered: 'Scattered',
  discussSplit: (loName: string, lo: string, hiName: string, hi: string) =>
    `${loName} said ${lo}, ${hiName} said ${hi} — who moves, and why?`,
  team: 'Team',
  emptyTeam: 'Share the room code to bring your team in.',
  you: 'You',
  nudgePlayer: (name: string) => `Nudge ${name}`,
  session: 'Session',
  startSession: 'Start session',
  leaveSession: 'Leave session',
  sessionLive: 'Live session',
  soloBadge: 'Solo',
  soloHint: "You're estimating solo — start a session to bring your team in.",
  orJoin: 'or join a session',
  yourHand: 'Your hand',
  noVote: 'No vote',
  deckCustom: 'Custom',
  customDeckTitle: 'Custom deck',
  customDeckHint: 'Your card values — space or comma separated.',
  customDeckPlaceholder: 'e.g. 1 2 3 5 8 13',
  customDeckApply: 'Use deck',
  pasteMany: 'Tip: paste a list to add several stories at once.',
  addedStories: (n: number) => `Added ${countLabel(n, 'story', 'stories')}`,
  timerLabel: 'Timer',
  revealFlair: 'Countdown',
  revealFlairHint: 'Count down 3·2·1 before flipping the cards.',
  revealingSoon: 'Get ready…',
  notes: 'Notes',
  notesAdd: 'Add notes',
  notesPlaceholder: 'Description, acceptance criteria, links…',
  deviation: 'Std dev',
  alignment: 'Alignment',
  alignmentTight: 'Tightly grouped',
  alignmentLoose: 'Widely split',
  waitingOn: 'Waiting on',
  everyoneIn: "Everyone's in",
  plusMore: (n: number) => `+${n}`,
  exportTitle: 'Export',
  exportMarkdown: 'Copy as Markdown',
  exportCsv: 'Copy as CSV',
  exportCsvFile: 'Download CSV',
  recapTitle: 'Session recap',
  recapPoints: (n: number) => `${n} pts`,
  recapAvg: (avg: string) => `${avg} avg`,
  csvStory: 'Story',
  csvEstimate: 'Estimate',
  csvNotes: 'Notes',
  shortcutsTitle: 'Keyboard shortcuts',
  shortcutsHint: 'Press ? for shortcuts',
  shortcuts: {
    vote: 'Vote (1–9, 0)',
    reveal: 'Reveal / vote again',
    next: 'Next story',
    clear: 'Clear your vote',
    timer: 'Start / stop timer',
    backlog: 'Show / hide backlog',
    help: 'Toggle this help',
  },
  complexity: {
    pickHint: 'Pick a card to see what that size means.',
    youPicked: (v: string) => `You're saying it's a ${v}`,
    teamLanded: (v: string) => `The team landed on ${v}`,
    bands: {
      trivial: band(
        'Trivial',
        'Barely any work. No unknowns, no risk.',
        'e.g. tweak a label, flip a config flag.',
      ),
      easy: band(
        'Easy',
        "Small and well-understood — you've done it before.",
        'e.g. add a field to an existing form.',
      ),
      moderate: band(
        'Moderate',
        'A few moving parts or minor unknowns. Some thought needed.',
        'e.g. add pagination to a list endpoint.',
      ),
      complex: band(
        'Complex',
        'Many unknowns; touches several parts of the system.',
        'e.g. live presence with reconnect and conflict handling.',
      ),
      hard: band(
        'Hard',
        'High risk and unknowns — consider breaking it down.',
        'e.g. migrate auth to OAuth across every client.',
      ),
      huge: band(
        'Too big',
        'Too large to estimate — split it into smaller stories first.',
        'e.g. “rebuild billing” — slice it up before pointing.',
      ),
      unknown: band(
        'Unclear',
        'Not enough info to size yet — needs a question or a spike.',
        'Park it and gather what’s missing.',
      ),
      pause: band(
        'Break',
        'Time to step away and come back fresh.',
        'Grab a coffee — revisit with clear heads.',
      ),
    },
  },
};

const lobbyStrings = {
  yourName: 'Your name',
  creatingRoom: 'Creating room…',
  joining: 'Joining…',
  joinRoom: 'Join room',
  roomCodePlaceholder: 'ROOM CODE',
  createRoomError: 'Could not create a room.',
  copyLink: 'Copy link',
  copied: 'Copied!',
  roomCode: 'Room code',
};

const waitingRoomStrings = {
  serverHintDeployed: 'Both devices need internet access to reach the room server.',
  serverHintLan: 'Both devices need to reach the room server on this network.',
};

const headerStrings = { close: 'Close' };

const roomStrings = {
  chat: 'Chat',
  chatPlaceholder: 'Say something…',
  send: 'Send',
};

const POKER_STRINGS = {
  poker: pokerStrings,
  lobby: lobbyStrings,
  waitingRoom: waitingRoomStrings,
  header: headerStrings,
  room: roomStrings,
};

export function usePokerStrings() {
  return POKER_STRINGS;
}
