import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';

export type HeartMoment = 'windup' | 'impact' | 'reveal';

type HeartStoryText = {
  title: string;
  explore: string;
  play: string;
  pause: string;
  moments: Record<HeartMoment, string>;
  narration: Record<HeartMoment, string>;
  props: string;
};

export const HEART_STORY_TEXT: Record<MemoryAlphabetLanguage, HeartStoryText> = {
  en: {
    title: 'The heart that had a spare',
    explore: 'Watch the Heart story',
    play: 'Replay the scene',
    pause: 'Pause the scene',
    moments: { windup: 'Wind up', impact: 'Crack!', reveal: 'A spare heart' },
    narration: {
      windup: 'Bruno heaves a huge hammer over his head. The giant heart waits on the workbench.',
      impact:
        'CRACK! The hammer hits the heart. It splits, and Bruno reels backward from the impact.',
      reveal:
        'A little golden heart springs out of the broken shell. Bruno has smashed a heart… and found its spare!',
    },
    props: 'One heart, its spare, and Bruno’s hammer.',
  },
  es: {
    title: 'El corazón que tenía un repuesto',
    explore: 'Ver la historia de Heart',
    play: 'Repetir la escena',
    pause: 'Pausar la escena',
    moments: { windup: 'Prepararse', impact: '¡Crac!', reveal: 'Un corazón de repuesto' },
    narration: {
      windup: 'Bruno levanta un martillo enorme. El corazón gigante espera en el banco de trabajo.',
      impact: '¡CRAC! El martillo parte el corazón. Bruno retrocede por el impacto.',
      reveal:
        'Un pequeño corazón dorado salta de la cáscara rota. ¡Bruno ha encontrado un corazón de repuesto!',
    },
    props: 'Un corazón, su repuesto y el martillo de Bruno.',
  },
  fr: {
    title: 'Le cœur qui avait un cœur de rechange',
    explore: 'Voir l’histoire de Heart',
    play: 'Rejouer la scène',
    pause: 'Mettre en pause',
    moments: { windup: 'Prendre son élan', impact: 'Crac !', reveal: 'Un cœur de rechange' },
    narration: {
      windup: 'Bruno soulève un énorme marteau. Le cœur géant attend sur l’établi.',
      impact: 'CRAC ! Le marteau fend le cœur. Bruno recule sous le choc.',
      reveal:
        'Un petit cœur doré jaillit de la coque brisée. Bruno a trouvé son cœur de rechange !',
    },
    props: 'Un cœur, son double et le marteau de Bruno.',
  },
  ar: {
    title: 'القلب الذي خبّأ قلبًا احتياطيًا',
    explore: 'شاهد حكاية القلب',
    play: 'أعد تشغيل المشهد',
    pause: 'أوقف المشهد مؤقتًا',
    moments: { windup: 'ارفع المطرقة', impact: 'طَراخ!', reveal: 'قلب احتياطي' },
    narration: {
      windup: 'يرفع برونو مطرقة هائلة فوق رأسه. ينتظر القلب العملاق على طاولة العمل.',
      impact: 'طَراخ! تضرب المطرقة القلب فينشقّ. يرتدّ برونو إلى الخلف من قوة الضربة.',
      reveal: 'يقفز قلب ذهبي صغير من القشرة المكسورة. حطّم برونو قلبًا… فعثر على قلبه الاحتياطي!',
    },
    props: 'قلب وقلبه الاحتياطي ومطرقة برونو.',
  },
};
