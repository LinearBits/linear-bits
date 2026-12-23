/**
 * The tokenizer catalogue: every tokenizer the lab can demonstrate, the groups
 * the library panel renders them in, and the shared token/param vocabulary the
 * algorithms and the canvas both speak.
 *
 * Data only — no segmentation logic (that is `segment.ts`) and no rendering
 * (that is `TokenizerLabPage.tsx`). Keeping the catalogue separate is what lets
 * a new tokenizer be added by editing one record rather than by scrolling
 * through the React Flow page that happens to display it.
 */
import {
  AtomIcon,
  BookOpenIcon,
  BracesIcon,
  GaugeIcon,
  GitBranchIcon,
  LanguagesIcon,
  Layers3Icon,
  NetworkIcon,
  RegexIcon,
  ScanTextIcon,
  SparklesIcon,
  WholeWordIcon,
} from 'lucide-react';

export type TokenizerId =
  | 'standard'
  | 'classic'
  | 'keyword'
  | 'letter'
  | 'whitespace'
  | 'ngram'
  | 'edge-ngram'
  | 'icu'
  | 'path-hierarchy'
  | 'pattern'
  | 'simple-pattern'
  | 'simple-pattern-split'
  | 'uax29-url-email'
  | 'bpe'
  | 'byte-level-bpe'
  | 'wordpiece'
  | 'sentencepiece-unigram'
  | 'opennlp';

type TokenizerGroup = {
  id: string;
  label: string;
  eyebrow: string;
  items: TokenizerId[];
};

export type TokenizerDefinition = {
  id: TokenizerId;
  label: string;
  shortLabel: string;
  family: string;
  factory: string;
  source: 'Apache Solr' | 'NLP / LLM';
  description: string;
  rule: string;
  bestFor: string;
  sample: string;
  icon: typeof ScanTextIcon;
};

export type Token = {
  text: string;
  start: number;
  end: number;
  type: string;
};

export type TokenizerParams = {
  minGram: number;
  maxGram: number;
  pattern: string;
  delimiter: string;
  reverse: boolean;
  merges: number;
};

export type Simulation = {
  tokens: Token[];
  error?: string;
};

export const SOLR_TOKENIZER_REFERENCE =
  'https://solr.apache.org/guide/solr/latest/indexing-guide/tokenizers.html';

