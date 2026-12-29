import {
  ActivityIcon,
  BookOpenTextIcon,
  BracesIcon,
  CheckCircle2Icon,
  Code2Icon,
  DatabaseIcon,
  GitBranchIcon,
  LockKeyholeIcon,
  ServerIcon,
  SparklesIcon,
  WorkflowIcon,
} from 'lucide-react';
import type { DocId } from './docsContent';
import { FlowDiagram } from './DocsDiagrams';
import { DocSection, InlineCode, Note, Paragraph } from './docsPrimitives';
import { SystemIndex } from './SystemIndex';

export function SystemMap({ jump }: { jump: (id: DocId) => void }) {
  return (
    <>
      <Paragraph>
        The deployed learning hub is a React/Vite app. It talks to the Go Pad API through
        same-origin
        <InlineCode> /api</InlineCode>. PostgreSQL owns durable learning and account state. Realtime
        boards, catalog media, code execution, and ML helpers have separate runtimes and explicit
        boundaries.
      </Paragraph>
      <FlowDiagram kind="system" />
      <DocSection title="Component index" eyebrow="Topology">
        <SystemIndex jump={jump} />
      </DocSection>
      <DocSection title="Frontend boundary">
        <Paragraph>
          The Learn app enforces downward-only layers from design and pure domain logic up through
          platform clients, state, and shell slices. Its admin console is a lazy route with its own
          router and access guard. A new learner screen belongs in a declared shell slice, while
          pure rules and HTTP clients stay below it. The canonical layer map is in
          <InlineCode> docs/ARCHITECTURE.md</InlineCode>.
        </Paragraph>
      </DocSection>
    </>
  );
}

export function LearningPractice() {
  return (
    <>
      <div className="grid gap-3 md:grid-cols-2">
        <Note icon={BookOpenTextIcon} title="Published learning catalog">
          Courses, topics, lessons, problems, checkpoints, and solutions are authored from source
          and admin tools, then served through entitlement-aware APIs. Publishing state determines
          what a learner or search crawler can read.
        </Note>
        <Note icon={SparklesIcon} title="Memory and visual teaching">
          Memory Rooms, scene artwork, doodle explainers, animation replays, and Type Along cues
          attach to published problems. Assets and reference code follow the same access verdict as
          their parent content.
        </Note>
        <Note icon={Code2Icon} title="Practice and verification">
          The Run workspace builds language harnesses and uses a browser worker or the trusted
          runner. A process exit is separate from the backend challenge, judge, and verified solve
          proof that persists progress.
        </Note>
        <Note icon={WorkflowIcon} title="Shared boards and studios">
          Interview and study boards share Yjs transport, session access, and a mode-aware canvas.
          Articles, Rooms, and Animation Hub are separate creator surfaces with their own publishing
          rules; Video Creatives moved out of Learn to Linear Video.
        </Note>
      </div>
      <DocSection title="One learner journey" eyebrow="Data flow">
        <ol className="grid gap-3 md:grid-cols-4">
          {[
            ['Discover', 'A published catalog item and its access tier reach the client.'],
            ['Practice', 'The learner reads, animates, recalls, and runs a solution.'],
            ['Verify', 'The server checks the challenge and judge proof before recording a solve.'],
            ['Resume', 'Progress, reviews, and enrollment return from account-scoped APIs.'],
          ].map(([title, body], index) => (
            <li key={title} className="rounded-xl border border-edge bg-panel p-4">
              <span className="font-mono text-xs font-bold docs-accent-text">0{index + 1}</span>
              <h3 className="mt-2 text-sm font-semibold text-ink">{title}</h3>
              <p className="mt-1 text-xs leading-5 text-ink2">{body}</p>
            </li>
          ))}
        </ol>
      </DocSection>
      <DocSection title="Other clients">
        <Paragraph>
          The native learning app uses the same Pad API and published content contract, but native
          navigation, lists, and authentication are implemented in the separate{' '}
          <InlineCode>linear-mobile</InlineCode> repository (standalone{' '}
          <InlineCode>apps/linear-learn</InlineCode> and <InlineCode>apps/linear-erp</InlineCode>{' '}
          mobile apps). The Chrome
          capture extension is a separate build artifact: it can receive a user-selected Studio
          script through a same-origin handoff and keeps local copies for its overlay and
          teleprompter. The extension does not receive the Studio session cookie.
        </Paragraph>
      </DocSection>
    </>
  );
}

