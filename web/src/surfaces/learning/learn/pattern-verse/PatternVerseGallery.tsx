import { useState } from 'react';
import { Btn } from '@linearbits/sdk/ui';
import { PATTERN_VERSE_CHARACTERS } from './patternVerseCharacters';

export default function PatternVerseGallery() {
  const [query, setQuery] = useState('');
  const [byPattern, setByPattern] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const search = query.trim().toLowerCase();
  const visible = PATTERN_VERSE_CHARACTERS.filter(({ name, district, room }) =>
    [name, district, room.pattern].some((field) => field.toLowerCase().includes(search)),
  );
  if (byPattern) visible.sort((a, b) => a.room.pattern.localeCompare(b.room.pattern));

  return (
    <section className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6" aria-labelledby="cast">
      <h2 id="cast" className="text-xl font-semibold text-ink">
        Pattern Verse
      </h2>
      <div className="my-4 flex flex-wrap items-center gap-2">
        <input
          className="h-9 min-w-0 flex-1 rounded-lg border border-edge bg-bg px-3 text-sm text-ink focus-visible:outline-accent"
          type="search"
          aria-label="Search cast"
          placeholder="Character, pattern or district"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Btn variant="ghost" aria-pressed={byPattern} onClick={() => setByPattern(!byPattern)}>
          Sort by pattern
        </Btn>
        <Btn variant="ghost" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Hide rooms' : 'Show rooms'}
        </Btn>
        <span role="status" className="text-xs text-ink2">
          {visible.length
            ? `${visible.length} of ${PATTERN_VERSE_CHARACTERS.length}`
            : 'No matching characters'}
        </span>
      </div>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visible.map(({ id, name, title, portrait, description, room }) => (
          <li key={id} className="rounded-xl border border-edge bg-panel p-4">
            <div className="flex items-start gap-3">
              <img
                className="size-20 rounded-lg object-cover"
                src={portrait}
                alt=""
                loading="lazy"
              />
              <div>
                <h3 className="font-semibold text-ink">{name}</h3>
                <p className="text-sm text-ink2">{title}</p>
                <p className="mt-1 text-sm text-ink">{description}</p>
              </div>
            </div>
            <details className="mt-3 text-sm text-ink" open={expanded}>
              <summary className="cursor-pointer font-medium">
                {room.pattern} · {room.title}
              </summary>
              <img
                className="mt-2 w-full rounded-lg"
                src={room.image}
                alt={room.title}
                loading="lazy"
              />
              <p className="mt-2 text-ink2">{room.description}</p>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
