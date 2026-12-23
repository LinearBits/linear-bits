import type { Edge, Node } from '@xyflow/react';
import type { Token, TokenizerDefinition, TokenizerId, TokenizerParams } from './tokenizers';

export type SourceSample = {
  id: string;
  label: string;
  text: string;
};

export function visibleToken(text: string): string {
  return text.replace(/ /g, '␠').replace(/\t/g, '⇥').replace(/\n/g, '↵');
}

export const SOURCE_SAMPLE_LIBRARY: SourceSample[] = [
  {
    id: 'search-query',
    label: 'Search query',
    text: 'Please, email john.doe@foo.com by 03-09, re: m37-xq.',
  },
  {
    id: 'multilingual',
    label: 'Multilingual',
    text: 'Hello 世界 — مرحبا بالعالم — สวัสดีครับ',
  },
  {
    id: 'product-path',
    label: 'Product path',
    text: '/products/audio/headphones/wireless',
  },
  {
    id: 'short-code',
    label: 'Short code',
    text: 'AX-2048 / priority: high',
  },
];

export type LibraryNodeData = {
  selectedId: TokenizerId;
  onSelect: (id: TokenizerId) => void;
};

export type InputNodeData = {
  value: string;
  samples: SourceSample[];
  selectedSampleId: string;
  onChange: (value: string) => void;
  onLoadSample: () => void;
  onSelectSample: (sampleId: string) => void;
};

export type EngineNodeData = {
  definition: TokenizerDefinition;
  params: TokenizerParams;
  tokens: Token[];
  activeIndex: number;
  inputLength: number;
  onActivate: (index: number) => void;
  error?: string;
  onParams: (patch: Partial<TokenizerParams>) => void;
};

export type TokenStreamNodeData = {
  tokens: Token[];
  activeIndex: number;
  onActivate: (index: number) => void;
};

export type InputFlowNode = Node<InputNodeData, 'input'>;
export type EngineFlowNode = Node<EngineNodeData, 'engine'>;
export type TokenStreamFlowNode = Node<TokenStreamNodeData, 'stream'>;
export type ExperimentNode = InputFlowNode | EngineFlowNode | TokenStreamFlowNode;

export type ExperimentEdgeData = {
  label: string;
  onRemove?: (edgeId: string) => void;
};

export type ExperimentEdge = Edge<ExperimentEdgeData, 'curved'>;

export const flowFitPadding = (sidebarCollapsed: boolean) =>
  ({
    top: '66px',
    right: '18px',
    bottom: '20px',
    left: sidebarCollapsed ? '68px' : '270px',
  }) as const;
