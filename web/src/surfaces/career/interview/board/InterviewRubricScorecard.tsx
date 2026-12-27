import { useEffect, useId, useMemo, useState } from 'react';
import {
  AwardIcon,
  CheckIcon,
  ClipboardCopyIcon,
  DownloadIcon,
  LayoutTemplateIcon,
  RotateCcwIcon,
  SaveIcon,
  SparklesIcon,
} from 'lucide-react';
import { useRubricTemplate, useRubricTemplates } from '../console/logic/rubricLibrary';
import { lazyTemplates } from '../templates/lazyTemplates';
import type { TemplatesMode } from '../templates/RowTemplates';
import { PanelCalibration } from '../toolkit/calibration/PanelCalibration';
import { copyText, downloadText } from '../toolkit/shared';
import { useToolEmbedded } from '../toolkit/toolEmbedding';
import { PinToRailButton } from './PinToRailButton';
import {
  resetScorecardDraft,
  updateScorecardDraft,
  useScorecardDraft,
  useScorecardSaveFailed,
  useScorecardSavedAt,
} from './scorecardDraft';

const RubricTemplates = lazyTemplates(() =>
  import('../console/RubricTemplates').then((module) => module.RubricTemplates),
);

const RATING_LEVELS = [
  { score: 1, label: '1 - Poor', desc: 'Significantly below standard' },
  { score: 2, label: '2 - Developing', desc: 'Inconsistent or needs guidance' },
  { score: 3, label: '3 - Solid', desc: 'Meets high bar consistently' },
  { score: 4, label: '4 - Exceptional', desc: 'Exceeds expectations / standout' },
];

