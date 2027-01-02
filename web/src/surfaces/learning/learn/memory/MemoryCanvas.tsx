import { ArrowRightIcon, ArrowUpRightIcon } from 'lucide-react';
import { followMemoryLink, type MemoryCatalogGroup } from './MemoryCatalog';

function CollectionCard({
  group,
  step,
  open,
}: {
  group: MemoryCatalogGroup;
  step: number;
  open: (href: string) => void;
}) {
  return (
    <a
      className="mem-collection"
      data-family={group.id}
      href={group.href}
      aria-label={'Explore ' + group.label}
      onClick={(event) => followMemoryLink(event, open)}
    >
      <div className="mem-collection-plate">
        <img src={group.image} alt="" draggable={false} loading="lazy" decoding="async" />
        <span>
          <group.icon size={16} aria-hidden="true" />
        </span>
        <em className="mem-collection-step" aria-hidden="true">
          {String(step).padStart(2, '0')}
        </em>
      </div>
      <div className="mem-collection-caption">
        <strong>{group.label}</strong>
        <ArrowUpRightIcon size={14} aria-hidden="true" />
        <small>{group.summary}</small>
      </div>
    </a>
  );
}

export function MemoryCanvas({
  groups,
  onOpen,
}: {
  groups: MemoryCatalogGroup[];
  onOpen: (href: string) => void;
}) {
  return (
    <section className="mem-map" aria-label="Memory learning map">
      <header className="mem-map-header">
        <h2>Learning map</h2>
        <span>{groups.length} collections</span>
      </header>
      <ol className="mem-map-grid">
        {groups.map((group, index) => (
          <li key={group.id} className="mem-map-grid__item">
            <CollectionCard group={group} step={index + 1} open={onOpen} />
            {index < groups.length - 1 ? (
              <span className="mem-map-grid__connector" aria-hidden="true">
                <ArrowRightIcon size={13} />
              </span>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
