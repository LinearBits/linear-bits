export type TechnicalCastEntry = Readonly<{
  id: string;
  characterId: string;
  kind: 'technical' | 'outcome';
  name: string;
  role: string;
  look: string;
  visibleEffect: string;
  meaning: string;
  sheet: string;
}>;

const sheet = (id: string) =>
  `${import.meta.env.BASE_URL}assets/memory-language/technical-cast/${id}.webp`;

export const MEMORY_LANGUAGE_TECHNICAL_CAST = [
  {
    id: 'jenkins',
    characterId: 'jenkins',
    kind: 'technical',
    name: 'Jenkins',
    role: 'Build, test, and delivery pipeline',
    look: 'Brown-haired butler in a black and gold tailcoat, red bow tie, white gloves, and heavy boots.',
    visibleEffect: 'Carries tested parcels through a glowing release gate.',
    meaning: 'A build has passed its checks and is moving toward delivery.',
    sheet: sheet('jenkins'),
  },
  {
    id: 'python',
    characterId: 'python',
    kind: 'technical',
    name: 'Python snake',
    role: 'Python scripts and APIs',
    look: 'Blue snake with a yellow underside, round glasses, a quill, and a satchel.',
    visibleEffect: 'Writes a short script that opens a service door.',
    meaning: 'A Python script drives a service interaction.',
    sheet: sheet('python'),
  },
  {
    id: 'go',
    characterId: 'go',
    kind: 'technical',
    name: 'Go gopher',
    role: 'Go service requests',
    look: 'Small cyan gopher with round ears, large eyes, whiskers, and front teeth.',
    visibleEffect: 'Rushes a request capsule through a service door.',
    meaning: 'A Go service receives and handles a request.',
    sheet: sheet('go'),
  },
  {
    id: 'java',
    characterId: 'java',
    kind: 'technical',
    name: 'Java cup',
    role: 'Java business services',
    look: 'Smiling white cup with a red steam curl, red saucer belt, brown trousers, and boots.',
    visibleEffect: 'Assembles gears around a service component.',
    meaning: 'A Java service is performing business logic.',
    sheet: sheet('java'),
  },
  {
    id: 'terraform',
    characterId: 'terraform',
    kind: 'technical',
    name: 'Terraform builder',
    role: 'Repeatable infrastructure',
    look: 'Purple modular builder with rectangular limbs, dark joints, and a square face.',
    visibleEffect: 'Uses one blueprint to build matching cloud structures.',
    meaning: 'The same infrastructure plan produces repeatable resources.',
    sheet: sheet('terraform'),
  },
  {
    id: 'docker',
    characterId: 'docker',
    kind: 'technical',
    name: 'Docker whale',
    role: 'Portable containers',
    look: 'Blue whale with white belly and a strapped stack of blue, orange, and green containers.',
    visibleEffect: 'Carries a working service inside one portable container.',
    meaning: 'A service travels with its containerized environment.',
    sheet: sheet('docker'),
  },
  {
    id: 'database-elephant',
    characterId: 'database-elephant',
    kind: 'technical',
    name: 'Database elephant',
    role: 'Persistent records',
    look: 'Blue elephant archivist with round glasses, brown vest, and a leather file satchel.',
    visibleEffect: 'Files a record in a drawer and later retrieves the same record.',
    meaning: 'A database stores records durably for later reads.',
    sheet: sheet('database-elephant'),
  },
  {
    id: 'redis',
    characterId: 'redis',
    kind: 'technical',
    name: 'Redis stack',
    role: 'Fast temporary cache',
    look: 'Red three-layer sprite with a white spark, white gloves, and red shoes.',
    visibleEffect: 'Returns a recent result before a nearby hourglass runs down.',
    meaning: 'A temporary cached value answers quickly.',
    sheet: sheet('redis'),
  },
  {
    id: 'cassandra',
    characterId: 'cassandra',
    kind: 'technical',
    name: 'Cassandra eye',
    role: 'Distributed record copies',
    look: 'Blue single-eyed oracle with a white head, orbiting blue dots, blue suit, and silver boots.',
    visibleEffect: 'Shares matching record stones across several connected nodes.',
    meaning: 'A distributed data system keeps copies on multiple nodes.',
    sheet: sheet('cassandra'),
  },
  {
    id: 'quest-graduation',
    characterId: 'prof-quest',
    kind: 'outcome',
    name: 'Mini Quest graduates',
    role: 'Graduation outcome',
    look: 'Miniature Professor Quest figures with white hair, goggles, explorer packs, gowns, and caps.',
    visibleEffect: 'Small graduates jump with diplomas while their caps fly.',
    meaning: 'Graduation has happened; the learners visibly celebrate the result.',
    sheet: sheet('quest-graduation'),
  },
  {
    id: 'quest-workload',
    characterId: 'prof-quest',
    kind: 'outcome',
    name: 'Overloaded Quest',
    role: 'Stressed workload outcome',
    look: 'Professor Quest retains his white hair, goggles, khaki explorer clothes, backpack, and boots.',
    visibleEffect: 'Slumps at a desk under unfinished paper piles, one hand pressed to his head.',
    meaning: 'The workload has become overwhelming.',
    sheet: sheet('quest-workload'),
  },
] as const satisfies readonly TechnicalCastEntry[];