export const TOKENIZERS: Record<TokenizerId, TokenizerDefinition> = {
  standard: {
    id: 'standard',
    label: 'Standard Tokenizer',
    shortLabel: 'Standard',
    family: 'Unicode word boundaries',
    factory: 'solr.StandardTokenizerFactory',
    source: 'Apache Solr',
    description: 'Splits natural language with Unicode UAX #29-style word boundaries.',
    rule: 'Keep letters, numbers, and internal dots; split punctuation, @ signs, and hyphens.',
    bestFor: 'General-purpose search fields and mixed prose.',
    sample: 'Please, email john.doe@foo.com by 03-09, re: m37-xq.',
    icon: ScanTextIcon,
  },
  classic: {
    id: 'classic',
    label: 'Classic Tokenizer',
    shortLabel: 'Classic',
    family: 'Legacy search syntax',
    factory: 'solr.ClassicTokenizerFactory',
    source: 'Apache Solr',
    description: 'Recreates the pre-UAX Standard Tokenizer behavior from older Solr releases.',
    rule: 'Preserve emails and numeric hyphenation while splitting ordinary punctuation.',
    bestFor: 'Legacy indexes that must retain historical analysis behavior.',
    sample: 'Please, email john.doe@foo.com by 03-09, re: m37-xq.',
    icon: BookOpenIcon,
  },
  keyword: {
    id: 'keyword',
    label: 'Keyword Tokenizer',
    shortLabel: 'Keyword',
    family: 'Whole-field',
    factory: 'solr.KeywordTokenizerFactory',
    source: 'Apache Solr',
    description: 'Treats the complete input as one indivisible token.',
    rule: 'Emit exactly one token spanning the full field.',
    bestFor: 'IDs, exact facets, codes, and values normalized by later filters.',
    sample: 'US-WEST / Enterprise Customer',
    icon: WholeWordIcon,
  },
  letter: {
    id: 'letter',
    label: 'Letter Tokenizer',
    shortLabel: 'Letter',
    family: 'Character class',
    factory: 'solr.LetterTokenizerFactory',
    source: 'Apache Solr',
    description: 'Creates tokens from contiguous Unicode letters only.',
    rule: 'Discard digits, punctuation, symbols, and whitespace.',
    bestFor: 'Language text where non-letter characters carry no search meaning.',
    sample: 'Version 2.0 can’t ship before Q4.',
    icon: LanguagesIcon,
  },
  whitespace: {
    id: 'whitespace',
    label: 'Whitespace Tokenizer',
    shortLabel: 'Whitespace',
    family: 'Simple delimiter',
    factory: 'solr.WhitespaceTokenizerFactory',
    source: 'Apache Solr',
    description: 'Splits only at whitespace and keeps punctuation attached.',
    rule: 'Every non-whitespace run becomes one token.',
    bestFor: 'Pre-segmented text and predictable machine-authored values.',
    sample: 'To be, or what?',
    icon: BracesIcon,
  },
  ngram: {
    id: 'ngram',
    label: 'N-Gram Tokenizer',
    shortLabel: 'N-Gram',
    family: 'Overlapping substrings',
    factory: 'solr.NGramTokenizerFactory',
    source: 'Apache Solr',
    description: 'Generates every overlapping character window in a configurable size range.',
    rule: 'Slide a window across the entire field, including whitespace.',
    bestFor: 'Partial matching, fuzzy recall, and languages without obvious word boundaries.',
    sample: 'bicycle',
    icon: Layers3Icon,
  },
  'edge-ngram': {
    id: 'edge-ngram',
    label: 'Edge N-Gram Tokenizer',
    shortLabel: 'Edge N-Gram',
    family: 'Prefix substrings',
    factory: 'solr.EdgeNGramTokenizerFactory',
    source: 'Apache Solr',
    description: 'Builds progressively longer prefixes from the beginning of the field.',
    rule: 'Emit only character windows anchored to the leading edge.',
    bestFor: 'Search-as-you-type and prefix autocomplete.',
    sample: 'babaloo',
    icon: GaugeIcon,
  },
  icu: {
    id: 'icu',
    label: 'ICU Tokenizer',
    shortLabel: 'ICU',
    family: 'Multilingual segmentation',
    factory: 'solr.ICUTokenizerFactory',
    source: 'Apache Solr',
    description: 'Uses script-aware segmentation for multilingual text, including CJK scripts.',
    rule: 'Choose word boundaries using the active writing system.',
    bestFor: 'Multilingual collections and mixed-script content.',
    sample: 'Hello 世界 — مرحبا بالعالم — สวัสดีครับ',
    icon: LanguagesIcon,
  },
  'path-hierarchy': {
    id: 'path-hierarchy',
    label: 'Path Hierarchy Tokenizer',
    shortLabel: 'Path Hierarchy',
    family: 'Hierarchical paths',
    factory: 'solr.PathHierarchyTokenizerFactory',
    source: 'Apache Solr',
    description: 'Turns a path into cumulative ancestor tokens.',
    rule: 'Split on the delimiter, then emit each progressively deeper path.',
    bestFor: 'File systems, category trees, URLs, and breadcrumb facets.',
    sample: 'c:\\usr\\local\\apache',
    icon: GitBranchIcon,
  },
  pattern: {
    id: 'pattern',
    label: 'Pattern Tokenizer',
    shortLabel: 'Pattern',
    family: 'Java regular expression',
    factory: 'solr.PatternTokenizerFactory',
    source: 'Apache Solr',
    description: 'Uses a regular expression as a delimiter or extraction rule.',
    rule: 'Split wherever the configured expression matches.',
    bestFor: 'Delimited records and domain-specific text formats.',
    sample: 'fee,fie, foe , fum, foo',
    icon: RegexIcon,
  },
  'simple-pattern': {
    id: 'simple-pattern',
    label: 'Simple Pattern Tokenizer',
    shortLabel: 'Simple Pattern',
    family: 'Lucene automaton match',
    factory: 'solr.SimplePatternTokenizerFactory',
    source: 'Apache Solr',
    description: 'Uses Lucene RegExp to greedily match the text that belongs in tokens.',
    rule: 'Match non-whitespace runs with a compact automaton-friendly pattern.',
    bestFor: 'Fast token extraction with a constrained expression syntax.',
    sample: 'fast patterns\tkeep punctuation!',
    icon: RegexIcon,
  },
  'simple-pattern-split': {
    id: 'simple-pattern-split',
    label: 'Simple Pattern Split Tokenizer',
    shortLabel: 'Pattern Split',
    family: 'Lucene automaton split',
    factory: 'solr.SimplePatternSplitTokenizerFactory',
    source: 'Apache Solr',
    description: 'Uses a Lucene RegExp to identify separators rather than token text.',
    rule: 'Greedily match separator sequences and emit the text between them.',
    bestFor: 'High-throughput splitting on a constrained delimiter pattern.',
    sample: 'one  two\tthree\nfour',
    icon: RegexIcon,
  },
  'uax29-url-email': {
    id: 'uax29-url-email',
    label: 'UAX29 URL & Email Tokenizer',
    shortLabel: 'URL & Email',
    family: 'Structured Unicode text',
    factory: 'solr.UAX29URLEmailTokenizerFactory',
    source: 'Apache Solr',
    description: 'Applies Unicode word boundaries while preserving URLs, emails, and IPs.',
    rule: 'Recognize structured internet values before segmenting the remaining words.',
    bestFor: 'Support tickets, logs, messages, and web-oriented documents.',
    sample: 'Visit https://solr.apache.org/guide or email dev@example.com today.',
    icon: NetworkIcon,
  },
  bpe: {
    id: 'bpe',
    label: 'Byte Pair Encoding',
    shortLabel: 'BPE',
    family: 'Learned subwords',
    factory: 'Educational merge table',
    source: 'NLP / LLM',
    description: 'Repeatedly merges frequent adjacent symbols into reusable subword units.',
    rule: 'Start with characters, then apply the highest-priority learned merges.',
    bestFor: 'Compact open-vocabulary language-model vocabularies.',
    sample: 'lower lowest newer',
    icon: GitBranchIcon,
  },
  'byte-level-bpe': {
    id: 'byte-level-bpe',
    label: 'Byte-Level BPE',
    shortLabel: 'Byte-Level BPE',
    family: 'Lossless byte subwords',
    factory: 'GPT-style pre-tokenization',
    source: 'NLP / LLM',
    description: 'Represents text losslessly at the byte level before learned pair merges.',
    rule: 'Preserve spaces as visible prefixes and keep every Unicode value representable.',
    bestFor: 'General-purpose generative models with no unknown token.',
    sample: 'Hello, tokenizer world! 👋',
    icon: AtomIcon,
  },
  wordpiece: {
    id: 'wordpiece',
    label: 'WordPiece Tokenizer',
    shortLabel: 'WordPiece',
    family: 'Greedy vocabulary subwords',
    factory: 'BERT-style longest match',
    source: 'NLP / LLM',
    description: 'Greedily chooses the longest vocabulary piece and marks continuations.',
    rule: 'Segment each word left-to-right; prefix non-initial pieces with ##.',
    bestFor: 'BERT-family encoders and controlled subword vocabularies.',
    sample: 'unaffable tokenization models',
    icon: WholeWordIcon,
  },
  'sentencepiece-unigram': {
    id: 'sentencepiece-unigram',
    label: 'SentencePiece Unigram',
    shortLabel: 'Unigram',
    family: 'Probabilistic subwords',
    factory: 'SentencePiece-style vocabulary',
    source: 'NLP / LLM',
    description: 'Chooses a likely subword segmentation from a vocabulary of scored pieces.',
    rule: 'Mark word starts with ▁ and prefer high-value reusable pieces.',
    bestFor: 'Language-independent tokenization directly from raw text.',
    sample: 'tokenization without pre splitting',
    icon: SparklesIcon,
  },
  opennlp: {
    id: 'opennlp',
    label: 'OpenNLP Tokenizer',
    shortLabel: 'OpenNLP',
    family: 'Model-based language NLP',
    factory: 'solr.OpenNLPTokenizerFactory',
    source: 'Apache Solr',
    description: 'Uses a trained statistical model to find language-sensitive token boundaries.',
    rule: 'Separate words and punctuation while preserving learned constructions.',
    bestFor: 'Pipelines that also use sentence, part-of-speech, or entity models.',
    sample: "Dr. Smith can't attend at 3:30 p.m. today.",
    icon: SparklesIcon,
  },
};

export const TOKENIZER_GROUPS: TokenizerGroup[] = [
  {
    id: 'core',
    label: 'Core & Unicode',
    eyebrow: '5 experiments',
    items: ['standard', 'classic', 'keyword', 'letter', 'whitespace'],
  },
  {
    id: 'substring',
    label: 'Substring search',
    eyebrow: '2 experiments',
    items: ['ngram', 'edge-ngram'],
  },
  {
    id: 'structured',
    label: 'Structured & multilingual',
    eyebrow: '7 experiments',
    items: [
      'icu',
      'path-hierarchy',
      'pattern',
      'simple-pattern',
      'simple-pattern-split',
      'uax29-url-email',
      'opennlp',
    ],
  },
  {
    id: 'llm',
    label: 'Modern AI subwords',
    eyebrow: '4 experiments',
    items: ['bpe', 'byte-level-bpe', 'wordpiece', 'sentencepiece-unigram'],
  },
];

export const DEFAULT_PARAMS: TokenizerParams = {
  minGram: 2,
  maxGram: 4,
  pattern: '\\s*,\\s*',
  delimiter: '\\',
  reverse: false,
  merges: 10,
};
