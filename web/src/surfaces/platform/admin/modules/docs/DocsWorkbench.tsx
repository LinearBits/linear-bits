import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ActivityIcon,
  ArrowRightIcon,
  BookOpenTextIcon,
  BracesIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  CircleHelpIcon,
  Code2Icon,
  DatabaseIcon,
  GitBranchIcon,
  Layers3Icon,
  LockKeyholeIcon,
  SearchIcon,
  ServerIcon,
  ShieldCheckIcon,
  SparklesIcon,
  BookOpenCheckIcon,
  WorkflowIcon,
  type LucideIcon,
} from 'lucide-react';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { Dialog } from '@admin/shell/overlays';
import { ML_MODULES } from '@admin/modules/ml/mlModules';
import {
  DOC_PAGES,
  HELPER_DETAILS,
  SYSTEM_COMPONENTS,
  type DocId,
  type DocPage,
} from './docsContent';
import { PadHelperCatalog } from './PadHelperCatalog';
import { SourcePath } from './SourcePath';
import { SystemIndex } from './SystemIndex';
import './docs-workbench.css';

function Sources({ page }: { page: DocPage }) {
  return (
    <div>
      <p className="text-xs leading-5 text-ink3">
        These files are the source of truth. This handbook gives the implementation map; the linked
        guides and code carry the full contract.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {page.sources.map((path) => (
          <SourcePath key={path} path={path} />
        ))}
      </div>
    </div>
  );
}

