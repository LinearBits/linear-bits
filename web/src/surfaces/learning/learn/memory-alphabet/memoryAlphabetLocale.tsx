import { createContext, useContext, type ReactNode } from 'react';
import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import type { PegSystem } from './pegs';

type PegKind = 'number' | 'letter';
type RailTab = 'build' | 'spell' | 'drill' | 'rules';

interface PegRuleText {
  title: string;
  detail: string;
}

interface PegRuleCueText extends PegRuleText {
  action: string;
}

export interface MemoryAlphabetLocaleStrings {
  language: MemoryAlphabetLanguage;
  direction: 'ltr' | 'rtl';
  properNameLanguage?: 'en';
  kind: Readonly<Record<PegKind, string>>;
  system: Readonly<Record<PegSystem, string>>;
  splitter: {
    label: string;
    value: (percent: number) => string;
  };
  board: {
    title: Readonly<Record<PegKind, string>>;
    chosenCount: (chosen: number, total: number) => string;
    tileLabel: (kind: string, label: string, chosen?: string) => string;
    chosen: string;
    fit: string;
  };
  inspector: {
    label: string;
    previous: string;
    next: string;
    position: (index: number, total: number) => string;
    surprise: string;
    surpriseLabel: (kind: string, symbol: string) => string;
    emptyTitle: string;
    emptyHint: (symbol: string) => string;
    clear: (symbol: string) => string;
    picturesFor: (kind: string, symbol: string) => string;
    optionLabel: (name: string, system: string) => string;
  };
  rail: {
    label: string;
    tab: Readonly<Record<RailTab, string>>;
    locked: (count: number) => string;
  };
  rules: {
    label: string;
    title: string;
    items: readonly [PegRuleText, PegRuleText, PegRuleText, PegRuleText, PegRuleText];
    progress: (chosen: number, total: number) => string;
    cue: {
      start: PegRuleCueText;
      unlock: (remaining: number) => PegRuleCueText;
      practice: (chosen: number) => PegRuleCueText;
      complete: PegRuleCueText;
    };
  };
  speller: {
    label: string;
    inputLabel: string;
    placeholder: string;
    space: string;
    picture: (character: string, name: string) => string;
    missingPicture: (character: string) => string;
    missing: (count: number) => string;
    complete: string;
    empty: string;
  };
  drill: {
    label: string;
    locked: (count: number) => string;
    intro: (count: number) => string;
    start: string;
    score: (right: number, asked: number) => string;
    right: string;
    streak: string;
    best: (best: number) => string;
    reset: string;
    picturePrompt: readonly [before: string, after: string];
    pegPrompt: string;
    pictureGroup: (symbol: string) => string;
    pegGroup: string;
    pegChoice: (symbol: string) => string;
    verdict: (correct: boolean, symbol: string, name: string) => string;
    next: string;
  };
}

