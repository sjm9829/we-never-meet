export function selectRecommendedDates<T extends { date: string; availableMembers: readonly unknown[] }>(
  rankedCandidates: T[],
  limit = 3,
): T[] {
  const topCount = rankedCandidates[0]?.availableMembers.length ?? 0
  const topDates = rankedCandidates.filter((candidate) => candidate.availableMembers.length === topCount)
  const lowerDates = rankedCandidates
    .filter((candidate) => candidate.availableMembers.length < topCount)
    .slice(0, Math.max(0, limit - topDates.length))
  return [...topDates, ...lowerDates]
}
