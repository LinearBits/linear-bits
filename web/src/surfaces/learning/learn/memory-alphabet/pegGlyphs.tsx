/**
 * Every picture the memory alphabet can offer, as one flat glyph registry.
 *
 * Lucide and authored illustrations share a 24×24 grid. The plate supplies
 * colored surfaces and scenery; familiar starter props have dedicated paint.
 *
 * `pegs.ts` refers to entries by id only; nothing outside this file knows which
 * half a glyph came from.
 */
import {
  AlarmClockIcon,
  AnchorIcon,
  AnvilIcon,
  AppleIcon,
  ArmchairIcon,
  AtomIcon,
  AxeIcon,
  BackpackIcon,
  BedIcon,
  BellIcon,
  BikeIcon,
  BombIcon,
  BookIcon,
  BoxIcon,
  BrainIcon,
  BrickWallIcon,
  BugIcon,
  Building2Icon,
  CakeIcon,
  CalendarIcon,
  CameraIcon,
  CandyIcon,
  CarIcon,
  CastleIcon,
  CatIcon,
  ChefHatIcon,
  CherryIcon,
  CircleHelpIcon,
  CircleIcon,
  CircleDashedIcon,
  CircleDotIcon,
  Disc3Icon,
  FerrisWheelIcon,
  LifeBuoyIcon,
  CitrusIcon,
  CloudIcon,
  CloverIcon,
  CompassIcon,
  CroissantIcon,
  CrownIcon,
  DiamondIcon,
  Dice1Icon,
  Dice2Icon,
  Dice3Icon,
  Dice4Icon,
  Dice5Icon,
  Dice6Icon,
  DnaIcon,
  DogIcon,
  DonutIcon,
  DoorOpenIcon,
  DrumIcon,
  DumbbellIcon,
  EarIcon,
  EarthIcon,
  EclipseIcon,
  EggIcon,
  EggFriedIcon,
  EraserIcon,
  EyeIcon,
  FanIcon,
  FeatherIcon,
  FingerprintIcon,
  FishIcon,
  FlagIcon,
  FlameIcon,
  FlameKindlingIcon,
  FlashlightIcon,
  FlowerIcon,
  FootprintsIcon,
  Gamepad2Icon,
  GavelIcon,
  GemIcon,
  GhostIcon,
  GiftIcon,
  GlassesIcon,
  GlobeIcon,
  GrapeIcon,
  GuitarIcon,
  HammerIcon,
  HandIcon,
  HandshakeIcon,
  HardHatIcon,
  HeadphonesIcon,
  HeartIcon,
  HexagonIcon,
  HourglassIcon,
  HouseIcon,
  IceCreamConeIcon,
  IdCardIcon,
  InfinityIcon as InfinityGlyph,
  JapaneseYenIcon,
  JoystickIcon,
  KeyIcon,
  KeyboardIcon,
  LampIcon,
  LeafIcon,
  LightbulbIcon,
  LinkIcon,
  LockIcon,
  LockOpenIcon,
  LollipopIcon,
  LuggageIcon,
  MagnetIcon,
  MailboxIcon,
  MedalIcon,
  MicIcon,
  MoonIcon,
  MountainIcon,
  NavigationIcon,
  NewspaperIcon,
  NotebookIcon,
  NutIcon,
  OctagonIcon,
  OrbitIcon,
  OrigamiIcon,
  PaletteIcon,
  PencilIcon,
  PentagonIcon,
  PianoIcon,
  PinIcon,
  PipetteIcon,
  PizzaIcon,
  PlaneIcon,
  PopcornIcon,
  PrinterIcon,
  PuzzleIcon,
  PyramidIcon,
  QrCodeIcon,
  QuoteIcon,
  RabbitIcon,
  RadioIcon,
  RainbowIcon,
  RibbonIcon,
  RockingChairIcon,
  RocketIcon,
  RulerIcon,
  SailboatIcon,
  ScanIcon,
  ScissorsIcon,
  SearchIcon,
  ShellIcon,
  ShieldIcon,
  ShovelIcon,
  SkullIcon,
  SnailIcon,
  SnowflakeIcon,
  SofaIcon,
  SquareIcon,
  StarIcon,
  SunIcon,
  SwordIcon,
  SyringeIcon,
  TelescopeIcon,
  TentIcon,
  TicketIcon,
  TornadoIcon,
  TowerControlIcon,
  TrainFrontIcon,
  TreeDeciduousIcon,
  TreePineIcon,
  TriangleIcon,
  TriangleAlertIcon,
  TrophyIcon,
  TurtleIcon,
  UmbrellaIcon,
  UniversityIcon,
  UnplugIcon,
  UsbIcon,
  UtensilsIcon,
  VaultIcon,
  VenetianMaskIcon,
  VideotapeIcon,
  VolleyballIcon,
  WalletIcon,
  WandIcon,
  WatchIcon,
  WavesIcon,
  WheatIcon,
  WineIcon,
  WrenchIcon,
  XIcon,
  ZapIcon,
  ZoomInIcon,
  createLucideIcon,
  type LucideIcon,
} from 'lucide-react';
import { TwinTyaSubject } from './TwinTyaSubject';
import { EXTRA_PEG_GLYPHS } from './pegExtraGlyphs';
import { STORY_PEG_GLYPHS } from './pegStoryGlyphs';
import { SPATIAL_PEG_GLYPHS } from './pegSpatialGlyphs';
import { TANGIBLE_PEG_GLYPHS } from './pegTangibleGlyphs';

/* ── Nouns Lucide has no icon for ──────────────────────────────────────────
   Drawn on Lucide's own 24×24 / stroke-2 / round-cap grid so they sit beside
   the imported glyphs without reading as a second icon set. Stroke only — a
   filled shape here would out-weigh every Lucide neighbour on the same card. */

