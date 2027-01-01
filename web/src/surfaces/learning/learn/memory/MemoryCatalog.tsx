import { useId, useRef, useState, type MouseEvent } from 'react';
import {
  ArrowUpRightIcon,
  BookOpenTextIcon,
  BoxIcon,
  ChevronDownIcon,
  DoorOpenIcon,
  GitBranchIcon,
  LibraryBigIcon,
  MapIcon,
  SearchIcon,
} from 'lucide-react';
import { MEMORY_LANGUAGE_CHAPTERS } from '@/content/_generated/memoryLanguageChapters';
import type { MemoryReaderSection } from '@/lib/memory/memoryHubHosts';
import { MEMORY_DIORAMA_ASSETS, PALACE_WINGS } from '@/lib/memory/memoryDioramaCatalog';
import { memoryHubPath, type MemoryHubTab } from '@/lib/navigation/memoryHubRoute';

export const SECTION_ANCHORS: Record<MemoryReaderSection, string> = {
  chapters: 'memory-language-quiz-panel',
  cast: 'cast',
  pillars: 'memory-language-pillars-heading',
  wings: 'palace-wings-atlas-heading',
  appliances: 'appliances-shelf-heading',
  crafted: 'crafted-rooms-heading',
};

export function memorySectionForHash(hash: string): MemoryReaderSection | undefined {
  const anchor = hash.slice(1);
  if (anchor.startsWith('appliance-')) return 'appliances';
  return (Object.keys(SECTION_ANCHORS) as MemoryReaderSection[]).find(
    (key) => SECTION_ANCHORS[key] === anchor,
  );
}

export interface MemoryCatalogEntry {
  label: string;
  href: string;
}

export interface MemoryCatalogGroup extends MemoryCatalogEntry {
  id: MemoryHubTab;
  icon: typeof BookOpenTextIcon;
  image: string;
  summary: string;
  entries: MemoryCatalogEntry[];
}

interface CatalogAccess {
  reader: boolean;
  cast: boolean;
  rooms: boolean;
  studio: boolean;
  attached: boolean;
  maps: boolean;
  alphabet: boolean;
}

export function memoryCatalog(access: CatalogAccess): MemoryCatalogGroup[] {
  const root = memoryHubPath();
  const section = (key: MemoryReaderSection, label: string) => ({
    label,
    href: root + '#' + SECTION_ANCHORS[key],
  });
  const rooms = memoryHubPath('rooms');
  const worlds = memoryHubPath('worlds');
  const recall = memoryHubPath('recall');
  const roomMaterials = access.reader
    ? [
        section('wings', 'Palace wings'),
        section('appliances', 'Data structure appliances'),
        section('crafted', 'Crafted rooms'),
      ]
    : [];
  const groups: MemoryCatalogGroup[] = [];
  if (access.reader || access.cast) {
    groups.push({
      id: 'grammar',
      label: access.reader ? 'Grammar' : 'Pattern Verse',
      href: section(access.reader ? 'chapters' : 'cast', '').href,
      icon: BookOpenTextIcon,
      image: MEMORY_DIORAMA_ASSETS.dashboardWorkshop,
      summary: access.reader ? 'Read the clues in a room' : 'Meet the city’s characters',
      entries: access.reader
        ? [
            section('chapters', 'Chapters & quizzes'),
            section('cast', 'City cast'),
            section('pillars', 'Code pillars'),
            { label: 'Code ↔ picture guide', href: root + '?quiz=code-guide' },
            { label: 'Room grammar spec', href: root + '?drawer=grammar' },
            ...(!access.rooms ? roomMaterials : []),
          ]
        : [section('cast', 'City cast')],
    });
  }
  if (access.rooms) {
    groups.push({
      id: 'rooms',
      label: 'Rooms & Scenes',
      href: rooms,
      icon: DoorOpenIcon,
      image: MEMORY_DIORAMA_ASSETS.dashboardPalaceFoyer,
      summary: 'Explore the illustrated rooms',
      entries: [{ label: 'Memory House', href: rooms }, ...roomMaterials],
    });
  }
  if (access.studio || access.attached) {
    groups.push({
      id: 'worlds',
      label: '2D/3D Worlds',
      href: worlds,
      icon: BoxIcon,
      image: PALACE_WINGS[2]!.image,
      summary: 'Walk the palaces and districts',
      entries: [
        ...(access.studio ? [{ label: '3D worlds', href: worlds + '?kind=3d' }] : []),
        ...(access.attached ? [{ label: '2D palaces', href: worlds + '?kind=2d' }] : []),
      ],
    });
  }
  if (access.maps || access.alphabet) {
    groups.push({
      id: 'recall',
      label: 'Mind Maps & Alphabet',
      href: access.maps ? recall : recall + '?view=alphabet',
      icon: GitBranchIcon,
      image: MEMORY_DIORAMA_ASSETS.dashboardRecallVault,
      summary: 'Practice patterns and recall',
      entries: [
        ...(access.maps ? [{ label: 'Mind maps', href: recall }] : []),
        ...(access.alphabet ? [{ label: 'Memory Alphabet', href: recall + '?view=alphabet' }] : []),
      ],
    });
  }
  return groups;
}

