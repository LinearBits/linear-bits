import { useId, useState } from 'react';
import { MapPinIcon, ShuffleIcon } from 'lucide-react';
import { useMemoryAlphabetLocale } from './memoryAlphabetLocale';
import { ALPHABET_TOOLS_TEXT } from './alphabetToolsText';
import {
  composeRoomScene,
  DEFAULT_ROOM_CUES,
  shuffleRoomCues,
  type RoomSceneCues,
} from './memoryAlphabetTools';
import './memory-alphabet-tools.css';

export function PegRoomComposer({
  name,
  memory,
  onCompose,
}: {
  name: string;
  memory: string;
  onCompose: (scene: string) => void;
}) {
  const { language } = useMemoryAlphabetLocale();
  const t = ALPHABET_TOOLS_TEXT[language];
  const id = useId();
  const [cues, setCues] = useState<RoomSceneCues>(DEFAULT_ROOM_CUES);
  const fields = [
    { key: 'room', label: t.room, options: t.rooms },
    { key: 'place', label: t.place, options: t.places },
    { key: 'day', label: t.day, options: t.days },
    { key: 'action', label: t.action, options: t.actions },
  ] as const;
  return (
    <details className="peg-room-composer">
      <summary>
        <MapPinIcon size={16} aria-hidden />
        {t.composer}
      </summary>
      <div className="peg-room-fields">
        {fields.map((field) => (
          <label key={field.key} htmlFor={`${id}-${field.key}`}>
            {field.label}
            <select
              id={`${id}-${field.key}`}
              value={cues[field.key]}
              onChange={(event) => setCues({ ...cues, [field.key]: Number(event.target.value) })}
            >
              {field.options.map((value, index) => (
                <option key={value} value={index}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label htmlFor={`${id}-time`}>
          {t.time}
          <input
            id={`${id}-time`}
            type="time"
            value={cues.time}
            onChange={(event) => setCues({ ...cues, time: event.target.value })}
          />
        </label>
      </div>
      <div className="peg-tools-row">
        <button
          tabIndex={0}
          type="button"
          disabled={!memory.trim()}
          onClick={() => onCompose(composeRoomScene(name, memory, cues, language))}
        >
          <MapPinIcon size={16} aria-hidden />
          {t.useScene}
        </button>
        <button tabIndex={0} type="button" onClick={() => setCues(shuffleRoomCues(cues))}>
          <ShuffleIcon size={16} aria-hidden />
          {t.shuffle}
        </button>
      </div>
    </details>
  );
}
