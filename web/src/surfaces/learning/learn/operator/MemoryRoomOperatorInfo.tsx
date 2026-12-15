import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import { OperatorContentInfoButton, type OperatorInfoRow } from './OperatorContentInfoButton';
import { loadMemoryRoomMetadata } from './operatorContentMetadata';

export function MemoryRoomOperatorInfo({
  itemId,
  room,
  className,
}: Readonly<{ itemId: string; room: ProblemMemoryRoom | null; className?: string }>) {
  if (!room) return null;
  const rows: OperatorInfoRow[] = [
    { label: 'Problem ID', value: itemId },
    { label: 'Room ID', value: room.id },
    { label: 'Kind', value: room.kind },
    { label: 'Artwork path', value: room.imageLogicalPath },
    { label: 'Artwork revision', value: room.imageAssetKey },
  ];
  if (room.variant) rows.push({ label: 'Variant', value: room.variant });
  if (room.imageWidth && room.imageHeight) {
    rows.push({ label: 'Artwork size', value: `${room.imageWidth} × ${room.imageHeight} px` });
  }
  if (room.videoUrl) rows.push({ label: 'Motion', value: 'Video available' });
  return (
    <OperatorContentInfoButton
      title={`${room.name} memory room`}
      recordKey={`${itemId}:${room.id}:${room.imageAssetKey}`}
      rows={rows}
      load={() => loadMemoryRoomMetadata(itemId, room.id)}
      {...(className ? { className } : {})}
    />
  );
}
