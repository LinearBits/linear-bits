import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckIcon, RefreshCwIcon, TargetIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import { useMemoryAlphabetLocale } from './memoryAlphabetLocale';
import { PegPlate } from './PegPlate';
import {
  DRILL_MIN_PEGS,
  EMPTY_DRILL_SCORE,
  buildDrillQuestion,
  drillPictureCount,
  drillPool,
  scoreDrill,
  type DrillQuestion,
  type DrillScore,
} from './drillQuestions';
import { ALL_PEGS } from './pegs';
import './memory-alphabet-practice.css';

const SESSION_LENGTH = 10;

interface PracticeText {
  distinct: string;
  pace: string;
  length: string;
  question: (current: number) => string;
  progress: string;
  complete: string;
  accuracy: string;
  best: string;
  results: string;
  restart: string;
  review: string;
  perfect: string;
  missed: string;
  retry: (count: number) => string;
  targeted: string;
}

const PRACTICE_TEXT: Record<MemoryAlphabetLanguage, PracticeText> = {
  en: {
    distinct: 'Choose at least four different picture names so every question has a clear answer.',
    pace: 'A little practice makes it yours.',
    length: '10 questions. No timer. Take your time.',
    question: (current) => `Question ${current} of 10`,
    progress: 'Session progress',
    complete: 'Practice complete',
    accuracy: 'Accuracy',
    best: 'Best streak',
    results: 'See results',
    restart: 'Start a fresh round',
    review: 'A missed picture is a useful clue. Revisit these connections, then try them again.',
    perfect: 'Every picture recalled. Another round can help those connections stick.',
    missed: 'Pictures to revisit',
    retry: (count) => `Retry missed pictures (${count})`,
    targeted: 'Practicing your missed pictures',
  },
  es: {
    distinct:
      'Elige al menos cuatro imágenes con nombres distintos para que cada pregunta tenga una respuesta clara.',
    pace: 'Un poco de práctica lo hace tuyo.',
    length: '10 preguntas. Sin cronómetro. A tu ritmo.',
    question: (current) => `Pregunta ${current} de 10`,
    progress: 'Progreso de la sesión',
    complete: 'Práctica completada',
    accuracy: 'Aciertos',
    best: 'Mejor racha',
    results: 'Ver resultados',
    restart: 'Empezar otra ronda',
    review: 'Una imagen olvidada es una pista útil. Repasa estas conexiones y vuelve a intentarlo.',
    perfect: 'Recordaste todas las imágenes. Otra ronda puede reforzar esas conexiones.',
    missed: 'Imágenes para repasar',
    retry: (count) => `Repetir imágenes falladas (${count})`,
    targeted: 'Practicando las imágenes falladas',
  },
  fr: {
    distinct:
      'Choisissez au moins quatre images aux noms différents pour que chaque question ait une réponse claire.',
    pace: 'Un peu de pratique pour vous l’approprier.',
    length: '10 questions. Sans chronomètre. À votre rythme.',
    question: (current) => `Question ${current} sur 10`,
    progress: 'Progression de la séance',
    complete: 'Entraînement terminé',
    accuracy: 'Réussite',
    best: 'Meilleure série',
    results: 'Voir les résultats',
    restart: 'Commencer une nouvelle série',
    review: 'Une image oubliée est un indice utile. Revoyez ces liens, puis réessayez.',
    perfect: 'Vous avez retrouvé toutes les images. Une autre série peut renforcer ces liens.',
    missed: 'Images à revoir',
    retry: (count) => `Revoir les images manquées (${count})`,
    targeted: 'Entraînement sur les images manquées',
  },
  ar: {
    distinct: 'اختر أربع صور على الأقل بأسماء مختلفة حتى تكون لكل سؤال إجابة واضحة.',
    pace: 'قليل من التدريب يجعلها جزءًا منك.',
    length: '10 أسئلة. بلا مؤقت. خذ وقتك.',
    question: (current) => `السؤال ${current} من 10`,
    progress: 'تقدم التدريب',
    complete: 'اكتمل التدريب',
    accuracy: 'الدقة',
    best: 'أفضل سلسلة صحيحة',
    results: 'عرض النتيجة',
    restart: 'ابدأ جولة جديدة',
    review: 'الصورة التي نسيتها تدلك على ما يحتاج تدريبًا. راجع هذه الروابط ثم جرّب مجددًا.',
    perfect: 'تذكرت كل الصور. جولة أخرى تساعد على تثبيت الروابط.',
    missed: 'صور للمراجعة',
    retry: (count) => `تدرّب على الصور التي أخطأت فيها (${count})`,
    targeted: 'تدريب على الصور التي أخطأت فيها',
  },
};

