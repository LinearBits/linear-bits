/**
 * Coaching line for the quiz card's retry banner, escalating with the number
 * of failed runs (`quizAttempt` = restarts so far, >= 1 while retrying).
 */
export function retryNudge(quizAttempt: number): string {
  // A restart deals a fresh card, so the previous explanation and the card it
  // sat on are both gone by the time this banner shows. Coach from what IS on
  // screen instead of pointing at something the learner cannot reach.
  if (quizAttempt <= 1) {
    return 'Read the whole prompt again before you pick — the key detail is in it.';
  }
  if (quizAttempt === 2) {
    return 'Second retry — eliminate the choices you know are wrong before picking.';
  }
  return `Attempt ${quizAttempt + 1} — name the pattern first, then choose the option that matches it.`;
}