export function InterviewRubricScorecard() {
  const candidateId = useId();
  const embedded = useToolEmbedded();
  // One draft for every mounted scorecard (the Tools view keeps its copy
  // mounted while the rail's panel shows another), autosaved as it changes.
  const {
    templateId: selectedTemplateId,
    candidateName,
    candidateRole,
    scores,
    criterionNotes,
    strengths,
    concerns,
    summaryNotes,
  } = useScorecardDraft();
  const savedAt = useScorecardSavedAt();
  const saveFailed = useScorecardSaveFailed();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  // Reset wipes an evaluation: the first click arms it for a few seconds.
  const [resetArmed, setResetArmed] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  useEffect(() => {
    if (!resetArmed) return;
    const timer = window.setTimeout(() => setResetArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [resetArmed]);

  const activeTemplate = useRubricTemplate(selectedTemplateId);
  const rubrics = useRubricTemplates();
  const [browsing, setBrowsing] = useState<TemplatesMode | null>(null);

  const handleScore = (criterionLabel: string, score: number) => {
    updateScorecardDraft((draft) => ({ scores: { ...draft.scores, [criterionLabel]: score } }));
  };

  const handleCriterionNote = (criterionLabel: string, note: string) => {
    updateScorecardDraft((draft) => ({
      criterionNotes: { ...draft.criterionNotes, [criterionLabel]: note },
    }));
  };

  // Calculate weighted score (memoized so keystrokes in feedback textareas don't recompute metrics)
  const { scoredCriteriaCount, percentage, recommendation } = useMemo(() => {
    // Over the criteria rated so far: an unrated one is not a zero.
    const rated = activeTemplate.criteria.filter((c) => Number.isFinite(scores[c.label]));
    const totalMax = rated.reduce((sum, c) => sum + 4 * c.weight, 0);
    const current = rated.reduce((sum, c) => sum + scores[c.label]! * c.weight, 0);
    const count = rated.length;
    const pct = count > 0 && totalMax > 0 ? Math.round((current / totalMax) * 100) : 0;
    let rec: { label: string; variant: string } = { label: 'Not Scored Yet', variant: 'neutral' };
    if (count > 0) {
      if (pct >= 85) rec = { label: 'Strong Hire', variant: 'hire-strong' };
      else if (pct >= 70) rec = { label: 'Leaning Hire', variant: 'hire-leaning' };
      else if (pct >= 50) rec = { label: 'Leaning No Hire', variant: 'nohire-leaning' };
      else rec = { label: 'Strong No Hire', variant: 'nohire-strong' };
    }
    return {
      scoredCriteriaCount: count,
      percentage: pct,
      recommendation: rec,
    };
  }, [activeTemplate, scores]);

  const generateMarkdownDebrief = () => {
    const lines: string[] = [
      `# Interview Debrief: ${candidateName.trim() || 'Candidate'}`,
      `**Role:** ${candidateRole.trim() || 'General'}`,
      `**Rubric Template:** ${activeTemplate.label}`,
      scoredCriteriaCount > 0
        ? `**Overall Rating:** ${recommendation.label} (${percentage}%)`
        : '**Overall Rating:** Not scored yet',
      '',
      '## Detailed Scores',
      ...activeTemplate.criteria.map((c) => {
        const score = scores[c.label];
        const sc = Number.isFinite(score) ? `${score}/4` : 'Unrated';
        const note = criterionNotes[c.label]?.trim();
        return `- **${c.label}** (Weight: ${c.weight}x): ${sc} ${note ? `\n  - Notes: ${note}` : ''}`;
      }),
      '',
      '## Key Strengths',
      strengths.trim() ? strengths : '_None specified_',
      '',
      '## Areas for Growth & Concerns',
      concerns.trim() ? concerns : '_None specified_',
      '',
      '## Summary & Final Recommendation',
      summaryNotes.trim() ? summaryNotes : '_None specified_',
    ];
    return lines.join('\n');
  };

  // The scorecard lives on this device only: the debrief is shared as text
  // (copied or downloaded), never as a link nobody else could open.
  const copyDebrief = () =>
    void copyText(generateMarkdownDebrief()).then((ok) => {
      setCopied(ok);
      setCopyFailed(!ok);
    });

  const resetScorecard = () => {
    if (!resetArmed) {
      setResetArmed(true);
      return;
    }
    setResetArmed(false);
    resetScorecardDraft();
  };

  const downloadDebrief = () => {
    const slug = (candidateName.trim() || 'candidate').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadText(`debrief-${slug}.md`, generateMarkdownDebrief());
  };

  return (
    <div className="interview-rubric-scorecard" role="region" aria-label="Scorecard">
      <header className="interview-rubric-scorecard__header" data-embedded={embedded || undefined}>
        {embedded ? null : (
          <div className="interview-rubric-scorecard__title-group">
            <div className="interview-rubric-scorecard__badge">
              <AwardIcon size={14} /> Scorecard
            </div>
            <h3>Structured candidate evaluation</h3>
            <p>Standardized, evidence-based assessment rubric across core hiring competencies</p>
          </div>
        )}

        <div className="interview-rubric-scorecard__actions">
          {saveFailed ? (
            <span
              className="tk-note"
              role="alert"
              title="This browser's storage is full or blocked: copy your notes before closing the tab"
            >
              <SaveIcon size={12} aria-hidden /> Not saved on this device
            </span>
          ) : savedAt ? (
            <span className="tk-note" title="Autosaved on this device">
              <SaveIcon size={12} aria-hidden /> Saved
            </span>
          ) : null}
          <PinToRailButton tool="rubric" />
          <button
            tabIndex={0}
            type="button"
            className="interview-rubric-scorecard__btn"
            onClick={resetScorecard}
            title="Reset all criteria and notes"
            aria-live="polite"
          >
            <RotateCcwIcon size={15} /> {resetArmed ? 'Reset all scores?' : 'Reset'}
          </button>
          <button
            tabIndex={0}
            type="button"
            className="interview-rubric-scorecard__btn"
            onClick={downloadDebrief}
            aria-label="Download markdown debrief"
            title="Download as .md"
          >
            <DownloadIcon size={15} /> Download
          </button>
          <button
            tabIndex={0}
            type="button"
            className="interview-rubric-scorecard__btn is-primary"
            onClick={copyDebrief}
            aria-label="Copy markdown summary to clipboard"
          >
            {copied ? <CheckIcon size={15} /> : <ClipboardCopyIcon size={15} />}
            <span role="status">
              {copied
                ? 'Copied debrief!'
                : copyFailed
                  ? 'Copy blocked, download it'
                  : 'Copy debrief'}
            </span>
          </button>
        </div>
      </header>

      {/* 2-Column Responsive Scorecard */}
      <div className="interview-rubric-scorecard__columns">
        {/* Left Column: Metadata & Criteria */}
        <div className="interview-rubric-scorecard__main-col">
          {/* Candidate and Template Selector */}
          <div className="interview-rubric-scorecard__metadata-grid">
            <div className="interview-rubric-scorecard__field">
              <label htmlFor={`candidate-name-${candidateId}`}>Candidate Name</label>
              <input
                id={`candidate-name-${candidateId}`}
                type="text"
                placeholder="Alex Chen"
                value={candidateName}
                onChange={(e) => updateScorecardDraft({ candidateName: e.target.value })}
              />
            </div>
            <div className="interview-rubric-scorecard__field">
              <label htmlFor={`candidate-role-${candidateId}`}>Interview Track / Role</label>
              <input
                id={`candidate-role-${candidateId}`}
                type="text"
                placeholder="Senior Frontend Engineer"
                value={candidateRole}
                onChange={(e) => updateScorecardDraft({ candidateRole: e.target.value })}
              />
            </div>
            <div className="interview-rubric-scorecard__field">
              <label htmlFor={`rubric-template-${candidateId}`}>Rubric Template</label>
              <select
                id={`rubric-template-${candidateId}`}
                value={activeTemplate.id}
                onChange={(e) => updateScorecardDraft({ templateId: e.target.value })}
              >
                {rubrics.saved.length > 0 ? (
                  <optgroup label="Yours">
                    {rubrics.saved.map((tmpl) => (
                      <option key={tmpl.id} value={tmpl.id}>
                        {tmpl.label}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                <optgroup label="Built in">
                  {rubrics.builtIn.map((tmpl) => (
                    <option key={tmpl.id} value={tmpl.id}>
                      {tmpl.label}
                    </option>
                  ))}
                </optgroup>
              </select>
              <button
                tabIndex={0}
                type="button"
                className="inline-flex min-h-6 items-center gap-1 self-start text-xs text-ink2 underline-offset-2 hover:text-ink hover:underline pointer-coarse:min-h-11"
                onClick={() => setBrowsing('browse')}
              >
                <LayoutTemplateIcon size={13} aria-hidden /> Browse and edit
              </button>
              <RubricTemplates
                mode={browsing}
                activeId={activeTemplate.id}
                onUse={(templateId) => updateScorecardDraft({ templateId })}
                onClose={() => setBrowsing(null)}
              />
            </div>
          </div>

          {/* Criteria Breakdown */}
          <div className="interview-rubric-scorecard__criteria-list">
            <h4 className="interview-rubric-scorecard__section-heading">Core Competencies</h4>
            {activeTemplate.criteria.map((criterion) => {
              const currentScore = scores[criterion.label];
              return (
                <div key={criterion.label} className="interview-rubric-scorecard__criterion-card">
                  <div className="interview-rubric-scorecard__criterion-header">
                    <div>
                      <strong>{criterion.label}</strong>
                      <span className="interview-rubric-scorecard__weight-pill">
                        Weight: {criterion.weight}x
                      </span>
                    </div>
                    {currentScore !== undefined && (
                      <span className="interview-rubric-scorecard__current-score">
                        Score: {currentScore}/4
                      </span>
                    )}
                  </div>

                  {/* Rating Scale Buttons */}
                  <div
                    className="interview-rubric-scorecard__rating-buttons"
                    role="radiogroup"
                    aria-label={`Rating for ${criterion.label}`}
                  >
                    {RATING_LEVELS.map((level) => {
                      const isSelected = currentScore === level.score;
                      return (
                        <button
                          tabIndex={0}
                          key={level.score}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          className={`interview-rubric-scorecard__rating-btn ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => handleScore(criterion.label, level.score)}
                          title={level.desc}
                        >
                          <span className="score-num">{level.score}</span>
                          <span className="score-label">{level.label.split(' - ')[1]}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Criterion Specific Evidence Notes */}
                  <input
                    type="text"
                    className="interview-rubric-scorecard__criterion-note"
                    aria-label={`Notes on ${criterion.label}`}
                    placeholder={criterion.lookFor ?? 'What they did or said'}
                    value={criterionNotes[criterion.label] || ''}
                    onChange={(e) => handleCriterionNote(criterion.label, e.target.value)}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Sticky Summary & Synthesis */}
        <div className="interview-rubric-scorecard__side-col">
          {/* Summary Scorecard Banner */}
          <div className="interview-rubric-scorecard__summary-card">
            <div className="interview-rubric-scorecard__summary-main">
              <span className="interview-rubric-scorecard__summary-label">Candidate Score</span>
              <div className="interview-rubric-scorecard__score-number">
                {scoredCriteriaCount > 0 ? `${percentage}%` : '—'}
              </div>
              <span className="interview-rubric-scorecard__criteria-count">
                {scoredCriteriaCount} of {activeTemplate.criteria.length} criteria evaluated
              </span>
            </div>
            <div className="interview-rubric-scorecard__recommendation-wrap">
              <span className="interview-rubric-scorecard__summary-label">Recommendation</span>
              <div
                className={`interview-rubric-scorecard__recommendation-badge ${recommendation.variant}`}
              >
                <SparklesIcon size={14} />
                <span>{recommendation.label}</span>
              </div>
            </div>
          </div>

          <PanelCalibration
            pct={percentage}
            label={recommendation.label}
            templateId={activeTemplate.id}
            canSubmit={scoredCriteriaCount > 0}
          />

          {/* Debrief Qualitative Notes */}
          <div className="interview-rubric-scorecard__qualitative">
            <h4 className="interview-rubric-scorecard__section-heading">
              Synthesis & Observations
            </h4>
            <div className="interview-rubric-scorecard__text-grid">
              <div className="interview-rubric-scorecard__textarea-wrap">
                <label htmlFor={`strengths-${candidateId}`}>Key Strengths & Standout Signals</label>
                <textarea
                  id={`strengths-${candidateId}`}
                  rows={2}
                  placeholder="Found the race condition before I pointed at it"
                  value={strengths}
                  onChange={(e) => updateScorecardDraft({ strengths: e.target.value })}
                />
              </div>
              <div className="interview-rubric-scorecard__textarea-wrap">
                <label htmlFor={`concerns-${candidateId}`}>Areas for Growth & Concerns</label>
                <textarea
                  id={`concerns-${candidateId}`}
                  rows={2}
                  placeholder="Did not test the empty list until asked"
                  value={concerns}
                  onChange={(e) => updateScorecardDraft({ concerns: e.target.value })}
                />
              </div>
              <div className="interview-rubric-scorecard__textarea-wrap full-width">
                <label htmlFor={`summary-${candidateId}`}>
                  Final Debrief Summary & Consensus Notes
                </label>
                <textarea
                  id={`summary-${candidateId}`}
                  rows={3}
                  placeholder="Hire for the backend role. Strong on design, wants support on frontend work."
                  value={summaryNotes}
                  onChange={(e) => updateScorecardDraft({ summaryNotes: e.target.value })}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
