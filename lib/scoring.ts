/**
 * Kahoot! style score calculation:
 * - Correct answer within 500ms: full maxPoints
 * - Correct answer after 500ms: Math.round((1 - (responseTimeMs / timeLimitMs) / 2) * maxPoints)
 * - Wrong or unanswered: 0
 */
export function calculateScore(params: {
  isCorrect: boolean;
  responseTimeMs: number;
  timeLimitSec: number;
  maxPoints: number;
}): number {
  const { isCorrect, responseTimeMs, timeLimitSec, maxPoints } = params;
  if (!isCorrect || maxPoints <= 0) return 0;

  const timeLimitMs = timeLimitSec * 1000;
  if (timeLimitMs <= 0) return 0;

  const clampedTime = Math.max(0, Math.min(responseTimeMs, timeLimitMs));
  if (clampedTime <= 500) {
    return maxPoints;
  }

  const ratio = clampedTime / timeLimitMs;
  return Math.max(0, Math.round((1 - ratio / 2) * maxPoints));
}
