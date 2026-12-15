import { cn } from '@/lib/utils/cn';
import {
  TypeAlongSnippetSlot,
  type TypeAlongSnippetSlotProps,
} from '@/components/shared/surfaceSlots';

type IdeaTypeAlongNodeProps = Pick<
  TypeAlongSnippetSlotProps,
  | 'code'
  | 'lang'
  | 'itemId'
  | 'curriculumItemId'
  | 'saveProgress'
  | 'lineNumbers'
  | 'onLineNumbersChange'
  | 'codeShape'
  | 'dock'
  | 'run'
  | 'runLauncher'
  | 'onOpenRunPage'
  | 'languageSelect'
  | 'className'
>;

export function IdeaTypeAlongNode({ className, ...snippet }: IdeaTypeAlongNodeProps) {
  return (
    <div
      className={cn('idea-typealong-node nodrag nowheel', className)}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <TypeAlongSnippetSlot
        {...snippet}
        fill
        showSummary={false}
        enlargeable={false}
        className="idea-typealong-node__snippet nodrag nowheel"
      />
    </div>
  );
}
