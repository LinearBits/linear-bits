import { useSeoRoute } from '@/hooks/useSeoRoute';
import './compareCodingDrills.css';

export function CompareCodingDrillsPage() {
  useSeoRoute('vs-coding-drills');
  return (
    <div className="lb-compare-container" data-testid="compare-coding-drills-page">
      <div className="lb-compare-wrap">
        <header className="lb-compare-header">
          <span className="lb-compare-badge">Ways to practice</span>
          <h1 className="lb-compare-title">Problem Drills vs. Memory Rooms</h1>
          <p className="lb-compare-subtitle">
            Practice problems build fluency. Memory rooms add visual cues, notes-away rebuilds, and
            scheduled review so you can revisit what you learned.
          </p>
        </header>

        <section className="lb-compare-cards-grid">
          <article className="lb-compare-side legacy">
            <header className="lb-compare-side-header">
              <h2>Problem Drills</h2>
              <p className="lb-compare-side-desc">
                Solve problems and check answers. Build a separate review plan to practice recall
                later.
              </p>
            </header>

            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Recall practice:</span>
              <span className="lb-compare-stat-val bad">Repeat problems on your schedule</span>
            </div>
            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Time commitment:</span>
              <span className="lb-compare-stat-val bad">Set by your practice plan</span>
            </div>
            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Recall check:</span>
              <span className="lb-compare-stat-val bad">Write a solution without notes</span>
            </div>
            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Feedback:</span>
              <span className="lb-compare-stat-val bad">Tests and solution review</span>
            </div>

            <ul className="lb-compare-feature-list">
              <li className="lb-compare-feature-item">
                <span className="icon">•</span>
                <span>Practice with fresh prompts and edge cases.</span>
              </li>
              <li className="lb-compare-feature-item">
                <span className="icon">•</span>
                <span>Keep your own notes on the invariant behind each solution.</span>
              </li>
              <li className="lb-compare-feature-item">
                <span className="icon">•</span>
                <span>Return to earlier problems to check unassisted recall.</span>
              </li>
            </ul>
          </article>

          <article className="lb-compare-side linearbits">
            <span className="lb-compare-popular-tag">Guided recall</span>
            <header className="lb-compare-side-header">
              <h2>LinearBits Spatial Memory Palace</h2>
              <p className="lb-compare-side-desc">
                Tactile miniature rooms pair algorithmic invariants with visual cues and structured
                review.
              </p>
            </header>

            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Recall practice:</span>
              <span className="lb-compare-stat-val good">Scheduled notes-away rebuilds</span>
            </div>
            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Time commitment:</span>
              <span className="lb-compare-stat-val good">Choose a plan that fits</span>
            </div>
            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Recall check:</span>
              <span className="lb-compare-stat-val good">Visual cue plus invariant</span>
            </div>
            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Feedback:</span>
              <span className="lb-compare-stat-val good">Game Dojo practice</span>
            </div>

            <ul className="lb-compare-feature-list">
              <li className="lb-compare-feature-item">
                <span className="icon">✅</span>
                <span>Group related problems by pattern and invariant.</span>
              </li>
              <li className="lb-compare-feature-item">
                <span className="icon">✅</span>
                <span>Use room landmarks as prompts when explaining a solution.</span>
              </li>
              <li className="lb-compare-feature-item">
                <span className="icon">✅</span>
                <span>Rebuild solutions without notes to check what you can recall.</span>
              </li>
            </ul>
          </article>
        </section>

        <section className="lb-compare-cta-block">
          <h2 className="lb-compare-cta-title">Try a Memory Room</h2>
          <p className="lb-compare-cta-desc">
            Explore a visual cue, then rebuild the algorithm from memory.
          </p>
          <a
            href="/start?pace=sprint&utm_source=comparison_page"
            className="lb-compare-btn-primary"
          >
            Explore a Practice Plan ↗
          </a>
        </section>
      </div>
    </div>
  );
}
