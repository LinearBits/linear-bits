import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { copyToClipboard } from '@linearbits/design';
import { CopyIcon, DownloadIcon, Maximize2Icon, PauseIcon, PlayIcon } from 'lucide-react';
import { useMemoryAlphabetLocale } from './memoryAlphabetLocale';
import { ALPHABET_TOOLS_TEXT } from './alphabetToolsText';
import { PegPlate } from './PegPlate';
import { downloadPegSvg, serializePegSvg } from './pegSvgExport';
import { SCENE_MOMENTS, type SceneMoment } from './pegSceneStories';
import { pegSceneStoryText } from './pegSceneStoryText';
import type { PegOption } from './pegs';
import './memory-alphabet-tools.css';

export function PegObjectStudio({ option }: { option: PegOption }) {
  const { language } = useMemoryAlphabetLocale();
  const t = ALPHABET_TOOLS_TEXT[language];
  const [size, setSize] = useState(360);
  const [isolated, setIsolated] = useState(false);
  const [notice, setNotice] = useState('');
  const [moment, setMoment] = useState<SceneMoment>('reveal');
  const [playing, setPlaying] = useState(false);
  const story = pegSceneStoryText(option, language);
  const hasStory = story !== null;
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  // An export can take seconds (it inlines the plate's images); its notice
  // belongs to the peg it started on, not to whichever peg is open when it ends.
  const exportEpoch = useRef(0);
  useEffect(() => {
    exportEpoch.current += 1;
    setNotice('');
    setPlaying(false);
    setMoment('reveal');
  }, [option.id]);
  useEffect(() => {
    if (!playing || isolated || !hasStory) return;
    const timer = window.setTimeout(() => {
      const next = SCENE_MOMENTS[SCENE_MOMENTS.indexOf(moment) + 1];
      if (next) setMoment(next);
      else setPlaying(false);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [playing, isolated, hasStory, moment]);
  useEffect(() => {
    const pauseHidden = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener('visibilitychange', pauseHidden);
    return () => document.removeEventListener('visibilitychange', pauseHidden);
  }, []);

  function exportArt(copy: boolean) {
    const svg = artRef.current?.querySelector<SVGSVGElement>('.peg-art__drawing');
    if (!svg) return;
    const epoch = ++exportEpoch.current;
    const svgPromise = serializePegSvg(svg, option.name);
    if (copy) {
      copyToClipboard(svgPromise, {
        onSuccess: () => {
          if (epoch === exportEpoch.current) setNotice(t.copied);
        },
        onError: () => {
          if (epoch === exportEpoch.current) setNotice(t.exportError);
        },
      });
      return;
    }
    svgPromise.then(
      (source) => {
        if (epoch !== exportEpoch.current) return;
        downloadPegSvg(source, `${option.id}-${isolated ? 'object' : 'scene'}`);
        setNotice(t.exported);
      },
      () => {
        if (epoch === exportEpoch.current) setNotice(t.exportError);
      },
    );
  }

  return (
    <details
      ref={detailsRef}
      className="peg-object-studio"
      onToggle={(event) => {
        if (!event.currentTarget.open) {
          setPlaying(false);
          return;
        }
        if (hasStory)
          event.currentTarget.querySelector('summary')?.scrollIntoView?.({ block: 'start' });
      }}
    >
      <summary>
        <Maximize2Icon size={16} aria-hidden />
        {hasStory ? story.explore : t.inspect}
      </summary>
      {hasStory && !isolated && (
        <section className="peg-heart-story" aria-label={story.title}>
          <div className="peg-heart-story__head peg-tools-row">
            <h4 lang={story.proseLanguage} dir={story.proseLanguage === 'ar' ? 'rtl' : 'ltr'}>
              {story.title}
            </h4>
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                if (playing) setPlaying(false);
                else {
                  detailsRef.current
                    ?.querySelector('summary')
                    ?.scrollIntoView?.({ block: 'start' });
                  setMoment('windup');
                  setPlaying(true);
                }
              }}
            >
              {playing ? <PauseIcon size={16} aria-hidden /> : <PlayIcon size={16} aria-hidden />}
              {playing ? story.pause : story.play}
            </button>
          </div>
          <div className="peg-heart-story__moments" role="group" aria-label={story.explore}>
            {SCENE_MOMENTS.map((step, index) => (
              <button
                tabIndex={0}
                key={step}
                type="button"
                aria-pressed={moment === step}
                onClick={() => {
                  detailsRef.current
                    ?.querySelector('summary')
                    ?.scrollIntoView?.({ block: 'start' });
                  setPlaying(false);
                  setMoment(step);
                }}
              >
                {index + 1}. {story.moments[step]}
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="peg-object-viewport" ref={artRef}>
        <div
          style={{ '--object-size': `${size}px` } as CSSProperties}
          className="peg-object-picture"
          role="img"
          lang={hasStory && !isolated ? story.proseLanguage : undefined}
          aria-label={
            hasStory && !isolated ? `${option.name}. ${story.narration[moment]}` : option.name
          }
        >
          <PegPlate option={option} isolated={isolated} sceneMoment={moment} eager />
        </div>
      </div>
      {hasStory && !isolated && (
        <>
          <p
            className="peg-heart-story__narration peg-story__copy"
            role="status"
            lang={story.proseLanguage}
            dir={story.proseLanguage === 'ar' ? 'rtl' : 'ltr'}
          >
            {story.narration[moment]}
          </p>
          <p
            className="peg-tools-note"
            dir={option.glyph === 'heart' && language === 'ar' ? 'rtl' : 'ltr'}
          >
            {story.props}
          </p>
        </>
      )}
      <div className="peg-tools-row">
        <label className="peg-tools-range">
          {t.zoom}
          <input
            type="range"
            min="160"
            max="520"
            step="20"
            value={size}
            onChange={(event) => setSize(Number(event.target.value))}
          />
        </label>
        <label className="peg-tools-check">
          <input
            type="checkbox"
            checked={isolated}
            onChange={(event) => {
              setPlaying(false);
              setIsolated(event.target.checked);
            }}
          />
          {t.isolated}
        </label>
      </div>
      <div className="peg-tools-row">
        <button
          tabIndex={0}
          type="button"
          disabled={Boolean(option.emoji) || playing}
          onClick={() => void exportArt(false)}
        >
          <DownloadIcon size={16} aria-hidden />
          {t.download}
        </button>
        <button
          tabIndex={0}
          type="button"
          disabled={Boolean(option.emoji) || playing}
          onClick={() => void exportArt(true)}
        >
          <CopyIcon size={16} aria-hidden />
          {t.copy}
        </button>
      </div>
      {option.emoji && <p className="peg-tools-note">{t.personalArt}</p>}
      {notice && (
        <span className="peg-tools-note" role="status">
          {notice}
        </span>
      )}
    </details>
  );
}