const Candle = createLucideIcon('peg-candle', [
  ['path', { d: 'M9 21V11a3 3 0 0 1 6 0v10', key: 'body' }],
  ['path', { d: 'M6.5 21h11', key: 'dish' }],
  [
    'path',
    {
      d: 'M12 8.2c1.7-1.2 2.1-2.4 1.3-3.8C12.9 3.6 12.4 3 12 2c-.4 1-.9 1.6-1.3 2.4-.8 1.4-.4 2.6 1.3 3.8Z',
      key: 'flame',
    },
  ],
]);

const Swan = createLucideIcon('peg-swan', [
  [
    'path',
    { d: 'M3 18.5c2.4 1.6 5 2.4 7.8 2.4 5 0 8.4-3 8.4-7 0-2.2-1.4-3.7-3.3-3.7', key: 'body' },
  ],
  [
    'path',
    { d: 'M15.9 10.2c0-3.2-1.3-5.7-3.9-5.7-1.7 0-2.9 1.1-2.9 2.7 0 1.2.8 2 2 2', key: 'neck' },
  ],
  ['path', { d: 'm9.3 7.4-2.4-.9', key: 'beak' }],
  ['path', { d: 'M8.2 15.2c1.7 1.7 3.8 2.3 6.2 1.8', key: 'wing' }],
]);

const Shoe = createLucideIcon('peg-shoe', [
  [
    'path',
    {
      d: 'M2 17.3h16.6c2 0 3.4-.9 3.4-2.3 0-1.3-1.2-2-2.8-2.5l-5-1.6L11.6 7H8v4.5H2Z',
      key: 'upper',
    },
  ],
  ['path', { d: 'M2 17.3V20h20v-2.7', key: 'sole' }],
  ['path', { d: 'm9.6 11.7 2.2 1', key: 'lace-a' }],
  ['path', { d: 'm10.4 9.3 2.4 1.2', key: 'lace-b' }],
]);

const Hook = createLucideIcon('peg-hook', [
  ['path', { d: 'M12 3.5v8.7a4.2 4.2 0 0 1-8.4 0', key: 'shank' }],
  ['path', { d: 'm3.6 12.2-1.8 2.2', key: 'barb-a' }],
  ['path', { d: 'm3.6 12.2 2.2 1.6', key: 'barb-b' }],
  ['path', { d: 'M9 3.5h6', key: 'eye' }],
]);

const Snowman = createLucideIcon('peg-snowman', [
  ['circle', { cx: '12', cy: '7.5', r: '3', key: 'head' }],
  ['circle', { cx: '12', cy: '16', r: '5.4', key: 'belly' }],
  ['path', { d: 'M9 4.4h6', key: 'brim' }],
  ['path', { d: 'M10.4 4.4V2.2h3.2v2.2', key: 'hat' }],
  ['path', { d: 'M6.8 13.4 3.2 11.4', key: 'arm-l' }],
  ['path', { d: 'm17.2 13.4 3.6-2', key: 'arm-r' }],
]);

const Gate = createLucideIcon('peg-gate', [
  ['path', { d: 'M4 4v16', key: 'post-l' }],
  ['path', { d: 'M20 4v16', key: 'post-r' }],
  ['path', { d: 'M12 8v8', key: 'post-m' }],
  ['path', { d: 'M4 8h16', key: 'rail-a' }],
  ['path', { d: 'M4 12h16', key: 'rail-b' }],
  ['path', { d: 'M4 16h16', key: 'rail-c' }],
]);

const Balloon = createLucideIcon('peg-balloon', [
  [
    'path',
    {
      d: 'M12 3a6.2 6.2 0 0 1 6.2 6.2c0 3.7-3.5 6.8-6.2 8.2-2.7-1.4-6.2-4.5-6.2-8.2A6.2 6.2 0 0 1 12 3Z',
      key: 'body',
    },
  ],
  ['path', { d: 'M12 17.4c-1 1.2-.6 2.2.3 3 .9.8 1.3 1.6.7 3', key: 'string' }],
]);

const Igloo = createLucideIcon('peg-igloo', [
  ['path', { d: 'M2 18a10 10 0 0 1 20 0', key: 'dome' }],
  ['path', { d: 'M2 18h20', key: 'ground' }],
  ['path', { d: 'M9 18v-3.2a3 3 0 0 1 6 0V18', key: 'door' }],
  ['path', { d: 'M4.4 13.4h3.8', key: 'brick-l' }],
  ['path', { d: 'M15.8 13.4h3.8', key: 'brick-r' }],
  ['path', { d: 'M8.2 9.4h7.6', key: 'brick-t' }],
]);

const Jar = createLucideIcon('peg-jar', [
  ['path', { d: 'M8 2.8h8v3.4H8z', key: 'lid' }],
  ['path', { d: 'M6.8 6.2h10.4V18a3.2 3.2 0 0 1-3.2 3.2h-4A3.2 3.2 0 0 1 6.8 18Z', key: 'body' }],
  ['path', { d: 'M6.8 11h10.4', key: 'label' }],
]);

const Jellyfish = createLucideIcon('peg-jellyfish', [
  ['path', { d: 'M4 12.4a8 7.4 0 0 1 16 0z', key: 'bell' }],
  ['path', { d: 'M7.2 12.4c0 3-1 4.2-1 6.2', key: 'arm-a' }],
  ['path', { d: 'M10.6 12.4c0 3.6-1 5.2-.5 8.4', key: 'arm-b' }],
  ['path', { d: 'M13.4 12.4c0 3.6 1 5.2.5 8.4', key: 'arm-c' }],
  ['path', { d: 'M16.8 12.4c0 3 1 4.2 1 6.2', key: 'arm-d' }],
]);