const STRINGS = {
  en: {
    language: 'en',
    direction: 'ltr',
    kind: { number: 'Number', letter: 'Letter' },
    system: {
      shape: 'Looks like',
      rhyme: 'Rhymes with',
      count: 'Comes in',
      initial: 'Starts with',
      personal: 'Personal connection',
    },
    splitter: {
      label: 'Resize the numbers and letters canvases',
      value: (percent) => `Numbers canvas ${percent}% of the height`,
    },
    board: {
      title: { number: 'Numbers 0–9', letter: 'Letters A–Z' },
      chosenCount: (chosen, total) => `${chosen} of ${total} chosen`,
      tileLabel: (kind, label, chosen) =>
        chosen
          ? `Change icon for ${kind} ${label}, currently ${chosen}`
          : `Choose an icon for ${kind} ${label}`,
      chosen: 'chosen',
      fit: 'Fit',
    },
    inspector: {
      label: 'Peg detail',
      previous: 'Previous peg',
      next: 'Next peg',
      position: (index, total) => `Peg ${index} of ${total}`,
      surprise: 'Surprise me',
      surpriseLabel: (kind, symbol) =>
        `Surprise me with a picture for ${kind.toLowerCase()} ${symbol}`,
      emptyTitle: 'Nothing chosen yet',
      emptyHint: (symbol) => `Choose the picture you will always use for ${symbol}.`,
      clear: (symbol) => `Clear the picture chosen for ${symbol}`,
      picturesFor: (kind, symbol) => `Pictures for ${kind.toLowerCase()} ${symbol}`,
      optionLabel: (name, system) => `${name} — ${system.toLowerCase()}`,
    },
    rail: {
      label: 'Alphabet tools',
      tab: { build: 'Build', spell: 'Spell', drill: 'Drill', rules: 'Rules' },
      locked: (count) => `Answer ${count} more ${count === 1 ? 'peg' : 'pegs'} to open the drill`,
    },
    rules: {
      label: 'Memory alphabet rules',
      title: 'Five rules that make it stick',
      items: [
        { title: 'One peg, one picture', detail: 'Keep the same image every time.' },
        { title: 'Trust the first flash', detail: 'Choose the picture you see fastest.' },
        { title: 'Put it in motion', detail: 'Give the image one clear action.' },
        { title: 'Turn up the strange', detail: 'Exaggerate size, color, or sound.' },
        { title: 'Test both ways', detail: 'Character to picture, then picture to character.' },
      ],
      progress: (chosen, total) => `${chosen} of ${total} pegs ready`,
      cue: {
        start: {
          title: 'Choose your first picture',
          detail: 'Start with the peg already open.',
          action: 'Start building',
        },
        unlock: (remaining) => ({
          title: `Choose ${remaining} more to unlock Drill`,
          detail: 'A four-picture set unlocks your first drill.',
          action: 'Continue building',
        }),
        practice: (chosen) => ({
          title: `${chosen} pictures are ready to drill`,
          detail: 'Recall them both ways before adding more.',
          action: 'Drill this set',
        }),
        complete: {
          title: 'Your full alphabet is ready',
          detail: 'Spell a word, then read the picture scene back.',
          action: 'Spell with it',
        },
      },
    },
    speller: {
      label: 'Spell a word in your pictures',
      inputLabel: 'Spell it out',
      placeholder: 'A name, a PIN, a date…',
      space: 'space',
      picture: (character, name) => `${character} is ${name}`,
      missingPicture: (character) => `${character} has no picture yet — choose one`,
      missing: (count) =>
        `${count} ${count === 1 ? 'picture' : 'pictures'} still missing — click a ? to fill it.`,
      complete: 'Every character has a picture. Read it back as one scene.',
      empty: 'Type a name or a number to see it in the pictures you picked.',
    },
    drill: {
      label: 'Drill',
      locked: (count) =>
        `Answer ${count} more ${count === 1 ? 'peg' : 'pegs'} and the drill opens.`,
      intro: (count) =>
        `${count} of your pictures are in play. Match pictures and characters both ways.`,
      start: 'Start drilling',
      score: (right, asked) => `${right} right of ${asked} asked`,
      right: 'right',
      streak: 'streak',
      best: (best) => `best ${best}`,
      reset: 'Start the drill again',
      picturePrompt: ['Which picture is ', '?'],
      pegPrompt: 'Which peg is this?',
      pictureGroup: (symbol) => `Pictures for ${symbol}`,
      pegGroup: 'Pegs to choose from',
      pegChoice: (symbol) => `Peg ${symbol}`,
      verdict: (correct, symbol, name) => `${correct ? 'Yes' : 'No'} — ${symbol} is ${name}.`,
      next: 'Next',
    },
  },
  es: {
    language: 'es',
    direction: 'ltr',
    properNameLanguage: 'en',
    kind: { number: 'Número', letter: 'Letra' },
    system: {
      shape: 'Se parece a',
      rhyme: 'Rima con',
      count: 'Viene en grupos de',
      initial: 'Empieza por',
      personal: 'Conexión personal',
    },
    splitter: {
      label: 'Ajustar los paneles de números y letras',
      value: (percent) => `El panel de números ocupa el ${percent} % de la altura`,
    },
    board: {
      title: { number: 'Números 0–9', letter: 'Letras A–Z' },
      chosenCount: (chosen, total) => `${chosen} de ${total} elegidos`,
      tileLabel: (kind, label, chosen) =>
        chosen
          ? `Cambiar el icono de ${kind.toLowerCase()} ${label}; actual: ${chosen}`
          : `Elegir un icono para ${kind.toLowerCase()} ${label}`,
      chosen: 'elegidos',
      fit: 'Ajustar',
    },
    inspector: {
      label: 'Detalle de la asociación',
      previous: 'Asociación anterior',
      next: 'Asociación siguiente',
      position: (index, total) => `Asociación ${index} de ${total}`,
      surprise: 'Sorpréndeme',
      surpriseLabel: (kind, symbol) =>
        `Elegir al azar una imagen para ${kind.toLowerCase()} ${symbol}`,
      emptyTitle: 'Aún no has elegido',
      emptyHint: (symbol) => `Elige la imagen que siempre usarás para ${symbol}.`,
      clear: (symbol) => `Quitar la imagen elegida para ${symbol}`,
      picturesFor: (kind, symbol) => `Imágenes para ${kind.toLowerCase()} ${symbol}`,
      optionLabel: (name, system) => `${name} — ${system.toLowerCase()}`,
    },
    rail: {
      label: 'Herramientas del alfabeto',
      tab: { build: 'Crear', spell: 'Formar', drill: 'Practicar', rules: 'Reglas' },
      locked: (count) =>
        `Elige ${count} ${count === 1 ? 'asociación más' : 'asociaciones más'} para abrir la práctica`,
    },
    rules: {
      label: 'Reglas del alfabeto de memoria',
      title: 'Cinco reglas para recordarlo',
      items: [
        { title: 'Un símbolo, una imagen', detail: 'Usa siempre la misma imagen.' },
        { title: 'Confía en la primera', detail: 'Elige la imagen que visualizas al instante.' },
        { title: 'Ponla en movimiento', detail: 'Dale a la imagen una acción clara.' },
        { title: 'Hazla extraordinaria', detail: 'Exagera el tamaño, el color o el sonido.' },
        {
          title: 'Practica en ambos sentidos',
          detail: 'Del símbolo a la imagen y de la imagen al símbolo.',
        },
      ],
      progress: (chosen, total) => `${chosen} de ${total} asociaciones listas`,
      cue: {
        start: {
          title: 'Elige tu primera imagen',
          detail: 'Empieza por la asociación que ya está abierta.',
          action: 'Empezar a crear',
        },
        unlock: (remaining) => ({
          title: `Elige ${remaining} ${remaining === 1 ? 'imagen más' : 'imágenes más'} para practicar`,
          detail: 'Un grupo de cuatro imágenes abre tu primera práctica.',
          action: 'Seguir creando',
        }),
        practice: (chosen) => ({
          title: `${chosen} imágenes listas para practicar`,
          detail: 'Recuerda cada una en ambos sentidos antes de añadir más.',
          action: 'Practicar este grupo',
        }),
        complete: {
          title: 'Tu alfabeto completo está listo',
          detail: 'Forma una palabra y vuelve a leer la escena de imágenes.',
          action: 'Formar una palabra',
        },
      },
    },
    speller: {
      label: 'Formar una palabra con tus imágenes',
      inputLabel: 'Escríbelo',
      placeholder: 'Un nombre, un PIN, una fecha…',
      space: 'espacio',
      picture: (character, name) => `${character} es ${name}`,
      missingPicture: (character) => `${character} aún no tiene imagen; elige una`,
      missing: (count) =>
        count === 1
          ? 'Falta 1 imagen; pulsa ? para completarla.'
          : `Faltan ${count} imágenes; pulsa ? para completarlas.`,
      complete: 'Cada carácter tiene una imagen. Léelos como una sola escena.',
      empty: 'Escribe un nombre o un número para verlo con tus imágenes.',
    },
    drill: {
      label: 'Práctica',
      locked: (count) =>
        `Elige ${count} ${count === 1 ? 'asociación más' : 'asociaciones más'} para abrir la práctica.`,
      intro: (count) => `${count} de tus imágenes están en juego. Relaciónalas en ambos sentidos.`,
      start: 'Empezar',
      score: (right, asked) => `${right} aciertos de ${asked} preguntas`,
      right: 'aciertos',
      streak: 'racha',
      best: (best) => `mejor ${best}`,
      reset: 'Reiniciar la práctica',
      picturePrompt: ['¿Qué imagen corresponde a ', '?'],
      pegPrompt: '¿Qué asociación es esta?',
      pictureGroup: (symbol) => `Imágenes para ${symbol}`,
      pegGroup: 'Asociaciones para elegir',
      pegChoice: (symbol) => `Asociación ${symbol}`,
      verdict: (correct, symbol, name) =>
        `${correct ? 'Sí' : 'No'} — ${symbol} corresponde a ${name}.`,
      next: 'Siguiente',
    },
  },
  fr: {
    language: 'fr',
    direction: 'ltr',
    properNameLanguage: 'en',
    kind: { number: 'Nombre', letter: 'Lettre' },
    system: {
      shape: 'Ressemble à',
      rhyme: 'Rime avec',
      count: 'Existe par',
      initial: 'Commence par',
      personal: 'Lien personnel',
    },
    splitter: {
      label: 'Redimensionner les panneaux des nombres et des lettres',
      value: (percent) => `Le panneau des nombres occupe ${percent} % de la hauteur`,
    },
    board: {
      title: { number: 'Nombres 0–9', letter: 'Lettres A–Z' },
      chosenCount: (chosen, total) => `${chosen} sur ${total} choisis`,
      tileLabel: (kind, label, chosen) =>
        chosen
          ? `Changer l’icône de ${kind.toLowerCase()} ${label}, actuellement ${chosen}`
          : `Choisir une icône pour ${kind.toLowerCase()} ${label}`,
      chosen: 'choisis',
      fit: 'Ajuster',
    },
    inspector: {
      label: 'Détail du repère',
      previous: 'Repère précédent',
      next: 'Repère suivant',
      position: (index, total) => `Repère ${index} sur ${total}`,
      surprise: 'Au hasard',
      surpriseLabel: (kind, symbol) =>
        `Choisir une image au hasard pour ${kind.toLowerCase()} ${symbol}`,
      emptyTitle: 'Aucun choix',
      emptyHint: (symbol) => `Choisissez l’image que vous utiliserez toujours pour ${symbol}.`,
      clear: (symbol) => `Effacer l’image choisie pour ${symbol}`,
      picturesFor: (kind, symbol) => `Images pour ${kind.toLowerCase()} ${symbol}`,
      optionLabel: (name, system) => `${name} — ${system.toLowerCase()}`,
    },
    rail: {
      label: 'Outils de l’alphabet',
      tab: { build: 'Créer', spell: 'Épeler', drill: 'S’entraîner', rules: 'Règles' },
      locked: (count) =>
        `Choisissez encore ${count} ${count === 1 ? 'repère' : 'repères'} pour ouvrir l’exercice`,
    },
    rules: {
      label: 'Règles de l’alphabet de mémoire',
      title: 'Cinq règles pour bien mémoriser',
      items: [
        { title: 'Un repère, une image', detail: 'Gardez toujours la même image.' },
        { title: 'Fiez-vous au premier déclic', detail: 'Choisissez l’image qui vient aussitôt.' },
        { title: 'Mettez-la en mouvement', detail: 'Donnez à l’image une action claire.' },
        { title: 'Rendez-la insolite', detail: 'Exagérez la taille, la couleur ou le son.' },
        {
          title: 'Testez dans les deux sens',
          detail: 'Du caractère à l’image, puis de l’image au caractère.',
        },
      ],
      progress: (chosen, total) => `${chosen} repères prêts sur ${total}`,
      cue: {
        start: {
          title: 'Choisissez votre première image',
          detail: 'Commencez par le repère déjà ouvert.',
          action: 'Commencer',
        },
        unlock: (remaining) => ({
          title: `Choisissez encore ${remaining} ${remaining === 1 ? 'image' : 'images'} pour vous entraîner`,
          detail: 'Quatre images suffisent pour ouvrir votre premier exercice.',
          action: 'Continuer',
        }),
        practice: (chosen) => ({
          title: `${chosen} images prêtes pour l’exercice`,
          detail: 'Retrouvez-les dans les deux sens avant d’en ajouter.',
          action: 'Tester cette série',
        }),
        complete: {
          title: 'Votre alphabet complet est prêt',
          detail: 'Épelez un mot, puis relisez la scène en images.',
          action: 'Épeler un mot',
        },
      },
    },
    speller: {
      label: 'Épeler un mot avec vos images',
      inputLabel: 'Épelez-le',
      placeholder: 'Un nom, un code, une date…',
      space: 'espace',
      picture: (character, name) => `${character} correspond à ${name}`,
      missingPicture: (character) => `${character} n’a pas encore d’image ; choisissez-en une`,
      missing: (count) =>
        `${count} ${count === 1 ? 'image manque' : 'images manquent'} ; cliquez sur ? pour compléter.`,
      complete: 'Chaque caractère a une image. Relisez-les comme une seule scène.',
      empty: 'Saisissez un nom ou un nombre pour le voir avec vos images.',
    },
    drill: {
      label: 'Exercice',
      locked: (count) =>
        `Choisissez encore ${count} ${count === 1 ? 'repère' : 'repères'} pour ouvrir l’exercice.`,
      intro: (count) => `${count} de vos images sont en jeu. Associez-les dans les deux sens.`,
      start: 'Commencer',
      score: (right, asked) => `${right} bonnes réponses sur ${asked} questions`,
      right: 'bonnes',
      streak: 'série',
      best: (best) => `record ${best}`,
      reset: 'Recommencer l’exercice',
      picturePrompt: ['Quelle image correspond à ', ' ?'],
      pegPrompt: 'Quel repère est-ce ?',
      pictureGroup: (symbol) => `Images pour ${symbol}`,
      pegGroup: 'Repères proposés',
      pegChoice: (symbol) => `Repère ${symbol}`,
      verdict: (correct, symbol, name) =>
        `${correct ? 'Oui' : 'Non'} — ${symbol} correspond à ${name}.`,
      next: 'Suivant',
    },
  },
  ar: {
    language: 'ar',
    direction: 'rtl',
    properNameLanguage: 'en',
    kind: { number: 'رقم', letter: 'حرف' },
    system: {
      shape: 'يشبه',
      rhyme: 'يقافي',
      count: 'يأتي بهذا العدد',
      initial: 'يبدأ بـ',
      personal: 'ارتباط شخصي',
    },
    splitter: {
      label: 'تغيير حجم لوحتي الأرقام والحروف',
      value: (percent) => `لوحة الأرقام تشغل ${percent}٪ من الارتفاع`,
    },
    board: {
      title: { number: 'الأرقام 0–9', letter: 'الحروف A–Z' },
      chosenCount: (chosen, total) => `تم اختيار ${chosen} من ${total}`,
      tileLabel: (kind, label, chosen) =>
        chosen
          ? `تغيير أيقونة ${kind} ${label}، الحالية ${chosen}`
          : `اختيار أيقونة لـ${kind} ${label}`,
      chosen: 'مختارة',
      fit: 'ملاءمة',
    },
    inspector: {
      label: 'تفاصيل رابط الذاكرة',
      previous: 'الرابط السابق',
      next: 'الرابط التالي',
      position: (index, total) => `الرابط ${index} من ${total}`,
      surprise: 'فاجئني',
      surpriseLabel: (kind, symbol) => `اختيار صورة عشوائية لـ${kind} ${symbol}`,
      emptyTitle: 'لم تختر بعد',
      emptyHint: (symbol) => `اختر الصورة التي ستستخدمها دائمًا للرمز ${symbol}.`,
      clear: (symbol) => `إزالة الصورة المختارة للرمز ${symbol}`,
      picturesFor: (kind, symbol) => `صور لـ${kind} ${symbol}`,
      optionLabel: (name, system) => `${name} — ${system}`,
    },
    rail: {
      label: 'أدوات الأبجدية',
      tab: { build: 'بناء', spell: 'تهجئة', drill: 'تدريب', rules: 'قواعد' },
      locked: (count) =>
        count === 1
          ? 'اختر رابطًا آخر لفتح التدريب'
          : count === 2
            ? 'اختر رابطين آخرين لفتح التدريب'
            : `اختر ${count} روابط أخرى لفتح التدريب`,
    },
    rules: {
      label: 'قواعد أبجدية الذاكرة',
      title: 'خمس قواعد تثبّت الصور',
      items: [
        { title: 'رابط واحد، صورة واحدة', detail: 'استخدم الصورة نفسها في كل مرة.' },
        { title: 'ثق بأول صورة', detail: 'اختر الصورة التي تراها فورًا.' },
        { title: 'حرّكها', detail: 'اجعل للصورة حركة واضحة.' },
        { title: 'اجعلها غريبة', detail: 'بالغ في الحجم أو اللون أو الصوت.' },
        { title: 'اختبر الاتجاهين', detail: 'من الرمز إلى الصورة، ثم من الصورة إلى الرمز.' },
      ],
      progress: (chosen, total) => {
        if (chosen === 0) return `لا روابط جاهزة من أصل ${total}`;
        if (chosen === 1) return `رابط واحد جاهز من أصل ${total}`;
        if (chosen === 2) return `رابطان جاهزان من أصل ${total}`;
        if (chosen <= 10) return `${chosen} روابط جاهزة من أصل ${total}`;
        return `${chosen} رابطًا جاهزًا من أصل ${total}`;
      },
      cue: {
        start: {
          title: 'اختر صورتك الأولى',
          detail: 'ابدأ بالرابط المفتوح الآن.',
          action: 'ابدأ البناء',
        },
        unlock: (remaining) => ({
          title:
            remaining === 1
              ? 'اختر صورة أخرى لفتح التدريب'
              : remaining === 2
                ? 'اختر صورتين أخريين لفتح التدريب'
                : `اختر ${remaining} صور أخرى لفتح التدريب`,
          detail: 'أربع صور تفتح لك أول تدريب.',
          action: 'تابع البناء',
        }),
        practice: () => ({
          title: 'صورك جاهزة للتدريب',
          detail: 'اختبر الروابط في الاتجاهين قبل إضافة المزيد.',
          action: 'درّب هذه المجموعة',
        }),
        complete: {
          title: 'أبجديتك كاملة وجاهزة',
          detail: 'هجّئ كلمة، ثم استرجع مشهد الصور.',
          action: 'هجّئ كلمة',
        },
      },
    },
    speller: {
      label: 'تهجئة كلمة بصورك',
      inputLabel: 'اكتبها',
      placeholder: 'اسم، رمز، تاريخ…',
      space: 'مسافة',
      picture: (character, name) => `${character} هو ${name}`,
      missingPicture: (character) => `${character} بلا صورة بعد؛ اختر صورة`,
      missing: (count) =>
        count === 1
          ? 'تنقص صورة واحدة؛ اضغط ? لإضافتها.'
          : count === 2
            ? 'تنقص صورتان؛ اضغط ? لإضافتهما.'
            : `تنقص ${count} صور؛ اضغط ? لإضافتها.`,
      complete: 'لكل رمز صورة. اقرأها كمشهد واحد.',
      empty: 'اكتب اسمًا أو رقمًا لعرضه بصورك.',
    },
    drill: {
      label: 'تدريب',
      locked: (count) =>
        count === 1
          ? 'اختر رابطًا آخر لفتح التدريب.'
          : count === 2
            ? 'اختر رابطين آخرين لفتح التدريب.'
            : `اختر ${count} روابط أخرى لفتح التدريب.`,
      intro: (count) => `${count} من صورك في التدريب. طابق الصور والرموز في الاتجاهين.`,
      start: 'ابدأ التدريب',
      score: (right, asked) => `${right} إجابات صحيحة من ${asked}`,
      right: 'صحيحة',
      streak: 'متتالية',
      best: (best) => `الأفضل ${best}`,
      reset: 'بدء التدريب من جديد',
      picturePrompt: ['أي صورة تمثل ', '؟'],
      pegPrompt: 'ما رابط الذاكرة هذا؟',
      pictureGroup: (symbol) => `صور للرمز ${symbol}`,
      pegGroup: 'روابط للاختيار',
      pegChoice: (symbol) => `الرابط ${symbol}`,
      verdict: (correct, symbol, name) => `${correct ? 'نعم' : 'لا'} — الرمز ${symbol} هو ${name}.`,
      next: 'التالي',
    },
  },
} satisfies Record<MemoryAlphabetLanguage, MemoryAlphabetLocaleStrings>;

const MemoryAlphabetLocaleContext = createContext<MemoryAlphabetLocaleStrings>(STRINGS.en);

export function MemoryAlphabetLocaleProvider({
  language,
  children,
}: {
  language: MemoryAlphabetLanguage;
  children: ReactNode;
}) {
  return (
    <MemoryAlphabetLocaleContext.Provider value={STRINGS[language]}>
      {children}
    </MemoryAlphabetLocaleContext.Provider>
  );
}

export function useMemoryAlphabetLocale(): MemoryAlphabetLocaleStrings {
  return useContext(MemoryAlphabetLocaleContext);
}

export function memoryAlphabetStrings(
  language: MemoryAlphabetLanguage,
): MemoryAlphabetLocaleStrings {
  return STRINGS[language];
}
