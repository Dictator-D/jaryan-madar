export class LoopGuard {
  private counts = new Map<string, number>();
  private readonly maxIterations: number;

  constructor(maxIterations = 250) {
    this.maxIterations = maxIterations;
  }

  enter(nodeId: string, customLimit?: number): number {
    const limit = Math.max(1, Math.min(2000, customLimit ?? this.maxIterations));
    const next = (this.counts.get(nodeId) ?? 0) + 1;
    this.counts.set(nodeId, next);
    if (next > limit) {
      throw new Error(
        `Loop safety guard triggered on node "${nodeId}": exceeded maximum ${limit} iterations.`
      );
    }
    return next;
  }

  getCount(nodeId: string): number {
    return this.counts.get(nodeId) ?? 0;
  }
}
