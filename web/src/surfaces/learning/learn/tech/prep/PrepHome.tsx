import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@linearbits/design/ui/formControls';
import { ToggleGroup, ToggleGroupItem } from '@linearbits/design/ui/ToggleGroup';
import type { TechSkillDef } from '@/content/techSkills.data';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { TechSkillIcon } from '../TechSkillIcon';
import {
  dueByTopic,
  PREP_LEVEL_LABELS,
  PREP_LEVELS,
  PREP_TRACKS,
  topicQuestionIds,
  type PrepLevelFilter,
} from './prepQuestions';
import { DEFAULT_PREP_LENGTH, PREP_LENGTHS, type PrepRun } from './prepRoute';
import { RecallBar } from './RecallBar';
import { topicGuideSummary } from './topicGuides';
import { countRecall, type TopicReviewCards } from './topicReviewCards';

const RESUME_TRACK = 'resume';
const MAX_RESUME_TOPICS = 10;

interface TrackChoice {
  readonly id: string;
  readonly label: string;
  readonly topicIds: readonly string[];
}

/** Where an interview-prep session is set up: what is due, or a set by role and topic. */
export function PrepHome({
  skills,
  skillById,
  cards,
  settled,
  initialSkillIds,
  resumeSkillIds,
  onStart,
  onOpenSkill,
}: {
  skills: readonly TechSkillDef[];
  skillById: ReadonlyMap<string, TechSkillDef>;
  cards: TopicReviewCards;
  settled: boolean;
  initialSkillIds: readonly string[];
  resumeSkillIds: ReadonlySet<string>;
  onStart: (run: PrepRun) => void;
  onOpenSkill: (skillId: string) => void;
}) {
  const tracks = useMemo<TrackChoice[]>(() => {
    const available = PREP_TRACKS.map((track) => ({
      ...track,
      topicIds: track.topicIds.filter((id) => skillById.has(id)),
    })).filter((track) => track.topicIds.length > 0);
    // Topics with a guide first: they have the most to practise.
    const onResume = [...resumeSkillIds]
      .filter((id) => skillById.has(id))
      .sort((a, b) => Number(!topicGuideSummary(a)) - Number(!topicGuideSummary(b)))
      .slice(0, MAX_RESUME_TOPICS);
    return onResume.length
      ? [{ id: RESUME_TRACK, label: 'My resume', topicIds: onResume }, ...available]
      : available;
  }, [resumeSkillIds, skillById]);

  const [picked, setPicked] = useState<readonly string[] | null>(() => {
    const known = initialSkillIds.filter((id) => skillById.has(id));
    return known.length > 0 ? known : null;
  });
  const [length, setLength] = useState(DEFAULT_PREP_LENGTH);
  const [level, setLevel] = useState<PrepLevelFilter>('all');
  const topicIds = useMemo(() => picked ?? tracks[0]?.topicIds ?? [], [picked, tracks]);
  const activeTrack = tracks.find((track) => track.topicIds.join() === topicIds.join())?.id;
  const topics = topicIds.flatMap((id) => skillById.get(id) ?? []);
  const others = useMemo(
    () =>
      skills
        .filter((skill) => !topicIds.includes(skill.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [skills, topicIds],
  );
  const due = dueByTopic(cards, skillById);
  const dueCount = due.reduce((sum, topic) => sum + topic.due, 0);

  return (
    <div className="prep-home">
      <header>
        <h2>Interview prep</h2>
        <p>
          Answer out loud, check yourself, and grade it. Each question comes back shortly before you
          would forget it.
        </p>
      </header>

      {settled && dueCount > 0 ? (
        <section className="prep-due" aria-labelledby="prep-due-title">
          <div>
            <h3 id="prep-due-title">{countLabel(dueCount, 'question')} due</h3>
            <p>
              {due
                .slice(0, 4)
                .map((topic) => `${topic.skill.name} ${topic.due}`)
                .join(', ')}
              {due.length > 4 ? ` and ${countLabel(due.length - 4, 'more topic')}` : ''}
            </p>
          </div>
          <Button variant="primary" size="md" onClick={() => onStart({ kind: 'due' })}>
            Review now
          </Button>
        </section>
      ) : null}

      <section aria-labelledby="prep-set-title" className="prep-set">
        <h3 id="prep-set-title">Practice set</h3>
        <div className="prep-tracks" role="group" aria-label="Interview type">
          {tracks.map((track) => (
            <button
              key={track.id}
              type="button"
              aria-pressed={activeTrack === track.id}
              className={cn('tech-domain-pill', activeTrack === track.id && 'is-active')}
              onClick={() => setPicked(track.topicIds)}
            >
              {track.label}
            </button>
          ))}
        </div>

        <ul className="prep-topics" aria-label="Topics in this set">
          {topics.map((skill) => {
            const counts = countRecall(topicQuestionIds(skill), cards);
            const guide = topicGuideSummary(skill.id);
            return (
              <li key={skill.id}>
                <button
                  type="button"
                  className="prep-topics__open"
                  onClick={() => onOpenSkill(skill.id)}
                >
                  <TechSkillIcon skillId={skill.id} lucideName={skill.icon} size="xs" />
                  <span className="prep-topics__name">{skill.name}</span>
                  <span className="prep-topics__guide">
                    {guide ? `${guide.minutes} min guide` : 'Reference'}
                  </span>
                </button>
                <RecallBar counts={counts} />
                <button
                  type="button"
                  className="prep-topics__remove"
                  aria-label={`Remove ${skill.name}`}
                  disabled={topics.length === 1}
                  onClick={() => setPicked(topicIds.filter((id) => id !== skill.id))}
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
        <select
          className="prep-add"
          aria-label="Add a topic"
          value=""
          onChange={(event) => setPicked([...topicIds, event.target.value])}
        >
          <option value="" disabled>
            Add a topic…
          </option>
          {others.map((skill) => (
            <option key={skill.id} value={skill.id}>
              {skill.name}
            </option>
          ))}
        </select>

        <div className="prep-options">
          <div>
            <span aria-hidden>Level</span>
            <ToggleGroup
              type="single"
              aria-label="Level"
              value={level}
              onValueChange={(value) => setLevel(value as PrepLevelFilter)}
            >
              <ToggleGroupItem value="all">Any</ToggleGroupItem>
              {PREP_LEVELS.map((id) => (
                <ToggleGroupItem key={id} value={id}>
                  {PREP_LEVEL_LABELS[id]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div>
            <span aria-hidden>Questions</span>
            <ToggleGroup
              type="single"
              aria-label="Questions"
              value={String(length)}
              onValueChange={(value) => setLength(Number(value))}
            >
              {PREP_LENGTHS.map((count) => (
                <ToggleGroupItem key={count} value={String(count)}>
                  {count}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <Button
            variant={settled && dueCount > 0 ? 'outline' : 'primary'}
            size="md"
            disabled={topics.length === 0}
            onClick={() => onStart({ kind: 'set', skillIds: topicIds, length, level })}
          >
            Start practice
          </Button>
        </div>
      </section>
    </div>
  );
}
