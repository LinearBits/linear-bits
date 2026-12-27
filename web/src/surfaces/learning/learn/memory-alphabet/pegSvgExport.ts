import { downloadBlob } from '@/lib/utils/downloadBlob';

export async function serializePegSvg(source: SVGSVGElement, label: string): Promise<string> {
  const copy = source.cloneNode(true) as SVGSVGElement;
  const originals = [source, ...source.querySelectorAll<SVGElement>('*')];
  const copies = [copy, ...copy.querySelectorAll<SVGElement>('*')];
  const ids = new Set(originals.map((element) => element.id).filter(Boolean));
  const documentUrl = new URL(source.ownerDocument.URL);
  documentUrl.hash = '';
  const localizeReferences = (value: string) =>
    value.replace(/url\(\s*(?:(["'])(.*?)\1|([^)]*?))\s*\)/g, (match, _quote, quoted, bare) => {
      const reference = (quoted ?? bare).trim();
      try {
        const url = new URL(reference, source.baseURI);
        const id = decodeURIComponent(url.hash.slice(1));
        url.hash = '';
        return ids.has(id) && (reference.startsWith('#') || url.href === documentUrl.href)
          ? `url(#${encodeURIComponent(id)})`
          : match;
      } catch {
        return match;
      }
    });
  originals.forEach((element, index) => {
    const target = copies[index];
    if (!target) return;
    const style = getComputedStyle(element);
    for (const property of [
      'fill',
      'stroke',
      'stroke-width',
      'stroke-linecap',
      'stroke-linejoin',
      'opacity',
      'fill-opacity',
      'stroke-opacity',
      'color',
      'filter',
      'clip-path',
      'mask',
      'stop-color',
      'stop-opacity',
      'flood-color',
      'flood-opacity',
      'color-interpolation-filters',
    ]) {
      const value = style.getPropertyValue(property);
      if (value) target.setAttribute(property, value);
    }
    target.removeAttribute('class');
    target.removeAttribute('style');
    target.removeAttribute('aria-hidden');
    for (const attribute of Array.from(target.attributes)) {
      if (attribute.value.includes('url(')) {
        target.setAttribute(attribute.name, localizeReferences(attribute.value));
      }
    }
  });
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', '1024');
  copy.setAttribute('height', '1024');
  copy.setAttribute('role', 'img');
  const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
  title.textContent = label;
  copy.prepend(title);
  await Promise.all(
    Array.from(copy.querySelectorAll('image')).map(async (picture) => {
      const url = picture.getAttribute('href') || picture.getAttribute('data-src');
      if (!url || url.startsWith('data:')) return;
      const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error('Character artwork could not be embedded.');
      const blob = await response.blob();
      if (!blob.type.startsWith('image/') || !blob.size) {
        throw new Error('Character artwork did not return an image.');
      }
      const bitmap = await createImageBitmap(blob);
      try {
        const crop = picture.getAttribute('data-character-crop')?.split(' ').map(Number);
        const [x, y, width, height] = crop ?? [0, 0, bitmap.width, bitmap.height];
        if (
          ![x, y, width, height].every(Number.isFinite) ||
          x! < 0 ||
          y! < 0 ||
          width! <= 0 ||
          height! <= 0 ||
          x! + width! > bitmap.width ||
          y! + height! > bitmap.height
        )
          throw new Error('Character crop is invalid.');
        const canvas = document.createElement('canvas');
        canvas.width = width!;
        canvas.height = height!;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Character export is unavailable.');
        context.drawImage(bitmap, x!, y!, width!, height!, 0, 0, width!, height!);
        picture.setAttribute('href', canvas.toDataURL('image/png'));
        if (crop) {
          picture.setAttribute('x', String(x));
          picture.setAttribute('y', String(y));
          picture.setAttribute('width', String(width));
          picture.setAttribute('height', String(height));
        }
      } finally {
        bitmap.close();
      }
    }),
  );
  return new XMLSerializer().serializeToString(copy);
}

export function downloadPegSvg(svg: string, id: string): void {
  downloadBlob(
    `${id.replace(/[^a-z0-9-]/gi, '-')}.svg`,
    new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
  );
}