const Kite = createLucideIcon('peg-kite', [
  ['path', { d: 'M12 2.2 20 9.4l-8 9.4-8-9.4z', key: 'sail' }],
  ['path', { d: 'M4 9.4h16', key: 'spar' }],
  ['path', { d: 'M12 2.2v16.6', key: 'spine' }],
  ['path', { d: 'M12 18.8c-1.7 1.2-.7 2.5.4 3', key: 'tail' }],
]);

const Nest = createLucideIcon('peg-nest', [
  ['path', { d: 'M3 13.4c0 4.2 4 6.4 9 6.4s9-2.2 9-6.4', key: 'bowl' }],
  ['path', { d: 'M3 13.4c2-1.7 5-2.5 9-2.5s7 .8 9 2.5', key: 'rim' }],
  ['ellipse', { cx: '9.8', cy: '9.4', rx: '2', ry: '2.6', key: 'egg-a' }],
  ['ellipse', { cx: '14.4', cy: '10', rx: '1.8', ry: '2.3', key: 'egg-b' }],
]);

const Octopus = createLucideIcon('peg-octopus', [
  ['path', { d: 'M6 12.6a6 6 0 0 1 12 0v1.8H6z', key: 'head' }],
  ['path', { d: 'M10 10.4h.01', key: 'eye-l' }],
  ['path', { d: 'M14 10.4h.01', key: 'eye-r' }],
  ['path', { d: 'M7 14.4c-1 2.2-2.7 2.9-4.2 2.7', key: 'arm-a' }],
  ['path', { d: 'M10 14.4c-.6 2.8-1.6 4.3-3 5.4', key: 'arm-b' }],
  ['path', { d: 'M14 14.4c.6 2.8 1.6 4.3 3 5.4', key: 'arm-c' }],
  ['path', { d: 'M17 14.4c1 2.2 2.7 2.9 4.2 2.7', key: 'arm-d' }],
]);

const Quill = createLucideIcon('peg-quill', [
  [
    'path',
    { d: 'M21 2.6c-6.7 0-12.2 4.7-13.6 11.2L6.6 18l4.1-1C17.1 15.2 21 9.5 21 2.6Z', key: 'vane' },
  ],
  ['path', { d: 'M15 8c-2.7 1.9-4.7 4.4-5.9 7.2', key: 'spine' }],
  ['path', { d: 'm6.6 18-3.3 3.3', key: 'nib' }],
]);

const Queen = createLucideIcon('peg-queen', [
  ['path', { d: 'm5 5.6 2.6 6.4h8.8L19 5.6l-3.5 2.8L12 2.8 8.5 8.4z', key: 'crown' }],
  ['path', { d: 'M7.6 12c0 3.2-.6 5.2-1.6 6.8h12c-1-1.6-1.6-3.6-1.6-6.8', key: 'body' }],
  ['path', { d: 'M5 21.2h14', key: 'base' }],
]);

const Ufo = createLucideIcon('peg-ufo', [
  [
    'path',
    {
      d: 'M2.6 13.2c0-1.8 4.2-3.2 9.4-3.2s9.4 1.4 9.4 3.2-4.2 3.2-9.4 3.2-9.4-1.4-9.4-3.2Z',
      key: 'saucer',
    },
  ],
  ['path', { d: 'M8 10.6a4 4 0 0 1 8 0', key: 'dome' }],
  ['path', { d: 'M7.6 13.6h.01', key: 'light-a' }],
  ['path', { d: 'M12 14h.01', key: 'light-b' }],
  ['path', { d: 'M16.4 13.6h.01', key: 'light-c' }],
  ['path', { d: 'm9 16.2-3 5', key: 'beam-l' }],
  ['path', { d: 'm15 16.2 3 5', key: 'beam-r' }],
]);

const Volcano = createLucideIcon('peg-volcano', [
  ['path', { d: 'M2 20h20L15.6 9.4H8.4z', key: 'cone' }],
  ['path', { d: 'M8.4 9.4h7.2', key: 'crater' }],
  ['path', { d: 'M10.2 6.4c0-1.5 1.4-1.7 1.4-3.2', key: 'smoke-a' }],
  ['path', { d: 'M14 6.4c0-1.7-1.6-2.1-1.2-3.8', key: 'smoke-b' }],
]);

const Whale = createLucideIcon('peg-whale', [
  ['path', { d: 'M2 13c0-3.4 3.6-6.2 8-6.2 3.5 0 6.6 1.8 7.8 4.4', key: 'back' }],
  ['path', { d: 'M2 13c0 3.1 2.7 5.2 6.2 5.2h5.9c2.9 0 5.2-1.7 5.8-4.2', key: 'belly' }],
  ['path', { d: 'm19.6 14.2 2.4 2.9-.4-6.8-2.1 1.9', key: 'tail' }],
  ['path', { d: 'M7.6 6.2c.2-1.7 1.4-2.7 2.7-2.7', key: 'spout' }],
  ['path', { d: 'M6 12h.01', key: 'eye' }],
]);

const Xylophone = createLucideIcon('peg-xylophone', [
  ['path', { d: 'M3 5h18', key: 'bar-a' }],
  ['path', { d: 'M4 9.4h15', key: 'bar-b' }],
  ['path', { d: 'M5 13.8h12', key: 'bar-c' }],
  ['path', { d: 'M6 18.2h9', key: 'bar-d' }],
  ['circle', { cx: '17.6', cy: '15.6', r: '1.6', key: 'head' }],
  ['path', { d: 'm18.6 17 2.6 4', key: 'stick' }],
]);

