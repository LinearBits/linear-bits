"""Offline, theme-aware inline SVG architecture diagrams for LinearBits Documentation.

Every diagram uses `--lb-*` CSS custom properties so it stays sharp and high-contrast
in both dark (`slate`) and light (`default`) color schemes with zero CDN dependencies.
"""


def platform_topology_svg(*, interactive: bool = False) -> str:
    """Three-tier runtime architecture of LinearBits (`linearbits-app` + data/edge)."""
    cls = "lb-arch-svg lb-arch-svg--interactive" if interactive else "lb-arch-svg"
    return f"""<figure class="lb-diagram" aria-label="LinearBits platform architecture diagram">
  <div class="lb-diagram__frame">
    <svg class="{cls}" viewBox="0 0 1060 398" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="lb-topo-title lb-topo-desc">
      <title id="lb-topo-title">LinearBits runtime architecture</title>
      <desc id="lb-topo-desc">Clients connect over HTTPS and WebSocket to linearbits-app, which routes to the modular Go API, embedded Hocuspocus collaboration relay, and data and edge services including PostgreSQL 18, the ML gateway, Linode Piston, and the Assets CDN Worker.</desc>
      <defs>
        <pattern id="lb-topo-grid" width="28" height="28" patternUnits="userSpaceOnUse">
          <path d="M 28 0 L 0 0 0 28" fill="none" stroke="var(--lb-grid-line)" stroke-width="1"/>
        </pattern>
        <marker id="lb-arrow-cyan" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 1 1.5 L 8.5 5 L 1 8.5" fill="none" stroke="var(--lb-cyan)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </marker>
        <marker id="lb-arrow-accent" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 1 1.5 L 8.5 5 L 1 8.5" fill="none" stroke="var(--lb-accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </marker>
        <marker id="lb-arrow-muted" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 1 1.5 L 8.5 5 L 1 8.5" fill="none" stroke="var(--lb-ink-dim)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        </marker>
      </defs>

      <rect x="0" y="0" width="1060" height="398" rx="14" fill="var(--lb-diagram-bg)"/>
      <rect x="0" y="0" width="1060" height="398" rx="14" fill="url(#lb-topo-grid)"/>

      <!-- Column labels -->
      <text x="122" y="34" text-anchor="middle" class="lb-svg-col-label">Clients</text>
      <text x="486" y="34" text-anchor="middle" class="lb-svg-col-label">Unified runtime · linearbits-app</text>
      <text x="898" y="34" text-anchor="middle" class="lb-svg-col-label">Data, compute &amp; edge</text>

      <!-- Runtime boundary box -->
      <rect x="282" y="48" width="408" height="322" rx="14" fill="var(--lb-diagram-group)" stroke="var(--lb-border-strong)" stroke-width="1.25" stroke-dasharray="5 4"/>
      <text x="302" y="72" class="lb-svg-meta">root Dockerfile · single origin</text>

      <!-- Connectors: Clients -> Runtime -->
      <path d="M 220 98 C 254 98, 256 132, 302 132" fill="none" stroke="var(--lb-accent)" stroke-width="1.75" marker-end="url(#lb-arrow-accent)"/>
      <path d="M 220 176 C 256 176, 260 144, 302 144" fill="none" stroke="var(--lb-cyan)" stroke-width="1.5" marker-end="url(#lb-arrow-cyan)"/>
      <path d="M 220 254 C 258 254, 262 158, 302 158" fill="none" stroke="var(--lb-cyan)" stroke-width="1.5" marker-end="url(#lb-arrow-cyan)"/>
      <path d="M 220 332 C 262 332, 260 172, 302 172" fill="none" stroke="var(--lb-ink-dim)" stroke-width="1.5" stroke-dasharray="4 3" marker-end="url(#lb-arrow-muted)"/>

      <!-- Connectors: Inside runtime -->
      <path d="M 486 180 L 486 206" fill="none" stroke="var(--lb-accent)" stroke-width="1.6" marker-end="url(#lb-arrow-accent)"/>
      <path d="M 388 270 L 388 292" fill="none" stroke="var(--lb-cyan)" stroke-width="1.5" marker-end="url(#lb-arrow-cyan)"/>
      <path d="M 584 270 L 584 292" fill="none" stroke="var(--lb-ink-dim)" stroke-width="1.5" marker-end="url(#lb-arrow-muted)"/>

      <!-- Connectors: Runtime -> Data/Edge -->
      <path d="M 670 132 C 710 132, 720 98, 760 98" fill="none" stroke="var(--lb-accent)" stroke-width="1.8" marker-end="url(#lb-arrow-accent)"/>
      <path d="M 670 236 C 712 236, 718 112, 760 112" fill="none" stroke="var(--lb-accent)" stroke-width="1.4" opacity="0.7" marker-end="url(#lb-arrow-accent)"/>
      <path d="M 670 152 C 716 152, 720 180, 760 180" fill="none" stroke="var(--lb-cyan)" stroke-width="1.5" marker-end="url(#lb-arrow-cyan)"/>
      <path d="M 670 322 C 712 322, 720 256, 760 256" fill="none" stroke="var(--lb-cyan)" stroke-width="1.5" marker-end="url(#lb-arrow-cyan)"/>
      <path d="M 670 166 C 708 166, 708 334, 760 334" fill="none" stroke="var(--lb-ink-dim)" stroke-width="1.5" stroke-dasharray="4 3" marker-end="url(#lb-arrow-muted)"/>

      <!-- Pill-backed edge labels (zero line strikethrough) -->
      <g>
        <rect x="703" y="88" width="38" height="17" rx="4" fill="var(--lb-diagram-bg)" stroke="var(--lb-border)"/>
        <text x="722" y="100" text-anchor="middle" class="lb-svg-edge">SQL</text>
      </g>
      <g>
        <rect x="704" y="168" width="36" height="17" rx="4" fill="var(--lb-diagram-bg)" stroke="var(--lb-border)"/>
        <text x="722" y="180" text-anchor="middle" class="lb-svg-edge">ML</text>
      </g>
      <g>
        <rect x="698" y="256" width="48" height="17" rx="4" fill="var(--lb-diagram-bg)" stroke="var(--lb-border)"/>
        <text x="722" y="268" text-anchor="middle" class="lb-svg-edge">judge</text>
      </g>
      <g>
        <rect x="694" y="324" width="56" height="17" rx="4" fill="var(--lb-diagram-bg)" stroke="var(--lb-border)"/>
        <text x="722" y="336" text-anchor="middle" class="lb-svg-edge">/catalog</text>
      </g>

      <!-- CLIENT NODES -->
      <g class="lb-svg-node">
        <rect x="24" y="66" width="196" height="62" rx="10" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.25"/>
        <circle cx="42" cy="90" r="4" fill="var(--lb-accent)"/>
        <text x="54" y="94" class="lb-svg-title">Web browser</text>
        <text x="42" y="114" class="lb-svg-sub">React 19 · Vite · SPA</text>
      </g>

      <g class="lb-svg-node">
        <rect x="24" y="144" width="196" height="62" rx="10" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
        <circle cx="42" cy="168" r="4" fill="var(--lb-cyan)"/>
        <text x="54" y="172" class="lb-svg-title">Native mobile</text>
        <text x="42" y="192" class="lb-svg-sub">Expo iOS &amp; Android</text>
      </g>

      <g class="lb-svg-node">
        <rect x="24" y="222" width="196" height="62" rx="10" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
        <circle cx="42" cy="246" r="4" fill="var(--lb-cyan)"/>
        <text x="54" y="250" class="lb-svg-title">Extensions</text>
        <text x="42" y="270" class="lb-svg-sub">Chrome MV3 suite</text>
      </g>

      <g class="lb-svg-node">
        <rect x="24" y="300" width="196" height="62" rx="10" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
        <circle cx="42" cy="324" r="4" fill="var(--lb-ink-dim)"/>
        <text x="54" y="328" class="lb-svg-title">MCP clients</text>
        <text x="42" y="348" class="lb-svg-sub">/api/mcp · OAuth 2.1</text>
      </g>

      <!-- RUNTIME NODES -->
      <g class="lb-svg-node lb-svg-node--primary">
        <rect x="302" y="88" width="368" height="92" rx="11" fill="var(--lb-diagram-accent-bg)" stroke="var(--lb-accent)" stroke-width="1.5"/>
        <text x="322" y="114" class="lb-svg-title">Web supervisor &amp; modular Go API</text>
        <text x="322" y="135" class="lb-svg-sub">/api/* · internal/domains/* · extkit</text>
        <rect x="322" y="148" width="98" height="20" rx="4" fill="var(--lb-surface)" stroke="var(--lb-border-strong)"/>
        <text x="371" y="161" text-anchor="middle" class="lb-svg-chip">jobs_embedded</text>
        <rect x="428" y="148" width="96" height="20" rx="4" fill="var(--lb-surface)" stroke="var(--lb-border-strong)"/>
        <text x="476" y="161" text-anchor="middle" class="lb-svg-chip">erp_embedded</text>
        <rect x="532" y="148" width="118" height="20" rx="4" fill="var(--lb-surface)" stroke="var(--lb-border-strong)"/>
        <text x="591" y="161" text-anchor="middle" class="lb-svg-chip">ext_study_journal</text>
      </g>

      <g class="lb-svg-node">
        <rect x="302" y="206" width="368" height="64" rx="10" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.25"/>
        <text x="322" y="232" class="lb-svg-title">In-process subsystem bridges</text>
        <text x="322" y="252" class="lb-svg-sub">erpbridge · jobcontract · SCS · MCP hub</text>
      </g>

      <g class="lb-svg-node">
        <rect x="302" y="292" width="174" height="62" rx="10" fill="var(--lb-surface)" stroke="var(--lb-cyan)" stroke-width="1.25"/>
        <text x="320" y="317" class="lb-svg-title">Hocuspocus</text>
        <text x="320" y="337" class="lb-svg-sub">/collab · Yjs CRDT</text>
      </g>

      <g class="lb-svg-node">
        <rect x="496" y="292" width="174" height="62" rx="10" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
        <text x="514" y="317" class="lb-svg-title">Judge proxy</text>
        <text x="514" y="337" class="lb-svg-sub">Ed25519 signing</text>
      </g>

      <!-- DATA / EDGE NODES -->
      <g class="lb-svg-node lb-svg-node--cyan">
        <rect x="760" y="66" width="276" height="64" rx="10" fill="var(--lb-surface)" stroke="var(--lb-accent)" stroke-width="1.5"/>
        <rect x="776" y="83" width="8" height="8" rx="1.5" fill="var(--lb-accent)"/>
        <text x="792" y="92" class="lb-svg-title">PostgreSQL 18</text>
        <text x="776" y="113" class="lb-svg-sub">public · linear_job · ERP · Yjs</text>
      </g>

      <g class="lb-svg-node">
        <rect x="760" y="148" width="276" height="62" rx="10" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.25"/>
        <rect x="776" y="165" width="8" height="8" rx="1.5" fill="var(--lb-cyan)"/>
        <text x="792" y="174" class="lb-svg-title">ML gateway (optional)</text>
        <text x="776" y="194" class="lb-svg-sub">FastAPI gateway · :8088</text>
      </g>

      <g class="lb-svg-node">
        <rect x="760" y="226" width="276" height="62" rx="10" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.25"/>
        <rect x="776" y="243" width="8" height="8" rx="1.5" fill="var(--lb-cyan)"/>
        <text x="792" y="252" class="lb-svg-title">Linode Piston runner</text>
        <text x="776" y="272" class="lb-svg-sub">Isolated exec · HMAC auth</text>
      </g>

      <g class="lb-svg-node">
        <rect x="760" y="304" width="276" height="60" rx="10" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
        <rect x="776" y="321" width="8" height="8" rx="1.5" fill="var(--lb-ink-dim)"/>
        <text x="792" y="330" class="lb-svg-title">Assets CDN Worker</text>
        <text x="776" y="349" class="lb-svg-sub">/catalog art · Cloudflare R2</text>
      </g>
    </svg>
  </div>
  <figcaption class="lb-diagram__caption">Same-origin topology served by <code>linearbits-app</code>. Sibling repositories attach at build time via <code>LINEARBITS_PROFILE</code>.</figcaption>
</figure>"""


