import { useId, useState, type FormEvent } from 'react';
import {
  CheckIcon,
  ChevronDownIcon,
  Link2Icon,
  PencilIcon,
  SparklesIcon,
  Undo2Icon,
} from 'lucide-react';
import {
  encodeMemoryAlphabetPersonal,
  MEMORY_ALPHABET_PERSONAL_LIMITS,
} from '@/lib/memory/memoryAlphabetPersonal';
import type { MemoryAlphabetHook } from '@/store/user-prefs/memoryAlphabetPrefs';
import { useMemoryAlphabetLocale } from './memoryAlphabetLocale';
import type { Peg, PegOption } from './pegs';
import { PegRoomComposer } from './PegRoomComposer';

const WORDS = {
  en: {
    custom: 'Make your own picture',
    edit: 'Edit your picture',
    hint: 'A person, place, or thing you know well works best.',
    name: 'Picture name',
    namePlaceholder: 'My grandma, a red bicycle…',
    emoji: 'Emoji',
    why: 'Why it fits this symbol',
    whyPlaceholder: 'It looks like this symbol, sounds like it, or means something to me.',
    optional: 'optional',
    use: 'Use my picture',
    invalid: 'Add a picture name and choose an emoji.',
    hook: 'Hook a memory to it',
    hookHint:
      'Give your picture a fixed spot in a room, a specific time, and an action connected to your memory.',
    text: 'What I want to remember',
    textPlaceholder: 'Bring my notebook tomorrow',
    scene: 'My vivid connection',
    scenePlaceholder: 'Tomorrow at 8 a.m., beside my bedroom door, I tie my memory to this object…',
    idea: 'Suggest a scene',
    apply: 'Keep this connection',
    kept: 'Connection added to your alphabet.',
    clear: 'Clear connection',
    undo: 'Undo clear',
    required: 'Add what you want to remember and a connection.',
    example: (name: string, text: string) =>
      `Tomorrow at 8 a.m., picture ${name} beside your bedroom door. Tie a card reading “${text}” to it, then tug the card as you walk past.`,
  },
  es: {
    custom: 'Crear tu propia imagen',
    edit: 'Editar tu imagen',
    hint: 'Elige una persona, lugar u objeto que conozcas bien.',
    name: 'Nombre de la imagen',
    namePlaceholder: 'Mi abuela, una bicicleta roja…',
    emoji: 'Emoji',
    why: 'Por qué encaja con el símbolo',
    whyPlaceholder: 'Se parece, suena parecido o tiene un significado para mí.',
    optional: 'opcional',
    use: 'Usar mi imagen',
    invalid: 'Añade un nombre y elige un emoji.',
    hook: 'Conectar un recuerdo',
    hookHint:
      'Dale a tu imagen un lugar fijo en una habitación, una hora concreta y una acción relacionada con tu recuerdo.',
    text: 'Lo que quiero recordar',
    textPlaceholder: 'Llevar mi cuaderno mañana',
    scene: 'Mi conexión vívida',
    scenePlaceholder:
      'Mañana a las 8, junto a la puerta de mi dormitorio, ato mi recuerdo a este objeto…',
    idea: 'Sugerir una escena',
    apply: 'Guardar esta conexión',
    kept: 'Conexión añadida a tu alfabeto.',
    clear: 'Borrar conexión',
    undo: 'Deshacer',
    required: 'Añade lo que quieres recordar y una conexión.',
    example: (name: string, text: string) =>
      `Mañana a las 8 de la mañana, imagina ${name} junto a la puerta de tu dormitorio. Ata una tarjeta que diga «${text}» y tira de ella al pasar.`,
  },
  fr: {
    custom: 'Créer votre propre image',
    edit: 'Modifier votre image',
    hint: 'Choisissez une personne, un lieu ou un objet familier.',
    name: 'Nom de l’image',
    namePlaceholder: 'Ma grand-mère, un vélo rouge…',
    emoji: 'Emoji',
    why: 'Son lien avec ce symbole',
    whyPlaceholder: 'Une forme, un son ou une signification personnelle.',
    optional: 'facultatif',
    use: 'Utiliser mon image',
    invalid: 'Ajoutez un nom et choisissez un emoji.',
    hook: 'Y accrocher un souvenir',
    hookHint:
      'Donnez à votre image une place fixe dans une pièce, une heure précise et une action liée à votre souvenir.',
    text: 'Ce que je veux retenir',
    textPlaceholder: 'Apporter mon carnet demain',
    scene: 'Mon lien imagé',
    scenePlaceholder:
      'Demain à 8 h, près de la porte de ma chambre, j’attache mon souvenir à cet objet…',
    idea: 'Proposer une scène',
    apply: 'Garder ce lien',
    kept: 'Lien ajouté à votre alphabet.',
    clear: 'Effacer le lien',
    undo: 'Annuler',
    required: 'Ajoutez ce que vous voulez retenir et un lien.',
    example: (name: string, text: string) =>
      `Demain à 8 h, imaginez ${name} près de la porte de votre chambre. Attachez-y une carte portant l’inscription «${text}», puis tirez dessus en passant.`,
  },
  ar: {
    custom: 'اصنع صورتك الخاصة',
    edit: 'عدّل صورتك',
    hint: 'اختر شخصًا أو مكانًا أو شيئًا تعرفه جيدًا.',
    name: 'اسم الصورة',
    namePlaceholder: 'جدتي، دراجة حمراء…',
    emoji: 'رمز تعبيري',
    why: 'لماذا تناسب هذا الرمز',
    whyPlaceholder: 'تشبه شكله أو صوته أو ترتبط بذكرى شخصية.',
    optional: 'اختياري',
    use: 'استخدم صورتي',
    invalid: 'أضف اسمًا للصورة واختر رمزًا تعبيريًا.',
    hook: 'اربط بها ما تريد تذكره',
    hookHint: 'اختر لصورتك مكانًا ثابتًا في غرفة ووقتًا محددًا، ثم اربطها بما تريد تذكره من خلال فعل.',
    text: 'ما أريد تذكره',
    textPlaceholder: 'إحضار دفتري غدًا',
    scene: 'الرابط في خيالي',
    scenePlaceholder: 'غدًا الساعة الثامنة صباحًا، بجوار باب غرفتي، أربط ما أريد تذكره بهذا الشيء…',
    idea: 'اقترح مشهدًا',
    apply: 'احتفظ بهذا الرابط',
    kept: 'أُضيف الرابط إلى أبجديتك.',
    clear: 'مسح الرابط',
    undo: 'تراجع عن المسح',
    required: 'أضف ما تريد تذكره والرابط الذي تخيلته.',
    example: (name: string, text: string) =>
      `غدًا الساعة الثامنة صباحًا، تخيّل ${name} بجوار باب غرفتك. اربط به بطاقة مكتوبًا عليها «${text}»، ثم شدّ البطاقة وأنت تمر بجواره.`,
  },
} as const;

