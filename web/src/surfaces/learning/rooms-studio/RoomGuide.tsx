import type { ReactNode, RefObject } from 'react';
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BoxIcon,
  DoorOpenIcon,
  EarIcon,
  EyeIcon,
  FootprintsIcon,
  HandIcon,
  LayoutGridIcon,
  LightbulbIcon,
  ListChecksIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  Rows3Icon,
  SparklesIcon,
  TargetIcon,
  TrophyIcon,
  type LucideIcon,
} from 'lucide-react';
import type { Room } from '@linearbits/rooms-3d/rooms';
import { countLabel } from '@/lib/utils/plural';
import { ComplexityCurve, PrepGlyph } from './studioGlyphs';
import { walkHeading } from './studioRoute';
import { StudioSegments, type SegmentOption } from './StudioViewOptions';
import type { GuideLayout } from './studioView';

const GUIDE_LAYOUTS: readonly SegmentOption<GuideLayout>[] = [
  { value: 'cards', label: 'Cards', icon: LayoutGridIcon },
  { value: 'column', label: 'Single column', icon: Rows3Icon },
];

/** The guide's control row: the room index toggle and title, the save state while the index is hidden, and the layout. */
export function GuideBar({
  headingRef,
  title,
  showIndex,
  onShowIndexChange,
  saveState,
  layout,
  onLayoutChange,
}: {
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
  readonly title: string;
  readonly showIndex: boolean;
  readonly onShowIndexChange: (showIndex: boolean) => void;
  readonly saveState: ReactNode;
  readonly layout: GuideLayout;
  readonly onLayoutChange: (layout: GuideLayout) => void;
}) {
  const IndexIcon = showIndex ? PanelLeftCloseIcon : PanelLeftOpenIcon;
  return (
    <div className="rooms-studio__guide-bar" role="group" aria-label="Guide view">
      <div className="rooms-studio__guide-bar-start">
        <button
          tabIndex={0}
          type="button"
          className="rooms-studio__icon-button"
          aria-pressed={showIndex}
          aria-label="Room index"
          title={showIndex ? 'Hide the room index' : 'Show the room index'}
          onClick={() => onShowIndexChange(!showIndex)}
        >
          <IndexIcon size={16} className="rooms-studio__flip" aria-hidden="true" />
        </button>
        <h2 ref={headingRef} tabIndex={-1} className="rooms-studio__eyebrow">
          {title}
        </h2>
      </div>
      {saveState ? <div className="rooms-studio__save-state">{saveState}</div> : null}
      <StudioSegments
        label="Guide layout"
        options={GUIDE_LAYOUTS}
        value={layout}
        onChange={onLayoutChange}
      />
    </div>
  );
}

interface Cue {
  readonly id: string;
  readonly icon: LucideIcon;
  readonly label: string;
  readonly text: string | undefined;
}

/** The three scene cues a learner meets walking in: shared by the Quest clues and the guide. */
export function sceneCues(scene: Room['scene']): readonly Cue[] {
  return [
    { id: 'entry', icon: DoorOpenIcon, label: 'At the doorway', text: scene?.entryCue },
    { id: 'tableau', icon: EyeIcon, label: 'In the room', text: scene?.heroTableau },
    { id: 'sound', icon: EarIcon, label: 'Listen', text: scene?.soundCue },
  ];
}

function senseCues(room: Room): readonly Cue[] {
  return [
    { id: 'sight', icon: EyeIcon, label: 'See', text: room.sensory.sight },
    { id: 'sound', icon: EarIcon, label: 'Hear', text: room.sensory.sound },
    { id: 'touch', icon: HandIcon, label: 'Feel', text: room.sensory.touch },
  ];
}

