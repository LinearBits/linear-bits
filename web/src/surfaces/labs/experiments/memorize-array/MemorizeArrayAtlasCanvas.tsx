import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node,
} from '@xyflow/react';
import {
  ARRAY_MEMORY_FAMILIES,
  type ArrayMemoryFamilyId,
  type ArrayMemoryProblemId,
} from '@/content/memorizeArrayData';
import { ARRAY_CITY_CAST, ARRAY_CITY_PALETTES } from './arrayStoryForgePrompt';
import {
  CanvasIntro,
  ProblemGlyph,
  type MemorizeArrayCanvasesProps,
} from './MemorizeArrayCanvasShared';
import { ATLAS_LAUNCHER_CANVASES, canvasLauncherLabel, dueLabel } from './memorizeArrayCanvasModel';

type AtlasNodeData = Record<string, unknown> & {
  kind: 'family' | 'problem';
  problemId?: ArrayMemoryProblemId;
  label: ReactNode;
};

type AtlasNode = Node<AtlasNodeData, 'default'>;

const ARRAY_CITY_MYTH =
  'A solver who walks Array City never carries a pattern alone: every street, mascot, and prop tells the next safe move.';

const ARRAY_CITY_ORDER_REASON =
  'The route begins with direct lookup, then moves through street edits, moving ranges, one-state choices, multiplication, geometry, anomalies, and finally full ordering.';

