import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Link2,
  LogIn,
  Sparkles,
  Video,
} from 'lucide-react';
import { Button } from '@/components/shared/formControls';
import { PhaseChip } from './InterviewPhaseChip';
import type { Phase } from './InterviewSessionTypes';

function InterviewStudioHeroSvg() {
  return (
    <svg
      viewBox="0 0 360 228"
      className="h-full w-full"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-hidden="true"
    >
      {/* Studio outer frame */}
      <rect
        x="8"
        y="8"
        width="344"
        height="212"
        rx="16"
        strokeWidth="1.25"
        style={{
          fill: 'var(--panel2)',
          stroke: 'var(--border)',
        }}
      />
      {/* Top window bar */}
      <rect x="8" y="8" width="344" height="28" rx="16" style={{ fill: 'var(--panel)' }} />
      <circle cx="24" cy="22" r="3.5" style={{ fill: 'var(--bad)' }} />
      <circle cx="35" cy="22" r="3.5" style={{ fill: 'var(--warn)' }} />
      <circle cx="46" cy="22" r="3.5" style={{ fill: 'var(--good)' }} />
      <rect
        x="118"
        y="16"
        width="112"
        height="12"
        rx="6"
        style={{ fill: 'var(--panel2)', stroke: 'var(--border)' }}
        strokeWidth="1"
      />
      <circle cx="127" cy="22" r="2.5" style={{ fill: 'var(--good)' }} />
      <rect x="134" y="20" width="62" height="4" rx="2" style={{ fill: 'var(--text-3)' }} />

      {/* Left pane: Live code editor */}
      <rect
        x="18"
        y="44"
        width="162"
        height="120"
        rx="10"
        strokeWidth="1"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      {/* Code lines */}
      <rect x="28" y="56" width="44" height="5" rx="2.5" style={{ fill: 'var(--accent)' }} />
      <rect x="76" y="56" width="52" height="5" rx="2.5" style={{ fill: 'var(--text-2)' }} />
      <rect x="36" y="68" width="78" height="4.5" rx="2.25" style={{ fill: 'var(--text-3)' }} />
      <rect x="36" y="79" width="96" height="4.5" rx="2.25" style={{ fill: 'var(--text-2)' }} />
      <rect
        x="32"
        y="89"
        width="136"
        height="15"
        rx="4"
        style={{ fill: 'color-mix(in srgb, var(--accent) 16%, transparent)' }}
      />
      <rect x="36" y="94" width="88" height="4.5" rx="2.25" style={{ fill: 'var(--accent)' }} />
      <rect x="36" y="109" width="66" height="4.5" rx="2.25" style={{ fill: 'var(--text-3)' }} />
      <rect x="28" y="121" width="32" height="4.5" rx="2.25" style={{ fill: 'var(--text-3)' }} />

      {/* Runner verdict pill inside code pane */}
      <rect x="28" y="138" width="82" height="16" rx="8" style={{ fill: 'var(--goodbg)' }} />
      <circle cx="38" cy="146" r="3" style={{ fill: 'var(--good)' }} />
      <rect x="45" y="144" width="54" height="4" rx="2" style={{ fill: 'var(--good)' }} />

      {/* Right pane: System design canvas */}
      <rect
        x="188"
        y="44"
        width="154"
        height="120"
        rx="10"
        strokeWidth="1"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      {/* Architecture nodes & connectors */}
      <rect
        x="200"
        y="58"
        width="54"
        height="26"
        rx="6"
        strokeWidth="1.25"
        style={{ fill: 'var(--panel2)', stroke: 'var(--border)' }}
      />
      <rect x="208" y="66" width="38" height="4" rx="2" style={{ fill: 'var(--text)' }} />
      <rect x="208" y="73" width="24" height="3" rx="1.5" style={{ fill: 'var(--text-3)' }} />

      <path
        d="M 254 71 L 274 71"
        fill="none"
        strokeWidth="1.5"
        strokeDasharray="2 2"
        style={{ stroke: 'var(--accent)' }}
      />

      <rect
        x="274"
        y="58"
        width="58"
        height="26"
        rx="6"
        strokeWidth="1.25"
        style={{ fill: 'var(--panel2)', stroke: 'var(--accent)' }}
      />
      <circle cx="284" cy="71" r="3.5" style={{ fill: 'var(--accent)' }} />
      <rect x="292" y="69" width="32" height="4" rx="2" style={{ fill: 'var(--text)' }} />

      <path
        d="M 227 84 L 227 106 L 244 106"
        fill="none"
        strokeWidth="1.5"
        style={{ stroke: 'var(--border)' }}
      />

      <rect
        x="244"
        y="96"
        width="88"
        height="24"
        rx="6"
        strokeWidth="1.25"
        style={{ fill: 'var(--panel)', stroke: 'var(--border)' }}
      />
      <circle cx="254" cy="108" r="3" style={{ fill: 'var(--good)' }} />
      <rect x="262" y="106" width="46" height="4" rx="2" style={{ fill: 'var(--text-2)' }} />

      {/* Hand-drawn freehand stroke */}
      <path
        d="M 206 138 Q 230 132 258 140 T 320 136"
        fill="none"
        strokeWidth="1.75"
        strokeLinecap="round"
        style={{ stroke: 'var(--accent)' }}
      />

      {/* Bottom debrief strip */}
      <rect x="18" y="172" width="324" height="38" rx="8" style={{ fill: 'var(--panel)' }} />
      <circle cx="36" cy="191" r="8" style={{ fill: 'var(--accentbg)' }} />
      <path
        d="M32 191 L35 194 L41 188"
        fill="none"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: 'var(--accent)' }}
      />
      <rect x="52" y="184" width="76" height="5" rx="2.5" style={{ fill: 'var(--text)' }} />
      <rect x="52" y="193" width="110" height="4" rx="2" style={{ fill: 'var(--text-3)' }} />

      {/* Mini rubric bars on right */}
      <g>
        <rect x="206" y="183" width="54" height="5" rx="2.5" style={{ fill: 'var(--panel2)' }} />
        <rect x="206" y="183" width="46" height="5" rx="2.5" style={{ fill: 'var(--good)' }} />
        <rect x="206" y="193" width="54" height="5" rx="2.5" style={{ fill: 'var(--panel2)' }} />
        <rect x="206" y="193" width="42" height="5" rx="2.5" style={{ fill: 'var(--accent)' }} />
      </g>
      <rect x="272" y="182" width="58" height="18" rx="9" style={{ fill: 'var(--goodbg)' }} />
      <rect x="283" y="189" width="36" height="4" rx="2" style={{ fill: 'var(--good)' }} />
    </svg>
  );
}

