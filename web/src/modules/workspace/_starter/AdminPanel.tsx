import { usePlatformHost } from '@linearbits/sdk';
import { Badge, Card } from '@linearbits/sdk/ui';

export default function AdminPanel() {
  const host = usePlatformHost();
  return (
    <div className="p-6">
      <Card
        eyebrow="Starter Admin"
        title="Starter Operator View"
        actions={<Badge tone="accent">{host.moduleId}</Badge>}
      >
        <p className="text-xs text-ink3">
          Reference owner-only admin module contributed via defineModule.
        </p>
      </Card>
    </div>
  );
}
