import type { UserState } from "./state";

/**
 * Concepts whose last quick check was wrong, most recently missed first, in every track
 * (the server keeps those of the chosen track, because the phone doesn't know a concept's track).
 * One leaves the list when it's answered correctly or marked "I know this".
 */
export function missedConcepts(state: Pick<UserState, "progress" | "known">): string[] {
  const known = new Set(state.known);
  // A wrong answer always sets the review to one day later and seeing the post again doesn't
  // move it, so `due` orders by when it was answered; lastSeen and updatedAt change on every view.
  const missedAt = (id: string) => state.progress[id].due ?? 0;
  return Object.keys(state.progress)
    .filter((id) => state.progress[id].lastCorrect === false && !known.has(id))
    .sort((a, b) => missedAt(b) - missedAt(a));
}