def frontend_layers_svg() -> str:
    """Strict acyclic frontend layer hierarchy (`web/scripts/lib/layers.mjs`)."""
    return """<figure class="lb-diagram" aria-label="Frontend dependency layers diagram">
  <div class="lb-diagram__frame">
    <svg class="lb-arch-svg" viewBox="0 0 960 364" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="lb-fe-title lb-fe-desc">
      <title id="lb-fe-title">Frontend downward-only dependency layers</title>
      <desc id="lb-fe-desc">Higher product surfaces and sealed apps depend downward on shell, store, hooks, content, core, domain, platform, components, lib, and @linearbits/design. Upward imports and cross-module imports are rejected by check:boundaries.</desc>
      <defs>
        <marker id="lb-fe-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 1 1.5 L 8.5 5 L 1 8.5" fill="none" stroke="var(--lb-cyan)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        </marker>
      </defs>

      <rect x="0" y="0" width="960" height="364" rx="14" fill="var(--lb-diagram-bg)"/>

      <!-- Left axis indicator -->
      <line x1="40" y1="44" x2="40" y2="308" stroke="var(--lb-accent)" stroke-width="2" marker-end="url(#lb-fe-arrow)"/>
      <text x="40" y="336" text-anchor="middle" class="lb-svg-edge">deps ↓</text>

      <!-- Tier 5: Sealed apps & surfaces -->
      <g>
        <rect x="80" y="24" width="248" height="52" rx="9" fill="var(--lb-diagram-accent-bg)" stroke="var(--lb-accent)" stroke-width="1.4"/>
        <text x="204" y="46" text-anchor="middle" class="lb-svg-title">surfaces/&lt;domain&gt;/&lt;slice&gt;</text>
        <text x="204" y="64" text-anchor="middle" class="lb-svg-chip">account · learning · career · +5</text>

        <rect x="344" y="24" width="142" height="52" rx="9" fill="var(--lb-surface)" stroke="var(--lb-cyan)" stroke-width="1.25"/>
        <text x="415" y="46" text-anchor="middle" class="lb-svg-title">@admin</text>
        <text x="415" y="64" text-anchor="middle" class="lb-svg-chip">sealed /admin</text>

        <rect x="502" y="24" width="142" height="52" rx="9" fill="var(--lb-surface)" stroke="var(--lb-cyan)" stroke-width="1.25"/>
        <text x="573" y="46" text-anchor="middle" class="lb-svg-title">@jobs</text>
        <text x="573" y="64" text-anchor="middle" class="lb-svg-chip">sealed /jobs</text>

        <rect x="660" y="24" width="142" height="52" rx="9" fill="var(--lb-surface)" stroke="var(--lb-cyan)" stroke-width="1.25"/>
        <text x="731" y="46" text-anchor="middle" class="lb-svg-title">@erp</text>
        <text x="731" y="64" text-anchor="middle" class="lb-svg-chip">sealed /erp</text>

        <rect x="818" y="24" width="118" height="52" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.25" stroke-dasharray="4 3"/>
        <text x="877" y="46" text-anchor="middle" class="lb-svg-title">modules/</text>
        <text x="877" y="64" text-anchor="middle" class="lb-svg-chip">SDK isolated</text>
      </g>

      <!-- Arrows T5 -> T4 -->
      <line x1="204" y1="76" x2="204" y2="100" stroke="var(--lb-cyan)" stroke-width="1.4" marker-end="url(#lb-fe-arrow)"/>
      <line x1="415" y1="76" x2="415" y2="100" stroke="var(--lb-cyan)" stroke-width="1.4" marker-end="url(#lb-fe-arrow)"/>
      <line x1="573" y1="76" x2="573" y2="100" stroke="var(--lb-cyan)" stroke-width="1.4" marker-end="url(#lb-fe-arrow)"/>
      <line x1="731" y1="76" x2="731" y2="100" stroke="var(--lb-cyan)" stroke-width="1.4" marker-end="url(#lb-fe-arrow)"/>

      <!-- Tier 4: Shell -->
      <rect x="80" y="102" width="722" height="44" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.35"/>
      <text x="441" y="129" text-anchor="middle" class="lb-svg-title">shell  <tspan class="lb-svg-sub">—  host chrome, AppRoute routing, AuthProvider, extension host</tspan></text>

      <!-- Side boundary for modules -->
      <path d="M 877 76 L 877 322 L 804 322" fill="none" stroke="var(--lb-ink-dim)" stroke-width="1.3" stroke-dasharray="4 3" marker-end="url(#lb-fe-arrow)"/>
      <text x="892" y="200" transform="rotate(90 892 200)" text-anchor="middle" class="lb-svg-edge">@linearbits/sdk only</text>

      <!-- Arrow T4 -> T3 -->
      <line x1="441" y1="146" x2="441" y2="168" stroke="var(--lb-cyan)" stroke-width="1.4" marker-end="url(#lb-fe-arrow)"/>

      <!-- Tier 3: store, hooks, plugins -->
      <rect x="80" y="170" width="230" height="42" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
      <text x="195" y="196" text-anchor="middle" class="lb-svg-title">store <tspan class="lb-svg-sub">client state</tspan></text>

      <rect x="326" y="170" width="230" height="42" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
      <text x="441" y="196" text-anchor="middle" class="lb-svg-title">hooks <tspan class="lb-svg-sub">React bindings</tspan></text>

      <rect x="572" y="170" width="230" height="42" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
      <text x="687" y="196" text-anchor="middle" class="lb-svg-title">plugins <tspan class="lb-svg-sub">problem behavior</tspan></text>

      <!-- Arrows T3 -> T2 -->
      <line x1="195" y1="212" x2="195" y2="234" stroke="var(--lb-cyan)" stroke-width="1.4" marker-end="url(#lb-fe-arrow)"/>
      <line x1="441" y1="212" x2="441" y2="234" stroke="var(--lb-cyan)" stroke-width="1.4" marker-end="url(#lb-fe-arrow)"/>
      <line x1="687" y1="212" x2="687" y2="234" stroke="var(--lb-cyan)" stroke-width="1.4" marker-end="url(#lb-fe-arrow)"/>

      <!-- Tier 2: content, core, domain, platform -->
      <rect x="80" y="236" width="169" height="42" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
      <text x="164" y="262" text-anchor="middle" class="lb-svg-title">content</text>

      <rect x="264" y="236" width="169" height="42" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
      <text x="348" y="262" text-anchor="middle" class="lb-svg-title">core</text>

      <rect x="448" y="236" width="169" height="42" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
      <text x="532" y="262" text-anchor="middle" class="lb-svg-title">domain/learn</text>

      <rect x="633" y="236" width="169" height="42" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
      <text x="717" y="262" text-anchor="middle" class="lb-svg-title">platform</text>

      <!-- Arrows T2 -> T1 -->
      <line x1="441" y1="278" x2="441" y2="298" stroke="var(--lb-cyan)" stroke-width="1.4" marker-end="url(#lb-fe-arrow)"/>

      <!-- Tier 1: Foundations -->
      <rect x="80" y="300" width="169" height="44" rx="9" fill="var(--lb-surface-raised)" stroke="var(--lb-border-strong)" stroke-width="1.25"/>
      <text x="164" y="327" text-anchor="middle" class="lb-svg-title">components</text>

      <rect x="264" y="300" width="148" height="44" rx="9" fill="var(--lb-surface-raised)" stroke="var(--lb-border-strong)" stroke-width="1.25"/>
      <text x="338" y="327" text-anchor="middle" class="lb-svg-title">effects</text>

      <rect x="427" y="300" width="148" height="44" rx="9" fill="var(--lb-surface-raised)" stroke="var(--lb-border-strong)" stroke-width="1.25"/>
      <text x="501" y="327" text-anchor="middle" class="lb-svg-title">lib</text>

      <rect x="590" y="300" width="212" height="44" rx="9" fill="var(--lb-diagram-accent-bg)" stroke="var(--lb-accent)" stroke-width="1.4"/>
      <text x="696" y="327" text-anchor="middle" class="lb-svg-title">@linearbits/design</text>
    </svg>
  </div>
  <figcaption class="lb-diagram__caption">Enforced as a strict DAG by <code>web/scripts/lib/layers.mjs</code> and <code>npm --prefix web run check:boundaries</code>.</figcaption>
</figure>"""


