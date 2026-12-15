/** Minimal course catalog types (full catalog lives in the learning app). */
export type ItemStatus = 'todo' | 'doing' | 'done' | 'mastered';

export interface ItemDef {
  id: string;
  kind: 'problem' | 'concept' | string;
  pluginId: string;
  status?: ItemStatus;
}

export interface TopicDef {
  id: string;
  title: string;
  summary?: string;
  items: ItemDef[];
}

export interface CourseDef {
  id: string;
  title: string;
  summary?: string;
  icon?: string;
  topics: TopicDef[];
}
