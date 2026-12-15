import { memo, useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Eye, Footprints, Pause, Play } from 'lucide-react';
import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import { MemoryHouseInterior } from './MemoryHouseInterior';
import { MemoryHouseRoomArt } from './MemoryHouseRoomArt';
import {
  MEMORY_HOUSE_ROOMS,
  MEMORY_HOUSE_ROUTE,
  memoryHouseAddressLabel,
  memoryHousePlaceName,
  memoryHouseRoomName,
  memoryHousePlace,
} from './memoryHouseModel';
import { MEMORY_HOUSE_TEXT } from './memoryHouseText';
import { pegById, pegOption } from './pegs';
import { pegSceneStoryText } from './pegSceneStoryText';
import { SCENE_MOMENTS, type SceneMoment } from './pegSceneStories';
import './memory-alphabet-house.css';

// Memoized: the alphabet studio keeps every tab mounted and re-renders on each
// search keystroke and picture-size tick, none of which reach this panel.
export const MemoryHouseStudio = memo(function MemoryHouseStudio({
  choices,
  requestedPegId,
  language,
  active,
  disabled,
  onChoose,
}: {
  choices: Readonly<Record<string, string>>;
  requestedPegId?: string;
  language: MemoryAlphabetLanguage;
  active: boolean;
  disabled: boolean;
  onChoose: (pegId: string, anchor: HTMLButtonElement) => void;
}) {
  const t = MEMORY_HOUSE_TEXT[language];
  const encounterRef = useRef<HTMLDivElement>(null);
  const walkStartRef = useRef<HTMLButtonElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  // Ending a walk unmounts its footer, focused button and all. Name where the
  // keyboard lands next, and hand it over once the footer is gone.
  const focusAfterWalkRef = useRef<'restart' | 'start' | null>(null);
  const id = `house-plan-${useId().replace(/:/g, '')}`;
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [walk, setWalk] = useState<'explore' | 'guided' | 'recall'>('explore');
  const [revealed, setRevealed] = useState(false);
  const [completedWalk, setCompletedWalk] = useState<'guided' | 'recall' | null>(null);
  const [moment, setMoment] = useState<SceneMoment>('reveal');
  const [playing, setPlaying] = useState(false);
  const address = MEMORY_HOUSE_ROUTE[selectedIndex]!;
  const option = pegOption(pegById(address.pegId)!, choices[address.pegId]);
  const story = option ? pegSceneStoryText(option, language) : null;
  const hidden = walk === 'recall' && !revealed;
  const placedIndices = MEMORY_HOUSE_ROUTE.flatMap((entry, index) =>
    pegOption(pegById(entry.pegId)!, choices[entry.pegId]) ? [index] : [],
  );
  const totalPlaced = placedIndices.length;
  const previousIndex =
    walk === 'recall'
      ? placedIndices.findLast((index) => index < selectedIndex)
      : selectedIndex > 0
        ? selectedIndex - 1
        : undefined;
  const nextIndex =
    walk === 'recall'
      ? placedIndices.find((index) => index > selectedIndex)
      : selectedIndex < MEMORY_HOUSE_ROUTE.length - 1
        ? selectedIndex + 1
        : undefined;
  const roomRoute = MEMORY_HOUSE_ROUTE.slice(address.roomIndex * 6, address.roomIndex * 6 + 6);
  const roomName = memoryHouseRoomName(address.roomIndex, language);
  const addressLabel = memoryHouseAddressLabel(address, language);

  const selectedIndexRef = useRef(selectedIndex);
  selectedIndexRef.current = selectedIndex;
  useEffect(() => {
    if (!requestedPegId) return;
    // The house's own Choose/Change requests the place already on screen; that
    // must not end a walk the learner is in the middle of.
    if (MEMORY_HOUSE_ROUTE[selectedIndexRef.current]?.pegId === requestedPegId) return;
    const next = MEMORY_HOUSE_ROUTE.findIndex((entry) => entry.pegId === requestedPegId);
    if (next >= 0) {
      setSelectedIndex(next);
      setWalk('explore');
    }
  }, [requestedPegId]);

  useEffect(() => {
    setPlaying(false);
    setMoment('reveal');
    setRevealed(false);
  }, [selectedIndex, option?.id, walk]);
  useEffect(() => {
    if (!active) setPlaying(false);
  }, [active]);
  useEffect(() => {
    const target = focusAfterWalkRef.current;
    if (walk !== 'explore' || !target) return;
    focusAfterWalkRef.current = null;
    (target === 'restart' ? restartRef.current : walkStartRef.current)?.focus();
  }, [walk, completedWalk]);
  useEffect(() => {
    const pause = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener('visibilitychange', pause);
    return () => document.removeEventListener('visibilitychange', pause);
  }, []);
  useEffect(() => {
    if (!playing || !active || hidden) return;
    const timer = window.setTimeout(() => {
      const next = SCENE_MOMENTS[SCENE_MOMENTS.indexOf(moment) + 1];
      if (next) setMoment(next);
      else setPlaying(false);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [playing, active, hidden, moment]);

  function startWalk(kind: 'guided' | 'recall') {
    if (kind === 'recall' && totalPlaced === 0) return;
    setWalk(kind);
    setSelectedIndex(kind === 'recall' ? placedIndices[0]! : 0);
    setCompletedWalk(null);
    setRevealed(false);
    setPlaying(false);
    encounterRef.current?.scrollIntoView?.({ block: 'center', behavior: 'auto' });
  }
  function selectPlace(index: number) {
    setSelectedIndex(index);
    setCompletedWalk(null);
  }

  return (
    <div className="memory-house" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <header className="memory-house__header">
        <div>
          <p className="memory-house__eyebrow">{t.eyebrow}</p>
          <h2>{t.title}</h2>
          <p>{t.intro}</p>
        </div>
        <div className="memory-house__start">
          <span>
            {totalPlaced}/36 {t.placed}
          </span>
          <button
            ref={walkStartRef}
            type="button"
            className="memory-house__primary"
            onClick={() => startWalk('guided')}
          >
            <Footprints size={17} aria-hidden />
            {t.walk}
          </button>
          <button type="button" disabled={totalPlaced === 0} onClick={() => startWalk('recall')}>
            <Eye size={17} aria-hidden />
            {t.recall}
          </button>
        </div>
      </header>
      <details className="memory-house__rules">
        <summary>{t.rules}</summary>
        <ol>
          {t.ruleTitles.map((title, index) => (
            <li key={title}>
              <strong>{title}</strong>
              <p>{t.ruleBodies[index]}</p>
            </li>
          ))}
        </ol>
      </details>
      <nav className="memory-house__plan" aria-label={t.plan} dir="ltr">
        <div className="memory-house__roof" aria-hidden>
          <span />
        </div>
        {[1, 0].map((floor) => (
          <div className="memory-house__floor" key={floor}>
            <span className="memory-house__floor-label" dir={language === 'ar' ? 'rtl' : 'ltr'}>
              {floor ? t.upstairs : t.ground}
            </span>
            <div className="memory-house__rooms">
              {MEMORY_HOUSE_ROOMS.map(
                (room, roomIndex) =>
                  room.floor === floor && (
                    <button
                      key={room.id}
                      type="button"
                      className="memory-house__room-button"
                      aria-pressed={address.roomIndex === roomIndex}
                      disabled={walk !== 'explore'}
                      onClick={() => selectPlace(roomIndex * 6)}
                    >
                      <svg viewBox="0 0 240 168" aria-hidden focusable="false">
                        <g transform="scale(1 .7)">
                          <MemoryHouseInterior roomIndex={roomIndex} id={`${id}-${room.id}`} />
                        </g>
                      </svg>
                      <span className="memory-house__room-number">{roomIndex + 1}</span>
                      <strong dir={language === 'ar' ? 'rtl' : 'ltr'}>
                        {memoryHouseRoomName(roomIndex, language)}
                      </strong>
                      <span className="memory-house__room-symbols">
                        {MEMORY_HOUSE_ROUTE.slice(roomIndex * 6, roomIndex * 6 + 6).map((entry) => (
                          <i
                            key={entry.pegId}
                            data-filled={!!pegOption(pegById(entry.pegId)!, choices[entry.pegId])}
                          >
                            {entry.symbol}
                          </i>
                        ))}
                      </span>
                    </button>
                  ),
              )}
            </div>
          </div>
        ))}
        <div className="memory-house__foundation">
          <Footprints size={16} aria-hidden />
          <span dir={language === 'ar' ? 'rtl' : 'ltr'}>{t.enter}</span>
          <span aria-hidden>01 → 36</span>
        </div>
      </nav>
      {completedWalk && (
        <div className="memory-house__complete" role="status">
          <Check size={24} aria-hidden />
          <div>
            <strong>{completedWalk === 'recall' ? t.completeRecall : t.complete}</strong>
            <p>
              {completedWalk === 'recall'
                ? t.completeBodyRecall.replace('{count}', String(totalPlaced))
                : totalPlaced === 0
                  ? t.completeBodyEmpty
                  : t.completeBody}
            </p>
          </div>
          <button
            ref={restartRef}
            type="button"
            onClick={() => startWalk(totalPlaced ? 'recall' : 'guided')}
          >
            {t.restart}
          </button>
        </div>
      )}
      <section className="memory-house__room" aria-label={roomName}>
        <header className="memory-house__room-header">
          <div>
            <span className="memory-house__eyebrow">
              {address.roomIndex + 1} / 6 ·{' '}
              {MEMORY_HOUSE_ROOMS[address.roomIndex]!.floor ? t.upstairs : t.ground}
            </span>
            <h3>{roomName}</h3>
          </div>
          <span aria-live="polite">
            {t.place} {selectedIndex + 1} {t.of} 36
          </span>
        </header>
        <div
          className="memory-house__canvas"
          role="group"
          aria-label={`${t.stage}: ${roomName}`}
          dir="ltr"
        >
          {active ? (
            <MemoryHouseRoomArt
              roomIndex={address.roomIndex}
              choices={choices}
              selectedIndex={selectedIndex}
              moment={moment}
              concealed={walk === 'recall'}
              revealed={revealed}
            />
          ) : null}
          {roomRoute.map((entry) => {
            const place = memoryHousePlace(address.roomIndex, entry.placeIndex);
            return (
              <button
                type="button"
                key={entry.pegId}
                className="memory-house__pin"
                style={{
                  left: `${(place.x + place.size * 0.57) / 9.6}%`,
                  top: `${Math.min(place.y + place.size * 0.96, 652) / 6.8}%`,
                }}
                aria-label={`${entry.index + 1}. ${memoryHousePlaceName(entry.placeIndex, language, address.roomIndex)} · ${entry.symbol}`}
                aria-pressed={entry.index === selectedIndex}
                disabled={walk !== 'explore'}
                onClick={() => selectPlace(entry.index)}
              >
                {entry.symbol}
              </button>
            );
          })}
        </div>
        <ol className="memory-house__places">
          {roomRoute.map((entry) => (
            <li key={entry.pegId}>
              <button
                type="button"
                aria-current={entry.index === selectedIndex ? 'step' : undefined}
                disabled={walk !== 'explore'}
                onClick={() => selectPlace(entry.index)}
              >
                <b>{entry.placeIndex + 1}</b>
                <span>{memoryHousePlaceName(entry.placeIndex, language, address.roomIndex)}</span>
                <strong>{entry.symbol}</strong>
              </button>
            </li>
          ))}
        </ol>
        <div ref={encounterRef} className="memory-house__encounter">
          <div className="memory-house__closeup">
            {active ? (
              <MemoryHouseRoomArt
                roomIndex={address.roomIndex}
                choices={choices}
                selectedIndex={selectedIndex}
                moment={moment}
                concealed={walk === 'recall'}
                revealed={revealed}
                focus
              />
            ) : null}
          </div>
          <div className="memory-house__story">
            <span className="memory-house__address">
              <b>{address.symbol}</b>
              {addressLabel}
            </span>
            <h4>{hidden ? t.hidden : (option?.name ?? t.empty)}</h4>
            {hidden ? (
              <>
                <p>{t.hiddenHint}</p>
                <button
                  type="button"
                  className="memory-house__primary"
                  onClick={() => setRevealed(true)}
                >
                  <Eye size={17} aria-hidden />
                  {t.reveal}
                </button>
              </>
            ) : option ? (
              <>
                {story ? (
                  <>
                    <p
                      className="memory-house__narration"
                      lang={story.proseLanguage}
                      dir={story.proseLanguage === 'ar' ? 'rtl' : 'ltr'}
                      aria-live="polite"
                    >
                      {story.narration[moment]}
                    </p>
                    <div className="memory-house__moments">
                      {SCENE_MOMENTS.map((value, index) => (
                        <button
                          type="button"
                          key={value}
                          aria-pressed={moment === value}
                          onClick={() => {
                            setPlaying(false);
                            setMoment(value);
                          }}
                        >
                          {index + 1}. {story.moments[value]}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (playing) setPlaying(false);
                        else {
                          setMoment('windup');
                          setPlaying(true);
                        }
                      }}
                    >
                      {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
                      {playing ? story.pause : story.play}
                    </button>
                  </>
                ) : (
                  <p>{t.personal}</p>
                )}
                <button
                  type="button"
                  className="memory-house__change"
                  disabled={disabled}
                  onClick={(event) => onChoose(address.pegId, event.currentTarget)}
                >
                  {t.change}
                </button>
              </>
            ) : (
              <>
                <p>{t.emptyHint}</p>
                <button
                  type="button"
                  className="memory-house__primary"
                  disabled={disabled}
                  onClick={(event) => onChoose(address.pegId, event.currentTarget)}
                >
                  {t.choose}
                </button>
              </>
            )}
          </div>
        </div>
        {walk !== 'explore' && (
          <footer className="memory-house__walk-controls">
            <button
              type="button"
              disabled={previousIndex === undefined}
              onClick={() => previousIndex !== undefined && selectPlace(previousIndex)}
            >
              <ArrowLeft size={17} aria-hidden />
              {t.previous}
            </button>
            <button
              type="button"
              onClick={() => {
                focusAfterWalkRef.current = 'start';
                setWalk('explore');
                setPlaying(false);
              }}
            >
              {t.leave}
            </button>
            <button
              type="button"
              className="memory-house__primary"
              disabled={hidden}
              onClick={() => {
                if (nextIndex === undefined) {
                  focusAfterWalkRef.current = 'restart';
                  setCompletedWalk(walk === 'recall' ? 'recall' : 'guided');
                  setSelectedIndex(0);
                  setWalk('explore');
                  setPlaying(false);
                } else selectPlace(nextIndex);
              }}
            >
              {nextIndex === undefined ? t.finish : t.next}
              <ArrowRight size={17} aria-hidden />
            </button>
          </footer>
        )}
      </section>
    </div>
  );
});
