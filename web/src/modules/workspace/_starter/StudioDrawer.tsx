import { useEffect, useState } from 'react';
import { usePlatformContext, usePlatformHost } from '@linearbits/sdk';
import { Badge, Card } from '@linearbits/sdk/ui';

export default function StudioDrawer() {
  const host = usePlatformHost();
  const context = usePlatformContext();
  const activeId = context.problemId ?? context.lessonId ?? 'none';
  const [lastSolved, setLastSolved] = useState(() => host.state.getLocal<string>('lastSolved', ''));
  useEffect(() => host.on('problem.solved', ({ problemId }) => setLastSolved(problemId)), [host]);

  return (
    <Card
      title="Starter Studio Context"
      subtitle="Reactive host context inside Problem and Lesson mastheads."
      actions={<Badge tone="accent">{context.language ?? 'default'}</Badge>}
    >
      <p className="text-xs break-words text-ink2">Active item: {activeId}</p>
      <p className="mt-1 text-xs break-words text-ink3">Last solved: {lastSolved || 'none yet'}</p>
    </Card>
  );
}
