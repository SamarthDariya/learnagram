/** The score of a review session. Pure, so it can be tested without the feed. */

/** Quick-check answers of one session: post id → was it right? */
export type ReviewAnswers = Record<string, boolean>;

/** Adds an answer. Only the first one per post counts, so trying again doesn't change the score. */
export function addAnswer(answers: ReviewAnswers, postId: string, correct: boolean): ReviewAnswers {
  return Object.hasOwn(answers, postId) ? answers : { ...answers, [postId]: correct };
}

/** What the card at the end of a session of `total` reviews says. */
export function reviewResult(answers: ReviewAnswers, total: number): { answered: number; title: string; text: string } {
  const answered = Object.keys(answers).length;
  const right = Object.values(answers).filter(Boolean).length;
  if (total === 0) return { answered, title: "No reviews due", text: "You're up to date. Reviews come back a few days after you learn something." };

  const title = answered ? `${right} of ${answered} right` : "Nothing answered yet";
  if (answered < total) return { answered, title, text: `You skipped ${total - answered} of ${total}. Swipe back up to answer, or leave them for next time.` };
  if (right < answered) return { answered, title, text: "All reviews done. The ones you missed come back tomorrow." };
  return { answered, title, text: "All reviews done. These will come back later, further apart." };
}
