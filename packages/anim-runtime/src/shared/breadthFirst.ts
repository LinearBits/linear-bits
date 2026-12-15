interface BreadthFirstSteps<Node> {
  onDequeue(node: Node): boolean | void;
  neighbors(node: Node): Iterable<Node>;
  visited(node: Node): boolean;
  passable?(node: Node): boolean;
  onSkip?(from: Node, to: Node): void;
  discover(from: Node, to: Node): void;
  onEnqueue(from: Node, to: Node): void;
}

export function traverseBreadthFirst<Node>(queue: Node[], steps: BreadthFirstSteps<Node>): void {
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (steps.onDequeue(current)) break;
    for (const next of steps.neighbors(current)) {
      if (steps.visited(next)) {
        steps.onSkip?.(current, next);
        continue;
      }
      if (steps.passable && !steps.passable(next)) continue;
      steps.discover(current, next);
      queue.push(next);
      steps.onEnqueue(current, next);
    }
  }
}
