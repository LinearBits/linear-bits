import type { ReactNode } from 'react';
import { renderLinearTableau } from './PatternLinearTableaus';
import { renderStructureTableau } from './PatternStructureTableaus';
import { renderStrategyTableau } from './PatternStrategyTableaus';

type TableauProps = {
  arrowId: string;
  glowId: string;
  sceneId: string;
};

export function Tableau({ arrowId, glowId, sceneId }: TableauProps): ReactNode {
  return (
    renderLinearTableau({ sceneId, arrowId, glowId }) ??
    renderStructureTableau({ sceneId, arrowId, glowId }) ??
    renderStrategyTableau({ sceneId, arrowId, glowId })
  );
}
