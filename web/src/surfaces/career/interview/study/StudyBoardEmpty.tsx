import type { LucideIcon } from 'lucide-react';

export function StudyBoardEmpty({
  icon: Icon,
  title,
  body,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
}) {
  return (
    <div className="study-workspace__empty">
      <span>
        <Icon size={22} />
      </span>
      <strong>{title}</strong>
      <p>{body}</p>
    </div>
  );
}
