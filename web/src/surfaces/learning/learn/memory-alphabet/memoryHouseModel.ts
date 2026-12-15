import { decodeMemoryAlphabetPersonal } from '@/lib/memory/memoryAlphabetPersonal';
import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import type { PegOption } from './pegs';

export const MEMORY_HOUSE_ROOMS = [
  {
    id: 'hall',
    names: ['Entrance hall', 'Vestíbulo', 'Entrée', 'بهو المدخل'],
    floor: 0,
    wall: '#e9dfc5',
    side: '#baa98f',
    floorColor: '#b89b75',
    accent: '#628c82',
  },
  {
    id: 'kitchen',
    names: ['Kitchen', 'Cocina', 'Cuisine', 'المطبخ'],
    floor: 0,
    wall: '#e4ecdb',
    side: '#a4b9a8',
    floorColor: '#d2bd93',
    accent: '#689791',
  },
  {
    id: 'lounge',
    names: ['Living room', 'Sala de estar', 'Salon', 'غرفة المعيشة'],
    floor: 0,
    wall: '#e8d8ce',
    side: '#baa097',
    floorColor: '#ae8769',
    accent: '#b47b73',
  },
  {
    id: 'study',
    names: ['Study', 'Estudio', 'Bureau', 'غرفة الدراسة'],
    floor: 1,
    wall: '#dce7e8',
    side: '#92acb3',
    floorColor: '#b39370',
    accent: '#57788c',
  },
  {
    id: 'bedroom',
    names: ['Bedroom', 'Dormitorio', 'Chambre', 'غرفة النوم'],
    floor: 1,
    wall: '#e4dcee',
    side: '#aaa0c2',
    floorColor: '#b3a18d',
    accent: '#9184b6',
  },
  {
    id: 'attic',
    names: ['Attic', 'Ático', 'Grenier', 'العليّة'],
    floor: 1,
    wall: '#e4d2ad',
    side: '#b79877',
    floorColor: '#ad895d',
    accent: '#9c7a53',
  },
] as const;

const MEMORY_HOUSE_PLACES = [
  { id: 'entry', names: ['Doorway', 'Puerta', 'Porte', 'عتبة الباب'], x: 5, y: 337, size: 233 },
  {
    id: 'left-wall',
    names: ['Left shelf', 'Estante izquierdo', 'Étagère gauche', 'الرف الأيسر'],
    x: 118,
    y: 61,
    size: 193,
  },
  {
    id: 'back-wall',
    names: ['Back window', 'Ventana del fondo', 'Fenêtre du fond', 'النافذة الخلفية'],
    x: 394,
    y: 139,
    size: 172,
  },
  {
    id: 'right-wall',
    names: ['Right cabinet', 'Armario derecho', 'Placard droit', 'الخزانة اليمنى'],
    x: 697,
    y: 128,
    size: 203,
  },
  {
    id: 'center',
    names: ['Center table', 'Mesa central', 'Table centrale', 'الطاولة الوسطى'],
    x: 440,
    y: 324,
    size: 223,
  },
  {
    id: 'floor',
    names: ['Front rug', 'Alfombra delantera', 'Tapis devant', 'السجادة الأمامية'],
    x: 243,
    y: 421,
    size: 233,
  },
] as const;

export type MemoryHouseRoomId = (typeof MEMORY_HOUSE_ROOMS)[number]['id'];
export type MemoryHouseAddress = {
  index: number;
  roomIndex: number;
  placeIndex: number;
  pegId: string;
  symbol: string;
};
const LANGUAGES = { en: 0, es: 1, fr: 2, ar: 3 } as const;
const SYMBOLS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const MEMORY_HOUSE_ROUTE: readonly MemoryHouseAddress[] = Array.from(
  SYMBOLS,
  (symbol, index) => ({
    index,
    roomIndex: Math.floor(index / 6),
    placeIndex: index % 6,
    pegId: index < 10 ? `n${symbol}` : symbol.toLowerCase(),
    symbol,
  }),
);

export function memoryHouseAddress(option: PegOption): MemoryHouseAddress {
  const personal = decodeMemoryAlphabetPersonal(option.id);
  const pegId = personal?.pegId ?? /^(n[0-9]|[a-z])-/.exec(option.id)?.[1];
  return (
    MEMORY_HOUSE_ROUTE.find((address) => address.pegId === pegId) ??
    MEMORY_HOUSE_ROUTE.find((address) => address.symbol === option.name[0]?.toUpperCase()) ??
    MEMORY_HOUSE_ROUTE[0]!
  );
}

export function memoryHouseRoomName(index: number, language: MemoryAlphabetLanguage): string {
  return MEMORY_HOUSE_ROOMS[index]!.names[LANGUAGES[language]];
}

const ROOM_RIGHT_PLACES = [
  ['Coat stand', 'Perchero', 'Porte-manteau', 'علاقة المعاطف'],
  ['Kitchen counter', 'Encimera', 'Plan de travail', 'طاولة المطبخ'],
  ['Fireplace', 'Chimenea', 'Cheminée', 'الموقد'],
  ['Writing desk', 'Escritorio', 'Bureau', 'مكتب الكتابة'],
  ['Bed', 'Cama', 'Lit', 'السرير'],
  ['Old trunk', 'Baúl', 'Malle', 'الصندوق القديم'],
] as const;

export function memoryHousePlaceName(
  index: number,
  language: MemoryAlphabetLanguage,
  roomIndex?: number,
): string {
  if (index === 3 && roomIndex !== undefined)
    return ROOM_RIGHT_PLACES[roomIndex]![LANGUAGES[language]];
  return MEMORY_HOUSE_PLACES[index]!.names[LANGUAGES[language]];
}

export function memoryHouseAddressLabel(
  address: MemoryHouseAddress,
  language: MemoryAlphabetLanguage,
): string {
  return `${memoryHouseRoomName(address.roomIndex, language)} · ${memoryHousePlaceName(address.placeIndex, language, address.roomIndex)}`;
}

export function memoryHousePlace(roomIndex: number, placeIndex: number) {
  const place = MEMORY_HOUSE_PLACES[placeIndex]!;
  const rightHeight = [128, 128, 128, 183, 213, 192];
  return placeIndex === 3 ? { ...place, y: rightHeight[roomIndex]! } : place;
}
