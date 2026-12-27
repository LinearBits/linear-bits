import { countLabel } from '@/lib/utils/plural';
import { csvCell } from '@linearbits/shared/csv';
import { SPECIAL_CARDS, type PokerDeckId } from './decks';
import { deckCards, deckIsNumeric, type PokerStory, type VoteMetadata } from './pokerModel';

/** Numeric value of a card face, or null for special / non-numeric faces. */
export function parseCardValue(face: string): number | null {
  const f = face.trim();
  if (f === '½' || f === '1/2') return 0.5;
  if (f === SPECIAL_CARDS.unsure || f === SPECIAL_CARDS.break || f === SPECIAL_CARDS.infinity) {
    return null;
  }
  const n = Number(f);
  return Number.isFinite(n) ? n : null;
}

export function isSpecialCard(face: string): boolean {
  return (
    face === SPECIAL_CARDS.unsure || face === SPECIAL_CARDS.break || face === SPECIAL_CARDS.infinity
  );
}

interface OutlierDebate {
  lowFace: string;
  highFace: string;
  lowVoters: string[];
  highVoters: string[];
  spread: number;
}

interface ConfidenceSummary {
  high: number;
  med: number;
  low: number;
  averageRate: number; // 0 to 1
}

export interface PokerStats {
  /** Total voters counted (seated players who cast any card). */
  count: number;
  /** Voters whose card parsed to a number. */
  numericCount: number;
  average: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  /** 50th percentile (identical to median). */
  p50: number | null;
  /** 90th percentile of numeric estimates. */
  p90: number | null;
  /** Numeric spread (max − min); null when < 1 numeric vote. */
  spread: number | null;
  /** Population standard deviation of numeric votes; null when < 2. */
  stdDev: number | null;
  /**
   * 0–1 tightness of the numeric votes (1 = identical, 0 = maximally spread
   * across the deck). Derived from stdDev relative to the deck's own range so
   * it reads the same whatever the scale. null with < 2 numeric votes.
   */
  tightness: number | null;
  /** Most common raw face(s). */
  mode: string[];
  /** Faces in deck order with their tallies (only faces that got votes). */
  distribution: { face: string; count: number; special: boolean }[];
  /** Every voter cast the exact same face. */
  consensus: boolean;
  /** 0–1 share of voters on the most common face (1 = unanimous). */
  agreement: number;
  /** Deck face nearest-above the average — the number to reach for. */
  suggested: string | null;
  /** peerIds that cast the lowest / highest numeric card (discussion prompts). */
  lowVoters: string[];
  highVoters: string[];
  /** Outlier debate trigger when there is a significant numeric divergence. */
  outlierDebate: OutlierDebate | null;
  /** Aggregate confidence breakdown across votes if provided. */
  confidenceSummary: ConfidenceSummary | null;
}

/**
 * Aggregate revealed votes into presentation-ready stats.
 * `votes` is peerId→face; only ids in `seated` are counted.
 */