export function AtlasCanvas(props: MemorizeArrayCanvasesProps) {
  const { problems, srsCards, proficiencyFor, onSelectProblem, onOpenCanvas } = props;
  const [familyFilter, setFamilyFilter] = useState<ArrayMemoryFamilyId | 'all'>('all');
  // A fresh array here is a dep of the `graph` memo below, so an unmemoized
  // filter rebuilt the whole atlas (nodes + edges for every problem) on every
  // render as soon as any family filter was applied.
  const shownFamilies = useMemo(
    () =>
      familyFilter === 'all'
        ? ARRAY_MEMORY_FAMILIES
        : ARRAY_MEMORY_FAMILIES.filter(({ id }) => id === familyFilter),
    [familyFilter],
  );

  const graph = useMemo(() => {
    const nodes: AtlasNode[] = [];
    const edges: Edge[] = [];
    shownFamilies.forEach((family, familyIndex) => {
      const cast = ARRAY_CITY_CAST.find(({ family: familyId }) => familyId === family.id);
      const palette = ARRAY_CITY_PALETTES[family.id];
      const column = familyFilter === 'all' ? familyIndex % 4 : 0;
      const row = familyFilter === 'all' ? Math.floor(familyIndex / 4) : 0;
      const originX = column * 610;
      const originY = row * 760;
      const districtProblems = problems.filter(({ memory }) => memory.family === family.id);
      nodes.push({
        id: `family:${family.id}`,
        type: 'default',
        className: 'memory-atlas-node memory-atlas-node--family',
        position: { x: originX + 120, y: originY },
        data: {
          kind: 'family',
          label: (
            <div>
              <small>{String(familyIndex + 1).padStart(2, '0')} · memory district</small>
              <strong>{family.title}</strong>
              <p>{family.description}</p>
              <span>{family.mnemonic}</span>
              <em>
                {cast?.mascot ?? 'District guide'} · {cast?.signatureProp ?? 'signature prop'}
              </em>
              <i>{palette}</i>
            </div>
          ),
        },
        style: { width: 330 } as CSSProperties,
        draggable: false,
        selectable: false,
        ariaLabel: `${family.title}: ${family.description}. ${cast?.mascot ?? 'District guide'} uses ${cast?.signatureProp ?? 'a signature prop'}. Palette: ${palette}.`,
      });
      districtProblems.forEach((problem, index) => {
        const x = originX + (index % 2) * 290;
        const y = originY + 180 + Math.floor(index / 2) * 165;
        const proficiency = Math.round(proficiencyFor(problem.memory.id) * 100);
        nodes.push({
          id: `problem:${problem.memory.id}`,
          type: 'default',
          className: 'memory-atlas-node memory-atlas-node--problem',
          position: { x, y },
          data: {
            kind: 'problem',
            problemId: problem.memory.id,
            label: (
              <div className="memory-atlas-node__problem">
                <span className="memory-atlas-node__glyph">
                  <ProblemGlyph problem={problem} />
                </span>
                <span>
                  <strong>{problem.memory.title}</strong>
                  <small>{dueLabel(problem.memory.id, srsCards)}</small>
                </span>
                <em>{proficiency}%</em>
              </div>
            ),
          },
          style: { width: 260 } as CSSProperties,
          draggable: false,
          selectable: true,
          ariaLabel: `${problem.memory.title}, ${dueLabel(problem.memory.id, srsCards)}, ${proficiency} percent mastery`,
        });
        edges.push({
          id: `${family.id}:${problem.memory.id}`,
          source: `family:${family.id}`,
          target: `problem:${problem.memory.id}`,
          type: 'smoothstep',
          style: { stroke: 'var(--edge)', strokeWidth: 1.2 },
        });
      });
    });
    return { nodes, edges };
  }, [familyFilter, problems, proficiencyFor, shownFamilies, srsCards]);

  return (
    <div className="memory-canvas memory-canvas--atlas">
      <CanvasIntro
        eyebrow="Canvas 01 · retrieval atlas"
        title="See the whole city before walking it"
        description="Eight districts organize 29 techniques by the invariant you must recognize under pressure."
      />
      <div className="memory-city-context">
        <section>
          <p>City myth</p>
          <strong>{ARRAY_CITY_MYTH}</strong>
        </section>
        <section>
          <p>Why this order aids memory</p>
          <span>{ARRAY_CITY_ORDER_REASON}</span>
        </section>
        <nav aria-label="Array City route map">
          <p>Route map</p>
          <ol>
            {ARRAY_MEMORY_FAMILIES.map((family, index) => {
              const cast = ARRAY_CITY_CAST.find(({ family: familyId }) => familyId === family.id);
              return (
                <li key={family.id}>
                  <strong>{String(index + 1).padStart(2, '0')}</strong>
                  <span>
                    <b>{family.title}</b>
                    <small>
                      {cast?.mascot ?? 'District guide'} · {cast?.signatureProp ?? 'signature prop'}
                    </small>
                    <i>{ARRAY_CITY_PALETTES[family.id]}</i>
                  </span>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>
      <div className="memory-atlas__toolbar">
        <div className="memory-filter" role="group" aria-label="Filter memory districts">
          <button
            tabIndex={0}
            type="button"
            data-active={familyFilter === 'all' || undefined}
            onClick={() => setFamilyFilter('all')}
          >
            All 29
          </button>
          {ARRAY_MEMORY_FAMILIES.map((family) => (
            <button
              tabIndex={0}
              key={family.id}
              type="button"
              data-active={familyFilter === family.id || undefined}
              onClick={() => setFamilyFilter(family.id)}
            >
              {family.shortTitle}
            </button>
          ))}
        </div>
        <div className="memory-atlas__launchers" aria-label="Start a memory activity">
          <span>Start</span>
          {ATLAS_LAUNCHER_CANVASES.map((id) => (
            <button tabIndex={0} key={id} type="button" onClick={() => onOpenCanvas(id)}>
              {canvasLauncherLabel(id)}
            </button>
          ))}
        </div>
      </div>
      <div className="memory-atlas" data-testid="memory-atlas">
        <ReactFlowProvider>
          <ReactFlow<AtlasNode>
            nodes={graph.nodes}
            edges={graph.edges}
            fitView
            fitViewOptions={{ padding: 0.08 }}
            minZoom={0.2}
            maxZoom={1.25}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable
            proOptions={{ hideAttribution: true }}
            onNodeClick={(_, node) => {
              if (node.data.problemId) {
                onSelectProblem(node.data.problemId);
                onOpenCanvas('flashcards');
              }
            }}
          >
            <Background variant={BackgroundVariant.Dots} gap={24} size={1} />
            <Controls showInteractive={false} position="bottom-right" />
          </ReactFlow>
        </ReactFlowProvider>
      </div>
      <details className="memory-atlas__linear">
        <summary>Screen-reader landmark index</summary>
        {shownFamilies.map((family) => (
          <section key={family.id}>
            <h3>{family.title}</h3>
            <p>{family.description}</p>
            <p>
              {ARRAY_CITY_CAST.find(({ family: familyId }) => familyId === family.id)?.mascot ??
                'District guide'}{' '}
              ·{' '}
              {ARRAY_CITY_CAST.find(({ family: familyId }) => familyId === family.id)
                ?.signatureProp ?? 'signature prop'}
            </p>
            <p>Palette: {ARRAY_CITY_PALETTES[family.id]}</p>
            <p>{family.mnemonic}</p>
            <ol>
              {problems
                .filter(({ memory }) => memory.family === family.id)
                .map(({ memory }) => (
                  <li key={memory.id}>
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => {
                        onSelectProblem(memory.id);
                        onOpenCanvas('flashcards');
                      }}
                    >
                      {memory.title}: {memory.recognitionCue}
                    </button>
                  </li>
                ))}
            </ol>
          </section>
        ))}
      </details>
    </div>
  );
}