function DocSection({
  title,
  eyebrow,
  children,
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-10">
      {eyebrow ? (
        <p className="text-[11px] font-bold uppercase tracking-[0.17em] docs-accent-text">
          {eyebrow}
        </p>
      ) : null}
      <h2 className="mt-1 text-xl font-semibold tracking-tight text-ink">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Note({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-edge bg-panel p-4">
      <Icon className="h-5 w-5 docs-accent-text" aria-hidden="true" />
      <h3 className="mt-3 text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-ink2">{children}</p>
    </div>
  );
}

function Paragraph({ children }: { children: ReactNode }) {
  return <p className="max-w-3xl text-sm leading-7 text-ink2">{children}</p>;
}

function InlineCode({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-panel2 px-1.5 py-0.5 font-mono text-[0.9em] text-ink">
      {children}
    </code>
  );
}

function FlowDiagram({ kind }: { kind: 'ml' | 'system' }) {
  if (kind === 'ml') {
    return (
      <figure className="docs-flow mt-5 overflow-x-auto rounded-2xl border border-edge p-3">
        <svg
          viewBox="0 0 900 310"
          className="min-w-[700px] w-full"
          role="img"
          aria-labelledby="docs-ml-diagram-title docs-ml-diagram-desc"
        >
          <title id="docs-ml-diagram-title">Machine learning request flow</title>
          <desc id="docs-ml-diagram-desc">
            Learn and Admin call the Pad Go API, which relays to the ML gateway. The gateway serves
            the deterministic Pad helpers and the résumé parser. A retired capability answers 410,
            and the Go API returns an unavailable result.
          </desc>
          <defs>
            <marker
              id="docs-ml-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#38bdf8" />
            </marker>
          </defs>
          <g
            className="docs-flow__lines"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2"
            markerEnd="url(#docs-ml-arrow)"
          >
            <path d="M 192 92 H 227" />
            <path d="M 404 92 H 439" />
            <path d="M 616 92 H 651" />
            <path d="M 527 136 V 199" />
            <path d="M 767 136 V 199" />
          </g>
          <g className="docs-flow__node">
            <rect x="16" y="48" width="176" height="88" rx="14" />
            <rect x="227" y="48" width="177" height="88" rx="14" />
            <rect x="439" y="48" width="177" height="88" rx="14" />
            <rect x="651" y="48" width="232" height="88" rx="14" />
            <rect x="439" y="199" width="177" height="88" rx="14" />
            <rect x="651" y="199" width="232" height="88" rx="14" />
          </g>
          <g className="docs-flow__label">
            <text x="32" y="82">
              Learn / Admin
            </text>
            <text className="docs-flow__sub" x="32" y="108">
              optional, advisory signals
            </text>
            <text x="243" y="82">
              Pad Go API
            </text>
            <text className="docs-flow__sub" x="243" y="108">
              auth + evidence + budget
            </text>
            <text x="455" y="82">
              ML gateway
            </text>
            <text className="docs-flow__sub" x="455" y="108">
              /pad · /resume/api
            </text>
            <text x="667" y="82">
              linearml-pad
            </text>
            <text className="docs-flow__sub" x="667" y="108">
              deterministic helpers
            </text>
            <text x="455" y="233">
              linearml-resume
            </text>
            <text className="docs-flow__sub" x="455" y="259">
              extraction + parsers
            </text>
            <text x="667" y="233">
              Retired capability
            </text>
            <text className="docs-flow__sub" x="667" y="259">
              410 → available: false
            </text>
          </g>
          <text className="docs-flow__caption" x="16" y="29">
            REQUEST PATH
          </text>
        </svg>
        <figcaption className="px-2 pb-1 text-xs leading-5 text-ink3">
          No service loads a trained model. Helpers read only the request; the Go API supplies any
          learner history from PostgreSQL.
        </figcaption>
      </figure>
    );
  }

  return (
    <figure className="docs-flow mt-5 overflow-x-auto rounded-2xl border border-edge p-3">
      <svg
        viewBox="0 0 900 290"
        className="min-w-[700px] w-full"
        role="img"
        aria-labelledby="docs-system-diagram-title docs-system-diagram-desc"
      >
        <title id="docs-system-diagram-title">LinearBits application topology</title>
        <desc id="docs-system-diagram-desc">
          Learn web and native clients call the Pad Go API and PostgreSQL. Collaboration uses a
          Hocuspocus relay, code runs use a trusted runner, and Pad helpers run in linearml-pad.
        </desc>
        <defs>
          <marker
            id="docs-system-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#38bdf8" />
          </marker>
        </defs>
        <g
          className="docs-flow__lines"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2"
          markerEnd="url(#docs-system-arrow)"
        >
          <path d="M 227 106 H 307" />
          <path d="M 592 106 H 674" />
          <path d="M 448 148 V 199 H 116 V 211" />
          <path d="M 448 148 V 211" />
          <path d="M 448 148 V 199 H 785 V 211" />
        </g>
        <g className="docs-flow__node">
          <rect x="18" y="55" width="209" height="94" rx="14" />
          <rect x="307" y="55" width="285" height="94" rx="14" />
          <rect x="674" y="55" width="209" height="94" rx="14" />
          <rect x="18" y="211" width="209" height="64" rx="14" />
          <rect x="344" y="211" width="209" height="64" rx="14" />
          <rect x="674" y="211" width="209" height="64" rx="14" />
        </g>
        <g className="docs-flow__label">
          <text x="34" y="91">
            Learn web + native
          </text>
          <text className="docs-flow__sub" x="34" y="119">
            React/Vite · Expo
          </text>
          <text x="323" y="91">
            Pad API
          </text>
          <text className="docs-flow__sub" x="323" y="119">
            Go · auth · domain rules
          </text>
          <text x="690" y="91">
            PostgreSQL
          </text>
          <text className="docs-flow__sub" x="690" y="119">
            durable system of record
          </text>
          <text x="34" y="250">
            Hocuspocus / Yjs
          </text>
          <text x="360" y="250">
            Trusted code runner
          </text>
          <text x="690" y="250">
            linearml-pad
          </text>
        </g>
        <text className="docs-flow__caption" x="18" y="33">
          APPLICATION RUNTIME
        </text>
      </svg>
      <figcaption className="px-2 pb-1 text-xs leading-5 text-ink3">
        The Learn hub also serves animations and proxies catalog art and trusted code execution
        through same-origin paths.
      </figcaption>
    </figure>
  );
}

function MlOverview({ jump }: { jump: (id: DocId) => void }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Note icon={Layers3Icon} title="Deterministic helpers">
          Study planning, search, quality, and operations helpers run fixed rules and statistics.
          The helper catalog lists them.
        </Note>
        <Note icon={ServerIcon} title="One ML gateway">
          The Python services live in the uv workspace; the Go API mediates product requests.
        </Note>
        <Note icon={ShieldCheckIcon} title="Optional by design">
          A retired or unreachable capability returns unavailable, and the existing product path
          remains usable.
        </Note>
      </div>
      <DocSection title="How an answer reaches the product" eyebrow="Architecture">
        <Paragraph>
          <InlineCode>linearml-core</InlineCode> owns config, health and readiness routes, service
          manifests, and shared middleware. <InlineCode>linearml-pad</InlineCode> implements the
          deterministic Pad helpers. The Go gateway authenticates requests, builds learner evidence
          from PostgreSQL, enforces allowlists and budgets, and relays to the private ML gateway.
        </Paragraph>
        <FlowDiagram kind="ml" />
      </DocSection>
      <DocSection title="The three request surfaces">
        <div className="grid gap-3 md:grid-cols-3">
          <Note icon={ActivityIcon} title="Learner insights">
            Authenticated, account-owned evidence powers study rhythm and plan pacing. The server
            supplies the history; callers supply only allowed context.
          </Note>
          <Note icon={Code2Icon} title="Stateless tools">
            Code and text utilities receive bounded caller input through the API, such as code
            language identification.
          </Note>
          <Note icon={LockKeyholeIcon} title="Staff and workflow">
            The owner-only Lab runs helpers in a playground and charts anomalies. Feedback receives
            advisory suggestions at its own permission boundary.
          </Note>
        </div>
      </DocSection>
      <DocSection title="The wider ML workspace">
        <Paragraph>
          The shared workspace also contains the read-only service hub, the résumé parser,
          deterministic News, and the voice compatibility API. The ERP service lives in{' '}
          <InlineCode>linear-erp/ml</InlineCode> and shares the core. They deploy independently;
          this handbook concentrates on what Learn uses. No service in the workspace loads a trained
          model, and Learn&apos;s similar-item embeddings come from the configured hosted provider.
        </Paragraph>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
          <button
            tabIndex={0}
            type="button"
            className="docs-text-link"
            onClick={() => jump('models')}
          >
            Explore Pad helpers <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            tabIndex={0}
            type="button"
            className="docs-text-link"
            onClick={() => jump('ai-features')}
          >
            Hosted AI & embeddings <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </DocSection>
    </>
  );
}

const ML_SERVICES = [
  [
    'gateway',
    'Production image',
    'Mounts Pad at /pad and the résumé API at /resume/api; aggregates readiness.',
  ],
  ['pad', ':8092', 'Deterministic helpers; retired capabilities answer 410.'],
  ['resume', ':8091', 'Document extraction and parsers, plus optional configured LLM providers.'],
  ['news', ':8094', 'Hash vectors, heuristic ranking, and impression logging for Open News.'],
  ['voice', ':8095', 'Keeps the voice API shape; production answers 410 for clone and dub.'],
  ['hub', ':8088', 'Read-only fleet status, manifests, and catalog for operators.'],
] as const;

function MlOperations() {
  return (
    <>
      <DocSection title="What runs where" eyebrow="Runtime">
        <div className="grid gap-3 md:grid-cols-2">
          {ML_SERVICES.map(([name, where, body]) => (
            <div key={name} className="rounded-xl border border-edge bg-panel p-4">
              <span className="font-mono text-xs font-bold docs-accent-text">{where}</span>
              <h3 className="mt-2 font-mono text-sm font-semibold text-ink">linearml-{name}</h3>
              <p className="mt-1 text-sm leading-6 text-ink2">{body}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-xl border border-edge bg-panel2 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-ink3">
            Production · LINEAR_ML_GATEWAY_SERVICES
          </p>
          <code className="mt-2 block overflow-x-auto whitespace-nowrap font-mono text-sm text-ink">
            pad,resume
          </code>
          <p className="mt-2 text-xs leading-5 text-ink3">
            The Go API reaches the gateway over private networking. News, voice, and the hub are
            optional mounts or separate processes; no service needs model files or a training run.
          </p>
        </div>
      </DocSection>
      <DocSection title="Request and failure contract">
        <div className="overflow-x-auto rounded-xl border border-edge">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="bg-panel2 text-ink3">
              <tr>
                <th className="p-3">Surface</th>
                <th className="p-3">API route</th>
                <th className="p-3">Boundary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-edge bg-panel text-ink2">
              <tr>
                <td className="p-3 font-semibold text-ink">Learner</td>
                <td className="p-3 font-mono">/api/learning/ml/insights/:module</td>
                <td className="p-3">Signed-in owner; server-built history; bounded context keys</td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-ink">Code & text tools</td>
                <td className="p-3 font-mono">/api/learning/ml/tools/:module</td>
                <td className="p-3">Signed-in owner; bounded payload and module allowlist</td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-ink">Staff Lab</td>
                <td className="p-3 font-mono">/api/learning/ml/staff/*</td>
                <td className="p-3">Staff gate; playground predict and anomaly charts</td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-ink">Feedback</td>
                <td className="p-3 font-mono">/api/admin/feedback/ml/triage</td>
                <td className="p-3">
                  Advisory results; operator edits use ordinary audited routes
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <Note icon={ShieldCheckIcon} title="Retired means unavailable">
            A retired capability answers 410 at the service. The Go gateway returns an unavailable
            result, and the product hides that surface instead of showing an error.
          </Note>
          <Note icon={CircleHelpIcon} title="No forced decision">
            Timeouts, load shedding, malformed results, and an unset service leave deterministic
            behavior in place. Feedback suggestions never rewrite source records.
          </Note>
        </div>
      </DocSection>
      <DocSection title="Where to inspect it">
        <Paragraph>
          <Link to="/admin/ml?tab=playground" className="docs-inline-link">
            ML Lab → Playground
          </Link>{' '}
          calls the staff predict route with editable sample JSON, and Anomalies charts the daily
          platform metrics. The separate ML hub reports service readiness and its catalog. For a
          release, verify the gateway&apos;s <InlineCode>/readyz</InlineCode> and the changed Pad
          and résumé endpoints in the target environment.
        </Paragraph>
      </DocSection>
    </>
  );
}

function AiFeatures() {
  return (
    <>
      <div className="grid gap-3 md:grid-cols-3">
        <Note icon={SparklesIcon} title="Hosted generation">
          AI Coach and creator tools call a configured provider only after an explicit action. Their
          model can differ by account, environment, or request.
        </Note>
        <Note icon={Layers3Icon} title="Self-owned insight models">
          The 20 Pad predictors run from promoted local artifacts in linearml-pad. They do not send
          inference to a hosted language model.
        </Note>
        <Note icon={DatabaseIcon} title="Embedding spaces">
          ERP, News, and Go content vectors use distinct spaces. Equal vector lengths do not make
          two spaces compatible.
        </Note>
      </div>
      <DocSection title="Where hosted AI is used" eyebrow="Product paths">
        <div className="overflow-x-auto rounded-xl border border-edge">
          <table className="w-full min-w-[650px] text-left text-xs">
            <thead className="bg-panel2 text-ink3">
              <tr>
                <th className="p-3">Surface</th>
                <th className="p-3">Request and model</th>
                <th className="p-3">Boundary and fallback</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-edge bg-panel text-ink2">
              <tr>
                <td className="p-3 font-semibold text-ink">Learning AI Coach</td>
                <td className="p-3">
                  A learner action calls <InlineCode>POST /api/learning/ai</InlineCode>. The Go
                  gateway binds the account’s active provider and model, or the server-configured
                  fallback provider.
                </td>
                <td className="p-3">
                  Consent, publication, entitlement, grounding, budget, and server policy are
                  checked. Provider failure or unsafe output yields deterministic guidance.
                </td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-ink">YouTube & Articles Studio</td>
                <td className="p-3">
                  Admin generation chooses a configured model. The server default is{' '}
                  <InlineCode>gpt-4o</InlineCode>; its model menu includes{' '}
                  <InlineCode>gpt-4o-mini</InlineCode> and <InlineCode>o3-mini</InlineCode>.
                </td>
                <td className="p-3">
                  The admin handler applies spend guards and returns structured generation or a
                  draft fallback. A spent ceiling returns a clear refusal.
                </td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-ink">Résumé admin preview</td>
                <td className="p-3">
                  The résumé service can use its configured chat client to tailor interview
                  questions to résumé and job context.
                </td>
                <td className="p-3">
                  Admin-tier API access is required. If generation is unavailable, a deterministic
                  question template remains available.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs leading-5 text-ink3">
          These are code defaults and supported choices, not a claim about the model currently
          configured in a deployment. The active provider/model is resolved at request time.
        </p>
      </DocSection>
      <DocSection title="AI Coach request path">
        <div className="grid gap-3 md:grid-cols-3">
          <Note icon={LockKeyholeIcon} title="Ground before generation">
            The API checks the signed-in learner and entitled published item. Compact, mode-specific
            context and server-owned instructions limit the provider prompt.
          </Note>
          <Note icon={BookOpenCheckIcon} title="Reuse valid guidance">
            Saved answers are keyed to content and policy versions, mode, prompt, hint, provider,
            and model. A valid replay avoids another provider call; refresh is metered.
          </Note>
          <Note icon={ShieldCheckIcon} title="Keep learning authoritative">
            Responses cannot publish content, certify mastery, or grade high-stakes work. A
            solution-leaking answer is rejected before delivery.
          </Note>
        </div>
        <div className="mt-4">
          <Paragraph>
            The panel itself makes no cloud request. The learner’s optional note is transmitted only
            on an action. Shared reuse is limited to static guidance; personalized and
            bring-your-own-key responses remain account scoped. History read and delete routes
            manage saved answers.
          </Paragraph>
        </div>
      </DocSection>
      <DocSection title="Embedding spaces must stay separate" eyebrow="Vector contracts">
        <div className="overflow-x-auto rounded-xl border border-edge">
          <table className="w-full min-w-[610px] text-left text-xs">
            <thead className="bg-panel2 text-ink3">
              <tr>
                <th className="p-3">Consumer</th>
                <th className="p-3">Engine</th>
                <th className="p-3">Space</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-edge bg-panel text-ink2">
              <tr>
                <td className="p-3 font-semibold text-ink">ERP search and résumé matching</td>
                <td className="p-3">English MiniLM-L6</td>
                <td className="p-3">384 dimensions · ERP space in linear-erp/ml</td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-ink">News embeddings</td>
                <td className="p-3">Deterministic hash vectors</td>
                <td className="p-3">384 dimensions · distinct News space</td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-ink">Go content/résumé vectors</td>
                <td className="p-3">OpenAI text-embedding-3-small by default</td>
                <td className="p-3">1536 dimensions for the default · separate index</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs leading-5 text-ink3">
          The Go embedding model can be configured. Stored vectors carry a model tag so a model
          change can rebuild them. Missing embeddings leave the semantic layer unavailable and
          deterministic matching can continue. Pad has no embedding space; its text embedding and
          echoes capabilities are retired. Silent MiniLM-to-hash substitution is disabled by default
          in the shared ML core.
        </p>
      </DocSection>
    </>
  );
}

function SystemMap({ jump }: { jump: (id: DocId) => void }) {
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

function LearningPractice() {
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
          <InlineCode>linear-mobile</InlineCode> repository (unified Learn + ERP app). The Chrome
          capture extension is a separate build artifact: it can receive a user-selected Studio
          script through a same-origin handoff and keeps local copies for its overlay and
          teleprompter. The extension does not receive the Studio session cookie.
        </Paragraph>
      </DocSection>
    </>
  );
}

function PlatformData() {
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

function DeliveryOperations() {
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

function DocBody({ id, jump }: { id: DocId; jump: (id: DocId) => void }) {
  switch (id) {
    case 'ml':
      return <MlOverview jump={jump} />;
    case 'models':
      return <PadHelperCatalog />;
    case 'ml-operations':
      return <MlOperations />;
    case 'ai-features':
      return <AiFeatures />;
    case 'system':
      return <SystemMap jump={jump} />;
    case 'learning':
      return <LearningPractice />;
    case 'platform':
      return <PlatformData />;
    case 'delivery':
      return <DeliveryOperations />;
  }
}

export function DocsWorkbench() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchOpen, setSearchOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [query, setQuery] = useState('');
  const explicitSection = DOC_PAGES.find((page) => page.id === searchParams.get('section'))?.id;
  const activeId: DocId =
    explicitSection ??
    (ML_MODULES.some((module) => module.id === searchParams.get('model'))
      ? 'models'
      : SYSTEM_COMPONENTS.some((component) => component.id === searchParams.get('component'))
        ? 'system'
        : 'ml');
  const activePage = DOC_PAGES.find((page) => page.id === activeId) ?? DOC_PAGES[0]!;
  const group = activePage.group === 'Machine learning' ? 'ml' : 'app';
  const chapterPages = DOC_PAGES.filter((page) => page.group === activePage.group);
  const groupTabs: readonly AdminTabOption<'ml' | 'app'>[] = [
    { id: 'ml', label: 'Machine learning', icon: SparklesIcon },
    { id: 'app', label: 'Application', icon: Layers3Icon },
  ];
  const chapterTabs: readonly AdminTabOption<DocId>[] = chapterPages.map((page) => ({
    id: page.id,
    label: page.title,
  }));
  const pageIndex = DOC_PAGES.findIndex((page) => page.id === activeId);
  const previousPage = DOC_PAGES[pageIndex - 1];
  const nextPage = DOC_PAGES[pageIndex + 1];

  const jump = (id: DocId) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (id === 'ml') next.delete('section');
      else next.set('section', id);
      next.delete('model');
      next.delete('component');
      next.delete('family');
      return next;
    });
  };

  const openSearchResult = (id: DocId, item?: { kind: 'model' | 'component'; id: string }) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (id === 'ml') next.delete('section');
      else next.set('section', id);
      next.delete('model');
      next.delete('component');
      next.delete('family');
      if (item?.kind === 'model') next.set('model', item.id);
      if (item?.kind === 'component') next.set('component', item.id);
      return next;
    });
    setSearchOpen(false);
    setQuery('');
  };

  const term = query.trim().toLowerCase();
  const matchingPages = term
    ? DOC_PAGES.filter((page) =>
        [page.title, page.description, page.keywords].join(' ').toLowerCase().includes(term),
      )
    : DOC_PAGES;
  const matchingModels = term
    ? ML_MODULES.filter((module) =>
        [
          module.id,
          module.label,
          module.summary,
          HELPER_DETAILS[module.id]?.method,
          HELPER_DETAILS[module.id]?.input,
          HELPER_DETAILS[module.id]?.consumer,
        ]
          .join(' ')
          .toLowerCase()
          .includes(term),
      )
    : [];
  const matchingComponents = term
    ? SYSTEM_COMPONENTS.filter((component) =>
        [component.title, component.summary, component.implementation, component.contract]
          .join(' ')
          .toLowerCase()
          .includes(term),
      )
    : [];

  return (
    <div className="admin-workbench-shell bg-bg" data-admin-workbench="docs">
      <ModuleHeader
        icon={BookOpenTextIcon}
        title="Docs"
        subtitle="The implementation handbook"
        accent="#38bdf8"
        actions={
          <>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setSearchOpen(true)}
              className="docs-header-link inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-edge bg-panel2 px-3 py-1.5 text-xs font-medium text-ink2 hover:text-ink"
            >
              <SearchIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Search
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setSourcesOpen(true)}
              className="docs-header-link inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-edge bg-panel2 px-3 py-1.5 text-xs font-medium text-ink2 hover:text-ink"
            >
              <GitBranchIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Sources
            </button>
            <Link
              to="/admin/ml?tab=models"
              className="docs-header-link inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-edge bg-panel2 px-3 py-1.5 text-xs font-medium text-ink2 hover:text-ink"
            >
              <ActivityIcon className="h-3.5 w-3.5" aria-hidden="true" />
              ML Lab
            </Link>
          </>
        }
      />
      <div className="docs-chrome shrink-0 border-b border-edge bg-panel px-3 py-2">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-1.5">
          <AdminTabs
            id="docs-area"
            label="Documentation areas"
            tabs={groupTabs}
            value={group}
            onValueChange={(next) => jump(next === 'ml' ? 'ml' : 'system')}
          />
          <ChevronRightIcon
            className="hidden h-3.5 w-3.5 shrink-0 text-ink3 sm:block"
            aria-hidden="true"
          />
          <AdminTabs
            id="docs-chapter"
            label="Documentation chapters"
            tabs={chapterTabs}
            value={activeId}
            onValueChange={jump}
            className="max-w-full"
          />
        </div>
      </div>
      <div
        role="tabpanel"
        id={'docs-area-panel-' + group}
        aria-labelledby={'docs-area-tab-' + group}
        className="min-h-0 flex-1"
      >
        <div
          role="tabpanel"
          id={'docs-chapter-panel-' + activeId}
          aria-labelledby={'docs-chapter-tab-' + activeId}
          className="h-full min-h-0"
        >
          <main
            key={activeId}
            className="docs-article h-full min-w-0 overflow-y-auto"
            aria-label={activePage.title}
          >
            <div className="mx-auto max-w-5xl px-4 pb-10 pt-5 sm:px-6">
              <header className="docs-hero relative overflow-hidden rounded-xl border border-edge px-5 py-5 sm:px-6 sm:py-6">
                <div className="relative z-10 max-w-2xl">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] docs-accent-text">
                    {activePage.group}
                  </p>
                  <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                    {activePage.title}
                  </h1>
                  <p className="mt-1.5 max-w-xl text-sm leading-6 text-ink2">
                    {activePage.description}
                  </p>
                </div>
                <div className="docs-hero__mark" aria-hidden="true">
                  <BookOpenTextIcon />
                </div>
              </header>
              <div className="mt-6">
                <DocBody id={activeId} jump={jump} />
              </div>
              <nav
                aria-label="Adjacent documents"
                className="mt-10 flex items-center justify-between gap-3 border-t border-edge pt-4"
              >
                {previousPage ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => jump(previousPage.id)}
                    className="docs-text-link"
                  >
                    <ChevronRightIcon className="h-3.5 w-3.5 rotate-180" aria-hidden="true" />
                    {previousPage.title}
                  </button>
                ) : (
                  <span />
                )}
                {nextPage ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => jump(nextPage.id)}
                    className="docs-text-link"
                  >
                    {nextPage.title}
                    <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </nav>
            </div>
          </main>
        </div>
      </div>
      <Dialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        icon={SearchIcon}
        title="Search Docs"
        description="Find a chapter, model, or system component."
        accent="#38bdf8"
        width="max-w-2xl"
      >
        <label className="block">
          <span className="sr-only">Search documentation</span>
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search implementation details"
            className="w-full rounded-lg border border-edge bg-bg px-3 py-2.5 text-sm text-ink outline-none placeholder:text-ink3 focus:border-sky-400"
          />
        </label>
        <div className="mt-4 space-y-4" aria-live="polite">
          {matchingPages.length > 0 ? (
            <section aria-label="Matching chapters">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.15em] text-ink3">
                Chapters
              </p>
              <div className="space-y-1">
                {matchingPages.map((page) => (
                  <button
                    tabIndex={0}
                    key={page.id}
                    type="button"
                    onClick={() => openSearchResult(page.id)}
                    className="docs-search-result"
                  >
                    <span className="text-xs font-semibold text-ink">{page.title}</span>
                    <span className="block text-[11px] leading-4 text-ink3">
                      {page.description}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
          {matchingModels.length > 0 ? (
            <section aria-label="Matching Pad helpers">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.15em] text-ink3">
                Pad helpers
              </p>
              <div className="space-y-1">
                {matchingModels.map((module) => (
                  <button
                    tabIndex={0}
                    key={module.id}
                    type="button"
                    onClick={() => openSearchResult('models', { kind: 'model', id: module.id })}
                    className="docs-search-result"
                  >
                    <span className="text-xs font-semibold text-ink">{module.label}</span>
                    <span className="block text-[11px] leading-4 text-ink3">{module.summary}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
          {matchingComponents.length > 0 ? (
            <section aria-label="Matching components">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.15em] text-ink3">
                Components
              </p>
              <div className="space-y-1">
                {matchingComponents.map((component) => (
                  <button
                    tabIndex={0}
                    key={component.id}
                    type="button"
                    onClick={() =>
                      openSearchResult('system', { kind: 'component', id: component.id })
                    }
                    className="docs-search-result"
                  >
                    <span className="text-xs font-semibold text-ink">{component.title}</span>
                    <span className="block text-[11px] leading-4 text-ink3">
                      {component.summary}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
          {matchingPages.length + matchingModels.length + matchingComponents.length === 0 ? (
            <p role="status" className="rounded-lg bg-panel2 p-4 text-sm text-ink3">
              No matching documentation.
            </p>
          ) : null}
        </div>
      </Dialog>
      <Dialog
        open={sourcesOpen}
        onClose={() => setSourcesOpen(false)}
        icon={BookOpenCheckIcon}
        title={activePage.title + ' sources'}
        description="Canonical guides and owning code for this chapter."
        accent="#38bdf8"
        width="max-w-2xl"
      >
        <Sources page={activePage} />
        <div className="mt-4">
          <SourcePath path="docs/README.md" />
        </div>
      </Dialog>
    </div>
  );
}
