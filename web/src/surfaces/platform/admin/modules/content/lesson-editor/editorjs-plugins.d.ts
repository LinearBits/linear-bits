// These Editor.js plugins ship no `.d.ts`, so declare the shapes we actually construct.

declare module '@editorjs/checklist' {
  import type { ToolConstructable } from '@editorjs/editorjs';
  const Checklist: ToolConstructable;
  export default Checklist;
}

declare module '@editorjs/marker' {
  import type { ToolConstructable } from '@editorjs/editorjs';
  const Marker: ToolConstructable;
  export default Marker;
}

declare module '@editorjs/simple-image' {
  import type { ToolConstructable } from '@editorjs/editorjs';
  const SimpleImage: ToolConstructable;
  export default SimpleImage;
}

declare module '@editorjs/embed' {
  import type { ToolConstructable } from '@editorjs/editorjs';
  const Embed: ToolConstructable;
  export default Embed;
}

declare module '@editorjs/raw' {
  import type { ToolConstructable } from '@editorjs/editorjs';
  const Raw: ToolConstructable;
  export default Raw;
}

declare module 'editorjs-undo' {
  import type EditorJS from '@editorjs/editorjs';
  export default class Undo {
    constructor(options: { editor: EditorJS; maxLength?: number; onUpdate?: () => void });
  }
}

declare module 'editorjs-drag-drop' {
  import type EditorJS from '@editorjs/editorjs';
  export default class DragDrop {
    constructor(editor: EditorJS, borderStyle?: string);
  }
}
