import { chromeText } from '@/shell/chromeUi';
import { ResumeDocument } from '@/shell/resume-insight/ResumeDocument';
import { StudioSection } from '@/shell/studioPrimitives';
import { cn } from '@/lib/utils/cn';
import type { ResumeMapping } from '@/platform/api/resumesApi';

/** The candidate's résumé to read before or during the interview; hover explains its terms. */
export function CandidateResumeSection({
  resume,
  unplaced = [],
  onAddQuestion,
  isAdded,
}: {
  resume: Partial<ResumeMapping>;
  /** Lines of the file the reader could not put in a section. */
  unplaced?: readonly string[] | undefined;
  onAddQuestion: (question: string) => void;
  isAdded: (question: string) => boolean;
}) {
  return (
    <StudioSection title="Résumé" defaultOpen>
      <ResumeDocument
        resume={resume}
        audience="interviewer"
        eager
        showContact={false}
        onAddQuestion={onAddQuestion}
        isAdded={isAdded}
      />
      {unplaced.length > 0 ? (
        <details className={cn('mt-2 text-muted-foreground', chromeText.xs)}>
          <summary>
            {unplaced.length === 1
              ? '1 line of the file was not placed'
              : `${unplaced.length} lines of the file were not placed`}
          </summary>
          <ul className="mt-1 grid gap-1">
            {unplaced.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </StudioSection>
  );
}
