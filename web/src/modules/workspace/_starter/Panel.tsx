import { useEffect, useState } from 'react';
import { usePlatformHost } from '@linearbits/sdk';

export default function Panel() {
  const host = usePlatformHost();
  const [last, setLast] = useState(() => host.state.getLocal<string>('lastSolved', ''));
  useEffect(() => host.on('problem.solved', ({ problemId }) => setLast(problemId)), [host]);
  return (
    <div role="status" className="p-3 text-sm text-ink3">
      {last ? `Last solved: ${last}` : 'Solve a problem to see it here.'}
    </div>
  );
}
