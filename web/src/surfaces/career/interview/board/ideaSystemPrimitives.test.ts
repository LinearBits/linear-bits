import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  CORE_SYSTEM_PRIMITIVE_TYPES,
  DEFAULT_PRIMITIVE_CONFIGS,
  DEFAULT_SKETCH_SIZE,
  MIN_SKETCH_SIZE,
  SYSTEM_PANEL_WIDTH,
  SYSTEM_PRIMITIVE_GROUPS,
  SYSTEM_PRIMITIVE_TYPES,
  createSystemElement,
  decodeSystemElements,
  decodeSystemVersions,
  encodeSystemElements,
  encodeSystemVersions,
  hasSystemNodeAnnotations,
  isSystemPrimitiveType,
  openSystemNodeCommentCount,
  renderSystemElementSvg,
  sanitizeSystemElement,
  screenToVirtual,
  systemElementsBounds,
  systemTextScale,
  SystemElementShape,
  SYSTEM_TEXT_NOTE_ID_PREFIX,
  type SystemDesignElement,
} from './ideaSystemPrimitives';
import {
  SYSTEM_DESIGN_TEMPLATES,
  getSystemDesignTemplate,
  instantiateSystemDesignTemplate,
} from './ideaSystemTemplates';
import {
  alignSystemElements,
  analyzeSystemArchitecture,
  applyArchitectureLintFix,
  autoLayoutSystemElements,
  exportSystemArchitectureMarkdown,
  exportSystemArchitectureMermaid,
  synthesizeDeepThoughtsForCanvas,
} from './SystemDesignStudioTools';
import { SKETCH_WIDTH, sketchViewHeight } from './ideaSketchStrokes';
import { IDEA_META_VALUE_LIMIT } from './ideaBoardDocument';

