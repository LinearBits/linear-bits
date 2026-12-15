/**
 * The Yjs transaction origin for a card moving between the shared board and a
 * private layer. A leaf module: the page model and the private layer both tag
 * transactions with it, and importing it from the layer closed an import cycle
 * (pages → private layer → deck → pages).
 */
export const LAYER_MOVE_ORIGIN = 'idea-board:layer-move';