def ml_workspace_svg() -> str:
    """ML uv workspace topology (`ml/docs/architecture.md`)."""
    return """<figure class="lb-diagram" aria-label="ML workspace architecture diagram">
  <div class="lb-diagram__frame">
    <svg class="lb-arch-svg" viewBox="0 0 960 356" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="lb-ml-title lb-ml-desc">
      <title id="lb-ml-title">LinearBits ML workspace architecture</title>
      <desc id="lb-ml-desc">The Learn Go backend calls the production gateway image mounting pad and resume services, while the hub control plane probes readiness and manifests across all services. linearml-core is shared across the workspace and mounted editably by linear-erp/ml.</desc>
      <defs>
        <marker id="lb-ml-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 1 1.5 L 8.5 5 L 1 8.5" fill="none" stroke="var(--lb-accent)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        </marker>
        <marker id="lb-ml-cyan" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 1 1.5 L 8.5 5 L 1 8.5" fill="none" stroke="var(--lb-cyan)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </marker>
      </defs>

      <rect x="0" y="0" width="960" height="356" rx="14" fill="var(--lb-diagram-bg)"/>

      <!-- Workspace frame -->
      <rect x="248" y="24" width="452" height="308" rx="14" fill="var(--lb-diagram-group)" stroke="var(--lb-border-strong)" stroke-width="1.2" stroke-dasharray="5 4"/>
      <text x="266" y="47" class="lb-svg-meta">linear-bits/ml · uv workspace</text>

      <!-- External ERP ML frame -->
      <rect x="730" y="218" width="206" height="114" rx="12" fill="var(--lb-diagram-group)" stroke="var(--lb-border)" stroke-width="1.2" stroke-dasharray="4 4"/>
      <text x="746" y="240" class="lb-svg-meta">linear-erp/ml</text>

      <!-- Runtime paths -->
      <path d="M 188 108 L 270 108" fill="none" stroke="var(--lb-accent)" stroke-width="1.8" marker-end="url(#lb-ml-arrow)"/>
      <rect x="208" y="92" width="42" height="17" rx="4" fill="var(--lb-diagram-bg)" stroke="var(--lb-border)"/>
      <text x="229" y="104" text-anchor="middle" class="lb-svg-edge">HTTP</text>

      <path d="M 188 214 L 270 214" fill="none" stroke="var(--lb-cyan)" stroke-width="1.6" marker-end="url(#lb-ml-cyan)"/>
      <rect x="196" y="198" width="66" height="17" rx="4" fill="var(--lb-diagram-bg)" stroke="var(--lb-border)"/>
      <text x="229" y="210" text-anchor="middle" class="lb-svg-edge">read-only</text>

      <!-- gateway -> pad & resume -->
      <path d="M 442 98 L 502 84" fill="none" stroke="var(--lb-accent)" stroke-width="1.6" marker-end="url(#lb-ml-arrow)"/>
      <path d="M 442 118 L 502 142" fill="none" stroke="var(--lb-accent)" stroke-width="1.6" marker-end="url(#lb-ml-arrow)"/>

      <!-- hub probes -->
      <path d="M 442 204 C 472 204, 470 92, 502 92" fill="none" stroke="var(--lb-cyan)" stroke-width="1.2" stroke-dasharray="3 3" marker-end="url(#lb-ml-cyan)"/>
      <path d="M 442 210 C 472 210, 474 152, 502 152" fill="none" stroke="var(--lb-cyan)" stroke-width="1.2" stroke-dasharray="3 3" marker-end="url(#lb-ml-cyan)"/>
      <path d="M 442 218 L 502 218" fill="none" stroke="var(--lb-cyan)" stroke-width="1.2" stroke-dasharray="3 3" marker-end="url(#lb-ml-cyan)"/>
      <path d="M 442 226 C 474 226, 474 282, 502 282" fill="none" stroke="var(--lb-cyan)" stroke-width="1.2" stroke-dasharray="3 3" marker-end="url(#lb-ml-cyan)"/>

      <!-- core -> erp editable -->
      <path d="M 442 294 L 746 294" fill="none" stroke="var(--lb-ink-dim)" stroke-width="1.3" stroke-dasharray="4 3" marker-end="url(#lb-ml-cyan)"/>
      <text x="720" y="346" text-anchor="middle" class="lb-svg-edge">dashed = shared core / readiness probe</text>

      <!-- Callers -->
      <g>
        <rect x="24" y="76" width="164" height="64" rx="10" fill="var(--lb-surface)" stroke="var(--lb-accent)" stroke-width="1.35"/>
        <text x="106" y="103" text-anchor="middle" class="lb-svg-title">Go backend</text>
        <text x="106" y="122" text-anchor="middle" class="lb-svg-sub">/pad · /resume/api</text>

        <rect x="24" y="182" width="164" height="64" rx="10" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.25"/>
        <text x="106" y="209" text-anchor="middle" class="lb-svg-title">Operators</text>
        <text x="106" y="228" text-anchor="middle" class="lb-svg-sub">Console &amp; metrics</text>
      </g>

      <!-- Gateway & Hub & Core -->
      <g>
        <rect x="270" y="72" width="172" height="72" rx="10" fill="var(--lb-diagram-accent-bg)" stroke="var(--lb-accent)" stroke-width="1.5"/>
        <text x="356" y="102" text-anchor="middle" class="lb-svg-title">gateway :8088</text>
        <text x="356" y="121" text-anchor="middle" class="lb-svg-sub">production image</text>

        <rect x="270" y="178" width="172" height="72" rx="10" fill="var(--lb-surface)" stroke="var(--lb-cyan)" stroke-width="1.35"/>
        <text x="356" y="208" text-anchor="middle" class="lb-svg-title">hub :8088</text>
        <text x="356" y="227" text-anchor="middle" class="lb-svg-sub">control plane</text>

        <rect x="270" y="268" width="172" height="46" rx="9" fill="var(--lb-surface-raised)" stroke="var(--lb-border-strong)" stroke-width="1.25"/>
        <text x="356" y="296" text-anchor="middle" class="lb-svg-title">linearml-core</text>
      </g>

      <!-- Services -->
      <g>
        <rect x="502" y="60" width="176" height="50" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.25"/>
        <text x="590" y="83" text-anchor="middle" class="lb-svg-title">pad :8092</text>
        <text x="590" y="99" text-anchor="middle" class="lb-svg-chip">deterministic helpers</text>

        <rect x="502" y="124" width="176" height="50" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.25"/>
        <text x="590" y="147" text-anchor="middle" class="lb-svg-title">resume :8091</text>
        <text x="590" y="163" text-anchor="middle" class="lb-svg-chip">layout + LLM parsers</text>

        <rect x="502" y="188" width="176" height="50" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
        <text x="590" y="211" text-anchor="middle" class="lb-svg-title">news :8094</text>
        <text x="590" y="227" text-anchor="middle" class="lb-svg-chip">hash vectors &amp; rank</text>

        <rect x="502" y="252" width="176" height="50" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border)" stroke-width="1.25"/>
        <text x="590" y="275" text-anchor="middle" class="lb-svg-title">voice :8095</text>
        <text x="590" y="291" text-anchor="middle" class="lb-svg-chip">compat API (410 prod)</text>

        <rect x="746" y="256" width="174" height="58" rx="9" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.25"/>
        <text x="833" y="281" text-anchor="middle" class="lb-svg-title">erp API :8093</text>
        <text x="833" y="298" text-anchor="middle" class="lb-svg-chip">editable core dep</text>
      </g>
    </svg>
  </div>
  <figcaption class="lb-diagram__caption">Each service under <code>ml/services/</code> deploys independently while sharing config and health contracts from <code>linearml-core</code>.</figcaption>
</figure>"""


