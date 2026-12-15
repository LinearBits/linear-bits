import { platformFetchStatus } from '@linearbits/shared/api/client';
import {
  formatOperatorTime,
  type OperatorInfoDetails,
  type OperatorInfoRow,
} from './OperatorContentInfoButton';

type ContentMetadata = Readonly<{
  kind: 'memory-room' | 'illustration';
  itemId: string;
  roomId?: string | null;
  sampleId?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  publishedAt?: string | null;
  roomIndexedAt?: string | null;
  roomIndexUpdatedAt?: string | null;
  statusChangedAt?: string | null;
  status?: string | null;
  updatedBy?: string | null;
  source?: string | null;
  assetCreatedAt?: string | null;
  assetCreatedBy?: string | null;
  assetWidth?: number | null;
  assetHeight?: number | null;
  assetBytes?: number | null;
  originalName?: string | null;
  version?: number | null;
  sourceDigest?: string | null;
  assetKey?: string | null;
  sourceImagePath?: string | null;
}>;

function timeRow(label: string, value: string | null | undefined): OperatorInfoRow | null {
  const formatted = formatOperatorTime(value);
  return formatted && value ? { label, value: formatted, dateTime: value } : null;
}

function optionalRow(
  label: string,
  value: string | number | null | undefined,
): OperatorInfoRow | null {
  return value === null || value === undefined || value === ''
    ? null
    : { label, value: String(value) };
}

function metadataDetails(metadata: ContentMetadata): OperatorInfoDetails {
  const rows = [
    timeRow('Record created', metadata.createdAt),
    timeRow('Last changed', metadata.updatedAt),
    timeRow('Published', metadata.publishedAt),
    timeRow('Spec indexed', metadata.roomIndexedAt),
    timeRow('Spec index changed', metadata.roomIndexUpdatedAt),
    timeRow('Status changed', metadata.statusChangedAt),
    timeRow('Artwork uploaded', metadata.assetCreatedAt),
    optionalRow('Status', metadata.status),
    optionalRow('Last editor', metadata.updatedBy),
    optionalRow('Artwork author', metadata.assetCreatedBy),
    optionalRow('Source', metadata.source),
    optionalRow('Version', metadata.version),
    metadata.assetWidth && metadata.assetHeight
      ? optionalRow('Artwork size', `${metadata.assetWidth} × ${metadata.assetHeight} px`)
      : null,
    metadata.assetBytes
      ? optionalRow('File size', `${Math.round(metadata.assetBytes / 1024)} KB`)
      : null,
    optionalRow('Original file', metadata.originalName),
    optionalRow('Asset key', metadata.assetKey),
    optionalRow('Source image', metadata.sourceImagePath),
    optionalRow('Source digest', metadata.sourceDigest),
  ].filter((row): row is OperatorInfoRow => row !== null);
  if (!metadata.createdAt) {
    rows.unshift({ label: 'Record created', value: 'Not recorded for this source' });
  }
  if (!metadata.assetCreatedAt) {
    rows.push({ label: 'Artwork uploaded', value: 'Not recorded for this source' });
  }
  return {
    rows,
    note: 'Dates describe saved records and media uploads. A room or illustration authored in source control may have no creation date.',
  };
}

async function loadMetadata(query: URLSearchParams): Promise<OperatorInfoDetails> {
  const res = await platformFetchStatus<ContentMetadata>(
    `/api/admin/content/metadata?${query.toString()}`,
  );
  if (!res.ok) throw new Error(res.error);
  return metadataDetails(res.data);
}

export function loadMemoryRoomMetadata(
  itemId: string,
  roomId: string,
): Promise<OperatorInfoDetails> {
  return loadMetadata(new URLSearchParams({ kind: 'memory-room', itemId, roomId }));
}

export function loadIllustrationMetadata(
  itemId: string,
  sampleId: string,
  src?: string,
): Promise<OperatorInfoDetails> {
  return loadMetadata(
    new URLSearchParams({ kind: 'illustration', itemId, sampleId, ...(src ? { src } : {}) }),
  );
}
