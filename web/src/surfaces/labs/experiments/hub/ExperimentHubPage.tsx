import { useCallback, useMemo } from 'react';
import { CourseGridBoard } from '@/surfaces/learning/learn/map/CourseGridBoard';
import { MapChrome } from '@/surfaces/learning/learn/map/MapChrome';
import { LABS, LAB_PREVIEWS } from '@/surfaces/learning/learn/map/labsCourse';
import { cardAriaLabel } from '@/surfaces/learning/learn/map/statusMeta';
import { mapNodeId, type MapCardFlowNode, type MapGraph } from '@/domain/learn/mapTypes';
import { countLabel } from '@/lib/utils/plural';

type ExperimentHubPageProps = {
  onBack: () => void;
  onOpenLab: (id: (typeof LABS)[number]['id']) => void;
};

/**
 * The experiments hub as a course board: each lab is a card with
 * stateless preview flows, on the same grammar as every other learning map.
 */
export function ExperimentHubPage(props: ExperimentHubPageProps) {
  const { onBack, onOpenLab } = props;

  const graph = useMemo<MapGraph>(() => {
    // Board order is graph order — the grid owns layout, so no pixel pass here.
    const nodes: MapCardFlowNode[] = LABS.map((lab) => {
      const data: MapCardFlowNode['data'] = {
        variant: 'lab',
        refId: lab.id,
        title: lab.title,
        subtitle: lab.subtitle,
        status: 'available',
        progress: 0,
        icon: lab.icon,
        meta: lab.meta,
        ...(LAB_PREVIEWS[lab.id] ? { preview: LAB_PREVIEWS[lab.id] } : {}),
      };
      return {
        id: mapNodeId('lab', lab.id),
        type: 'mapCard',
        position: { x: 0, y: 0 },
        draggable: false,
        connectable: false,
        ariaLabel: cardAriaLabel(data),
        data,
      };
    });
    return { nodes, edges: [], beaconNodeId: null };
  }, []);

  const onOpenNode = useCallback(
    (node: MapCardFlowNode) => {
      const lab = LABS.find(({ id }) => id === node.data.refId);
      if (lab) onOpenLab(lab.id);
    },
    [onOpenLab],
  );

  return (
    <div className="experiments-hub h-full w-full" data-testid="experiments-hub">
      <CourseGridBoard
        graph={graph}
        scopeKey="labs-v3"
        heading="Experiment Project"
        onOpenNode={onOpenNode}
        onEscape={onBack}
        chrome={
          <MapChrome
            onBack={onBack}
            backLabel="Back to home"
            meta="Experiment Project"
            title="Choose a living system"
            trailing={<span>{countLabel(LABS.length, 'project')}</span>}
          />
        }
      />
    </div>
  );
}