const EMOJI_CHOICES = ['🌟', '🧑‍🚀', '🐈', '🌳', '🚲', '🏡', '🎸', '☕', '🍎', '⚽', '🦋', '💎'];

export interface PersonalPegEditorProps {
  peg: Peg;
  chosen?: PegOption | undefined;
  onChoose: (pegId: string, optionId: string) => void;
  hook?: MemoryAlphabetHook | undefined;
  onSaveHook?: ((pegId: string, hook: MemoryAlphabetHook) => void) | undefined;
  onClearHook?: ((pegId: string) => void) | undefined;
}

export function PersonalPegEditor({
  peg,
  chosen,
  onChoose,
  hook,
  onSaveHook,
  onClearHook,
}: PersonalPegEditorProps) {
  const locale = useMemoryAlphabetLocale();
  const words = WORDS[locale.language];
  const formId = useId();
  const custom = chosen?.system === 'personal' ? chosen : undefined;
  const [open, setOpen] = useState(Boolean(custom));
  const [name, setName] = useState(custom?.name ?? '');
  const [emoji, setEmoji] = useState(custom?.emoji ?? '🌟');
  const [why, setWhy] = useState(custom?.why ?? '');
  const [error, setError] = useState('');
  const identity = `${peg.id}:${custom?.id ?? ''}`;
  const [seenIdentity, setSeenIdentity] = useState(identity);
  if (identity !== seenIdentity) {
    setSeenIdentity(identity);
    setName(custom?.name ?? '');
    setEmoji(custom?.emoji ?? '🌟');
    setWhy(custom?.why ?? '');
    setOpen(Boolean(custom));
    setError('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = encodeMemoryAlphabetPersonal(peg.id, { name, emoji, why });
    if (!id) {
      setError(words.invalid);
      return;
    }
    setError('');
    onChoose(peg.id, id);
  }

  return (
    <div className="peg-personal" lang={locale.language}>
      <button
        tabIndex={0}
        type="button"
        className="peg-personal__toggle"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={`${formId}-picture`}
      >
        <PencilIcon size={16} aria-hidden />
        <span>{custom ? words.edit : words.custom}</span>
        <ChevronDownIcon
          size={16}
          aria-hidden
          className={open ? 'peg-personal__chevron--open' : ''}
        />
      </button>
      {open && (
        <form id={`${formId}-picture`} className="peg-personal__form" onSubmit={submit}>
          <p className="peg-personal__hint">{words.hint}</p>
          <label htmlFor={`${formId}-name`}>{words.name}</label>
          <input
            id={`${formId}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={MEMORY_ALPHABET_PERSONAL_LIMITS.name}
            placeholder={words.namePlaceholder}
            autoComplete="off"
            dir="auto"
            required
          />
          <label htmlFor={`${formId}-emoji`}>{words.emoji}</label>
          <div className="peg-personal__emoji-line">
            <input
              id={`${formId}-emoji`}
              className="peg-personal__emoji-input"
              value={emoji}
              onChange={(event) => setEmoji(event.target.value)}
              maxLength={MEMORY_ALPHABET_PERSONAL_LIMITS.emoji}
              autoComplete="off"
              required
            />
            <span className="peg-personal__preview" dir="auto">
              {peg.symbol} <span aria-hidden>→</span> {name || emoji}
            </span>
          </div>
          <div className="peg-personal__emoji-options" aria-label={words.emoji}>
            {EMOJI_CHOICES.map((value) => (
              <button
                tabIndex={0}
                key={value}
                type="button"
                onClick={() => setEmoji(value)}
                aria-label={`${words.emoji} ${value}`}
                aria-pressed={emoji === value}
              >
                {value}
              </button>
            ))}
          </div>
          <label htmlFor={`${formId}-why`}>
            {words.why} <span>({words.optional})</span>
          </label>
          <input
            id={`${formId}-why`}
            value={why}
            onChange={(event) => setWhy(event.target.value)}
            maxLength={MEMORY_ALPHABET_PERSONAL_LIMITS.why}
            placeholder={words.whyPlaceholder}
            dir="auto"
          />
          {error && (
            <p className="peg-personal__error" role="alert">
              {error}
            </p>
          )}
          <button tabIndex={0} className="peg-personal__primary" type="submit">
            <CheckIcon size={16} aria-hidden />
            {words.use}
          </button>
        </form>
      )}
      {chosen && onSaveHook && (
        <HookEditor
          key={peg.id}
          pegId={peg.id}
          chosen={chosen}
          hook={hook}
          onSaveHook={onSaveHook}
          onClearHook={onClearHook}
        />
      )}
    </div>
  );
}

function HookEditor({
  pegId,
  chosen,
  hook,
  onSaveHook,
  onClearHook,
}: {
  pegId: string;
  chosen: PegOption;
  hook?: MemoryAlphabetHook | undefined;
  onSaveHook: NonNullable<PersonalPegEditorProps['onSaveHook']>;
  onClearHook?: PersonalPegEditorProps['onClearHook'];
}) {
  const locale = useMemoryAlphabetLocale();
  const words = WORDS[locale.language];
  const formId = useId();
  const [text, setText] = useState(hook?.text ?? '');
  const [scene, setScene] = useState(hook?.scene ?? '');
  const [notice, setNotice] = useState('');
  const [removed, setRemoved] = useState<MemoryAlphabetHook>();
  const identity = JSON.stringify(hook);
  const [seenIdentity, setSeenIdentity] = useState(identity);
  if (identity !== seenIdentity) {
    setSeenIdentity(identity);
    setText(hook?.text ?? '');
    setScene(hook?.scene ?? '');
    if (hook) setRemoved(undefined);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim() || !scene.trim()) {
      setNotice(words.required);
      return;
    }
    onSaveHook(pegId, { text: text.trim(), scene: scene.trim() });
    setRemoved(undefined);
    setNotice(words.kept);
  }

  return (
    <form className="peg-hook" onSubmit={submit}>
      <h3>
        <Link2Icon size={17} aria-hidden />
        {words.hook}
      </h3>
      <p className="peg-personal__hint">{words.hookHint}</p>
      <label htmlFor={`${formId}-text`}>{words.text}</label>
      <input
        id={`${formId}-text`}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setNotice('');
        }}
        maxLength={120}
        placeholder={words.textPlaceholder}
        dir="auto"
        required
      />
      <label htmlFor={`${formId}-scene`}>{words.scene}</label>
      <PegRoomComposer
        name={chosen.name}
        memory={text}
        onCompose={(value) => {
          setScene(value);
          setNotice('');
        }}
      />
      <textarea
        id={`${formId}-scene`}
        value={scene}
        onChange={(event) => {
          setScene(event.target.value);
          setNotice('');
        }}
        maxLength={400}
        rows={3}
        placeholder={words.scenePlaceholder}
        dir="auto"
        required
      />
      <button
        tabIndex={0}
        type="button"
        className="peg-personal__suggest"
        disabled={!text.trim()}
        onClick={() => {
          setScene(words.example(chosen.name, text.trim()).slice(0, 400));
          setNotice('');
        }}
      >
        <SparklesIcon size={15} aria-hidden />
        {words.idea}
      </button>
      <div className="peg-hook__actions">
        <button tabIndex={0} type="submit" className="peg-personal__primary">
          <CheckIcon size={16} aria-hidden />
          {words.apply}
        </button>
        {hook && onClearHook && (
          <button
            tabIndex={0}
            type="button"
            className="peg-personal__text-button"
            onClick={() => {
              setRemoved(hook);
              onClearHook(pegId);
              setText('');
              setScene('');
              setNotice('');
            }}
          >
            {words.clear}
          </button>
        )}
      </div>
      {removed && (
        <button
          tabIndex={0}
          type="button"
          className="peg-personal__text-button"
          onClick={() => {
            onSaveHook(pegId, removed);
            setText(removed.text);
            setScene(removed.scene);
            setRemoved(undefined);
            setNotice(words.kept);
          }}
        >
          <Undo2Icon size={15} aria-hidden />
          {words.undo}
        </button>
      )}
      {notice && (
        <p className="peg-personal__notice" role="status">
          {notice}
        </p>
      )}
    </form>
  );
}
