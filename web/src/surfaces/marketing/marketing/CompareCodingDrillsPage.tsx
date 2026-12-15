import { freeRoomEntryHref } from '@/surfaces/marketing/home/walkRoomHref';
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
            Try a new problem to practice choosing a solution. Use a Memory Room to revisit a step
            you keep forgetting.
          </p>
        </header>

        <section className="lb-compare-cards-grid">
          <article className="lb-compare-side legacy">
            <header className="lb-compare-side-header">
              <h2>Problem Drills</h2>
              <p className="lb-compare-side-desc">
                Read the prompt, write a solution and test it against different inputs.
              </p>
            </header>

            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Recall practice:</span>
              <span className="lb-compare-stat-val bad">Repeat problems on your schedule</span>
            </div>
            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Example:</span>
              <span className="lb-compare-stat-val bad">
                Find two numbers that add up to a target
              </span>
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
                <span>Write down why your approach works.</span>
              </li>
              <li className="lb-compare-feature-item">
                <span className="icon">•</span>
                <span>Retry an earlier problem without hints.</span>
              </li>
            </ul>
          </article>

          <article className="lb-compare-side linearbits">
            <span className="lb-compare-popular-tag">Guided recall</span>
            <header className="lb-compare-side-header">
              <h2>Memory Rooms</h2>
              <p className="lb-compare-side-desc">
                Connect a step in the algorithm to an object in a scene. Hide the scene and explain
                the step.
              </p>
            </header>

            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Recall practice:</span>
              <span className="lb-compare-stat-val good">Revisit a room and solve from memory</span>
            </div>
            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Example:</span>
              <span className="lb-compare-stat-val good">
                Use the key cabinet to remember the lookup
              </span>
            </div>
            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Recall check:</span>
              <span className="lb-compare-stat-val good">Explain what each clue means in code</span>
            </div>
            <div className="lb-compare-stat-row">
              <span className="lb-compare-stat-label">Feedback:</span>
              <span className="lb-compare-stat-val good">
                Check your reasoning against the lesson
              </span>
            </div>

            <ul className="lb-compare-feature-list">
              <li className="lb-compare-feature-item">
                <span className="icon">✅</span>
                <span>Compare problems that use the same pattern.</span>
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
            Can you explain why the lookup comes before the insertion?
          </p>
          <a
            href={freeRoomEntryHref({ utm_source: 'comparison_page' })}
            className="lb-compare-btn-primary"
          >
            Try the Two Sum room
          </a>
        </section>
      </div>
    </div>
  );
}
