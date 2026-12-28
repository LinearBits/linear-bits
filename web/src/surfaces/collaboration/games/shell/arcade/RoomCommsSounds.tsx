import { useEffect, useRef } from 'react';
import { usePlayCue } from '../../lib/utils/audio';
import { useGameRoom } from '../net/useGameRoom';
import { useRoomComms } from '@linearbits/realtime';

/**
 * Chat and reaction cues. The shared room transport no longer plays sounds
 * itself, so the arcade listens to the comms log: a chime for a message from
 * someone else, a pop for every new reaction.
 */
export function RoomCommsSounds() {
  const playCue = usePlayCue();
  const { self } = useGameRoom();
  const { messages, reactions } = useRoomComms();
  const heardMessages = useRef(new Set<string>());
  const heardReactions = useRef(new Set<string>());

  useEffect(() => {
    const fresh = messages.filter((m) => !heardMessages.current.has(m.id));
    heardMessages.current = new Set(messages.map((m) => m.id));
    if (fresh.some((m) => m.fromId !== self?.id)) playCue('message');
  }, [messages, playCue, self?.id]);

  useEffect(() => {
    const fresh = reactions.some((r) => !heardReactions.current.has(r.id));
    heardReactions.current = new Set(reactions.map((r) => r.id));
    if (fresh) playCue('reaction');
  }, [playCue, reactions]);

  return null;
}