const Yacht = createLucideIcon('peg-yacht', [
  ['path', { d: 'M2.8 17.6h18.4l-2.4 3.6H5.2z', key: 'hull' }],
  ['path', { d: 'M12.6 3v14.6', key: 'mast' }],
  ['path', { d: 'M12.6 5.6 18.6 16h-6z', key: 'main' }],
  ['path', { d: 'M11 6.6 6 16h5z', key: 'jib' }],
]);

const Yoyo = createLucideIcon('peg-yoyo', [
  ['circle', { cx: '12', cy: '15.4', r: '6', key: 'disc' }],
  ['circle', { cx: '12', cy: '15.4', r: '1.6', key: 'axle' }],
  ['path', { d: 'M12 13.8V3.2', key: 'string' }],
  ['path', { d: 'M9.4 3.2h5.2', key: 'finger' }],
]);

const Zipper = createLucideIcon('peg-zipper', [
  ['path', { d: 'M9 2.4v7.8', key: 'track-l' }],
  ['path', { d: 'M15 2.4v7.8', key: 'track-r' }],
  ['path', { d: 'M9 4h-2M9 6.6h-2M9 9.2h-2', key: 'teeth-l' }],
  ['path', { d: 'M15 4h2M15 6.6h2M15 9.2h2', key: 'teeth-r' }],
  ['path', { d: 'M8.6 10.2h6.8l-1.4 3.2h-4z', key: 'slider' }],
  ['path', { d: 'M12 13.4v8.2', key: 'pull' }],
]);

const Zeppelin = createLucideIcon('peg-zeppelin', [
  [
    'path',
    { d: 'M2 12c0-2.9 4.5-5.2 10-5.2s10 2.3 10 5.2-4.5 5.2-10 5.2S2 14.9 2 12Z', key: 'envelope' },
  ],
  ['path', { d: 'm20.6 9.6 1.8-2.2', key: 'fin-a' }],
  ['path', { d: 'm20.6 14.4 1.8 2.2', key: 'fin-b' }],
  ['path', { d: 'M9.8 17.2h4.4v2.6H9.8z', key: 'gondola' }],
]);

const Iron = createLucideIcon('peg-iron', [
  ['path', { d: 'M2.6 17.4h18.8c0-5-4-9-9-9H8.6a6 6 0 0 0-6 6z', key: 'body' }],
  ['path', { d: 'M2.6 17.4h18.8V20H2.6z', key: 'plate' }],
  ['path', { d: 'M8 8.4V7a2.6 2.6 0 0 1 2.6-2.6h5.8A2.6 2.6 0 0 1 19 7v1.4', key: 'handle' }],
]);

const Jet = createLucideIcon('peg-jet', [
  [
    'path',
    {
      d: 'M12 2.4c1.3 1.6 2 3.6 2 5.6v2.4l6.6 3.8v2.4L14 14.8v3.2l2.2 1.8v1.8L12 20.4l-4.2 1.2v-1.8l2.2-1.8v-3.2L3.4 16.6v-2.4L10 10.4V8c0-2 .7-4 2-5.6Z',
      key: 'plane',
    },
  ],
]);

const Pumpkin = createLucideIcon('peg-pumpkin', [
  [
    'path',
    { d: 'M12 6.4c-4.4 0-8 3.4-8 7.6s3.6 7.6 8 7.6 8-3.4 8-7.6-3.6-7.6-8-7.6Z', key: 'body' },
  ],
  ['path', { d: 'M12 6.4V3.6c1.6-.4 2.7 0 3.2 1.2', key: 'stem' }],
  ['path', { d: 'm9 12 1.6 2.2H7.4z', key: 'eye-l' }],
  ['path', { d: 'm15 12 1.6 2.2h-3.2z', key: 'eye-r' }],
  ['path', { d: 'M8.4 16.8c1.3 1.4 5.9 1.4 7.2 0', key: 'grin' }],
]);

const Kettle = createLucideIcon('peg-kettle', [
  [
    'path',
    { d: 'M5 10h12a2 2 0 0 1 2 2v4a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5v-4a2 2 0 0 1 2-2Z', key: 'body' },
  ],
  ['path', { d: 'm19 12.4 2.6-2.2v4.4L19 15.6', key: 'spout' }],
  ['path', { d: 'M8.4 9.8c0-3 1.6-4.6 3.6-4.6s3.6 1.6 3.6 4.6', key: 'handle' }],
  ['path', { d: 'M12 5.2V3.4', key: 'knob' }],
]);

const Owl = createLucideIcon('peg-owl', [
  [
    'path',
    {
      d: 'M12 3.6c-3.6 0-6.4 2.8-6.4 6.4 0 1.1.3 2.2.8 3.1-.5 1-.8 2.1-.8 3.3 0 3 2.9 5.2 6.4 5.2s6.4-2.2 6.4-5.2c0-1.2-.3-2.3-.8-3.3.5-.9.8-2 .8-3.1 0-3.6-2.8-6.4-6.4-6.4Z',
      key: 'body',
    },
  ],
  ['circle', { cx: '9.2', cy: '9.4', r: '1.8', key: 'eye-l' }],
  ['circle', { cx: '14.8', cy: '9.4', r: '1.8', key: 'eye-r' }],
  ['path', { d: 'm12 11.6 1.2 2h-2.4z', key: 'beak' }],
]);

const Quiver = createLucideIcon('peg-quiver', [
  ['path', { d: 'M7 9.4h7.4v9.4a2.6 2.6 0 0 1-2.6 2.6H9.6A2.6 2.6 0 0 1 7 18.8z', key: 'tube' }],
  ['path', { d: 'M7 12.6h7.4', key: 'band' }],
  ['path', { d: 'M8.6 9.4V3.2', key: 'shaft-a' }],
  ['path', { d: 'M11 9.4V2.2', key: 'shaft-b' }],
  ['path', { d: 'M13.4 9.4V3.8', key: 'shaft-c' }],
  [
    'path',
    { d: 'm7.4 4.4 1.2-1.2 1.2 1.2M9.8 3.4 11 2.2l1.2 1.2M12.2 5l1.2-1.2 1.2 1.2', key: 'fletch' },
  ],
]);

