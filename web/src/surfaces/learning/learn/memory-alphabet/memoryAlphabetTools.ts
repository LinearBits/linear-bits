import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import { ALPHABET_TOOLS_TEXT } from './alphabetToolsText';
import { pegOption, type Peg, type PegSystem } from './pegs';

export type ConnectionFilter = PegSystem | 'all';
export function matchingPegOptions(
  peg: Peg,
  chosenId: string | undefined,
  query: string,
  system: ConnectionFilter,
) {
  const chosen = pegOption(peg, chosenId);
  const options = chosen?.system === 'personal' ? [chosen, ...peg.options] : peg.options;
  const needle = query.trim().toLocaleLowerCase();
  return options.filter(
    (option) =>
      (system === 'all' || option.system === system) &&
      `${peg.symbol} ${peg.label} ${option.name} ${option.why}`
        .toLocaleLowerCase()
        .includes(needle),
  );
}

export interface RoomSceneCues {
  room: number;
  place: number;
  day: number;
  time: string;
  action: number;
}
export const DEFAULT_ROOM_CUES: RoomSceneCues = {
  room: 0,
  place: 0,
  day: 1,
  time: '08:00',
  action: 0,
};

export function composeRoomScene(
  name: string,
  memory: string,
  cues: RoomSceneCues,
  language: MemoryAlphabetLanguage,
): string {
  const t = ALPHABET_TOOLS_TEXT[language];
  const room = t.rooms[cues.room] ?? t.rooms[0]!;
  const place = t.places[cues.place] ?? t.places[0]!;
  const day = t.days[cues.day] ?? t.days[1]!;
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(cues.time) ? cues.time : '08:00';
  const text = memory.trim().slice(0, 120);
  const object = name.trim().slice(0, 60);
  const actions = {
    en: [
      `Tie a card reading “${text}” to it.`,
      `Balance “${text}” on top of it.`,
      `Wrap it in paper marked “${text}”.`,
      `Tap it and hear it ring out “${text}”.`,
    ],
    es: [
      `Ata una tarjeta que diga «${text}» al objeto.`,
      `Equilibra «${text}» encima del objeto.`,
      `Envuélvelo con papel que diga «${text}».`,
      `Tócalo y escucha cómo suena «${text}».`,
    ],
    fr: [
      `Attachez-y une carte portant « ${text} ».`,
      `Posez « ${text} » en équilibre dessus.`,
      `Enroulez-le dans un papier marqué « ${text} ».`,
      `Touchez-le et entendez résonner « ${text} ».`,
    ],
    ar: [
      `اربط به بطاقة مكتوبًا عليها «${text}».`,
      `وازن «${text}» فوقه.`,
      `لفّه بورق مكتوب عليه «${text}».`,
      `انقر عليه واسمعه يرنّ بعبارة «${text}».`,
    ],
  };
  const action = actions[language][cues.action] ?? actions[language][0]!;
  const sentence = {
    en: `${day} at ${time}, in my ${room}, picture ${object} ${place}. ${action}`,
    es: `${day} a las ${time}, en mi ${room}, imagina ${object} ${place}. ${action}`,
    fr: `${day} à ${time}, dans ${['ma chambre', 'ma cuisine', 'mon bureau', 'mon jardin'][cues.room] ?? 'ma chambre'}, imaginez ${object} ${place}. ${action}`,
    ar: `${day} الساعة ${time}، في ${room}، تخيّل ${object} ${place}. ${action}`,
  };
  return sentence[language];
}

export function shuffleRoomCues(previous: RoomSceneCues, random = Math.random): RoomSceneCues {
  const shift = (current: number, count: number) =>
    (current + 1 + Math.floor(Math.min(0.999, Math.max(0, random())) * (count - 1))) % count;
  const hours = ['07:00', '12:00', '16:00', '21:00'];
  return {
    room: shift(previous.room, 4),
    place: shift(previous.place, 4),
    day: shift(previous.day, 3),
    action: shift(previous.action, 4),
    time: hours[shift(hours.indexOf(previous.time), 4)]!,
  };
}