export function computeStats(
  votes: Record<string, string>,
  deckId: PokerDeckId,
  customCards: string[] | undefined,
  seated: ReadonlySet<string>,
  voteMetadata?: Record<string, VoteMetadata>,
): PokerStats {
  const faces = deckCards(deckId, customCards);
  const numericDeck = deckIsNumeric(deckId, customCards);
  const entries = Object.entries(votes).filter(([id, face]) => seated.has(id) && face != null);

  const count = entries.length;
  const tally = new Map<string, number>();
  const numeric: { id: string; value: number }[] = [];
  for (const [id, face] of entries) {
    tally.set(face, (tally.get(face) ?? 0) + 1);
    const v = parseCardValue(face);
    if (v != null) numeric.push({ id, value: v });
  }

  const numericCount = numeric.length;
  const values = numeric.map((n) => n.value).sort((a, b) => a - b);
  const sum = values.reduce((acc, v) => acc + v, 0);
  const average = numericCount ? sum / numericCount : null;
  const median = numericCount
    ? values.length % 2
      ? values[(values.length - 1) / 2]!
      : (values[values.length / 2 - 1]! + values[values.length / 2]!) / 2
    : null;
  const min = numericCount ? values[0]! : null;
  const max = numericCount ? values[values.length - 1]! : null;
  const spread = numericCount ? max! - min! : null;
  const p50 = median;
  const p90 = numericCount
    ? values[Math.min(values.length - 1, Math.floor(values.length * 0.9))]!
    : null;

  let stdDev: number | null = null;
  let tightness: number | null = null;
  if (numericCount >= 2 && average != null) {
    const variance = values.reduce((acc, v) => acc + (v - average) ** 2, 0) / numericCount;
    stdDev = Math.sqrt(variance);
    const deckValues = faces.map((f) => parseCardValue(f)).filter((v): v is number => v != null);
    const deckSpan = deckValues.length ? Math.max(...deckValues) - Math.min(...deckValues) : 0;
    const worst = deckSpan / 2;
    tightness = worst > 0 ? Math.max(0, Math.min(1, 1 - stdDev / worst)) : 1;
  }

  let modeCount = 0;
  for (const c of tally.values()) modeCount = Math.max(modeCount, c);
  const mode = [...tally.entries()]
    .filter(([, c]) => c === modeCount)
    .map(([face]) => face)
    .sort((a, b) => faces.indexOf(a) - faces.indexOf(b));

  const distribution = faces
    .filter((face) => tally.has(face))
    .map((face) => ({ face, count: tally.get(face)!, special: isSpecialCard(face) }));

  const consensus = count > 0 && tally.size === 1;
  const agreement = count > 0 ? modeCount / count : 0;

  let suggested: string | null = null;
  if (numericDeck && average != null) {
    suggested = nearestFaceAtLeast(average, faces);
  } else if (mode.length) {
    suggested = mode[0]!;
  }

  const lowVoters = min != null ? numeric.filter((n) => n.value === min).map((n) => n.id) : [];
  const highVoters = max != null ? numeric.filter((n) => n.value === max).map((n) => n.id) : [];

  let outlierDebate: OutlierDebate | null = null;
  if (
    numericCount >= 2 &&
    spread != null &&
    spread > 0 &&
    lowVoters.length > 0 &&
    highVoters.length > 0
  ) {
    const lowFace = votes[lowVoters[0]!] ?? (min != null ? String(min) : '');
    const highFace = votes[highVoters[0]!] ?? (max != null ? String(max) : '');
    outlierDebate = {
      lowFace,
      highFace,
      lowVoters,
      highVoters,
      spread,
    };
  }

  let confidenceSummary: ConfidenceSummary | null = null;
  if (voteMetadata) {
    let high = 0;
    let med = 0;
    let low = 0;
    for (const [id] of entries) {
      const conf = voteMetadata[id]?.confidence;
      if (conf === 'high') high++;
      else if (conf === 'med') med++;
      else if (conf === 'low') low++;
    }
    const totalConf = high + med + low;
    if (totalConf > 0) {
      const averageRate = (high * 1.0 + med * 0.6 + low * 0.2) / totalConf;
      confidenceSummary = { high, med, low, averageRate };
    }
  }

  return {
    count,
    numericCount,
    average,
    median,
    min,
    max,
    p50,
    p90,
    spread,
    stdDev,
    tightness,
    mode,
    distribution,
    consensus,
    agreement,
    suggested,
    lowVoters,
    highVoters,
    outlierDebate,
    confidenceSummary,
  };
}

/** Smallest deck face whose value is ≥ target (rounds estimates *up*). */
export function nearestFaceAtLeast(target: number, faces: string[]): string | null {
  if (!Number.isFinite(target)) return null;
  const numeric = faces
    .map((face) => ({ face, value: parseCardValue(face) }))
    .filter((x): x is { face: string; value: number } => x.value != null)
    .sort((a, b) => a.value - b.value);
  if (!numeric.length) return null;
  for (const n of numeric) if (n.value >= target - 1e-9) return n.face;
  return numeric[numeric.length - 1]!.face;
}

/** Qualitative label + tone for an agreement share. */
export function agreementLabel(
  consensus: boolean,
  agreement: number,
  count: number,
): {
  key: 'consensus' | 'strong' | 'mixed' | 'scattered' | 'none';
  tone: 'good' | 'accent' | 'bad';
} {
  if (count === 0) return { key: 'none', tone: 'accent' };
  if (consensus) return { key: 'consensus', tone: 'good' };
  if (agreement >= 0.6) return { key: 'strong', tone: 'good' };
  if (agreement >= 0.4) return { key: 'mixed', tone: 'accent' };
  return { key: 'scattered', tone: 'bad' };
}