function LiveCanvasFeatureSvg() {
  return (
    <svg viewBox="0 0 120 56" className="h-12 w-full" aria-hidden="true">
      <rect
        x="4"
        y="6"
        width="52"
        height="44"
        rx="7"
        strokeWidth="1.2"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      <rect x="11" y="14" width="22" height="4" rx="2" style={{ fill: 'var(--accent)' }} />
      <rect x="11" y="22" width="36" height="3.5" rx="1.75" style={{ fill: 'var(--text-2)' }} />
      <rect x="15" y="29" width="28" height="3.5" rx="1.75" style={{ fill: 'var(--text-3)' }} />
      <rect x="11" y="38" width="24" height="6" rx="3" style={{ fill: 'var(--goodbg)' }} />
      <rect
        x="64"
        y="6"
        width="52"
        height="44"
        rx="7"
        strokeWidth="1.2"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      <path
        d="M80 22 L98 16 M80 22 L98 36"
        fill="none"
        strokeWidth="1.5"
        strokeDasharray="2 2"
        style={{ stroke: 'var(--accent)' }}
      />
      <circle cx="78" cy="22" r="5.5" style={{ fill: 'var(--accent)' }} />
      <rect
        x="95"
        y="11"
        width="13"
        height="10"
        rx="3"
        style={{ fill: 'var(--panel2)', stroke: 'var(--border)' }}
        strokeWidth="1"
      />
      <rect
        x="95"
        y="31"
        width="13"
        height="10"
        rx="3"
        style={{ fill: 'var(--panel2)', stroke: 'var(--accent)' }}
        strokeWidth="1"
      />
    </svg>
  );
}

function InviteLinkFeatureSvg() {
  return (
    <svg viewBox="0 0 120 56" className="h-12 w-full" aria-hidden="true">
      <rect
        x="8"
        y="14"
        width="76"
        height="28"
        rx="14"
        strokeWidth="1.2"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      <circle cx="22" cy="28" r="6" style={{ fill: 'var(--accentbg)' }} />
      <circle cx="22" cy="28" r="2.5" style={{ fill: 'var(--accent)' }} />
      <rect x="33" y="24" width="38" height="4" rx="2" style={{ fill: 'var(--text-2)' }} />
      <rect x="33" y="31" width="24" height="3" rx="1.5" style={{ fill: 'var(--text-3)' }} />
      <circle
        cx="96"
        cy="28"
        r="14"
        strokeWidth="1.2"
        style={{ fill: 'var(--goodbg)', stroke: 'var(--good)' }}
      />
      <path
        d="M91 28 L94.5 31.5 L101.5 24.5"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: 'var(--good)' }}
      />
    </svg>
  );
}

