export function FlowDiagram({ kind }: { kind: 'ml' | 'system' }) {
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