interface SessionRecap {
  done: number;
  total: number;
  /** Sum of numeric estimates across estimated stories. */
  totalPoints: number;
  /** Stories whose estimate parsed to a number. */
  pointed: number;
  /** totalPoints / pointed, or null when nothing is pointed. */
  avgPoints: number | null;
  /** Largest single numeric estimate landed this session. */
  biggest: number | null;
}

/** Roll a backlog up into a session recap (points, velocity, extremes). */
export function sessionRecap(stories: PokerStory[]): SessionRecap {
  const estimated = stories.filter((s) => s.estimate != null);
  let totalPoints = 0;
  let pointed = 0;
  let biggest: number | null = null;
  for (const s of estimated) {
    const v = parseCardValue(s.estimate!);
    if (v != null) {
      totalPoints += v;
      pointed += 1;
      biggest = biggest == null ? v : Math.max(biggest, v);
    }
  }
  return {
    done: estimated.length,
    total: stories.length,
    totalPoints,
    pointed,
    avgPoints: pointed ? totalPoints / pointed : null,
    biggest,
  };
}

/** Localized copy for {@link buildSessionSummary} — matches the `poker` locale section. */
interface SessionSummaryStrings {
  summaryTitle: string;
  summaryEmpty: string;
  summaryTotal: (points: number, count: number) => string;
}

/** Markdown summary of estimated stories — for copying into a backlog tool. */
export function buildSessionSummary(stories: PokerStory[], strings: SessionSummaryStrings): string {
  const estimated = stories.filter((s) => s.estimate != null);
  const lines = [`# ${strings.summaryTitle}`, ''];
  if (!estimated.length) {
    lines.push(strings.summaryEmpty);
  } else {
    let total = 0;
    for (const s of estimated) {
      const v = parseCardValue(s.estimate!);
      if (v != null) total += v;
      lines.push(`- **${s.estimate}** · ${s.title}`);
    }
    lines.push('', strings.summaryTotal(total, estimated.length));
  }
  return lines.join('\n');
}

/** Column headers for {@link buildSessionCsv}. */
interface SessionCsvStrings {
  colStory: string;
  colEstimate: string;
  colNotes: string;
}

/** Estimated stories as a CSV — importable into Jira, Linear or a sheet. */
export function buildSessionCsv(stories: PokerStory[], strings: SessionCsvStrings): string {
  const header = [strings.colStory, strings.colEstimate, strings.colNotes].map(csvCell).join(',');
  const rows = stories
    .filter((s) => s.estimate != null)
    .map((s) => [s.title, s.estimate ?? '', s.notes ?? ''].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

/** Slack / Discord formatted summary for one-tap sharing. */
export function buildSlackSummary(stories: PokerStory[]): string {
  const estimated = stories.filter((s) => s.estimate != null);
  if (!estimated.length) return '• No estimated stories yet.';
  const lines = ['*Planning Poker Estimation Summary*', ''];
  let total = 0;
  for (const s of estimated) {
    const v = parseCardValue(s.estimate!);
    if (v != null) total += v;
    const pTag = s.priority ? ` [${s.priority}]` : '';
    lines.push(`• \`${s.estimate}\` — *${s.title}*${pTag}`);
  }
  lines.push(
    '',
    `*Total Points:* ${total} pts (${countLabel(estimated.length, 'story', 'stories')})`,
  );
  return lines.join('\n');
}

/** Formatted Markdown retrospective summary report. */
export function buildRetrospectiveSummary(stories: PokerStory[]): string {
  const recap = sessionRecap(stories);
  const estimated = stories.filter((s) => s.estimate != null);
  const lines = [
    '# Sprint Estimation Retrospective',
    '',
    `- **Completed Stories:** ${recap.done} / ${recap.total}`,
    `- **Total Story Points:** ${recap.totalPoints} pts`,
    `- **Average Velocity / Story:** ${recap.avgPoints != null ? recap.avgPoints.toFixed(1) : 'N/A'} pts`,
    `- **Largest Complexity Spike:** ${recap.biggest ?? 'N/A'} pts`,
    '',
    '## Backlog Breakdown',
    '',
  ];
  if (!estimated.length) {
    lines.push('_No stories were estimated during this session._');
  } else {
    for (const s of estimated) {
      const pTag = s.priority ? ` \`${s.priority}\`` : '';
      lines.push(`- **[${s.estimate}]** ${s.title}${pTag}`);
      if (s.notes) {
        lines.push(`  > ${s.notes.split('\n')[0]}`);
      }
    }
  }
  return lines.join('\n');
}