function RubricSignalFeatureSvg() {
  return (
    <svg viewBox="0 0 120 56" className="h-12 w-full" aria-hidden="true">
      <rect
        x="8"
        y="8"
        width="104"
        height="40"
        rx="8"
        strokeWidth="1.2"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      <rect x="16" y="16" width="28" height="4" rx="2" style={{ fill: 'var(--text-2)' }} />
      <rect x="50" y="16" width="52" height="4" rx="2" style={{ fill: 'var(--panel2)' }} />
      <rect x="50" y="16" width="44" height="4" rx="2" style={{ fill: 'var(--good)' }} />

      <rect x="16" y="26" width="24" height="4" rx="2" style={{ fill: 'var(--text-2)' }} />
      <rect x="50" y="26" width="52" height="4" rx="2" style={{ fill: 'var(--panel2)' }} />
      <rect x="50" y="26" width="38" height="4" rx="2" style={{ fill: 'var(--accent)' }} />

      <rect x="16" y="36" width="30" height="4" rx="2" style={{ fill: 'var(--text-2)' }} />
      <rect x="50" y="36" width="52" height="4" rx="2" style={{ fill: 'var(--panel2)' }} />
      <rect x="50" y="36" width="48" height="4" rx="2" style={{ fill: 'var(--good)' }} />
    </svg>
  );
}

function ScheduleSyncFeatureSvg() {
  return (
    <svg viewBox="0 0 120 56" className="h-12 w-full" aria-hidden="true">
      <rect
        x="8"
        y="10"
        width="42"
        height="36"
        rx="7"
        strokeWidth="1.2"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      <rect x="14" y="17" width="30" height="4" rx="2" style={{ fill: 'var(--accent)' }} />
      <rect x="14" y="25" width="12" height="6" rx="2" style={{ fill: 'var(--panel2)' }} />
      <rect x="30" y="25" width="14" height="6" rx="2" style={{ fill: 'var(--goodbg)' }} />
      <rect x="14" y="34" width="22" height="5" rx="2" style={{ fill: 'var(--panel2)' }} />
      <path
        d="M54 28 H68"
        fill="none"
        strokeWidth="1.75"
        strokeDasharray="2.5 2.5"
        strokeLinecap="round"
        style={{ stroke: 'var(--accent)' }}
      />
      <rect
        x="72"
        y="12"
        width="40"
        height="32"
        rx="7"
        strokeWidth="1.2"
        style={{ fill: 'var(--bg)', stroke: 'var(--accent)' }}
      />
      <circle cx="82" cy="24" r="3" style={{ fill: 'var(--good)' }} />
      <rect x="88" y="22" width="18" height="4" rx="2" style={{ fill: 'var(--text)' }} />
      <rect x="79" y="32" width="26" height="4" rx="2" style={{ fill: 'var(--text-3)' }} />
    </svg>
  );
}

const INTERVIEW_STUDIO_FEATURES = [
  {
    id: 'live-canvas',
    title: 'Live code & architecture canvas',
    badge: 'Real-time studio',
    description:
      'Pair in a synchronized code editor with multi-language execution beside an infinite system-design whiteboard.',
    icon: Code2,
    Art: LiveCanvasFeatureSvg,
  },
  {
    id: 'candidate-links',
    title: 'Zero-friction candidate links',
    badge: '1-click invite',
    description:
      'Share a unique room link for every loop. Candidates join in the browser with no account or install required.',
    icon: Link2,
    Art: InviteLinkFeatureSvg,
  },
  {
    id: 'rubric-signals',
    title: 'Structured rubrics & timeline',
    badge: 'Decision-ready',
    description:
      'Capture timestamped notes, code snapshots, and multi-axis rubric scores so every debrief is backed by evidence.',
    icon: ClipboardCheck,
    Art: RubricSignalFeatureSvg,
  },
  {
    id: 'booking-sync',
    title: 'Scheduling & auto-linked rooms',
    badge: 'Automated prep',
    description:
      'Connect your shareable booking links so confirmed interview slots automatically provision a ready-to-open room.',
    icon: CalendarClock,
    Art: ScheduleSyncFeatureSvg,
  },
] as const;

