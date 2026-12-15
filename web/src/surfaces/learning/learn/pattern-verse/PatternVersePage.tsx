import { ArrowDown, MapPinned, Sparkles, UsersRound } from 'lucide-react';
import { ContentMark } from '@/components/shared/ContentMark';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { breadcrumbNode, itemListNode, webPageNode } from '@/lib/seo';
import { CITY_CAST_PROMISE } from '@/lib/seo/site';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { PatternVerseCharacterGallery } from './PatternVerseCharacterGallery';
import { PATTERN_VERSE_CHARACTERS, PATTERN_VERSE_CITY_ASSETS } from './patternVerseCharacters';
import './patternVersePage.css';

export { PATTERN_VERSE_CHARACTERS, PATTERN_VERSE_ROOMS } from './patternVerseCharacters';

export function PatternVersePage() {
  // Title, description, canonical and robots all come from the `learn-pattern-verse`
  // row — the same row sitemap.xml, robots.txt and llms.txt are generated from.
  // The page used to set its own title and stay noindex while that row advertised
  // it, so the crawler was promised one page and served another.
  useSeoRoute('learn-pattern-verse', ({ origin, route }) => [
    webPageNode(origin, {
      path: route.path,
      name: route.title,
      description: route.description,
      breadcrumb: [{ name: 'City Cast', path: route.path }],
    }),
    breadcrumbNode(origin, route.path, [{ name: 'City Cast', path: route.path }]),
    itemListNode(
      origin,
      route.path,
      'BigO City Cast & Guides',
      PATTERN_VERSE_CHARACTERS.map((char) => ({
        name: `${char.name} — ${char.title}`,
        description: `${char.description} District: ${char.district}. Guiding pattern: ${char.room.pattern}.`,
      })),
    ),
  ]);
  useAppHeader({ title: 'City cast' });

  return (
    <div className="pattern-verse-page" data-testid="pattern-verse-page">
      <section className="pattern-verse-hero" aria-labelledby="pattern-verse-title">
        <img
          className="pattern-verse-hero__backdrop"
          src={PATTERN_VERSE_CITY_ASSETS.aerial}
          alt="Aerial view of BigO City glowing at dusk"
          decoding="async"
        />
        <ContentMark />
        <div className="pattern-verse-hero__veil" />
        <div className="pattern-verse-shell pattern-verse-hero__content">
          <div className="pattern-verse-hero__copy">
            <p className="pattern-verse-kicker">
              <Sparkles aria-hidden /> City cast
            </p>
            <h1 id="pattern-verse-title">Enter BigO City.</h1>
            <p className="pattern-verse-hero__lead">{CITY_CAST_PROMISE}</p>
            <a className="pattern-verse-button pattern-verse-button--primary" href="#city-cast">
              Explore the cast <ArrowDown aria-hidden />
            </a>
          </div>
          <p className="pattern-verse-hero__count">
            <strong>{PATTERN_VERSE_CHARACTERS.length}</strong>
            <span>characters · {PATTERN_VERSE_CHARACTERS.length} worlds</span>
          </p>
        </div>
      </section>

      <section
        id="city-cast"
        className="pattern-verse-section pattern-verse-cast"
        aria-labelledby="city-cast-title"
      >
        <div className="pattern-verse-shell">
          <header className="pattern-verse-section__header pattern-verse-section__header--compact">
            <div>
              <p className="pattern-verse-kicker pattern-verse-kicker--ink">
                <UsersRound aria-hidden /> The city cast
              </p>
              <h2 id="city-cast-title">Choose your guide.</h2>
            </div>
          </header>
          <PatternVerseCharacterGallery />
        </div>
      </section>

      <section
        id="memory-rooms"
        className="pattern-verse-section pattern-verse-rooms"
        aria-labelledby="memory-rooms-title"
      >
        <div className="pattern-verse-shell">
          <header className="pattern-verse-section__header pattern-verse-section__header--compact pattern-verse-section__header--light">
            <div>
              <p className="pattern-verse-kicker">
                <MapPinned aria-hidden /> The memory districts
              </p>
              <h2 id="memory-rooms-title">See where every pattern lives.</h2>
            </div>
          </header>

          <figure className="pattern-verse-feature-room">
            <img
              src={PATTERN_VERSE_CITY_ASSETS.completeRoom}
              alt="A complete Pattern Verse memory room with character guides and algorithm landmarks"
              loading="lazy"
              decoding="async"
            />
            <ContentMark />
            <figcaption>
              <span>BigO City</span>
              <strong>One skyline. Many landmarks.</strong>
            </figcaption>
          </figure>

          <div className="pattern-verse-rooms__grid">
            {PATTERN_VERSE_CHARACTERS.map((character) => (
              <figure
                id={`room-${character.room.id}`}
                className="pattern-verse-room"
                data-character-id={character.id}
                key={character.id}
              >
                <span className="lb-mark-host">
                  <img
                    src={character.room.image}
                    alt={`${character.room.title} memory room with ${character.name}`}
                    loading="lazy"
                    decoding="async"
                  />
                  <ContentMark />
                </span>
                <figcaption>
                  <span>
                    {character.room.pattern} · {character.name}
                  </span>
                  <h3>{character.room.title}</h3>
                  <details className="pattern-verse-room__details">
                    <summary>Room meaning</summary>
                    <p>{character.room.description}</p>
                  </details>
                </figcaption>
              </figure>
            ))}
          </div>

          <details className="pattern-verse-memory-note">
            <summary>How the memory path works</summary>
            <p>
              Face, place, and action work together: the character names the idea, the district
              locates it, and the scene carries the rule.
            </p>
          </details>
        </div>
      </section>
    </div>
  );
}