const Yarn = createLucideIcon('peg-yarn', [
  ['circle', { cx: '11', cy: '12.6', r: '7', key: 'ball' }],
  ['path', { d: 'M5.4 8.4c3.7.7 7.4 3 9.4 6.7', key: 'wrap-a' }],
  ['path', { d: 'M7.6 6.2c2.6 2.2 4.8 5.6 5.6 9.4', key: 'wrap-b' }],
  ['path', { d: 'M17.7 8.6c-2.4 1.2-4.4 3.4-5.4 6', key: 'wrap-c' }],
  ['path', { d: 'M17.8 17.4c1.6 1 2.6 2 3.2 3.6', key: 'thread' }],
]);

const ZebraCrossing = createLucideIcon('peg-zebra-crossing', [
  ['path', { d: 'M2.6 20.4 6.2 3.6h2.4L5 20.4z', key: 'bar-a' }],
  ['path', { d: 'M8.2 20.4 11.8 3.6h2.4l-3.6 16.8z', key: 'bar-b' }],
  ['path', { d: 'M13.8 20.4 17.4 3.6h2.4l-3.6 16.8z', key: 'bar-c' }],
]);

const Violin = createLucideIcon('peg-violin', [
  [
    'path',
    {
      d: 'M12 8.6c-2.9 0-5 1.6-5 4 0 1.2.6 2.2 1.5 2.9-.9.7-1.5 1.7-1.5 2.9 0 2.4 2.1 4 5 4s5-1.6 5-4c0-1.2-.6-2.2-1.5-2.9.9-.7 1.5-1.7 1.5-2.9 0-2.4-2.1-4-5-4Z',
      key: 'body',
    },
  ],
  ['path', { d: 'M12 8.6V2.6', key: 'neck' }],
  ['path', { d: 'M10.4 2.6h3.2', key: 'pegbox' }],
  ['path', { d: 'M10.4 12.8v5.6M13.6 12.8v5.6', key: 'strings' }],
]);

/**
 * Every glyph the peg data may name. Adding a picture means adding a row here;
 * `pegs.test.ts` proves no peg option points at a glyph this map lacks.
 */