const SAMPLE_INTERVIEW_ROWS: ReadonlyArray<{
  initials: string;
  candidate: string;
  role: string;
  company: string;
  phase: Phase;
  detail: string;
  when: string;
}> = [
  {
    initials: 'ML',
    candidate: 'Maya Lin',
    role: 'Staff Systems Engineer',
    company: 'Distributed Cache Loop',
    phase: 'live',
    detail: 'Room #LB-409 · Code + System Design',
    when: '28m elapsed',
  },
  {
    initials: 'DB',
    candidate: 'Devon Brooks',
    role: 'Senior Backend Engineer',
    company: 'Sliding Window & Rate Limiter',
    phase: 'ended',
    detail: 'Strong Hire (3.8/4) · 6 timeline notes',
    when: 'Yesterday',
  },
  {
    initials: 'ER',
    candidate: 'Elena Rostova',
    role: 'Full-Stack Engineer',
    company: 'Product Architecture Round',
    phase: 'draft',
    detail: 'Auto-linked from booking · 2 problems queued',
    when: 'Thu 2:00 PM',
  },
];

const SAMPLE_RUBRIC_AXES = [
  { label: 'Problem solving & invariants', score: '4.0 / 4', width: '96%', tone: 'bg-good' },
  { label: 'Code hygiene & edge cases', score: '3.8 / 4', width: '90%', tone: 'bg-accent' },
  { label: 'System design trade-offs', score: '3.7 / 4', width: '86%', tone: 'bg-accent' },
  { label: 'Technical communication', score: '4.0 / 4', width: '96%', tone: 'bg-good' },
] as const;

const SAMPLE_TIMELINE_NOTES = [
  { time: '04:15', note: 'Clarified input bounds and locked O(n) monotonic queue invariant.' },
  { time: '18:30', note: 'Passed all 14 hidden test cases including empty & duplicate streams.' },
  { time: '34:10', note: 'Sketched sharded Redis token bucket with atomic Lua fallback.' },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Configure brief & problems',
    detail: 'Pick problems from the catalog or bring your own prompt and rubric axes.',
  },
  {
    step: '02',
    title: 'Share the candidate link',
    detail: 'Send the room URL—or let a booked scheduling slot generate it automatically.',
  },
  {
    step: '03',
    title: 'Run the live studio',
    detail: 'Collaborate on executable code and architecture diagrams while taking private notes.',
  },
  {
    step: '04',
    title: 'Review the debrief',
    detail: 'Revisit timeline checkpoints, final code snapshots, and structured scorecard signals.',
  },
] as const;