export function PlatformData() {
  return (
    <>
      <DocSection title="What owns the truth" eyebrow="State and authorization">
        <div className="overflow-x-auto rounded-xl border border-edge">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="bg-panel2 text-ink3">
              <tr>
                <th className="p-3">Concern</th>
                <th className="p-3">System of record</th>
                <th className="p-3">Key boundary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-edge bg-panel text-ink2">
              <tr>
                <td className="p-3 font-semibold text-ink">Accounts, progress, catalog, billing</td>
                <td className="p-3">Pad API + PostgreSQL</td>
                <td className="p-3">Server-side session, entitlement, and publication checks</td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-ink">Live boards</td>
                <td className="p-3">Yjs document + PostgreSQL persistence</td>
                <td className="p-3">Session admission and relay authorization</td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-ink">Guest and local preferences</td>
                <td className="p-3">Client storage</td>
                <td className="p-3">Account-scoped reconciliation after sign-in</td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-ink">Jobs, résumé, employer records</td>
                <td className="p-3">Separate Jobs API + database</td>
                <td className="p-3">Service-owned API, not the Pad catalog</td>
              </tr>
            </tbody>
          </table>
        </div>
      </DocSection>
      <DocSection title="Three different decisions">
        <div className="grid gap-3 md:grid-cols-3">
          <Note icon={ActivityIcon} title="Feature flag">
            Opens or drains a surface for everyone. Defined in the Learn flag catalog, mirrored to
            Go, stored in PostgreSQL, and changed through Admin Feature Flags.
          </Note>
          <Note icon={LockKeyholeIcon} title="Entitlement">
            Decides whether one account can use a paid feature or see gated content. The server’s
            billing and catalog rules are authoritative.
          </Note>
          <Note icon={GitBranchIcon} title="Experiment">
            Selects a visitor variant through PostHog. It does not grant access or substitute for a
            release flag.
          </Note>
        </div>
      </DocSection>
      <DocSection title="Changes and operator controls">
        <Paragraph>
          <InlineCode>backend/db/migrations/</InlineCode> is the single canonical migration tree
          embedded directly into the Go backend. <InlineCode>scripts/migrate-db.sh</InlineCode>
          applies reviewed migrations and idempotent seeds. The in-app admin console reuses the
          learner session; the platform owner can grant scoped module access to other company
          admins. Writes are checked at the Go handler and audited. Billing, revenue, and raw
          database operations have stricter owner boundaries. Feedback suggestions from ML remain
          advisory until an operator uses the normal update or merge workflow.
        </Paragraph>
      </DocSection>
    </>
  );
}

export function DeliveryOperations() {
  return (
    <>
      <div className="grid gap-3 md:grid-cols-3">
        <Note icon={BracesIcon} title="Build artifact">
          The Learn build checks TypeScript, generated inputs, runner support, browser output, and
          paid-content boundaries. Animation packages ship inside the Learn bundle.
        </Note>
        <Note icon={DatabaseIcon} title="Migration and seed">
          The Pad API starts with canonical migrations and controlled seeds. A release changing
          either takes and verifies a database restore point first.
        </Note>
        <Note icon={CheckCircle2Icon} title="Release evidence">
          Unit checks are only one part. Build, migration/seed, deployed health, public browser
          smoke, and authenticated persistence are separate release proofs where applicable.
        </Note>
      </div>
      <DocSection title="Deployment shape" eyebrow="Operations">
        <Paragraph>
          Learn, Pad API, and Hocuspocus deploy as separate services from this repository.
          Development is validated before production. The Learn hub serves its Vite artifact,
          proxies same-origin API and runner paths, and includes the animation packages. Pad ML
          artifacts are baked into a separate inference image; training is an offline step. The
          production procedure and exact commands live in the linked build, deployment, and release
          guides.
        </Paragraph>
      </DocSection>
      <DocSection title="Where to start when something fails">
        <div className="grid gap-3 md:grid-cols-2">
          <Note icon={ServerIcon} title="Route or API unavailable">
            Check the service’s health and readiness, then the matching backend handler and
            environment configuration. A model’s unavailable result is expected when no eligible
            artifact exists.
          </Note>
          <Note icon={DatabaseIcon} title="Data or access mismatch">
            Check migration and seed state, published content, the authenticated profile, module
            grant, entitlement, and feature flag before treating the client view as the source of
            truth.
          </Note>
        </div>
      </DocSection>
    </>
  );
}
