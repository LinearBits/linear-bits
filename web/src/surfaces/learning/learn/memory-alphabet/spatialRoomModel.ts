import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import type { MemoryAlphabetRoomItem } from '@/store/user-prefs/memoryAlphabetRoom';
export { validRoomCueLocus } from '@/store/user-prefs/memoryAlphabetRoom';

export const ROOM_LOCI = [
  { id: 'entry', label: 'Entrance', x: 13, y: 73 },
  { id: 'left-wall', label: 'Left shelf', x: 22, y: 39 },
  { id: 'back-wall', label: 'Back wall', x: 51, y: 23 },
  { id: 'right-wall', label: 'Right cabinet', x: 82, y: 40 },
  { id: 'center', label: 'Center table', x: 56, y: 57 },
  { id: 'floor', label: 'Front rug', x: 45, y: 82 },
] as const;

const LOCUS_LABELS = {
  en: ['Entrance', 'Left shelf', 'Back wall', 'Right cabinet', 'Center table', 'Front rug'],
  es: [
    'Entrada',
    'Estante izquierdo',
    'Pared del fondo',
    'Armario derecho',
    'Mesa central',
    'Alfombra delantera',
  ],
  fr: [
    'Entrée',
    'Étagère gauche',
    'Mur du fond',
    'Placard droit',
    'Table centrale',
    'Tapis devant',
  ],
  ar: [
    'المدخل',
    'الرف الأيسر',
    'الجدار الخلفي',
    'الخزانة اليمنى',
    'الطاولة الوسطى',
    'السجادة الأمامية',
  ],
};
const RELATIONS = {
  en: {
    inside: 'inside a clear jar',
    under: 'under the table',
    'on-top': 'on top of the shelf',
    above: 'above the table',
    behind: 'behind the curtain',
    'in-front': 'in front of the doorway',
    between: 'between two pillars',
    beside: 'beside the chair',
    entry: 'on the threshold',
    corner: 'in the corner',
    near: 'close to the entrance',
    far: 'far back in the room',
  },
  es: {
    inside: 'dentro de un frasco transparente',
    under: 'debajo de la mesa',
    'on-top': 'encima del estante',
    above: 'sobre la mesa',
    behind: 'detrás de la cortina',
    'in-front': 'delante de la puerta',
    between: 'entre dos columnas',
    beside: 'junto a la silla',
    entry: 'en el umbral',
    corner: 'en la esquina',
    near: 'cerca de la entrada',
    far: 'al fondo de la habitación',
  },
  fr: {
    inside: 'dans un bocal transparent',
    under: 'sous la table',
    'on-top': 'sur l’étagère',
    above: 'au-dessus de la table',
    behind: 'derrière le rideau',
    'in-front': 'devant la porte',
    between: 'entre deux piliers',
    beside: 'à côté de la chaise',
    entry: 'sur le seuil',
    corner: 'dans le coin',
    near: 'près de l’entrée',
    far: 'au fond de la pièce',
  },
  ar: {
    inside: 'داخل وعاء شفاف',
    under: 'تحت الطاولة',
    'on-top': 'فوق الرف',
    above: 'معلّق فوق الطاولة',
    behind: 'خلف الستارة',
    'in-front': 'أمام الباب',
    between: 'بين عمودين',
    beside: 'بجانب الكرسي',
    entry: 'على العتبة',
    corner: 'في الزاوية',
    near: 'قريب من المدخل',
    far: 'بعيد في آخر الغرفة',
  },
};

export function roomLocusLabel(
  id: MemoryAlphabetRoomItem['locus'],
  language: MemoryAlphabetLanguage = 'en',
): string {
  return LOCUS_LABELS[language][ROOM_LOCI.findIndex((locus) => locus.id === id)] ?? id;
}

export function roomItemSentence(
  item: MemoryAlphabetRoomItem,
  optionName: string,
  language: MemoryAlphabetLanguage = 'en',
): string {
  const location = roomLocusLabel(item.locus, language);
  const relation = RELATIONS[language][item.cueId];
  const words = {
    en: `${location}: ${optionName} is ${relation} at ${item.time}.`,
    es: `${location}: ${optionName}, ${relation}, a las ${item.time}.`,
    fr: `${location} : ${optionName}, ${relation}, à ${item.time}.`,
    ar: `${location}: ${optionName} ${relation} في ${item.time}.`,
  };
  return item.memory ? `${words[language]} ${item.memory}` : words[language];
}

export function roomClockHands(time: string) {
  const valid = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!valid) return null;
  const hour = Number(valid[1]);
  const minute = Number(valid[2]);
  return { hourDegrees: (hour % 12) * 30 + minute * 0.5, minuteDegrees: minute * 6 };
}
