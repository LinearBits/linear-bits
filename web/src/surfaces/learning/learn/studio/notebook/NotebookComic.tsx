import './notebook-comic.css';
import { InkReveal, NotebookCritter } from './NotebookScene';
import type { NotebookComicPanel } from './notebookLessonContent';

export type NotebookComicProps = {
  comic: {
    title: string;
    panels: NotebookComicPanel[];
  };
};

/** Two-panel hand-drawn mini comic strip (Println vs Printf and friends). */
export function NotebookComic({ comic }: NotebookComicProps) {
  return (
    <InkReveal className="nb-comic">
      <span className="nb-comic__banner">{comic.title}</span>
      <div className="nb-comic__strip" role="group" aria-label={comic.title}>
        {comic.panels.map((panel, index) => (
          <div
            key={index}
            className="nb-comic__panel"
            data-speaker={panel.speaker}
            role="group"
            aria-label={`Panel ${index + 1}, speaker ${panel.speaker.toUpperCase()}`}
          >
            <div className="nb-comic__bubble">{panel.bubble}</div>
            <NotebookCritter
              mood={panel.mood}
              flip={panel.speaker === 'b'}
              className="nb-comic__critter"
            />
            <div className="nb-comic__console">
              <span className="sr-only">Code: </span>
              <code className="nb-comic__code">{panel.code}</code>
              <span className="sr-only">Output: </span>
              <code className="nb-comic__output">{panel.output}</code>
            </div>
          </div>
        ))}
      </div>
    </InkReveal>
  );
}
