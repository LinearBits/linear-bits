/**
 * Guide panel — the floating echoes overlay on the typing surface: only the
 * matches card for the target block (the section a radar badge pinned, else the
 * one under the caret), and nothing at all when the block has no echoes.
 */
import { useTypeAlongSessionSelector } from '@/store/typealong/typeAlongSession';
import { TypeAlongEchoesSection } from './TypeAlongEchoesPanel';

export function TypeAlongGuidePanel({ sessionId }: { sessionId: string }) {
  const hasSession = useTypeAlongSessionSelector(sessionId, (session) => session !== null);
  if (!hasSession) return null;
  return (
    <div className="tal-guide tal-guide--echoes-only">
      <TypeAlongEchoesSection sessionId={sessionId} />
    </div>
  );
}