describe('ideaSystemPrimitives', () => {
  describe('Constants & Primitive Definitions', () => {
    it('defines standard dimensions and panel width', () => {
      expect(DEFAULT_SKETCH_SIZE).toEqual({ width: 720, height: 520 });
      expect(MIN_SKETCH_SIZE).toEqual({ width: 440, height: 320 });
      expect(SYSTEM_PANEL_WIDTH).toBe(116);
    });

    it('contains all 6 core system design primitives in workflow order plus extended 8-group library (40 total)', () => {
      expect(CORE_SYSTEM_PRIMITIVE_TYPES).toEqual([
        'client',
        'load-balancer',
        'server',
        'queue',
        'database',
        'cache',
      ]);
      expect(SYSTEM_PRIMITIVE_TYPES.slice(0, 6)).toEqual(CORE_SYSTEM_PRIMITIVE_TYPES);
      expect(SYSTEM_PRIMITIVE_TYPES).toHaveLength(40);
      expect(SYSTEM_PRIMITIVE_GROUPS).toHaveLength(8);

      const groupedTypes = SYSTEM_PRIMITIVE_GROUPS.flatMap((g) => g.types);
      expect(new Set(groupedTypes).size).toBe(SYSTEM_PRIMITIVE_TYPES.length);
      for (const type of SYSTEM_PRIMITIVE_TYPES) {
        expect(groupedTypes).toContain(type);
      }
    });

    it('configures valid metadata, labels, and bounding sizes for each primitive', () => {
      for (const type of SYSTEM_PRIMITIVE_TYPES) {
        const config = DEFAULT_PRIMITIVE_CONFIGS[type];
        expect(config.type).toBe(type);
        expect(config.label).toBeTruthy();
        expect(config.category).toBeTruthy();
        expect(config.defaultWidth).toBeGreaterThanOrEqual(config.minWidth);
        expect(config.defaultHeight).toBeGreaterThanOrEqual(config.minHeight);
        expect(config.accentColor).toMatch(/^#[0-9a-f]{6}$/i);
      }
    });

    it('identifies valid primitive types with isSystemPrimitiveType', () => {
      expect(isSystemPrimitiveType('client')).toBe(true);
      expect(isSystemPrimitiveType('database')).toBe(true);
      expect(isSystemPrimitiveType('unknown')).toBe(false);
      expect(isSystemPrimitiveType(null)).toBe(false);
      expect(isSystemPrimitiveType(42)).toBe(false);
    });
  });

  describe('createSystemElement & screenToVirtual', () => {
    it('creates unique elements with catalog defaults', () => {
      const db1 = createSystemElement('database', 150, 200);
      const db2 = createSystemElement('database', 150, 200);
      expect(db1.id).toMatch(/^elem-database-/);
      expect(db2.id).toMatch(/^elem-database-/);
      expect(db1.id).not.toBe(db2.id);
      expect(db1.type).toBe('database');
      expect(db1.x).toBe(150);
      expect(db1.y).toBe(200);
      expect(db1.width).toBe(100);
      expect(db1.height).toBe(110);
      expect(db1.label).toBe('Primary DB');
    });

    it('supports custom label overrides during creation', () => {
      const server = createSystemElement('server', 50, 60, 'Auth Gateway');
      expect(server.label).toBe('Auth Gateway');
      expect(server.width).toBe(130);
      expect(server.height).toBe(90);
    });

    it('accurately projects screen coordinates to 1000-unit virtual canvas', () => {
      const rect = { left: 100, top: 50, width: 720, height: 520 };
      const pt = screenToVirtual(460, 310, rect);
      // scale = 1000 / 720
      // (460 - 100) * (1000 / 720) = 500
      expect(pt.x).toBe(500);
      // (310 - 50) * (1000 / 720) = 361
      expect(pt.y).toBe(361);
    });

    it('defensively bounds screenToVirtual for degenerate or out-of-bounds inputs', () => {
      expect(screenToVirtual(100, 100, { left: 0, top: 0, width: 0, height: 0 })).toEqual({
        x: 0,
        y: 0,
      });
      expect(
        screenToVirtual(Number.NaN, 100, { left: 0, top: 0, width: 720, height: 520 }),
      ).toEqual({ x: 0, y: 0 });
      const clamped = screenToVirtual(2000, 2000, { left: 0, top: 0, width: 720, height: 520 });
      expect(clamped.x).toBe(SKETCH_WIDTH);
      expect(clamped.y).toBe(sketchViewHeight(720, 520));
    });
  });

  describe('Sanitization & Codec (decode / encode)', () => {
    it('defensively sanitizes raw elements with boundary clamping', () => {
      const valid = sanitizeSystemElement(
        { id: 'item-1', type: 'queue', x: 200, y: 150, width: 140, height: 60, label: 'Job Queue' },
        722,
      );
      expect(valid).toEqual({
        id: 'item-1',
        type: 'queue',
        x: 200,
        y: 150,
        width: 140,
        height: 60,
        label: 'Job Queue',
      });

      // Out of bounds and missing label
      const clamped = sanitizeSystemElement(
        { id: 'item-2', type: 'cache', x: 9999, y: 9999, width: 10, height: 10 },
        722,
      );
      expect(clamped).not.toBeNull();
      expect(clamped!.width).toBe(40); // min width
      expect(clamped!.height).toBe(30); // min height
      expect(clamped!.x).toBe(SKETCH_WIDTH - 40); // clamped to canvas right
      expect(clamped!.y).toBe(722 - 30); // clamped to canvas bottom
      expect(clamped!.label).toBe('Cache'); // default fallback label

      // Invalid type and missing id rejected
      expect(sanitizeSystemElement({ id: 'item-3', type: 'invalid' })).toBeNull();
      expect(sanitizeSystemElement({ type: 'server' })).toBeNull();
      expect(sanitizeSystemElement(null)).toBeNull();
    });

    it('decodes JSON strings and discards invalid entries', () => {
      expect(decodeSystemElements('')).toEqual([]);
      expect(decodeSystemElements('null')).toEqual([]);
      expect(decodeSystemElements('{ "not": "an array" }')).toEqual([]);
      expect(decodeSystemElements('invalid json')).toEqual([]);

      const raw = JSON.stringify([
        { id: 'e1', type: 'database', x: 50, y: 100, width: 100, height: 80, label: 'Postgres' },
        { id: 'e2', type: 'invalid', x: 0, y: 0 },
        { id: 'e3', type: 'server', x: 300, y: 200, width: 120, height: 80, label: 'API' },
      ]);
      const decoded = decodeSystemElements(raw, 722);
      expect(decoded).toHaveLength(2);
      expect(decoded[0]!.id).toBe('e1');
      expect(decoded[1]!.id).toBe('e3');
    });

    it('encodes system elements into JSON string, returning null when empty', () => {
      expect(encodeSystemElements([])).toBeNull();

      const elements: SystemDesignElement[] = [
        createSystemElement('client', 50, 50, 'Web App'),
        createSystemElement('server', 250, 50, 'Backend'),
      ];
      const encoded = encodeSystemElements(elements);
      expect(encoded).toBeTruthy();
      expect(typeof encoded).toBe('string');

      const reDecoded = decodeSystemElements(encoded!, 722);
      expect(reDecoded).toHaveLength(2);
      expect(reDecoded[0]!.label).toBe('Web App');
      expect(reDecoded[1]!.label).toBe('Backend');
    });

    it('keeps an element low on a tall card when encoding with its view height', () => {
      const low = createSystemElement('database', 100, 1400, 'Ledger');
      expect(JSON.parse(encodeSystemElements([low])!)[0].y).toBeLessThan(722);
      expect(JSON.parse(encodeSystemElements([low], 1800)!)[0].y).toBe(1400);
    });

    it('respects IDEA_META_VALUE_LIMIT ceiling', () => {
      // Create many elements exceeding limit
      const many: SystemDesignElement[] = Array.from({ length: 250 }, (_, i) => ({
        id: `elem-${i}`,
        type: 'server',
        x: 100,
        y: 100,
        width: 120,
        height: 80,
        label: 'A'.repeat(100),
      }));
      // encodeSystemElements caps at MAX_SYSTEM_ELEMENTS (100) and checks length
      const encoded = encodeSystemElements(many);
      if (encoded) {
        expect(encoded.length).toBeLessThanOrEqual(IDEA_META_VALUE_LIMIT);
      }
    });

    it('computes combined bounding box of system elements', () => {
      expect(systemElementsBounds([])).toBeNull();

      const elements: SystemDesignElement[] = [
        { id: '1', type: 'client', x: 100, y: 50, width: 120, height: 80, label: 'A' },
        { id: '2', type: 'server', x: 300, y: 120, width: 100, height: 60, label: 'B' },
      ];
      const bounds = systemElementsBounds(elements);
      expect(bounds).toEqual({
        x: 100,
        y: 50,
        width: 300, // max X (300 + 100 = 400) - min X (100) = 300
        height: 130, // max Y (120 + 60 = 180) - min Y (50) = 130
      });
    });
  });

  describe('renderSystemElementSvg (Vector Silhouette Rendering)', () => {
    it('renders database cylinder geometry with top ellipse', () => {
      const elem = createSystemElement('database', 200, 150, 'Users DB');
      const svg = renderSystemElementSvg(elem);
      expect(svg).toContain('data-element-type="database"');
      expect(svg).toContain('<ellipse');
      expect(svg).toContain('<path');
      expect(svg).toContain('Users DB');
    });

    it('renders server chassis with rack bays and status LEDs', () => {
      const elem = createSystemElement('server', 100, 100, 'Compute Node');
      const svg = renderSystemElementSvg(elem);
      expect(svg).toContain('data-element-type="server"');
      expect(svg).toContain('<rect');
      expect(svg).toContain('<circle');
      expect(svg).toContain('Compute Node');
    });

    it('renders queue FIFO pipe with partition slots and arrow', () => {
      const elem = createSystemElement('queue', 100, 100, 'Tasks');
      const svg = renderSystemElementSvg(elem);
      expect(svg).toContain('data-element-type="queue"');
      expect(svg).toContain('<line');
      expect(svg).toContain('<path');
      expect(svg).toContain('Tasks');
    });

    it('renders load balancer with branching routing paths', () => {
      const elem = createSystemElement('load-balancer', 100, 100, 'Ingress LB');
      const svg = renderSystemElementSvg(elem);
      expect(svg).toContain('data-element-type="load-balancer"');
      expect(svg).toContain('<path');
      expect(svg).toContain('Ingress LB');
    });

    it('renders cache memory chip with matrix and client monitor display', () => {
      const cacheElem = createSystemElement('cache', 50, 50, 'Redis');
      const clientElem = createSystemElement('client', 50, 50, 'Browser');
      const svgCache = renderSystemElementSvg(cacheElem);
      const svgClient = renderSystemElementSvg(clientElem);
      expect(svgCache).toContain('data-element-type="cache"');
      expect(svgCache).toContain('<rect');
      expect(svgCache).toContain('Redis');
      expect(svgClient).toContain('data-element-type="client"');
      expect(svgClient).toContain('<rect');
      expect(svgClient).toContain('Browser');
    });

    it('escapes XML special characters in labels', () => {
      const elem = createSystemElement('client', 10, 10, '<User & "Client">');
      const svg = renderSystemElementSvg(elem);
      expect(svg).not.toContain('<User');
      expect(svg).toContain('&lt;User &amp; &quot;Client&quot;&gt;');
    });

    it('escapes quotes and XML tags in element id and type attributes', () => {
      const maliciousElem: SystemDesignElement = {
        id: 'test" onmouseover="alert(1)" <script>',
        type: 'database',
        x: 10,
        y: 10,
        width: 100,
        height: 80,
        label: 'Safe',
      };
      const svg = renderSystemElementSvg(maliciousElem);
      expect(svg).not.toContain('onmouseover="alert(1)"');
      expect(svg).toContain('test&quot; onmouseover=&quot;alert(1)&quot; &lt;script>');
    });

    it('sanitizes element id to alphanumeric, dashes, and underscores', () => {
      const sanitized = sanitizeSystemElement({
        id: '  bad"id<with>spaces;  ',
        type: 'server',
        x: 10,
        y: 10,
      });
      expect(sanitized).not.toBeNull();
      expect(sanitized!.id).toBe('badidwithspaces');

      const onlyBadChars = sanitizeSystemElement({
        id: ' " < > ; ',
        type: 'server',
        x: 10,
        y: 10,
      });
      expect(onlyBadChars).toBeNull();
    });

    it('renders SVG geometry for all 40 system design primitives cleanly', () => {
      for (const type of SYSTEM_PRIMITIVE_TYPES) {
        const elem = createSystemElement(type, 80, 60);
        const svg = renderSystemElementSvg(elem);
        expect(svg).toContain(`data-element-type="${type}"`);
        expect(svg).toContain(elem.label.replace(/&/g, '&amp;'));
      }
    });
  });

  describe('Famous Application System Design Templates', () => {
    it('provides 16 famous reference architectures with valid elements, strokes, versions, and tradeoffs', () => {
      expect(SYSTEM_DESIGN_TEMPLATES.map((t) => t.id)).toEqual([
        'instagram',
        'twitter',
        'youtube',
        'whatsapp',
        'uber',
        'url-shortener',
        'rate-limiter',
        'ai-rag',
        'stripe-ledger',
        'ticketmaster',
        'google-docs',
        'kafka-bus',
        'chatgpt-serving',
        'web-crawler',
        'notification-engine',
        'metrics-alerting',
      ]);

      for (const tmpl of SYSTEM_DESIGN_TEMPLATES) {
        expect(tmpl.name.length).toBeGreaterThan(2);
        expect(tmpl.elements.length).toBeGreaterThanOrEqual(8);
        expect(tmpl.strokes.length).toBeGreaterThanOrEqual(5);
        expect(tmpl.requirements.length).toBeGreaterThanOrEqual(2);
        expect(tmpl.tradeoffs.length).toBeGreaterThanOrEqual(2);
        expect(tmpl.versions?.map((v) => v.id)).toEqual(['v1', 'v2', 'v3']);

        // Every template's elements must pass encode/decode round-trip without loss
        const encoded = encodeSystemElements(tmpl.elements);
        expect(encoded).not.toBeNull();
        const decoded = decodeSystemElements(encoded!, 722);
        expect(decoded).toHaveLength(tmpl.elements.length);
      }
    });

    it('instantiates isolated clones of a template and supports v1/v2/v3 evolution versions', () => {
      const a = instantiateSystemDesignTemplate('instagram')!;
      const b = instantiateSystemDesignTemplate('instagram')!;
      expect(a).not.toBeNull();
      expect(a.template.id).toBe('instagram');
      expect(a.versionId).toBe('v3');
      expect(a.elements).not.toBe(b.elements);
      expect(a.elements[0]).not.toBe(b.elements[0]);

      const v1 = instantiateSystemDesignTemplate('instagram', 'v1')!;
      const v2 = instantiateSystemDesignTemplate('instagram', 'v2')!;
      const v3 = instantiateSystemDesignTemplate('instagram', 'v3')!;
      expect(v1.versionId).toBe('v1');
      expect(v2.versionId).toBe('v2');
      expect(v3.versionId).toBe('v3');
      expect(v1.elements.length).toBeLessThan(v3.elements.length);
      expect(v2.elements.length).toBeGreaterThanOrEqual(v1.elements.length);

      expect(getSystemDesignTemplate('non-existent')).toBeUndefined();
      expect(instantiateSystemDesignTemplate('non-existent')).toBeNull();
    });

    it('preserves and renders node telemetry (subLabel, protocol, qps, latency, replicas, status, locked) and version snapshots', () => {
      const sanitized = sanitizeSystemElement({
        id: 'node-telemetry',
        type: 'consensus-lock',
        x: 140,
        y: 90,
        label: 'Raft Quorum',
        subLabel: 'etcd v3.5',
        protocol: 'gRPC',
        qps: '45K rps',
        latency: '2ms p99',
        replicas: 5,
        status: 'degraded',
        tier: 'stateful',
        locked: true,
      });
      expect(sanitized).not.toBeNull();
      expect(sanitized!.subLabel).toBe('etcd v3.5');
      expect(sanitized!.protocol).toBe('gRPC');
      expect(sanitized!.qps).toBe('45K rps');
      expect(sanitized!.latency).toBe('2ms p99');
      expect(sanitized!.replicas).toBe(5);
      expect(sanitized!.status).toBe('degraded');
      expect(sanitized!.tier).toBe('stateful');
      expect(sanitized!.locked).toBe(true);

      const svg = renderSystemElementSvg(sanitized!);
      expect(svg).toContain('etcd v3.5');
      expect(svg).toContain('gRPC · 45K rps · 2ms p99');
      expect(svg).toContain('×5');

      const encodedVersions = encodeSystemVersions([
        {
          id: 'snap-v1',
          label: 'MVP v1',
          elements: [sanitized!],
          strokes: ['#0284c7|2.5|10,10 50,50'],
          createdAt: 1700000000000,
        },
      ]);
      expect(encodedVersions).toBeTruthy();
      const decodedVersions = decodeSystemVersions(encodedVersions!, 722);
      expect(decodedVersions).toHaveLength(1);
      expect(decodedVersions[0]!.label).toBe('MVP v1');
      expect(decodedVersions[0]!.elements[0]!.replicas).toBe(5);
    });

    it('preserves and sanitizes node notes, status tags, and threaded comments across encode/decode and SVG export', () => {
      const sanitized = sanitizeSystemElement({
        id: 'node-annotated',
        type: 'database',
        x: 120,
        y: 80,
        label: 'Orders DB',
        note: '  p99 < 8ms • 16 shards • synchronous leader-follower  ',
        noteTag: 'sla',
        comments: [
          {
            id: 'c-1',
            author: 'Alice',
            text: 'Should we partition by tenant_id or order_id?',
            createdAt: 1700000000000,
            resolved: false,
          },
          {
            id: 'c-2',
            author: 'Bob',
            text: 'Resolved: partition by tenant_id with composite sort key.',
            createdAt: 1700000060000,
            resolved: true,
          },
        ],
      });

      expect(sanitized).not.toBeNull();
      expect(sanitized!.note).toBe('p99 < 8ms • 16 shards • synchronous leader-follower');
      expect(sanitized!.noteTag).toBe('sla');
      expect(sanitized!.comments).toHaveLength(2);
      expect(hasSystemNodeAnnotations(sanitized!)).toBe(true);
      expect(openSystemNodeCommentCount(sanitized!)).toBe(1);

      const encoded = encodeSystemElements([sanitized!]);
      expect(encoded).not.toBeNull();
      const decoded = decodeSystemElements(encoded!, 722);
      expect(decoded[0]!.note).toBe(sanitized!.note);
      expect(decoded[0]!.noteTag).toBe('sla');
      expect(decoded[0]!.comments).toHaveLength(2);

      const svg = renderSystemElementSvg(sanitized!);
      expect(svg).toContain('class="sys-element-note-badge"');
      expect(svg).toContain('SLA · 1');
    });
  });

  describe('SystemDesignStudioTools (Linter, Auto-Layout, Alignment, Mermaid/RFC Export & Deep Thoughts)', () => {
    it('ensures all 16 templates include complete Staff+ deepThoughts dossiers', () => {
      for (const tmpl of SYSTEM_DESIGN_TEMPLATES) {
        expect(tmpl.deepThoughts).toBeDefined();
        expect(tmpl.deepThoughts!.capacityMath.length).toBeGreaterThanOrEqual(3);
        expect(tmpl.deepThoughts!.capTheorem.classification.length).toBeGreaterThanOrEqual(2);
        expect(tmpl.deepThoughts!.capTheorem.explanation.length).toBeGreaterThan(10);
        expect(tmpl.deepThoughts!.failureModes.length).toBeGreaterThanOrEqual(2);
        expect(tmpl.deepThoughts!.staffInsights.length).toBeGreaterThanOrEqual(2);
        expect(tmpl.deepThoughts!.interviewerProbes.length).toBeGreaterThanOrEqual(2);
      }
    });

    it('detects architectural bottlenecks/SPOFs and applies 1-click auto-fixes', () => {
      const elements: SystemDesignElement[] = [
        createSystemElement('client', 40, 120, 'Web App'),
        createSystemElement('server', 280, 120, 'Unprotected API'),
        createSystemElement('database', 540, 120, 'Single Primary DB'),
      ];
      const telemetry = analyzeSystemArchitecture(elements);
      expect(telemetry.findings.length).toBeGreaterThanOrEqual(3);
      expect(telemetry.findings.map((f) => f.id)).toEqual(
        expect.arrayContaining([
          'lint-single-replica-spof',
          'lint-unprotected-ingress',
          'lint-uncached-storage',
        ]),
      );

      // Auto-fix single-replica SPOF -> sets replicas to 3
      const spofFinding = telemetry.findings.find((f) => f.id === 'lint-single-replica-spof')!;
      const fixedSpof = applyArchitectureLintFix(elements, spofFinding);
      const dbNode = fixedSpof.find((el) => el.type === 'database')!;
      expect(dbNode.replicas).toBe(3);

      // Auto-fix uncached storage -> adds cache primitive
      const cacheFinding = telemetry.findings.find((f) => f.id === 'lint-uncached-storage')!;
      const withCache = applyArchitectureLintFix(fixedSpof, cacheFinding);
      expect(withCache.some((el) => el.type === 'cache')).toBe(true);
    });

    it('auto-layouts unlocked nodes into 4 architectural tiers and aligns/distributes selections', () => {
      const elements: SystemDesignElement[] = [
        { ...createSystemElement('database', 50, 50, 'Postgres'), id: 'db-1' },
        { ...createSystemElement('client', 700, 300, 'Mobile'), id: 'cli-1' },
        { ...createSystemElement('server', 400, 200, 'API'), id: 'srv-1' },
        { ...createSystemElement('cache', 200, 450, 'Pinned Redis'), id: 'cache-1', locked: true },
      ];
      const laidOut = autoLayoutSystemElements(elements, 722);
      const cli = laidOut.find((e) => e.id === 'cli-1')!;
      const srv = laidOut.find((e) => e.id === 'srv-1')!;
      const db = laidOut.find((e) => e.id === 'db-1')!;
      const lockedCache = laidOut.find((e) => e.id === 'cache-1')!;

      // Edge client should be placed to the left of Stateless server, which is left of Stateful DB
      expect(cli.x).toBeLessThan(srv.x);
      expect(srv.x).toBeLessThan(db.x);
      // Locked node must not move
      expect(lockedCache.x).toBe(200);
      expect(lockedCache.y).toBe(450);

      // Test align left and distribute-h
      const selectedSet = new Set(['db-1', 'cli-1', 'srv-1']);
      const alignedLeft = alignSystemElements(elements, selectedSet, 'left');
      expect(alignedLeft.find((e) => e.id === 'cli-1')!.x).toBe(50);
      expect(alignedLeft.find((e) => e.id === 'srv-1')!.x).toBe(50);

      const distributed = alignSystemElements(elements, selectedSet, 'distribute-h');
      const xs = ['db-1', 'srv-1', 'cli-1']
        .map((id) => distributed.find((e) => e.id === id)!.x)
        .sort((a, b) => a - b);
      expect(xs[1]! - xs[0]!).toBeCloseTo(xs[2]! - xs[1]!, -1);
    });

    it('exports clean Mermaid flowchart DSL and RFC Markdown with capacity & lint summaries', () => {
      const inst = instantiateSystemDesignTemplate('stripe-ledger', 'v3')!;
      const mermaid = exportSystemArchitectureMermaid(
        inst.elements,
        inst.template.name,
        inst.strokes,
      );
      expect(mermaid).toContain('flowchart LR');
      expect(mermaid).toContain('subgraph Edge_and_Clients');
      expect(mermaid).toContain('subgraph Storage_and_State');
      expect(mermaid).toContain('-->');

      const md = exportSystemArchitectureMarkdown(inst.elements, inst.template, 'v3');
      expect(md).toContain('# Stripe Payment Ledger (V3) — Staff+ Architecture Specification');
      expect(md).toContain('## 2. Back-of-the-Envelope Capacity Math');
      expect(md).toContain('## 3. CAP / PACELC Consistency Model');
      expect(md).toContain('## 4. Component Inventory');
      expect(md).toContain('## 5. Failure Modes & Mitigations');

      // Synthesize Deep Thoughts for custom freeform canvas
      const customThoughts = synthesizeDeepThoughtsForCanvas(inst.elements, null);
      expect(customThoughts.capacityMath.length).toBeGreaterThanOrEqual(3);
      expect(customThoughts.interviewerProbes.length).toBeGreaterThanOrEqual(2);
    });
  });
});

describe('component text follows its resized box', () => {
  const shapeMarkup = (element: SystemDesignElement) =>
    renderToStaticMarkup(
      createElement('svg', null, createElement(SystemElementShape, { element })),
    );

  it('keeps text at its drawn size at or below the default box', () => {
    const server = createSystemElement('server', 0, 0);
    expect(systemTextScale(server)).toBe(1);
    expect(systemTextScale({ ...server, width: 60, height: 40 })).toBe(1);
    expect(shapeMarkup(server)).toContain('font-size="10.5"');
  });

  it('grows text by the smaller of the width and height ratios', () => {
    const cfg = DEFAULT_PRIMITIVE_CONFIGS.server;
    const server = {
      ...createSystemElement('server', 0, 0),
      width: cfg.defaultWidth * 3,
      height: cfg.defaultHeight * 2,
      subLabel: 'Go · gRPC',
      replicas: 3,
      protocol: 'HTTP',
    };
    expect(systemTextScale(server)).toBe(2);
    const markup = shapeMarkup(server);
    expect(markup).toContain('font-size="21"');
    expect(markup).toContain('font-size="15.2"');
    expect(markup).toContain('font-size="13.6"');
    expect(markup).toContain('translate(2, -18) scale(2)');
    expect(renderSystemElementSvg(server)).toContain('font-size="22"');
  });

  it('caps the scale and leaves zone frames alone', () => {
    const db = { ...createSystemElement('database', 0, 0), width: 1000, height: 1000 };
    expect(systemTextScale(db)).toBe(8);
    const zone = { ...createSystemElement('zone-box', 0, 0), width: 900, height: 600 };
    expect(systemTextScale(zone)).toBe(1);
    expect(renderSystemElementSvg(zone)).toContain('font-size="11"');
  });

  it('measures Text-tool notes against their own drawn size', () => {
    const note = {
      ...createSystemElement('zone-box', 0, 0, 'Text note'),
      id: `${SYSTEM_TEXT_NOTE_ID_PREFIX}abc1234`,
      width: 140,
      height: 44,
    };
    expect(systemTextScale(note)).toBe(1);
    const grown = { ...note, width: 300, height: 132 };
    expect(systemTextScale(grown)).toBe(3);
    expect(shapeMarkup(grown)).toContain('font-size="29.4"');
  });
});
