import type { MemoryAlphabetRoomItem } from '@/store/user-prefs/memoryAlphabetRoom';
import { saveBlob } from './saveBlob';
import { ROOM_LOCI } from './spatialRoomModel';

export function serializeRoomItemSvg(
  svg: SVGSVGElement,
  item: MemoryAlphabetRoomItem,
  roomTitle: string,
): string {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', '720');
  copy.setAttribute('height', '720');
  copy.removeAttribute('class');
  const sourceNodes = [svg, ...svg.querySelectorAll('*')];
  const copyNodes = [copy, ...copy.querySelectorAll('*')];
  const properties = [
    'fill',
    'fill-opacity',
    'fill-rule',
    'clip-rule',
    'stroke',
    'stroke-width',
    'stroke-opacity',
    'stroke-linecap',
    'stroke-linejoin',
    'stroke-dasharray',
    'stroke-dashoffset',
    'stop-color',
    'stop-opacity',
    'filter',
    'clip-path',
    'mask',
    'opacity',
    'color',
    'font-family',
    'font-size',
    'font-weight',
    'text-anchor',
    'direction',
    'unicode-bidi',
  ] as const;
  sourceNodes.forEach((source, index) => {
    const target = copyNodes[index];
    if (!(target instanceof SVGElement)) return;
    const computed = window.getComputedStyle(source);
    for (const property of properties) {
      const value = computed.getPropertyValue(property);
      if (value) target.style.setProperty(property, value);
    }
    target.removeAttribute('class');
    target.removeAttribute('tabindex');
  });
  const position = ROOM_LOCI.find((locus) => locus.id === item.locus)!;
  const metadata = document.createElementNS('http://www.w3.org/2000/svg', 'metadata');
  metadata.textContent = JSON.stringify({
    schema: 'linearbits.memory-room.item',
    version: 1,
    roomTitle,
    ...item,
    position: {
      locus: position.id,
      x: position.x,
      y: position.y,
      coordinateSystem: 'percent-from-doorway',
    },
    timeMeaning: 'mnemonic-local-time',
  });
  copy.prepend(metadata);
  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(copy)}`;
}

export function exportRoomItemSvg(
  svg: SVGSVGElement,
  item: MemoryAlphabetRoomItem,
  roomTitle: string,
): void {
  const source = serializeRoomItemSvg(svg, item, roomTitle);
  saveBlob(
    new Blob([source], { type: 'image/svg+xml;charset=utf-8' }),
    `memory-room-${item.locus}-${item.cueId}-${item.time.replace(':', '')}.svg`,
  );
}
