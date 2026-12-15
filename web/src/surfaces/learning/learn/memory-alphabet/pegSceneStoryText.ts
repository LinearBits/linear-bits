import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import { HEART_STORY_TEXT } from './pegHeartStory';
import { pegSceneCharacter } from './PegSceneCast';
import { PEG_SCENE_STORIES, type SceneAction, type SceneMoment } from './pegSceneStories';
import { memoryHouseAddress, memoryHouseAddressLabel } from './memoryHouseModel';
import type { PegOption } from './pegs';

const ACTION_COPY: Record<SceneAction, { label: string; impact: string }> = {
  smash: {
    label: 'Crack!',
    impact: 'CRACK! The surface cracks and {actor} recoils from the impact.',
  },
  pop: { label: 'Pop!', impact: 'POP! The surface bursts open and {actor} jumps backward.' },
  squeeze: {
    label: 'Squeeze!',
    impact: 'SQUISH! The middle compresses, the contents surge upward, and {actor} staggers back.',
  },
  spin: {
    label: 'Whirl!',
    impact:
      'WHIRR! The picture spins, the room seems to tilt, and {actor} hangs on with all their strength.',
  },
  pull: {
    label: 'Heave!',
    impact: 'HEAVE! The rope snaps taut. The object shifts and {actor} slides backward.',
  },
  stamp: {
    label: 'Thump!',
    impact: 'THUMP! The picture hits the work pad, leaving a mark as {actor} bounces back.',
  },
  launch: {
    label: 'Liftoff!',
    impact: 'WHOOSH! The picture lifts off and its taut tether pulls {actor} into the air.',
  },
  blast: {
    label: 'Blast!',
    impact: 'BOOM! A powerful wave blasts across the room and knocks {actor} off balance.',
  },
  portal: {
    label: 'Open!',
    impact: 'CREAK! The opening widens. The object trembles inside and {actor} jumps back.',
  },
  tickle: {
    label: 'Achoo!',
    impact:
      'ACHOO! A feather sets off a laughing shiver. {actor} ducks away from the sudden reaction.',
  },
  bounce: {
    label: 'Boing!',
    impact: 'BOING! The spring rebounds. The picture leaps upward and {actor} loses balance.',
  },
  beam: {
    label: 'Flash!',
    impact:
      'FLASH! A bright beam sweeps through the picture. {actor} recoils from its own enormous shadow.',
  },
  stretch: {
    label: 'Stretch!',
    impact:
      'TWANG! The picture stretches under tension while {actor} leans back with all their weight.',
  },
  spill: {
    label: 'Splash!',
    impact:
      'SPLASH! The picture tips sideways and its contents spill across the floor. {actor} slips backward.',
  },
  fold: {
    label: 'Fold!',
    impact:
      'FWOOP! A sharp fold squeezes the picture together. {actor} recoils as the crease springs back.',
  },
};

const OBJECT_OUTCOMES: Record<SceneAction, string> = {
  smash:
    'A miniature version of the {object} springs from the crack. {actor} recoils: the giant had a spare inside!',
  pop: 'The {object} bursts open and a tiny version pops out. {actor} ducks away from the sudden rebound.',
  squeeze:
    'A tiny version of the {object} squeezes out of the giant. {actor} staggers under the pressure.',
  spin: 'A little copy of the {object} whirls around the giant. {actor} hangs on, dizzy from the impossible orbit.',
  pull: 'A smaller {object} follows the giant. {actor} slides backward, still gripping the taut rope.',
  stamp:
    'A little copy of the {object} lands beside the giant with a second thump. {actor} bounces back from the double impact.',
  launch:
    'A tiny {object} follows the giant into the air. {actor} dangles from the tether, desperately hanging on.',
  blast:
    'The blast shakes a miniature {object} loose. {actor} leans away from the force, wide-eyed.',
  portal:
    'Inside the {object} is another, smaller version of itself. {actor} recoils from the impossible opening.',
  tickle:
    'The {object} shudders so hard that a tiny copy shakes loose. {actor} ducks away, startled.',
  bounce:
    'A little {object} rebounds beside the giant. {actor} wobbles as the two sizes bounce together.',
  beam: 'A tiny {object} appears in the bright beam beside the giant. {actor} recoils from the sudden flash.',
  stretch:
    'The stretched {object} releases a miniature copy. {actor} leans backward, struggling to keep hold.',
  spill:
    'A tiny {object} tumbles out of the tipped giant. {actor} slips backward as the little copy lands.',
  fold: 'A miniature {object} unfolds from the giant crease. {actor} pulls back as it springs open.',
};