export function followMemoryLink(
  event: MouseEvent<HTMLAnchorElement>,
  open: (href: string) => void,
) {
  if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  open(event.currentTarget.getAttribute('href')!);
}

export function MemoryCatalog({
  groups,
  href,
  hasReader,
  onOpen,
}: {
  groups: MemoryCatalogGroup[];
  href: string;
  hasReader: boolean;
  onOpen: (href: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const navId = useId();
  const menuToggle = useRef<HTMLButtonElement>(null);
  const root = memoryHubPath();
  const term = query.trim().toLowerCase();
  const chapterHits =
    hasReader && term
      ? MEMORY_LANGUAGE_CHAPTERS.filter((chapter) =>
          [chapter.title, chapter.eyebrow, chapter.summary].join(' ').toLowerCase().includes(term),
        )
      : [];
  const filtered = groups
    .map((group) => ({
      ...group,
      entries: group.label.toLowerCase().includes(term)
        ? group.entries
        : group.entries.filter((entry) => entry.label.toLowerCase().includes(term)),
    }))
    .filter((group) => group.entries.length);
  const follow = (event: MouseEvent<HTMLAnchorElement>) =>
    followMemoryLink(event, (url) => {
      if (expanded) {
        menuToggle.current?.focus();
        setExpanded(false);
      }
      onOpen(url);
    });

  return (
    <aside className="mem-catalog" aria-label="Memory catalog">
      <div className="mem-catalog-header">
        <LibraryBigIcon aria-hidden="true" size={22} />
        <h1>Memory</h1>
        <button
          type="button"
          tabIndex={0}
          ref={menuToggle}
          aria-expanded={expanded}
          aria-controls={navId}
          onClick={() => setExpanded(!expanded)}
        >
          Catalog <ChevronDownIcon size={15} />
        </button>
      </div>
      <nav
        id={navId}
        className="mem-catalog-nav"
        aria-label="Memory catalog navigation"
        data-expanded={expanded}
      >
        <label className="mem-catalog-search">
          <SearchIcon size={15} aria-hidden="true" />
          <input
            id="memory-catalog-search"
            name="memory-search"
            type="search"
            aria-label="Search Memory catalog"
            placeholder="Find in catalog"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {!term && (
          <a
            className="mem-catalog-overview"
            href={root}
            onClick={follow}
            aria-current={href === root ? 'page' : undefined}
          >
            <MapIcon size={15} /> Atlas overview
          </a>
        )}
        {filtered.map((group) => (
          <div className="mem-catalog-group" key={group.id} data-family={group.id}>
            <a className="mem-catalog-heading" href={group.href} onClick={follow}>
              <group.icon size={15} aria-hidden="true" />
              {group.label}
            </a>
            <ul>
              {group.entries.map((entry) => (
                <li key={entry.href}>
                  <a
                    href={entry.href}
                    onClick={follow}
                    aria-current={entry.href === href ? 'page' : undefined}
                  >
                    {entry.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!!chapterHits.length && (
          <div className="mem-catalog-chapters">
            <h2>Matching chapters</h2>
            {chapterHits.map((chapter) => (
              <a
                key={chapter.id}
                href={root + '/grammar/' + encodeURIComponent(chapter.id)}
                onClick={follow}
              >
                {chapter.title}
                <ArrowUpRightIcon size={13} aria-hidden="true" />
              </a>
            ))}
          </div>
        )}
        {!filtered.length && !chapterHits.length && (
          <p role="status">No matching Memory content.</p>
        )}
      </nav>
    </aside>
  );
}
