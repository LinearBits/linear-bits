import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  Download,
  Footprints,
  MapPin,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  MemoryAlphabetChoices,
  MemoryAlphabetLanguage,
} from '@/store/user-prefs/memoryAlphabetPrefs';
import {
  normalizeMemoryAlphabetRoom,
  normalizeMemoryAlphabetRoomItem,
  ROOM_LIMITS,
  type MemoryAlphabetRoom,
  type MemoryAlphabetRoomItem,
} from '@/store/user-prefs/memoryAlphabetRoom';
import { ALL_PEGS, pegById, pegOption } from './pegs';
import { SPATIAL_ROOM_CUES, ROOM_TIME_CUES } from './spatialRoomCues';
import { SpatialCueArt, ROOM_TIME_GLYPHS } from './spatialRoomGlyphs';
import { ROOM_LOCI, roomLocusLabel, roomItemSentence, validRoomCueLocus } from './spatialRoomModel';
import { RoomItemArtwork } from './RoomItemArtwork';
import { exportRoomItemSvg } from './spatialRoomExport';
import './spatial-room-studio.css';

const EN = {
  cueHint:
    'Entrance stays at the door; near uses the entrance or front rug; far uses the back wall; corners use a side wall.',
  title: 'Give your memory a place and a time',
  intro: 'Put a picture somewhere specific. Its position and clock become part of the memory.',
  personal: 'Your personal memory room',
  roomTitle: 'Room name',
  map: 'Six places in your room',
  empty: 'Empty place',
  edit: 'Place a memory',
  symbol: 'Choose a letter or number',
  picture: 'Choose its picture',
  position: 'Where is the picture?',
  location: 'Place in the room',
  memory: 'What do you want to remember?',
  memoryHint: 'A short fact, task or moment. Let the picture act it out.',
  time: 'When does it happen?',
  custom: 'Exact time',
  clock: 'Time on the clock',
  place: 'Place item',
  update: 'Update item',
  remove: 'Remove item',
  confirmRemove: 'Remove this item and its unplaced edits?',
  cancel: 'Cancel',
  invalid: 'Add a memory, choose a compatible place and enter a valid time before saving.',
  occupied: 'This place already has an item. Open it from the room to edit it.',
  incompatible: 'This relationship needs a different place in the room.',
  kept: 'Room draft updated. Use Save account to keep it across devices.',
  guestKept: 'Room draft updated in this browser. Get Pro to save it to your account.',
  save: 'Save account',
  signIn: 'Sign in to save to account',
  failed: 'This room could not be kept. Check the title, memory and available space.',
  walkthrough: 'Walk through the room',
  editMode: 'Back to editing',
  previous: 'Previous place',
  next: 'Next place',
  step: 'Stop',
  of: 'of',
  discard: 'Discard changes',
  discardPrompt: 'Discard the unplaced changes to this item?',
  export: 'Download room item SVG',
  exported: 'Room item SVG downloaded.',
  exportFailed: 'The image could not be downloaded. Try again.',
  unavailable: 'Room editing is unavailable while your account is loading.',
  counter: 'places filled',
  savedMemory: 'Memory at this place',
  missingPicture: 'This saved picture is unavailable. Choose a replacement before saving.',
  dawn: 'Dawn',
  noon: 'Noon',
  dusk: 'Dusk',
  night: 'Night',
  cueNames: {
    inside: 'Inside',
    under: 'Under',
    'on-top': 'On top',
    above: 'Above',
    behind: 'Behind',
    'in-front': 'In front',
    between: 'Between',
    beside: 'Beside',
    entry: 'At the entrance',
    corner: 'In a corner',
    near: 'Near',
    far: 'Far away',
  },
};
type RoomText = {
  [K in keyof typeof EN]: K extends 'cueNames' ? Record<keyof typeof EN.cueNames, string> : string;
};
export const SPATIAL_ROOM_TEXT: Record<MemoryAlphabetLanguage, RoomText> = {
  en: EN,
  es: {
    cueHint:
      'La entrada va junto a la puerta; cerca usa la entrada o la alfombra; lejos usa el fondo; las esquinas usan una pared lateral.',
    title: 'Dale un lugar y una hora a tu recuerdo',
    intro:
      'Coloca una imagen en un sitio concreto. Su posición y su reloj forman parte del recuerdo.',
    personal: 'Tu habitación personal de recuerdos',
    roomTitle: 'Nombre de la habitación',
    map: 'Seis lugares de tu habitación',
    empty: 'Lugar vacío',
    edit: 'Coloca un recuerdo',
    symbol: 'Elige una letra o un número',
    picture: 'Elige su imagen',
    position: '¿Dónde está la imagen?',
    location: 'Lugar de la habitación',
    memory: '¿Qué quieres recordar?',
    memoryHint: 'Un dato, una tarea o un momento. Haz que la imagen lo represente.',
    time: '¿Cuándo ocurre?',
    custom: 'Hora exacta',
    clock: 'Hora del reloj',
    place: 'Colocar elemento',
    update: 'Actualizar elemento',
    remove: 'Quitar elemento',
    confirmRemove: '¿Quitar este elemento y sus cambios sin colocar?',
    cancel: 'Cancelar',
    invalid: 'Añade un recuerdo, elige un lugar compatible e introduce una hora válida.',
    occupied: 'Este lugar ya tiene un elemento. Ábrelo desde la habitación para editarlo.',
    incompatible: 'Esta relación necesita otro lugar de la habitación.',
    kept: 'Borrador actualizado. Guarda tu cuenta para conservarlo en otros dispositivos.',
    guestKept: 'Borrador actualizado en este navegador. Obtén Pro para guardarlo en tu cuenta.',
    save: 'Guardar en la cuenta',
    signIn: 'Iniciar sesión para guardar en la cuenta',
    failed: 'No se pudo conservar esta habitación. Revisa el título, el recuerdo y el espacio.',
    walkthrough: 'Recorrer la habitación',
    editMode: 'Volver a editar',
    previous: 'Lugar anterior',
    next: 'Lugar siguiente',
    step: 'Parada',
    of: 'de',
    discard: 'Descartar cambios',
    discardPrompt: '¿Descartar los cambios sin colocar de este elemento?',
    export: 'Descargar elemento SVG',
    exported: 'Elemento SVG descargado.',
    exportFailed: 'No se pudo descargar la imagen. Inténtalo de nuevo.',
    unavailable: 'La edición no está disponible mientras carga tu cuenta.',
    counter: 'lugares ocupados',
    savedMemory: 'Recuerdo en este lugar',
    missingPicture: 'Esta imagen guardada no está disponible. Elige otra antes de guardar.',
    dawn: 'Amanecer',
    noon: 'Mediodía',
    dusk: 'Atardecer',
    night: 'Noche',
    cueNames: {
      inside: 'Dentro',
      under: 'Debajo',
      'on-top': 'Encima',
      above: 'Por encima',
      behind: 'Detrás',
      'in-front': 'Delante',
      between: 'Entre',
      beside: 'Al lado',
      entry: 'En la entrada',
      corner: 'En una esquina',
      near: 'Cerca',
      far: 'Lejos',
    },
  },
  fr: {
    cueHint:
      'L’entrée reste à la porte ; près utilise l’entrée ou le tapis ; loin utilise le fond ; les coins utilisent un mur latéral.',
    title: 'Donnez un lieu et une heure à votre souvenir',
    intro:
      'Placez une image à un endroit précis. Sa position et son horloge font partie du souvenir.',
    personal: 'Votre chambre personnelle de souvenirs',
    roomTitle: 'Nom de la chambre',
    map: 'Six endroits dans votre chambre',
    empty: 'Place libre',
    edit: 'Placer un souvenir',
    symbol: 'Choisir une lettre ou un chiffre',
    picture: 'Choisir son image',
    position: 'Où se trouve l’image ?',
    location: 'Endroit dans la chambre',
    memory: 'Que souhaitez-vous retenir ?',
    memoryHint: 'Un fait, une tâche ou un moment. Faites jouer la scène à l’image.',
    time: 'Quand cela se passe-t-il ?',
    custom: 'Heure précise',
    clock: 'Heure de l’horloge',
    place: 'Placer l’objet',
    update: 'Mettre à jour l’objet',
    remove: 'Retirer l’objet',
    confirmRemove: 'Retirer cet objet et ses modifications non placées ?',
    cancel: 'Annuler',
    invalid: 'Ajoutez un souvenir, choisissez un endroit compatible et une heure valide.',
    occupied: 'Cet endroit contient déjà un objet. Ouvrez-le depuis la chambre pour le modifier.',
    incompatible: 'Cette relation demande un autre endroit dans la chambre.',
    kept: 'Brouillon mis à jour. Enregistrez votre compte pour le retrouver ailleurs.',
    guestKept:
      'Brouillon mis à jour dans ce navigateur. Passez à Pro pour l’enregistrer dans votre compte.',
    save: 'Enregistrer dans le compte',
    signIn: 'Se connecter pour enregistrer dans le compte',
    failed: 'Impossible de conserver cette chambre. Vérifiez le titre, le souvenir et la place.',
    walkthrough: 'Parcourir la chambre',
    editMode: 'Revenir à l’édition',
    previous: 'Endroit précédent',
    next: 'Endroit suivant',
    step: 'Arrêt',
    of: 'sur',
    discard: 'Abandonner',
    discardPrompt: 'Abandonner les modifications non placées de cet objet ?',
    export: 'Télécharger l’objet SVG',
    exported: 'Objet SVG téléchargé.',
    exportFailed: 'Impossible de télécharger l’image. Réessayez.',
    unavailable: 'L’édition est indisponible pendant le chargement du compte.',
    counter: 'places occupées',
    savedMemory: 'Souvenir à cet endroit',
    missingPicture: 'Cette image est indisponible. Choisissez-en une autre avant d’enregistrer.',
    dawn: 'Aube',
    noon: 'Midi',
    dusk: 'Crépuscule',
    night: 'Nuit',
    cueNames: {
      inside: 'À l’intérieur',
      under: 'En dessous',
      'on-top': 'Sur le dessus',
      above: 'Au-dessus',
      behind: 'Derrière',
      'in-front': 'Devant',
      between: 'Entre',
      beside: 'À côté',
      entry: 'À l’entrée',
      corner: 'Dans un coin',
      near: 'Près',
      far: 'Au loin',
    },
  },
  ar: {
    cueHint:
      'المدخل عند الباب؛ القريب عند المدخل أو السجادة؛ البعيد عند الجدار الخلفي؛ الزاوية عند أحد الجدارين الجانبيين.',
    title: 'امنح ذكراك مكانًا ووقتًا',
    intro: 'ضع صورة في مكان محدد. يصبح موضعها والساعة جزءًا من الذكرى.',
    personal: 'غرفة ذكرياتك الشخصية',
    roomTitle: 'اسم الغرفة',
    map: 'ستة مواضع في غرفتك',
    empty: 'موضع فارغ',
    edit: 'ضع ذكرى',
    symbol: 'اختر حرفًا أو رقمًا',
    picture: 'اختر صورته',
    position: 'أين توجد الصورة؟',
    location: 'الموضع في الغرفة',
    memory: 'ماذا تريد أن تتذكر؟',
    memoryHint: 'معلومة أو مهمة أو لحظة قصيرة. اجعل الصورة تمثلها.',
    time: 'متى يحدث ذلك؟',
    custom: 'وقت محدد',
    clock: 'وقت الساعة',
    place: 'ضع العنصر',
    update: 'حدّث العنصر',
    remove: 'أزل العنصر',
    confirmRemove: 'هل تريد إزالة العنصر وتعديلاته التي لم تضعها؟',
    cancel: 'إلغاء',
    invalid: 'أضف ذكرى واختر موضعًا مناسبًا وأدخل وقتًا صحيحًا قبل الحفظ.',
    occupied: 'يوجد عنصر في هذا الموضع. افتحه من الغرفة لتعديله.',
    incompatible: 'تحتاج هذه العلاقة إلى موضع آخر في الغرفة.',
    kept: 'تم تحديث مسودة الغرفة. احفظ في الحساب للاحتفاظ بها على أجهزتك.',
    guestKept: 'تم تحديث المسودة في هذا المتصفح. اشترك في Pro لحفظها في حسابك.',
    save: 'احفظ في الحساب',
    signIn: 'سجّل الدخول للحفظ في الحساب',
    failed: 'تعذر الاحتفاظ بالغرفة. تحقق من العنوان والذكرى والمساحة.',
    walkthrough: 'تجوّل في الغرفة',
    editMode: 'العودة للتعديل',
    previous: 'الموضع السابق',
    next: 'الموضع التالي',
    step: 'محطة',
    of: 'من',
    discard: 'تجاهل التغييرات',
    discardPrompt: 'هل تريد تجاهل تغييرات العنصر التي لم تضعها؟',
    export: 'تنزيل عنصر الغرفة بصيغة SVG',
    exported: 'تم تنزيل عنصر الغرفة.',
    exportFailed: 'تعذر تنزيل الصورة. حاول مرة أخرى.',
    unavailable: 'التعديل غير متاح أثناء تحميل حسابك.',
    counter: 'مواضع ممتلئة',
    savedMemory: 'الذكرى في هذا الموضع',
    missingPicture: 'هذه الصورة غير متاحة. اختر بديلًا قبل الحفظ.',
    dawn: 'الفجر',
    noon: 'الظهر',
    dusk: 'الغروب',
    night: 'الليل',
    cueNames: {
      inside: 'داخل',
      under: 'تحت',
      'on-top': 'فوق السطح',
      above: 'أعلى',
      behind: 'خلف',
      'in-front': 'أمام',
      between: 'بين',
      beside: 'بجانب',
      entry: 'عند المدخل',
      corner: 'في زاوية',
      near: 'قريب',
      far: 'بعيد',
    },
  },
};

