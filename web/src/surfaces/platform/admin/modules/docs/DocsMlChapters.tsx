import { Link } from 'react-router-dom';
import {
  ActivityIcon,
  ArrowRightIcon,
  BookOpenCheckIcon,
  CircleHelpIcon,
  Code2Icon,
  DatabaseIcon,
  Layers3Icon,
  LockKeyholeIcon,
  ServerIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from 'lucide-react';
import type { DocId } from './docsContent';
import { FlowDiagram } from './DocsDiagrams';
import { DocSection, InlineCode, Note, Paragraph } from './docsPrimitives';

export function MlOverview({ jump }: { jump: (id: DocId) => void }) {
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

export function MlOperations() {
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

export function AiFeatures() {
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
