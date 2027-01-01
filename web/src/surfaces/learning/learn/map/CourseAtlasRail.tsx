import { ChevronDownIcon, CompassIcon, MapIcon } from 'lucide-react';
import type { CatalogGroup } from './CatalogGraph';

export function CourseSwitcher({
  groups,
  selectedId,
  title,
  subtitle,
  onSelect,
  onOpenLab,
}: {
  groups: readonly CatalogGroup[];
  selectedId: string;
  title: string;
  subtitle: string;
  onSelect: (id: string) => void;
  onOpenLab?: ((id: string) => void) | undefined;
}) {
  const listed = groups.some((group) =>
    group.entries.some((entry) => !entry.isLab && entry.id === selectedId),
  );
  return (
    <div className="course-switcher">
      <span className="course-switcher__icon">
        {selectedId ? <CompassIcon size={21} /> : <MapIcon size={21} />}
      </span>
      <div className="course-switcher__identity">
        <div>
          <h1>{title}</h1>
          <ChevronDownIcon size={15} />
        </div>
        <span>{subtitle}</span>
      </div>
      <select
        id="atlas-course-switcher"
        name="course"
        tabIndex={0}
        aria-label="Switch course"
        value={selectedId}
        onChange={(event) => {
          const value = event.target.value;
          if (value.startsWith('lab:')) onOpenLab?.(value.slice(4));
          else onSelect(value);
        }}
      >
        <option value="">All courses</option>
        {selectedId && !listed ? <option value={selectedId}>{title}</option> : null}
        {groups.map((group) => (
          <optgroup key={group.id} label={group.label}>
            {group.entries.map((entry) => (
              <option key={entry.id} value={entry.isLab ? 'lab:' + entry.id : entry.id}>
                {entry.title}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
