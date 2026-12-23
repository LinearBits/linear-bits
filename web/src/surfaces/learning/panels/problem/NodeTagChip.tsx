import { BoxesIcon, HashIcon, TargetIcon, WorkflowIcon, type LucideIcon } from 'lucide-react';
import { getTag, type TagKind } from '@/content/tags';
import { TAG_KIND_COLOR, TAG_KIND_LABEL } from '@/content/tagColors';
import { cn } from '@/lib/utils/cn';
import { Tooltip } from '@linearbits/design/components';
import { nodeText } from '@linearbits/design/ui/typography';

/** Colored glyph per tag kind — tinted with the shared TAG_KIND_COLOR. */
const TAG_KIND_ICON: Readonly<Record<TagKind, LucideIcon>> = {
  pattern: WorkflowIcon,
  structure: BoxesIcon,
  skill: TargetIcon,
  meta: HashIcon,
};

export function NodeTagChip({ id }: { id: string }) {
  const t = getTag(id);
  const Icon = TAG_KIND_ICON[t.kind];
  return (
    <Tooltip label={`${TAG_KIND_LABEL[t.kind]}: ${t.label}`}>
      <span
        data-tag-kind={t.kind}
        aria-label={`${TAG_KIND_LABEL[t.kind]} tag: ${t.label}`}
        className={cn(
          'node-tag-chip inline-flex items-center gap-1 rounded-full bg-panel2 px-[calc(var(--node-px,0.75rem)*0.5)] py-[calc(var(--node-py,0.5625rem)*0.35)] text-ink2 ring-1 ring-inset ring-edge transition-colors hover:bg-edge/50 hover:text-ink',
          nodeText.xs,
        )}
      >
        <Icon
          className="node-tag-chip__glyph size-[calc(var(--node-icon,1.125rem)*0.62)] shrink-0"
          style={{ color: TAG_KIND_COLOR[t.kind] }}
          aria-hidden
        />
        {t.label}
      </span>
    </Tooltip>
  );
}
