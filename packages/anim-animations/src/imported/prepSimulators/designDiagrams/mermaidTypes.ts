export interface DesignMermaidPage {
  /** Short label shown in the tab strip (e.g. "Structure"). */
  tab: string;
  /** Caption line shown under the diagram for this page. */
  caption?: string;
  /** Mermaid source rendered by the learn app's mermaid design node. */
  source: string;
}

export interface DesignMermaidSpec {
  title: string;
  pages: DesignMermaidPage[];
}