interface PracticeSession {
  score: DrillScore;
  question: DrillQuestion | null;
  answeredId: string | null;
  missed: readonly string[];
  targets: readonly string[] | undefined;
  completed: boolean;
}

const EMPTY_SESSION: PracticeSession = {
  score: EMPTY_DRILL_SCORE,
  question: null,
  answeredId: null,
  missed: [],
  targets: undefined,
  completed: false,
};

export interface PegDrillProps {
  choices: Readonly<Record<string, string>>;
  active?: boolean;
  /** Injected in tests; the app uses `Math.random`. */
  random?: () => number;
}

// Memoized: the alphabet studio keeps every tab mounted and re-renders on each
// search keystroke and picture-size tick, none of which reach this panel.
export const PegDrill = memo(function PegDrill({
  choices,
  active = true,
  random = Math.random,
}: PegDrillProps) {
  const locale = useMemoryAlphabetLocale();
  const text = PRACTICE_TEXT[locale.language];
  const pool = useMemo(() => drillPool(ALL_PEGS, choices), [choices]);
  const deckKey = pool.map(({ peg, option }) => `${peg.id}:${option.id}`).join('|');
  const [session, setSession] = useState<PracticeSession>(EMPTY_SESSION);
  const promptRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const summaryRef = useRef<HTMLHeadingElement>(null);
  const { score, question, answeredId, missed, completed } = session;

  useEffect(() => setSession(EMPTY_SESSION), [deckKey]);

  // Focus follows the drill's own steps, not the tab becoming active: arrowing
  // onto the Drill tab must leave focus on the tab, or roving tab arrows break.
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  useEffect(() => {
    if (!activeRef.current) return;
    if (completed) summaryRef.current?.focus();
    else if (answeredId) nextRef.current?.focus();
    else if (question) promptRef.current?.focus();
  }, [question, answeredId, completed]);

  const start = useCallback(
    (targets?: readonly string[]) => {
      const nextQuestion = buildDrillQuestion(pool, random, undefined, targets);
      setSession({ ...EMPTY_SESSION, question: nextQuestion, targets });
    },
    [pool, random],
  );

  const answer = useCallback((choiceId: string) => {
    setSession((previous) => {
      if (
        !previous.question ||
        previous.answeredId ||
        previous.completed ||
        !previous.question.choices.some((choice) => choice.id === choiceId)
      )
        return previous;
      const correct = choiceId === previous.question.answer.id;
      return {
        ...previous,
        answeredId: choiceId,
        score: scoreDrill(previous.score, correct),
        missed:
          correct || previous.missed.includes(previous.question.pegId)
            ? previous.missed
            : [...previous.missed, previous.question.pegId],
      };
    });
  }, []);

  const advance = () => {
    if (!question || !answeredId || completed) return;
    const finished = score.asked >= SESSION_LENGTH;
    const nextQuestion = finished
      ? null
      : buildDrillQuestion(pool, random, question.pegId, session.targets);
    setSession((previous) =>
      previous.question !== question || !previous.answeredId
        ? previous
        : { ...previous, question: nextQuestion, answeredId: null, completed: finished },
    );
  };

  if (drillPictureCount(pool) < DRILL_MIN_PEGS) {
    const missing = DRILL_MIN_PEGS - pool.length;
    return (
      <section
        className="peg-drill peg-drill--session"
        aria-label={locale.drill.label}
        data-testid="peg-drill"
        lang={locale.language}
        dir={locale.direction}
      >
        <p className="peg-drill__locked">
          {pool.length < DRILL_MIN_PEGS ? locale.drill.locked(missing) : text.distinct}
        </p>
      </section>
    );
  }

  if (completed) {
    const accuracy = Math.round((score.right / score.asked) * 100);
    return (
      <section
        className="peg-drill peg-drill--session peg-drill--complete"
        aria-label={locale.drill.label}
        data-testid="peg-drill"
        lang={locale.language}
        dir={locale.direction}
      >
        <span className="peg-drill__complete-mark" aria-hidden>
          <CheckIcon />
        </span>
        <h3 className="peg-drill__title" ref={summaryRef} tabIndex={-1}>
          {text.complete}
        </h3>
        <p className="peg-drill__intro">{missed.length ? text.review : text.perfect}</p>
        <dl className="peg-drill__summary">
          <div>
            <dt>{text.accuracy}</dt>
            <dd>{accuracy}%</dd>
          </div>
          <div>
            <dt>{locale.drill.right}</dt>
            <dd>
              {score.right}/{score.asked}
            </dd>
          </div>
          <div>
            <dt>{text.best}</dt>
            <dd>{score.best}</dd>
          </div>
        </dl>
        {missed.length > 0 ? (
          <div className="peg-drill__review">
            <h4>{text.missed}</h4>
            <ul className="peg-drill__missed">
              {pool
                .filter(({ peg }) => missed.includes(peg.id))
                .map(({ peg, option }) => (
                  <li key={peg.id}>
                    <strong>{peg.symbol}</strong>
                    <span className="peg-drill__missed-kind" data-kind={peg.kind}>
                      {locale.kind[peg.kind]}
                    </span>
                    <bdi>{option.name}</bdi>
                  </li>
                ))}
            </ul>
          </div>
        ) : null}
        <div className="peg-drill__actions">
          {missed.length > 0 ? (
            <button
              tabIndex={0}
              type="button"
              className="peg-drill__start"
              onClick={() => start(missed)}
            >
              <TargetIcon aria-hidden />
              {text.retry(missed.length)}
            </button>
          ) : null}
          <button tabIndex={0} type="button" className="peg-drill__next" onClick={() => start()}>
            <RefreshCwIcon aria-hidden />
            {text.restart}
          </button>
        </div>
      </section>
    );
  }

  if (!question) {
    return (
      <section
        className="peg-drill peg-drill--session"
        aria-label={locale.drill.label}
        data-testid="peg-drill"
        lang={locale.language}
        dir={locale.direction}
      >
        <span className="peg-drill__complete-mark" aria-hidden>
          <TargetIcon />
        </span>
        <h3 className="peg-drill__title">{text.pace}</h3>
        <p className="peg-drill__intro">{locale.drill.intro(pool.length)}</p>
        <p className="peg-drill__session-note">{text.length}</p>
        <button tabIndex={0} type="button" className="peg-drill__start" onClick={() => start()}>
          {locale.drill.start}
        </button>
      </section>
    );
  }

  const correct = answeredId === question.answer.id;
  const toPicture = question.direction === 'to-picture';

  return (
    <section
      className="peg-drill peg-drill--session"
      aria-label={locale.drill.label}
      data-testid="peg-drill"
      lang={locale.language}
      dir={locale.direction}
      onKeyDown={(e) => {
        // Ctrl/Cmd+digit switches browser tabs; it is not an answer.
        if (answeredId || e.altKey || e.ctrlKey || e.metaKey) return;
        const idx = Number(e.key) - 1;
        if (Number.isInteger(idx) && idx >= 0 && idx < question.choices.length) {
          const choice = question.choices[idx];
          if (choice) {
            e.preventDefault();
            answer(choice.id);
          }
        }
      }}
    >
      <div className="peg-drill__progress">
        <span>{text.question(score.asked + (answeredId ? 0 : 1))}</span>
        {session.targets ? <span className="peg-drill__targeted">{text.targeted}</span> : null}
        <progress max={SESSION_LENGTH} value={score.asked} aria-label={text.progress} />
      </div>
      <header className="peg-drill__bar">
        <p className="peg-drill__score">
          <span className="sr-only">{locale.drill.score(score.right, score.asked)}</span>
          <span className="peg-drill__score-value" aria-hidden>
            {score.right}/{score.asked}
          </span>
          <span className="peg-drill__score-label" aria-hidden>
            {locale.drill.right}
          </span>
        </p>
        <p className="peg-drill__streak" data-hot={score.streak >= 3 ? '' : undefined}>
          <span className="peg-drill__streak-value">{score.streak}</span>
          <span className="peg-drill__score-label">{locale.drill.streak}</span>
          {score.best > score.streak ? (
            <span className="peg-drill__best">{locale.drill.best(score.best)}</span>
          ) : null}
        </p>
        <button
          tabIndex={0}
          type="button"
          className="peg-drill__reset"
          onClick={() => start(session.targets)}
          title={locale.drill.reset}
          aria-label={locale.drill.reset}
        >
          <RefreshCwIcon className="peg-drill__reset-icon" aria-hidden />
        </button>
      </header>

      <div className="peg-drill__prompt-row">
        <h3 className="peg-drill__prompt" ref={promptRef} tabIndex={-1}>
          {toPicture ? (
            <>
              {locale.drill.picturePrompt[0]}
              <strong className="peg-drill__prompt-symbol">{question.symbol}</strong>
              {locale.drill.picturePrompt[1]}
            </>
          ) : (
            locale.drill.pegPrompt
          )}
        </h3>
        {toPicture ? (
          <span className="peg-drill__kind-tag" data-kind={question.kind}>
            {locale.kind[question.kind]}
          </span>
        ) : null}
      </div>

      {toPicture ? null : (
        <>
          <div className="peg-drill__stage" role="img" aria-label={question.answer.option.name}>
            {active && <PegPlate option={question.answer.option} />}
          </div>
          <p className="peg-drill__picture-name" aria-hidden>
            {question.answer.option.name}
          </p>
        </>
      )}

      <div
        className="peg-drill__choices"
        role="group"
        aria-label={toPicture ? locale.drill.pictureGroup(question.symbol) : locale.drill.pegGroup}
      >
        {question.choices.map((choice, choiceIndex) => {
          const picked = answeredId === choice.id;
          const isAnswer = choice.id === question.answer.id;
          return (
            <button
              tabIndex={0}
              key={choice.id}
              type="button"
              className={cn(
                'peg-drill__choice',
                answeredId && isAnswer && 'peg-drill__choice--right',
                picked && !isAnswer && 'peg-drill__choice--wrong',
              )}
              disabled={Boolean(answeredId)}
              onClick={() => answer(choice.id)}
              aria-keyshortcuts={String(choiceIndex + 1)}
              aria-label={
                toPicture
                  ? choice.option.name
                  : `${locale.drill.pegChoice(choice.symbol)} (${locale.kind[choice.kind]})`
              }
            >
              {toPicture ? (
                <>
                  {active && <PegPlate option={choice.option} size="sm" />}
                  <span className="peg-drill__choice-name" lang={locale.properNameLanguage}>
                    {choice.option.name}
                  </span>
                </>
              ) : (
                <>
                  <span className="peg-drill__choice-symbol">{choice.symbol}</span>
                  <span className="peg-drill__choice-kind" data-kind={choice.kind}>
                    {locale.kind[choice.kind]}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>

      <div className="peg-drill__result">
        <p
          className={cn('peg-drill__verdict', correct && 'peg-drill__verdict--right')}
          role="status"
          aria-atomic="true"
        >
          {answeredId ? (
            <>
              {correct ? (
                <CheckIcon className="peg-drill__verdict-icon" aria-hidden />
              ) : (
                <XIcon className="peg-drill__verdict-icon" aria-hidden />
              )}
              {locale.drill.verdict(correct, question.symbol, question.answer.option.name)}
            </>
          ) : null}
        </p>
        {answeredId ? (
          <button
            tabIndex={0}
            type="button"
            className="peg-drill__next"
            onClick={advance}
            ref={nextRef}
          >
            {score.asked >= SESSION_LENGTH ? text.results : locale.drill.next}
          </button>
        ) : null}
      </div>
    </section>
  );
});
