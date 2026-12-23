import type { MindMapAtlasTabId, MindMapAtlasTone } from '../mindMapAtlasData';

export type MindMapMemorySceneKey = `${MindMapAtlasTabId}/${string}`;

export type MindMapMemoryScene = {
  tabId: MindMapAtlasTabId;
  branchId: string;
  sceneName: string;
  room: string;
  cast: string;
  metaphor: string;
  recall: string;
  spotCue: string;
  moveCue: string;
  accent: MindMapAtlasTone;
};