export const PEG_GLYPHS = {
  ...EXTRA_PEG_GLYPHS,
  ...STORY_PEG_GLYPHS,
  ring: CircleIcon,
  bubble: CircleDashedIcon,
  'empty-plate': CircleDotIcon,
  record: Disc3Icon,
  'ferris-wheel': FerrisWheelIcon,
  'life-ring': LifeBuoyIcon,
  anchor: AnchorIcon,
  anvil: AnvilIcon,
  apple: AppleIcon,
  atom: AtomIcon,
  axe: AxeIcon,
  balloon: Balloon,
  bell: BellIcon,
  bike: BikeIcon,
  bomb: BombIcon,
  book: BookIcon,
  box: BoxIcon,
  bug: BugIcon,
  cake: CakeIcon,
  camera: CameraIcon,
  candle: Candle,
  car: CarIcon,
  cat: CatIcon,
  citrus: CitrusIcon,
  cloud: CloudIcon,
  clover: CloverIcon,
  crown: CrownIcon,
  diamond: DiamondIcon,
  'dice-1': Dice1Icon,
  'dice-3': Dice3Icon,
  'dice-4': Dice4Icon,
  'dice-6': Dice6Icon,
  dna: DnaIcon,
  dog: DogIcon,
  door: DoorOpenIcon,
  drum: DrumIcon,
  ear: EarIcon,
  earth: EarthIcon,
  egg: EggIcon,
  'egg-fried': EggFriedIcon,
  eye: EyeIcon,
  feather: FeatherIcon,
  fish: FishIcon,
  flag: FlagIcon,
  flame: FlameIcon,
  flashlight: FlashlightIcon,
  gate: Gate,
  gavel: GavelIcon,
  ghost: GhostIcon,
  gift: GiftIcon,
  glasses: GlassesIcon,
  globe: GlobeIcon,
  grape: GrapeIcon,
  guitar: GuitarIcon,
  hammer: HammerIcon,
  hand: HandIcon,
  hat: ChefHatIcon,
  headphones: HeadphonesIcon,
  heart: HeartIcon,
  hexagon: HexagonIcon,
  hook: Hook,
  hourglass: HourglassIcon,
  house: HouseIcon,
  'ice-cream': IceCreamConeIcon,
  igloo: Igloo,
  infinity: InfinityGlyph,
  jar: Jar,
  jellyfish: Jellyfish,
  joystick: JoystickIcon,
  key: KeyIcon,
  keyboard: KeyboardIcon,
  kite: Kite,
  leaf: LeafIcon,
  lightbulb: LightbulbIcon,
  lock: LockIcon,
  lollipop: LollipopIcon,
  magnet: MagnetIcon,
  mailbox: MailboxIcon,
  moon: MoonIcon,
  mountain: MountainIcon,
  nest: Nest,
  notebook: NotebookIcon,
  nut: NutIcon,
  octagon: OctagonIcon,
  octopus: Octopus,
  orbit: OrbitIcon,
  origami: OrigamiIcon,
  pencil: PencilIcon,
  piano: PianoIcon,
  pipette: PipetteIcon,
  pizza: PizzaIcon,
  plane: PlaneIcon,
  puzzle: PuzzleIcon,
  'qr-code': QrCodeIcon,
  queen: Queen,
  quill: Quill,
  quote: QuoteIcon,
  rabbit: RabbitIcon,
  radio: RadioIcon,
  rainbow: RainbowIcon,
  rocket: RocketIcon,
  ruler: RulerIcon,
  sailboat: SailboatIcon,
  scan: ScanIcon,
  scissors: ScissorsIcon,
  search: SearchIcon,
  shell: ShellIcon,
  shield: ShieldIcon,
  shoe: Shoe,
  skull: SkullIcon,
  snail: SnailIcon,
  snowflake: SnowflakeIcon,
  snowman: Snowman,
  star: StarIcon,
  sticks: FlameKindlingIcon,
  sun: SunIcon,
  swan: Swan,
  sword: SwordIcon,
  syringe: SyringeIcon,
  telescope: TelescopeIcon,
  tent: TentIcon,
  tornado: TornadoIcon,
  train: TrainFrontIcon,
  tree: TreePineIcon,
  trophy: TrophyIcon,
  'tya-twins': TwinTyaSubject as LucideIcon,
  ufo: Ufo,
  umbrella: UmbrellaIcon,
  university: UniversityIcon,
  unlock: LockOpenIcon,
  usb: UsbIcon,
  utensils: UtensilsIcon,
  vault: VaultIcon,
  'venetian-mask': VenetianMaskIcon,
  volcano: Volcano,
  volleyball: VolleyballIcon,
  wand: WandIcon,
  watch: WatchIcon,
  whale: Whale,
  wheat: WheatIcon,
  x: XIcon,
  xylophone: Xylophone,
  yacht: Yacht,
  yen: JapaneseYenIcon,
  yoyo: Yoyo,
  zap: ZapIcon,
  zeppelin: Zeppelin,
  zipper: Zipper,
  zoom: ZoomInIcon,
  'alarm-clock': AlarmClockIcon,
  armchair: ArmchairIcon,
  backpack: BackpackIcon,
  bed: BedIcon,
  brain: BrainIcon,
  bricks: BrickWallIcon,
  building: Building2Icon,
  calendar: CalendarIcon,
  candy: CandyIcon,
  castle: CastleIcon,
  cherry: CherryIcon,
  compass: CompassIcon,
  croissant: CroissantIcon,
  'dice-2': Dice2Icon,
  'dice-5': Dice5Icon,
  donut: DonutIcon,
  dumbbell: DumbbellIcon,
  eclipse: EclipseIcon,
  eraser: EraserIcon,
  fan: FanIcon,
  fingerprint: FingerprintIcon,
  flower: FlowerIcon,
  footprints: FootprintsIcon,
  gamepad: Gamepad2Icon,
  gem: GemIcon,
  handshake: HandshakeIcon,
  'hard-hat': HardHatIcon,
  'id-card': IdCardIcon,
  iron: Iron,
  jet: Jet,
  kettle: Kettle,
  knot: LinkIcon,
  lamp: LampIcon,
  luggage: LuggageIcon,
  medal: MedalIcon,
  mic: MicIcon,
  navigation: NavigationIcon,
  newspaper: NewspaperIcon,
  owl: Owl,
  palette: PaletteIcon,
  pentagon: PentagonIcon,
  pin: PinIcon,
  popcorn: PopcornIcon,
  printer: PrinterIcon,
  pumpkin: Pumpkin,
  pyramid: PyramidIcon,
  question: CircleHelpIcon,
  quiver: Quiver,
  ribbon: RibbonIcon,
  'rocking-chair': RockingChairIcon,
  shovel: ShovelIcon,
  sofa: SofaIcon,
  square: SquareIcon,
  ticket: TicketIcon,
  tower: TowerControlIcon,
  'tree-deciduous': TreeDeciduousIcon,
  triangle: TriangleIcon,
  turtle: TurtleIcon,
  unplug: UnplugIcon,
  videotape: VideotapeIcon,
  violin: Violin,
  wallet: WalletIcon,
  waves: WavesIcon,
  wine: WineIcon,
  wrench: WrenchIcon,
  yarn: Yarn,
  yield: TriangleAlertIcon,
  'zebra-crossing': ZebraCrossing,
} as const satisfies Readonly<Record<string, LucideIcon>>;

export type PegGlyphId = keyof typeof PEG_GLYPHS;