function CueList({ cues }: { readonly cues: readonly Cue[] }) {
  return (
    <dl>
      {cues.map(({ id, icon: Icon, label, text }) => (
        <div key={id}>
          <dt>
            <Icon size={14} aria-hidden="true" /> {label}
          </dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

function GuideCard({
  className,
  icon: Icon,
  eyebrow,
  title,
  children,
}: {
  readonly className: string;
  readonly icon: LucideIcon;
  readonly eyebrow: string;
  readonly title?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section className={`rooms-studio__card ${className}`}>
      <span className="rooms-studio__card-icon">
        <Icon size={16} aria-hidden="true" />
      </span>
      <span className="rooms-studio__eyebrow">{eyebrow}</span>
      {title ? <h3>{title}</h3> : null}
      {children}
    </section>
  );
}

export function RoomGuide({
  room,
  next,
  nextOpen,
  roomCount,
  onWalkOn,
  onRestart,
}: {
  readonly room: Room;
  readonly next: Room | undefined;
  readonly nextOpen: boolean;
  readonly roomCount: number;
  readonly onWalkOn: (next: Room) => void;
  readonly onRestart: () => void;
}) {
  return (
    <div className="rooms-studio__deck">
      <GuideCard
        className="rooms-studio__memory-card"
        icon={SparklesIcon}
        eyebrow="The memory object"
        title={room.anchor}
      >
        <p>{room.metaphor}</p>
        <div className="rooms-studio__recall">
          <strong>
            <LightbulbIcon size={13} aria-hidden="true" /> Recall cue
          </strong>
          <p>{room.recallCue}</p>
        </div>
      </GuideCard>
      <GuideCard className="rooms-studio__guide-card" icon={TargetIcon} eyebrow="Use this when">
        <p>{room.useWhen}</p>
        <dl>
          <div className="rooms-studio__complexity">
            <ComplexityCurve complexity={room.complexity} />
            <div>
              <dt>Complexity</dt>
              <dd>{room.complexity}</dd>
            </div>
          </div>
          <div className="rooms-studio__pitfall">
            <AlertTriangleIcon size={16} aria-hidden="true" />
            <div>
              <dt>Watch for</dt>
              <dd>{room.pitfall}</dd>
            </div>
          </div>
        </dl>
      </GuideCard>
      <GuideCard
        className="rooms-studio__sense-card"
        icon={EyeIcon}
        eyebrow="Make it memorable"
        title="Sense the room"
      >
        <CueList cues={senseCues(room)} />
      </GuideCard>
      <GuideCard
        className="rooms-studio__prep-card"
        icon={ListChecksIcon}
        eyebrow="Build the pattern"
        title="Preparation"
      >
        <ol>
          {room.preparation.map((step, index) => (
            <li key={`${index}-${step.label}`}>
              <span className="rooms-studio__prep-glyph">
                <PrepGlyph kind={step.kind} />
              </span>
              <span>
                <strong>{step.label}</strong>
                <span>{step.cost}</span>
              </span>
            </li>
          ))}
        </ol>
      </GuideCard>
      <GuideCard
        className="rooms-studio__code-card"
        icon={BoxIcon}
        eyebrow="Shape of the solution"
        title={room.title}
      >
        <pre dir="ltr">
          <code>
            {room.skeleton.map((line, index) => (
              <span key={index} className="rooms-studio__code-line">
                {line || ' '}
              </span>
            ))}
          </code>
        </pre>
      </GuideCard>
      {room.scene ? (
        <GuideCard
          className="rooms-studio__scene-card"
          icon={DoorOpenIcon}
          eyebrow="Scene cues"
          title="What you walk into"
        >
          <CueList cues={sceneCues(room.scene)} />
          <ul className="rooms-studio__props" aria-label="Signature props">
            {room.scene.signatureProps.map((prop) => (
              <li key={prop}>
                <SparklesIcon size={12} aria-hidden="true" /> {prop}
              </li>
            ))}
          </ul>
          <p className="rooms-studio__mastery">
            <TrophyIcon size={14} aria-hidden="true" />
            <span>
              <strong>When mastered</strong> {room.scene.masteryEffect}
            </span>
          </p>
        </GuideCard>
      ) : null}
      <GuideCard
        className={`rooms-studio__walk-card${room.scene ? '' : ' rooms-studio__walk-card--wide'}`}
        icon={FootprintsIcon}
        eyebrow="Walk on"
        title={next ? walkHeading(next.room) : 'End of the route'}
      >
        <p>{room.transition}</p>
        {room.scene?.transitionCue ? (
          <p className="rooms-studio__walk-cue">{room.scene.transitionCue}</p>
        ) : null}
        <div className="rooms-studio__walk-actions">
          {next ? (
            <button
              tabIndex={!nextOpen ? -1 : 0}
              type="button"
              disabled={!nextOpen}
              title={nextOpen ? undefined : 'Name this pattern first'}
              onClick={() => onWalkOn(next)}
            >
              Step into {next.room}{' '}
              <ArrowRightIcon size={14} className="rooms-studio__flip" aria-hidden="true" />
            </button>
          ) : (
            <button tabIndex={0} type="button" onClick={onRestart}>
              Walk the route again{' '}
              <ArrowRightIcon size={14} className="rooms-studio__flip" aria-hidden="true" />
            </button>
          )}
          <span className="rooms-studio__num">
            {room.order} of {countLabel(roomCount, 'room')} · {room.floor}
          </span>
        </div>
      </GuideCard>
    </div>
  );
}