export interface SpatialRoomStudioProps {
  room: MemoryAlphabetRoom;
  choices: MemoryAlphabetChoices;
  onReplaceRoom: (room: MemoryAlphabetRoom) => boolean;
  onRequestSave: () => void;
  isSignedIn: boolean;
  disabled: boolean;
  language: MemoryAlphabetLanguage;
  active?: boolean;
  onSavePreparationChange?: (prepare: (() => boolean) | null) => void;
  onDraftDirtyChange?: (dirty: boolean) => void;
}
type Locus = MemoryAlphabetRoomItem['locus'];
type Visit = { locus: Locus; walkthrough: boolean };
const key = (value: unknown) => JSON.stringify(value);
function newItem(locus: Locus, choices: MemoryAlphabetChoices): MemoryAlphabetRoomItem {
  const peg =
    ALL_PEGS.find((item) => choices[item.id] && pegOption(item, choices[item.id])) ?? ALL_PEGS[0]!;
  return {
    id:
      globalThis.crypto?.randomUUID?.() ??
      `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    locus,
    cueId: locus === 'entry' ? 'entry' : 'inside',
    pegId: peg.id,
    optionId: pegOption(peg, choices[peg.id])?.id ?? peg.options[0]!.id,
    memory: '',
    timeCue: 'noon',
    time: '12:00',
  };
}

// Memoized: the alphabet studio keeps every tab mounted and re-renders on each
// search keystroke and picture-size tick, none of which reach this panel.
export const SpatialRoomStudio = memo(function SpatialRoomStudio({
  room,
  choices,
  onReplaceRoom,
  onRequestSave,
  isSignedIn,
  disabled,
  language,
  active = true,
  onSavePreparationChange,
  onDraftDirtyChange,
}: SpatialRoomStudioProps) {
  const words = SPATIAL_ROOM_TEXT[language];
  const [draftRoom, setDraftRoom] = useState(room);
  const [form, setForm] = useState(() => room.items[0] ?? newItem('entry', choices));
  const [baseline, setBaseline] = useState(() => ({ room: key(room), form: key(form) }));
  const baselineRef = useRef(baseline);
  const [selectedLocus, setSelectedLocus] = useState<Locus>(form.locus);
  const [walkthrough, setWalkthrough] = useState(false);
  const [pendingVisit, setPendingVisit] = useState<Visit | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [notice, setNotice] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);
  /** The control that raised the discard prompt; answering it unmounts the prompt. */
  const visitReturnRef = useRef<HTMLElement | null>(null);
  const artworkRef = useRef<SVGSVGElement>(null);
  const prepareRef = useRef<() => boolean>(() => true);
  const formDirty = key(form) !== baseline.form;
  const dirty = formDirty || key(draftRoom) !== baseline.room;
  const peg = pegById(form.pegId);
  const option = peg ? pegOption(peg, form.optionId) : undefined;
  const normalizedItem = normalizeMemoryAlphabetRoomItem(form);
  const occupied = draftRoom.items.some((item) => item.id !== form.id && item.locus === form.locus);
  const compatible = validRoomCueLocus(form.cueId, form.locus);
  const canPlace = Boolean(
    normalizedItem && option && !occupied && compatible && draftRoom.title.trim(),
  );
  const placedItem = draftRoom.items.find((item) => item.id === form.id);
  const orderedItems = ROOM_LOCI.flatMap((locus) =>
    draftRoom.items.filter((item) => item.locus === locus.id),
  );
  const tourIndex = Math.max(
    0,
    orderedItems.findIndex((item) => item.locus === selectedLocus),
  );

  function markBaseline(nextRoom: MemoryAlphabetRoom, nextForm: MemoryAlphabetRoomItem) {
    const next = { room: key(nextRoom), form: key(nextForm) };
    baselineRef.current = next;
    prepareRef.current = () => true;
    setBaseline(next);
  }
  function stage(forceItem = false): boolean {
    if (disabled) return false;
    const includeItem = forceItem || key(form) !== baselineRef.current.form;
    if (includeItem && !canPlace) {
      setNotice(words.invalid);
      return false;
    }
    const next = normalizeMemoryAlphabetRoom({
      ...draftRoom,
      items: includeItem
        ? [...draftRoom.items.filter((item) => item.id !== form.id), normalizedItem!]
        : draftRoom.items,
    });
    if (!next || !onReplaceRoom(next)) {
      setNotice(words.failed);
      return false;
    }
    setDraftRoom(next);
    markBaseline(next, form);
    setSelectedLocus(form.locus);
    setNotice(isSignedIn ? words.kept : words.guestKept);
    return true;
  }
  useLayoutEffect(() => {
    prepareRef.current = () =>
      (key(form) === baselineRef.current.form && key(draftRoom) === baselineRef.current.room) ||
      stage();
  });
  useLayoutEffect(() => {
    onSavePreparationChange?.(() => prepareRef.current());
    return () => onSavePreparationChange?.(null);
  }, [onSavePreparationChange]);
  useLayoutEffect(() => {
    onDraftDirtyChange?.(dirty);
  }, [dirty, onDraftDirtyChange]);
  useEffect(() => {
    if (pendingVisit) {
      cancelRef.current?.focus();
      return;
    }
    const back = visitReturnRef.current;
    visitReturnRef.current = null;
    if (back?.isConnected && document.activeElement === document.body) back.focus();
  }, [pendingVisit]);
  useEffect(() => {
    const incoming = key(room);
    if (incoming === key(draftRoom) || dirty) return;
    const next =
      room.items.find((item) => item.locus === selectedLocus) ?? newItem(selectedLocus, choices);
    setDraftRoom(room);
    setForm(next);
    markBaseline(room, next);
    setConfirmRemove(false);
  }, [room, draftRoom, choices, dirty, selectedLocus]);

  function edit(update: Partial<MemoryAlphabetRoomItem>) {
    setForm((current) => ({ ...current, ...update }));
    setNotice('');
  }
  function visit(next: Visit) {
    if (disabled) return;
    if (formDirty) {
      visitReturnRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setPendingVisit(next);
      return;
    }
    applyVisit(next);
  }
  function applyVisit(next: Visit) {
    const nextForm =
      draftRoom.items.find((item) => item.locus === next.locus) ?? newItem(next.locus, choices);
    setForm(nextForm);
    setSelectedLocus(next.locus);
    setWalkthrough(next.walkthrough);
    setPendingVisit(null);
    setConfirmRemove(false);
    setNotice('');
    const nextBaseline = { ...baselineRef.current, form: key(nextForm) };
    baselineRef.current = nextBaseline;
    setBaseline(nextBaseline);
  }
  function save() {
    if (prepareRef.current()) onRequestSave();
  }
  function remove() {
    if (disabled || !placedItem) return;
    const next = normalizeMemoryAlphabetRoom({
      ...draftRoom,
      items: draftRoom.items.filter((item) => item.id !== placedItem.id),
    });
    if (!next || !onReplaceRoom(next)) {
      setNotice(words.failed);
      return;
    }
    const fresh = newItem(selectedLocus, choices);
    setDraftRoom(next);
    setForm(fresh);
    markBaseline(next, fresh);
    setConfirmRemove(false);
    setWalkthrough(false);
    setNotice(isSignedIn ? words.kept : words.guestKept);
  }
  function download() {
    if (disabled || !active || !canPlace) return;
    if (!isSignedIn) {
      if (stage(true)) onRequestSave();
      return;
    }
    if (!artworkRef.current || !normalizedItem) return;
    try {
      exportRoomItemSvg(artworkRef.current, normalizedItem, draftRoom.title);
      setNotice(words.exported);
    } catch {
      setNotice(words.exportFailed);
    }
  }

  return (
    <section
      className="mas-room"
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      lang={language}
      aria-label={words.personal}
    >
      <header className="mas-room__header">
        <div>
          <span className="mas-room__eyebrow">
            <MapPin size={15} aria-hidden />
            {words.personal}
          </span>
          <h2>{words.title}</h2>
          <p>{words.intro}</p>
        </div>
        <button
          type="button"
          disabled={disabled || !orderedItems.length}
          onClick={() =>
            walkthrough
              ? setWalkthrough(false)
              : visit({ locus: orderedItems[0]!.locus, walkthrough: true })
          }
        >
          <Footprints size={16} aria-hidden />
          {walkthrough ? words.editMode : words.walkthrough}
        </button>
      </header>
      {disabled && (
        <p role="status" className="mas-room__notice">
          {words.unavailable}
        </p>
      )}
      {pendingVisit && (
        <div role="alert" className="mas-room__confirm">
          <p>{words.discardPrompt}</p>
          <button type="button" disabled={disabled} onClick={() => applyVisit(pendingVisit)}>
            {words.discard}
          </button>
          <button type="button" ref={cancelRef} onClick={() => setPendingVisit(null)}>
            {words.cancel}
          </button>
        </div>
      )}
      <div className="mas-room__layout">
        <div className="mas-room__stage">
          <label className="mas-room__field">
            {words.roomTitle}
            <input
              dir="auto"
              disabled={disabled}
              value={draftRoom.title}
              maxLength={ROOM_LIMITS.maxTitleLength}
              onChange={(event) => {
                setDraftRoom((current) => ({ ...current, title: event.target.value }));
                setNotice('');
              }}
            />
          </label>
          <div className="mas-room__map" role="group" aria-label={words.map} dir="ltr">
            <svg
              className="mas-room__architecture"
              viewBox="0 0 600 440"
              preserveAspectRatio="none"
              aria-hidden
            >
              <path className="mas-room__back" d="M120 55H480V265H120Z" />
              <path className="mas-room__wall" d="M0 0 120 55V265L0 440Z" />
              <path
                className="mas-room__wall mas-room__wall--right"
                d="m480 55 120-55v440L480 265Z"
              />
              <path className="mas-room__floor" d="M120 265H480L600 440H0Z" />
              <path
                className="mas-room__trim"
                d="M0 0 120 55H480L600 0M0 440 120 265H480L600 440M120 55V265M480 55V265"
              />
              <path className="mas-room__window" d="M262 74H338V126H262ZM300 74V126M262 100H338" />
              <path className="mas-room__door" d="m18 258 58-22v120l-58 46Z" />
              <circle cx="62" cy="301" r="3" className="mas-room__handle" />
              <path
                className="mas-room__fixture"
                d="M89 156 155 177v10l-66-21Zm4 14v26m55-10v26M470 146l67-27v98l-67 23Zm30-10v98"
              />
              <ellipse className="mas-room__rug" cx="278" cy="365" rx="105" ry="28" />
              <path
                className="mas-room__fixture"
                d="m275 249 59-27 75 31-59 30Zm16 13v31m99-32v31m-40-9v28"
              />
              <path
                className="mas-room__floor-line"
                d="m300 265 0 175m-105-175-75 175m285-175 75 175M66 345h468"
              />
            </svg>
            {ROOM_LOCI.map((locus, index) => {
              const item = draftRoom.items.find((entry) => entry.locus === locus.id);
              const itemPeg = item ? pegById(item.pegId) : undefined;
              const itemOption = itemPeg && item ? pegOption(itemPeg, item.optionId) : undefined;
              const label = roomLocusLabel(locus.id, language);
              return (
                <button
                  key={locus.id}
                  type="button"
                  className="mas-room__slot"
                  style={{ left: `${locus.x}%`, top: `${locus.y}%` }}
                  aria-label={`${label}: ${item ? item.memory : words.empty}`}
                  aria-pressed={selectedLocus === locus.id}
                  disabled={disabled || (walkthrough && !item)}
                  onClick={() => visit({ locus: locus.id, walkthrough })}
                >
                  {active && item && itemOption ? (
                    <RoomItemArtwork
                      item={item}
                      option={itemOption}
                      language={language}
                      showCaption={false}
                    />
                  ) : (
                    <span className="mas-room__slot-number" aria-hidden>
                      {index + 1}
                    </span>
                  )}
                  <span className="mas-room__slot-label">{label}</span>
                  {item && (
                    <span className="mas-room__slot-time" dir="ltr">
                      {item.time}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="mas-room__count">
            {draftRoom.items.length}/{ROOM_LIMITS.maxItems} {words.counter}
          </p>
          {walkthrough && (
            <div className="mas-room__walk">
              <button
                type="button"
                aria-label={words.previous}
                disabled={disabled || tourIndex <= 0}
                onClick={() =>
                  visit({ locus: orderedItems[tourIndex - 1]!.locus, walkthrough: true })
                }
              >
                <ArrowLeft size={18} aria-hidden />
              </button>
              <span>
                {words.step} {tourIndex + 1} {words.of} {orderedItems.length}
              </span>
              <button
                type="button"
                aria-label={words.next}
                disabled={disabled || tourIndex >= orderedItems.length - 1}
                onClick={() =>
                  visit({ locus: orderedItems[tourIndex + 1]!.locus, walkthrough: true })
                }
              >
                <ArrowRight size={18} aria-hidden />
              </button>
            </div>
          )}
        </div>
        <div className="mas-room__editor">
          <div className="mas-room__preview">
            {active && option && (
              <RoomItemArtwork ref={artworkRef} item={form} option={option} language={language} />
            )}
            {!option && <p role="alert">{words.missingPicture}</p>}
            <p>{option ? roomItemSentence(form, option.name, language) : ''}</p>
          </div>
          {walkthrough ? (
            <div className="mas-room__memory">
              <span>{words.savedMemory}</span>
              <h3 dir="auto">{form.memory}</h3>
            </div>
          ) : (
            <fieldset disabled={disabled} className="mas-room__fields">
              <legend className="sr-only">{words.edit}</legend>
              <div className="mas-room__pair">
                <label className="mas-room__field">
                  {words.symbol}
                  <select
                    value={form.pegId}
                    onChange={(event) => {
                      const nextPeg = pegById(event.target.value)!;
                      edit({
                        pegId: nextPeg.id,
                        optionId:
                          pegOption(nextPeg, choices[nextPeg.id])?.id ?? nextPeg.options[0]!.id,
                      });
                    }}
                  >
                    {ALL_PEGS.map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.symbol}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="mas-room__field">
                  {words.picture}
                  <select
                    value={form.optionId}
                    onChange={(event) => edit({ optionId: event.target.value })}
                  >
                    {option?.system === 'personal' && (
                      <option value={option.id}>{option.name}</option>
                    )}
                    {peg?.options.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="mas-room__cue-label">{words.position}</div>
              <div className="mas-room__cues" role="group" aria-label={words.position}>
                {SPATIAL_ROOM_CUES.map((cue) => (
                  <button
                    key={cue.id}
                    type="button"
                    aria-pressed={form.cueId === cue.id}
                    disabled={!validRoomCueLocus(cue.id, form.locus)}
                    title={
                      !validRoomCueLocus(cue.id, form.locus)
                        ? words.incompatible
                        : words.cueNames[cue.id]
                    }
                    onClick={() => edit({ cueId: cue.id })}
                  >
                    <SpatialCueArt id={cue.id} aria-hidden />
                    <span>{words.cueNames[cue.id]}</span>
                  </button>
                ))}
              </div>
              <p className="mas-room__hint">{words.cueHint}</p>
              <label className="mas-room__field">
                {words.location}
                <select
                  value={form.locus}
                  onChange={(event) => edit({ locus: event.target.value as Locus })}
                >
                  {ROOM_LOCI.map((locus) => (
                    <option
                      key={locus.id}
                      value={locus.id}
                      disabled={draftRoom.items.some(
                        (item) => item.id !== form.id && item.locus === locus.id,
                      )}
                    >
                      {roomLocusLabel(locus.id, language)}
                    </option>
                  ))}
                </select>
              </label>
              {!compatible && (
                <p role="alert" className="mas-room__error">
                  {words.incompatible}
                </p>
              )}
              {occupied && (
                <p role="alert" className="mas-room__error">
                  {words.occupied}
                </p>
              )}
              <label className="mas-room__field">
                {words.memory}
                <textarea
                  rows={2}
                  value={form.memory}
                  maxLength={ROOM_LIMITS.maxMemoryLength}
                  dir="auto"
                  onChange={(event) => edit({ memory: event.target.value })}
                />
              </label>
              <p className="mas-room__hint">{words.memoryHint}</p>
              <div className="mas-room__cue-label">
                <Clock3 size={14} aria-hidden />
                {words.time}
              </div>
              <div className="mas-room__times" role="group" aria-label={words.time}>
                {ROOM_TIME_CUES.map((cue) => {
                  const TimeArt = ROOM_TIME_GLYPHS[cue.id];
                  return (
                    <button
                      key={cue.id}
                      type="button"
                      aria-pressed={form.timeCue === cue.id}
                      onClick={() => edit({ timeCue: cue.id, time: cue.time })}
                    >
                      <TimeArt aria-hidden />
                      <span>
                        {words[cue.id]}
                        <small dir="ltr">{cue.time}</small>
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-pressed={form.timeCue === 'custom'}
                  onClick={() => edit({ timeCue: 'custom' })}
                >
                  <Clock3 size={22} aria-hidden />
                  <span>{words.custom}</span>
                </button>
              </div>
              <label className="mas-room__field">
                {words.clock}
                <input
                  type="time"
                  dir="ltr"
                  value={form.time}
                  disabled={form.timeCue !== 'custom'}
                  onInput={(event) => edit({ time: event.currentTarget.value, timeCue: 'custom' })}
                  onChange={(event) => edit({ time: event.target.value, timeCue: 'custom' })}
                  onBlur={(event) => edit({ time: event.currentTarget.value, timeCue: 'custom' })}
                />
              </label>
              <div className="mas-room__actions">
                <button
                  className="mas-room__primary"
                  type="button"
                  disabled={!canPlace}
                  onClick={() => stage(true)}
                >
                  <MapPin size={16} aria-hidden />
                  {placedItem ? words.update : words.place}
                </button>
                {placedItem && (
                  <button type="button" onClick={() => setConfirmRemove(true)}>
                    <Trash2 size={16} aria-hidden />
                    {words.remove}
                  </button>
                )}
              </div>
              {confirmRemove && (
                <div role="group" aria-label={words.confirmRemove} className="mas-room__confirm">
                  <p>{words.confirmRemove}</p>
                  <button type="button" onClick={remove}>
                    {words.remove}
                  </button>
                  <button type="button" onClick={() => setConfirmRemove(false)}>
                    {words.cancel}
                  </button>
                </div>
              )}
            </fieldset>
          )}
          <div className="mas-room__actions mas-room__save">
            <button type="button" disabled={disabled} onClick={save}>
              <Save size={16} aria-hidden />
              {isSignedIn ? words.save : words.signIn}
            </button>
            <button type="button" disabled={disabled || !canPlace} onClick={download}>
              <Download size={16} aria-hidden />
              {words.export}
            </button>
          </div>
        </div>
      </div>
      {notice && (
        <p role="status" className="mas-room__notice">
          {notice}
        </p>
      )}
    </section>
  );
});
