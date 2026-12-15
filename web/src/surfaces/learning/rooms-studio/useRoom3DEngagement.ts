import { useEffect, useRef } from 'react';
import { recordEngagement } from '@/lib/analytics/engagement';

export function useRoom3DEngagement(active: boolean, palaceId: string, roomId: string) {
  const lastRoom = useRef('');
  useEffect(() => {
    if (!active) return;
    const key = `${palaceId}:${roomId}`;
    if (lastRoom.current === key) return;
    lastRoom.current = key;
    recordEngagement('room_3d_activated', {
      section: 'rooms_studio',
      feature: 'room_3d',
      roomId,
      contentId: palaceId,
    });
  }, [active, palaceId, roomId]);
}