function InterviewFeaturesAndWorkflow() {
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Interview studio features" className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink3">
            Everything in your interview studio
          </h3>
          <span className="text-xs text-ink3">Built for coding &amp; system design loops</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {INTERVIEW_STUDIO_FEATURES.map(({ id, title, badge, description, icon: Icon, Art }) => (
            <div
              key={id}
              className="flex flex-col justify-between gap-3 rounded-theme border border-edge bg-panel p-3.5 shadow-theme-sm"
            >
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <span className="grid h-6 w-6 place-items-center rounded-md bg-accentbg studio-accent-ink">
                      <Icon className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    {title}
                  </span>
                  <span className="rounded-full bg-panel2 px-2 py-0.5 text-[0.6875rem] font-medium text-ink3">
                    {badge}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-ink3">{description}</p>
              </div>
              <div className="overflow-hidden rounded-lg border border-edge bg-panel2 px-2 py-1.5">
                <Art />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section
        aria-label="How structured interviews work"
        className="rounded-theme border border-edge bg-panel p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink3">
            How an interview loop runs
          </h3>
          <span className="text-xs text-ink3">From booking link to hiring decision</span>
        </div>
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((item) => (
            <li
              key={item.step}
              className="flex flex-col gap-1 rounded-lg border border-edge bg-bg p-3"
            >
              <span className="font-mono text-[0.6875rem] font-bold studio-accent-ink">
                STEP {item.step}
              </span>
              <span className="text-xs font-semibold text-ink">{item.title}</span>
              <span className="text-[0.75rem] leading-relaxed text-ink3">{item.detail}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

export function GuestInterviewsShowcase({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className="flex flex-col gap-5">
      {/* Hero sign-in showcase */}
      <section
        aria-label="Sign in to My interviews"
        className="overflow-hidden rounded-theme border border-edge bg-panel shadow-theme-sm"
      >
        <div className="grid grid-cols-1 items-center gap-5 p-5 md:grid-cols-12 md:p-6">
          <div className="flex flex-col items-start gap-3.5 md:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accentbg px-2.5 py-1 text-[0.6875rem] font-semibold uppercase tracking-wider studio-accent-ink">
              <Video className="h-3.5 w-3.5" aria-hidden />
              Interview Studio · Account Workspace
            </span>
            <div>
              <h2 className="text-lg font-bold tracking-tight text-ink sm:text-xl">
                Your interviews live on the account
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-ink2">
                Sign in free to see hosted rooms, candidate links, and history here.
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-ink3">
                Host live coding and system-design rooms, share one-click candidate links, and keep
                every rubric scorecard and timestamped timeline in one searchable ledger.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Free to host',
                'No candidate account needed',
                'Live code + whiteboard',
                'Structured scorecards',
              ].map((pill) => (
                <span
                  key={pill}
                  className="inline-flex items-center gap-1 rounded-full border border-edge bg-bg px-2.5 py-0.5 text-[0.6875rem] font-medium text-ink2"
                >
                  <CheckCircle2 className="h-3 w-3 text-good" aria-hidden />
                  {pill}
                </span>
              ))}
            </div>

            <div className="pt-1">
              <Button variant="primary" size="md" onClick={onSignIn}>
                <LogIn className="h-4 w-4" />
                Sign in free
              </Button>
            </div>
          </div>

          <div className="md:col-span-5">
            <div className="overflow-hidden rounded-xl border border-edge bg-bg p-2 shadow-theme-sm">
              <InterviewStudioHeroSvg />
            </div>
          </div>
        </div>
      </section>

      {/* Illustrative workspace preview (aria-hidden so sample rows are never mistaken for live data) */}
      <section
        aria-label="Sample interview workspace preview"
        className="overflow-hidden rounded-theme border border-edge bg-panel p-4 shadow-theme-sm"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 studio-accent-ink" aria-hidden />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink2">
              Workspace preview · Sessions &amp; debrief signal
            </h3>
          </div>
          <span className="rounded-full bg-panel2 px-2.5 py-0.5 text-[0.6875rem] font-medium text-ink3">
            Illustrative sample data
          </span>
        </div>

        <div aria-hidden="true" className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          {/* Sample session ledger */}
          <div className="flex flex-col justify-between overflow-hidden rounded-lg border border-edge bg-bg lg:col-span-7">
            <div className="flex items-center justify-between border-b border-edge bg-panel2 px-3.5 py-2">
              <span className="text-xs font-semibold text-ink2">Recent interview rooms</span>
              <span className="text-[0.6875rem] text-ink3">3 sessions · 1 live now</span>
            </div>
            <ul className="divide-y divide-edge">
              {SAMPLE_INTERVIEW_ROWS.map((row) => (
                <li key={row.candidate} className="flex items-center gap-3 px-3.5 py-2.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-panel2 text-xs font-bold text-ink2">
                    {row.initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="truncate text-xs font-semibold text-ink">
                        {row.candidate}
                      </span>
                      <PhaseChip phase={row.phase} />
                    </div>
                    <p className="truncate text-[0.6875rem] text-ink3">
                      {row.role} · {row.company}
                    </p>
                    <p className="truncate text-[0.6875rem] text-ink3">{row.detail}</p>
                  </div>
                  <span className="shrink-0 text-[0.6875rem] tabular-nums text-ink3">
                    {row.when}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Sample debrief scorecard */}
          <div className="flex flex-col justify-between gap-3 rounded-lg border border-edge bg-bg p-3.5 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">Debrief · Devon Brooks</span>
                <span className="rounded-full bg-goodbg px-2 py-0.5 text-[0.6875rem] font-semibold text-good">
                  Strong Hire · 3.9/4
                </span>
              </div>
              <p className="mt-0.5 text-[0.6875rem] text-ink3">
                Structured rubric &amp; timestamped evidence captured during the room
              </p>

              <div className="mt-3 space-y-2">
                {SAMPLE_RUBRIC_AXES.map((axis) => (
                  <div key={axis.label} className="space-y-1">
                    <div className="flex items-center justify-between text-[0.6875rem]">
                      <span className="text-ink2">{axis.label}</span>
                      <span className="font-semibold text-ink">{axis.score}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-panel2">
                      <div
                        className={`h-full rounded-full ${axis.tone}`}
                        style={{ width: axis.width }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Key timeline signals preview */}
            <div className="rounded-md border border-edge bg-panel p-2.5">
              <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-ink3">
                Timestamped evidence snippet
              </span>
              <ul className="mt-1.5 space-y-1 text-[0.6875rem]">
                {SAMPLE_TIMELINE_NOTES.map(({ time, note }) => (
                  <li key={time} className="flex items-start gap-2">
                    <span className="font-mono text-[0.625rem] text-ink3">{time}</span>
                    <span className="text-ink2">{note}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Feature grid & workflow explanation */}
      <InterviewFeaturesAndWorkflow />
    </div>
  );
}