const PEG_ILLUSTRATIONS = {
  ring: createLucideIcon('peg-gold-ring', [
    [
      'circle',
      {
        cx: '12',
        cy: '12',
        r: '7.5',
        fill: 'none',
        stroke: '#b57419',
        strokeWidth: '5',
        key: 'rim',
      },
    ],
    [
      'circle',
      {
        cx: '12',
        cy: '11.5',
        r: '7.5',
        fill: 'none',
        stroke: '#ffc843',
        strokeWidth: '3',
        key: 'gold',
      },
    ],
    [
      'path',
      {
        d: 'M6 8a7 7 0 0 1 6-4',
        fill: 'none',
        stroke: '#fff6c4',
        strokeWidth: '1.5',
        key: 'shine',
      },
    ],
  ]),
  candle: createLucideIcon('peg-painted-candle', [
    ['ellipse', { cx: '12', cy: '21', rx: '7', ry: '1.4', fill: '#9b88e3', key: 'dish' }],
    ['rect', { x: '8', y: '10', width: '8', height: '10', rx: '1.5', fill: '#68d7c1', key: 'wax' }],
    ['path', { d: 'M8 11h3v4a1 1 0 0 0 2 0v-4h3', fill: '#e1fff0', key: 'drip' }],
    [
      'path',
      { d: 'M12 9c-5-2-2-5 0-8 0 4 5 5 0 8Z', fill: '#ff9e38', stroke: '#c5702d', key: 'flame' },
    ],
    ['path', { d: 'M12 7V6', stroke: '#fff8ce', key: 'light' }],
  ]),
  heart: createLucideIcon('peg-painted-heart', [
    [
      'path',
      {
        d: 'M12 21 3.5 12.5C-3 5.5 6-2 12 5c6-7 15 .5 8.5 7.5Z',
        fill: '#fa688a',
        stroke: '#a13b63',
        key: 'heart',
      },
    ],
    [
      'path',
      { d: 'M5 9c-1-3 2-4 3-3', fill: 'none', stroke: '#ffd0df', strokeWidth: '2', key: 'shine' },
    ],
  ]),
  tree: createLucideIcon('peg-painted-tree', [
    ['rect', { x: '10', y: '16', width: '4', height: '6', rx: '1', fill: '#b87945', key: 'trunk' }],
    ['path', { d: 'm12 2 7 9h-3l5 7H3l5-7H5Z', fill: '#47bf8c', stroke: '#246b54', key: 'leaves' }],
    ['path', { d: 'm12 5-3 5m3 2-4 4', fill: 'none', stroke: '#b9f4b0', key: 'shine' }],
  ]),
  door: createLucideIcon('peg-painted-door', [
    ['rect', { x: '4', y: '2', width: '16', height: '20', rx: '1', fill: '#e4c994', key: 'frame' }],
    ['path', { d: 'M7 5h10v17H7Z', fill: '#304870', key: 'inside' }],
    ['path', { d: 'm7 5 7-2v17l-7 2Z', fill: '#7d9ef4', key: 'door' }],
    ['circle', { cx: '11.5', cy: '13', r: '1', fill: '#ffd267', stroke: 'none', key: 'handle' }],
  ]),
  hand: createLucideIcon('peg-painted-hand', [
    [
      'path',
      {
        d: 'M7 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v9c0 5-3 7-6 7-4 0-6-3-8-6l-2-3c-1-2 1-3 2-2Z',
        fill: '#eead7e',
        stroke: '#8b503b',
        key: 'hand',
      },
    ],
    ['path', { d: 'M10 15q3-2 6 0', fill: 'none', stroke: '#b97051', key: 'palm' }],
  ]),
  snail: createLucideIcon('peg-painted-snail', [
    ['path', { d: 'M3 17c3 0 10 1 13-2l1-4 3 1v5c0 4-10 4-16 3Z', fill: '#ffca70', key: 'body' }],
    ['circle', { cx: '9', cy: '12', r: '7', fill: '#ac85ed', key: 'shell' }],
    [
      'path',
      { d: 'M9 15a3 3 0 1 1 3-3c0 1-1 2-2 1', fill: 'none', stroke: '#e8d5ff', key: 'spiral' },
    ],
    ['path', { d: 'm17 11-1-3m4 4 2-3', fill: 'none', key: 'antenna' }],
    ['circle', { cx: '18.5', cy: '14', r: '0.6', fill: '#243763', stroke: 'none', key: 'eye' }],
  ]),
  axe: createLucideIcon('peg-painted-axe', [
    ['path', { d: 'm5 21 9-17 3 2-9 17Z', fill: '#bc8451', stroke: '#68412d', key: 'handle' }],
    [
      'path',
      { d: 'm12 4 8-2c-2 3-1 6 2 8l-7 3-3-3Z', fill: '#abd9f0', stroke: '#375b77', key: 'blade' },
    ],
    ['path', { d: 'm18 4-3 1 1 4', fill: 'none', stroke: '#e9fbff', key: 'shine' }],
  ]),
  hourglass: createLucideIcon('peg-painted-hourglass', [
    [
      'path',
      {
        d: 'M6 3h12c0 5-1 6-4 9 3 3 4 4 4 9H6c0-5 1-6 4-9-3-3-4-4-4-9Z',
        fill: '#e9fcff',
        key: 'glass',
      },
    ],
    ['path', { d: 'm8 6 4 5 4-5Zm-1 14 5-6 5 6Z', fill: '#f5bd50', stroke: 'none', key: 'sand' }],
    ['path', { d: 'M5 2h14M5 22h14', stroke: '#9871d1', strokeWidth: '3', key: 'frame' }],
  ]),
  umbrella: createLucideIcon('peg-painted-umbrella', [
    [
      'path',
      {
        d: 'M12 3v16c0 4 6 4 6 0',
        fill: 'none',
        stroke: '#845c47',
        strokeWidth: '2',
        key: 'handle',
      },
    ],
    ['path', { d: 'M2 12a10 10 0 0 1 20 0Z', fill: '#ff8eb0', stroke: '#ac4c72', key: 'canopy' }],
    [
      'path',
      { d: 'M8 12c0-6 4-10 4-10s4 4 4 10Z', fill: '#ffe18f', stroke: '#ac4c72', key: 'panel' },
    ],
  ]),
  balloon: createLucideIcon('peg-painted-balloon', [
    ['path', { d: 'M12 14c-4 4 4 5 0 9', fill: 'none', key: 'string' }],
    ['path', { d: 'm12 14-2 3h4Z', fill: '#ed779d', key: 'knot' }],
    [
      'ellipse',
      { cx: '12', cy: '8', rx: '7', ry: '7.5', fill: '#fa81a3', stroke: '#a9446c', key: 'balloon' },
    ],
    [
      'path',
      { d: 'M8 8c0-2 1-3 2-3', fill: 'none', stroke: '#ffe7f0', strokeWidth: '2', key: 'shine' },
    ],
  ]),
  apple: createLucideIcon('peg-painted-apple', [
    [
      'path',
      {
        d: 'M12 7c-9-7-14 5-7 13 3 3 5 0 7 0s4 3 7 0c7-8 2-20-7-13Z',
        fill: '#fa7775',
        stroke: '#a44749',
        key: 'apple',
      },
    ],
    [
      'path',
      {
        d: 'M12 7V3m0 2c1-4 4-4 6-3-1 3-3 4-6 3Z',
        fill: '#83cc73',
        stroke: '#437847',
        key: 'leaf',
      },
    ],
    [
      'path',
      { d: 'M6 11c-1 2-1 4 0 5', fill: 'none', stroke: '#ffd4c5', strokeWidth: '2', key: 'shine' },
    ],
  ]),
  rocket: createLucideIcon('peg-painted-rocket', [
    [
      'path',
      { d: 'M9 17c-3 0-5 3-5 5 3 0 6-1 7-4', fill: '#ffc251', stroke: '#d48837', key: 'flame' },
    ],
    ['path', { d: 'M10 8H6l-3 6 5 1m8-1v4l-6 3-1-5', fill: '#fa889c', key: 'fins' }],
    ['path', { d: 'M8 15C8 8 15 2 22 2c0 7-6 14-13 14Z', fill: '#fff5df', key: 'rocket' }],
    ['circle', { cx: '16', cy: '8', r: '2.5', fill: '#7bcae9', key: 'window' }],
  ]),
  bell: createLucideIcon('peg-painted-bell', [
    ['circle', { cx: '12', cy: '20', r: '2', fill: '#e28a3e', key: 'clapper' }],
    [
      'path',
      { d: 'M5 14v-4a7 7 0 0 1 14 0v4l3 4H2Z', fill: '#ffd15e', stroke: '#a77432', key: 'bell' },
    ],
    [
      'path',
      { d: 'M8 11c0-3 1-4 3-4', fill: 'none', stroke: '#fff0bc', strokeWidth: '2', key: 'shine' },
    ],
    ['path', { d: 'M12 1v2', stroke: '#a77432', key: 'top' }],
  ]),
  sailboat: createLucideIcon('peg-painted-sailboat', [
    ['path', { d: 'M12 2v16', fill: 'none', stroke: '#856142', key: 'mast' }],
    ['path', { d: 'M10 4 2 15h8Z', fill: '#ff8c9f', key: 'sail-left' }],
    ['path', { d: 'm14 6 7 9h-7Z', fill: '#fff4da', key: 'sail-right' }],
    ['path', { d: 'M2 18h20l-4 4H6Z', fill: '#f2ba64', key: 'boat' }],
  ]),
  snowman: createLucideIcon('peg-painted-snowman', [
    ['circle', { cx: '12', cy: '16', r: '6', fill: '#f4fcff', key: 'body' }],
    ['circle', { cx: '12', cy: '7', r: '4', fill: '#fff', key: 'head' }],
    ['path', { d: 'M7 3h10M9 3V0h6v3', fill: '#697ec3', key: 'hat' }],
    ['path', { d: 'M8 11h8m-3 0v5', stroke: '#f77d9b', strokeWidth: '2.8', key: 'scarf' }],
    ['path', { d: 'm12 7 3 1-3 1Z', fill: '#f5a052', stroke: 'none', key: 'nose' }],
    ['circle', { cx: '10.5', cy: '6', r: '0.5', fill: '#243763', stroke: 'none', key: 'eye' }],
  ]),
  ...SPATIAL_PEG_GLYPHS,
  ...TANGIBLE_PEG_GLYPHS,
} satisfies Partial<Record<PegGlyphId, LucideIcon>>;

