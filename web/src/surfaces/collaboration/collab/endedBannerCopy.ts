/**
 * What the "ended" banner says, by room and reader. Only an interview's host
 * reviews and scores the saved board; a guest reaches the same state when the
 * interview ends or when their invite link is closed, and the relay cannot tell
 * those apart.
 */
export function endedBannerMessage(roomNoun: string, isHost: boolean): string {
  if (roomNoun === 'interview') {
    return isHost
      ? 'This session is over, so the board shows what was saved. Review and score here; nothing you change is shared with the candidate.'
      : 'This interview has ended or its invite link was closed, so the board shows what was saved. Nothing you change here is shared.';
  }
  return 'This session is over, so the board shows what was saved. Nothing you change here is shared.';
}