def hero_sampled_line_svg() -> str:
    """Signature interactive 45-degree Sampled Line topology graphic (zero label overlap)."""
    return """<svg class="lb-hero-diagram" viewBox="0 0 580 440" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interactive LinearBits architecture map along the 45-degree sampled line">
  <defs>
    <pattern id="lb-hero-grid" width="36" height="36" patternUnits="userSpaceOnUse">
      <path d="M 36 0 L 0 0 0 36" fill="none" stroke="var(--lb-hero-grid)" stroke-width="1"/>
    </pattern>
    <linearGradient id="lb-line-grad" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="var(--lb-cyan)"/>
      <stop offset="50%" stop-color="var(--lb-accent)"/>
      <stop offset="100%" stop-color="var(--lb-cyan)"/>
    </linearGradient>
    <filter id="lb-bit-glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="7" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>

  <rect x="1" y="1" width="578" height="438" rx="18" fill="var(--lb-hero-card-bg)" stroke="var(--lb-border-strong)" stroke-width="1"/>
  <rect x="1" y="1" width="578" height="438" rx="18" fill="url(#lb-hero-grid)"/>

  <!-- Coordinate corner ticks -->
  <path d="M 22 36 V 22 H 36 M 544 22 H 558 V 36 M 22 404 V 418 H 36 M 544 418 H 558 V 404" fill="none" stroke="var(--lb-border-strong)" stroke-width="1.5"/>
  <text x="38" y="39" class="lb-hero-coord">LINEARBITS SYSTEM GRAPH</text>
  <text x="542" y="39" text-anchor="end" class="lb-hero-coord">y = −x + 64</text>

  <!-- Orthogonal auxiliary buses connecting off-line bits -->
  <path d="M 94 146 V 326 H 126" fill="none" stroke="var(--lb-hero-grid-accent)" stroke-width="1.15" stroke-dasharray="3 5" opacity="0.65"/>
  <path d="M 310 212 H 460" fill="none" stroke="var(--lb-hero-grid-accent)" stroke-width="1.15" stroke-dasharray="3 5" opacity="0.65"/>
  <path d="M 484 118 V 306" fill="none" stroke="var(--lb-hero-grid-accent)" stroke-width="1.15" stroke-dasharray="3 5" opacity="0.5"/>
  <path d="M 152 342 H 460" fill="none" stroke="var(--lb-hero-grid-accent)" stroke-width="1.1" stroke-dasharray="3 5" opacity="0.45"/>

  <!-- The Sampled Line (45-degree precision spine through web -> api -> db) -->
  <line x1="86" y1="362" x2="500" y2="62" stroke="url(#lb-line-grad)" stroke-width="5" stroke-linecap="round" opacity="0.3" filter="url(#lb-bit-glow)"/>
  <line x1="86" y1="362" x2="500" y2="62" stroke="var(--lb-line-ink)" stroke-width="2.5" stroke-linecap="round" opacity="0.92"/>

  <!-- Node 1: web/ (lower-left bit on the sampled line) -->
  <g class="lb-bit-node is-active" tabindex="0" role="button" aria-label="Web app layer" data-node="web">
    <rect x="102" y="302" width="52" height="52" rx="9" fill="var(--lb-surface)" stroke="var(--lb-cyan)" stroke-width="2"/>
    <rect x="118" y="318" width="20" height="20" rx="3" fill="var(--lb-cyan)"/>
    <text x="166" y="324" class="lb-hero-node-label">web/</text>
    <text x="166" y="340" class="lb-hero-node-sub">React 19 · Learn, Jobs, ERP</text>
  </g>

  <!-- Node 2: backend/ (center bit on the sampled line, label below box) -->
  <g class="lb-bit-node" tabindex="0" role="button" aria-label="Go API layer" data-node="api">
    <rect x="260" y="186" width="52" height="52" rx="9" fill="var(--lb-surface)" stroke="var(--lb-accent)" stroke-width="2"/>
    <rect x="276" y="202" width="20" height="20" rx="3" fill="var(--lb-accent)"/>
    <text x="286" y="260" text-anchor="middle" class="lb-hero-node-label">backend/</text>
    <text x="286" y="276" text-anchor="middle" class="lb-hero-node-sub">Modular Go API · MCP</text>
  </g>

  <!-- Node 3: backend/db/ (upper-right bit on the sampled line, label to its left) -->
  <g class="lb-bit-node" tabindex="0" role="button" aria-label="PostgreSQL 18 layer" data-node="db">
    <rect x="424" y="68" width="52" height="52" rx="9" fill="var(--lb-surface)" stroke="var(--lb-cyan)" stroke-width="2"/>
    <rect x="440" y="84" width="20" height="20" rx="3" fill="var(--lb-cyan)"/>
    <text x="410" y="90" text-anchor="end" class="lb-hero-node-label">backend/db/</text>
    <text x="410" y="106" text-anchor="end" class="lb-hero-node-sub">PostgreSQL 18 · sqlc</text>
  </g>

  <!-- Node 4: packages/sdk/ (upper-left, completely clear of backend/) -->
  <g class="lb-bit-node" tabindex="0" role="button" aria-label="SDK and packs layer" data-node="sdk">
    <rect x="72" y="114" width="46" height="46" rx="8" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.5"/>
    <rect x="87" y="129" width="16" height="16" rx="2.5" fill="var(--lb-accent)" opacity="0.88"/>
    <text x="130" y="133" class="lb-hero-node-label lb-hero-node-label--sm">packages/sdk/</text>
    <text x="130" y="149" class="lb-hero-node-sub">Modules · packs · runtime</text>
  </g>

  <!-- Node 5: hocuspocus (mid-right, label centered beneath) -->
  <g class="lb-bit-node" tabindex="0" role="button" aria-label="Realtime collaboration layer" data-node="collab">
    <rect x="462" y="186" width="46" height="46" rx="8" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.5"/>
    <rect x="477" y="201" width="16" height="16" rx="2.5" fill="var(--lb-cyan)" opacity="0.88"/>
    <text x="485" y="253" text-anchor="middle" class="lb-hero-node-label lb-hero-node-label--sm">hocuspocus</text>
    <text x="485" y="269" text-anchor="middle" class="lb-hero-node-sub">/collab · Yjs CRDT</text>
  </g>

  <!-- Node 6: catalog (lower-right, label centered beneath) -->
  <g class="lb-bit-node" tabindex="0" role="button" aria-label="Curriculum and rooms layer" data-node="content">
    <rect x="462" y="302" width="46" height="46" rx="8" fill="var(--lb-surface)" stroke="var(--lb-border-strong)" stroke-width="1.5"/>
    <rect x="477" y="317" width="16" height="16" rx="2.5" fill="var(--lb-amber)" opacity="0.92"/>
    <text x="485" y="369" text-anchor="middle" class="lb-hero-node-label lb-hero-node-label--sm">catalog</text>
    <text x="485" y="385" text-anchor="middle" class="lb-hero-node-sub">391 problems · Memory</text>
  </g>

  <!-- Bottom status line inside frame -->
  <text x="38" y="412" class="lb-hero-coord">SELECT A BIT TO INSPECT ITS OWNING GUIDE</text>
</svg>"""