export function pegGlyph(id: PegGlyphId): LucideIcon {
  if (id in PEG_ILLUSTRATIONS) return PEG_ILLUSTRATIONS[id as keyof typeof PEG_ILLUSTRATIONS];
  return PEG_GLYPHS[id];
}

export function pegGlyphMode(id: PegGlyphId): 'stroke' | 'story' | 'illustration' {
  if (id === 'tya-twins') return 'story';
  return id in PEG_ILLUSTRATIONS || id in STORY_PEG_GLYPHS ? 'illustration' : 'stroke';
}

export function pegGlyphScene(id: PegGlyphId): 'garden' | 'ocean' | 'sky' | 'space' | 'studio' {
  if (id.startsWith('moon-diner-')) return 'space';
  if (id.startsWith('undersea-heist-')) return 'ocean';
  if (id.startsWith('cloud-circus-')) return 'sky';
  if (id === 'zap') return 'ocean';
  if (id in SPATIAL_PEG_GLYPHS || id in TANGIBLE_PEG_GLYPHS) return 'studio';
  if (
    ['rocket', 'ufo', 'moon', 'orbit', 'atom', 'star', 'earth', 'globe', 'telescope'].includes(id)
  ) {
    return 'space';
  }
  if (
    [
      'fish',
      'whale',
      'octopus',
      'jellyfish',
      'sailboat',
      'yacht',
      'anchor',
      'shell',
      'waves',
      'life-ring',
    ].includes(id)
  ) {
    return 'ocean';
  }
  if (
    ['balloon', 'cloud', 'plane', 'jet', 'zeppelin', 'kite', 'rainbow', 'sun', 'feather'].includes(
      id,
    )
  ) {
    return 'sky';
  }
  if (
    [
      'tree',
      'tree-deciduous',
      'flower',
      'leaf',
      'clover',
      'apple',
      'cherry',
      'grape',
      'snail',
      'swan',
      'cat',
      'dog',
      'rabbit',
      'turtle',
      'owl',
      'bug',
      'nest',
      'wheat',
      'pumpkin',
      'mushroom',
    ].includes(id)
  ) {
    return 'garden';
  }
  return 'studio';
}