const COUNT_OUTCOMES: Record<SceneAction, string> = {
  smash: 'The group cracks under the blow. {actor} recoils; its original count stays intact.',
  pop: 'The group jolts open with a pop. {actor} jumps back; its original count stays intact.',
  squeeze: 'The group bulges under pressure. {actor} staggers; its original count stays intact.',
  spin: 'The whole group tilts into a dizzy spin. {actor} hangs on; its original count stays intact.',
  pull: 'The group shifts under the taut rope. {actor} skids backward; its original count stays intact.',
  stamp: 'The whole group slams down. {actor} bounces back; its original count stays intact.',
  launch:
    'The group floats above its place. {actor} dangles from the tether; its original count stays intact.',
  blast: 'The group rocks in the blast. {actor} leans away; its original count stays intact.',
  portal: 'The group opens with a creak. {actor} recoils; its original count stays intact.',
  tickle: 'The whole group shudders. {actor} ducks away; its original count stays intact.',
  bounce: 'The group rebounds as one. {actor} wobbles; its original count stays intact.',
  beam: 'A flash lights the whole group. {actor} recoils; its original count stays intact.',
  stretch:
    'The group stretches under tension. {actor} leans back; its original count stays intact.',
  spill: 'The group tips sideways. {actor} slips backward; its original count stays intact.',
  fold: 'The whole group folds and springs back. {actor} recoils; its original count stays intact.',
};

const CONTROLS = {
  en: {
    explore: 'Watch the scene',
    ready: 'Get ready',
    impact: 'Action!',
    reveal: 'The reaction',
  },
  es: {
    explore: 'Ver la escena',
    ready: 'Prepararse',
    impact: '¡Acción!',
    reveal: 'La reacción',
  },
  fr: {
    explore: 'Voir la scène',
    ready: 'Se préparer',
    impact: 'Action !',
    reveal: 'La réaction',
  },
  ar: {
    explore: 'شاهد المشهد',
    ready: 'استعد',
    impact: 'الحركة!',
    reveal: 'رد الفعل',
  },
} as const;

export function pegSceneStoryText(option: PegOption, language: MemoryAlphabetLanguage) {
  if (option.emoji) return null;
  const address = memoryHouseAddressLabel(memoryHouseAddress(option), language);
  if (option.glyph === 'heart')
    return { ...HEART_STORY_TEXT[language], props: address, proseLanguage: language };
  const [action, setup] = PEG_SCENE_STORIES[option.glyph];
  const counted =
    option.system === 'count' || /^(moon-diner|undersea-heist|cloud-circus)-/.test(option.glyph);
  const payoff = counted ? COUNT_OUTCOMES[action] : OBJECT_OUTCOMES[action];
  const cast = pegSceneCharacter(option.glyph);
  const actor = cast[0]!.toUpperCase() + cast.slice(1);
  const replaceActor = (text: string) =>
    text.replaceAll('{actor}', actor).replaceAll('{object}', option.name.toLowerCase());
  const controls = CONTROLS[language];
  const narration: Record<SceneMoment, string> = {
    windup: replaceActor(setup),
    impact: replaceActor(ACTION_COPY[action].impact),
    reveal: replaceActor(payoff),
  };
  return {
    title: `${option.name} · ${address}`,
    narration,
    proseLanguage: 'en' as const,
    explore: controls.explore,
    play: HEART_STORY_TEXT[language].play,
    pause: HEART_STORY_TEXT[language].pause,
    moments: {
      windup: controls.ready,
      impact: language === 'en' ? ACTION_COPY[action].label : controls.impact,
      reveal: controls.reveal,
    },
    props: address,
  };
}
