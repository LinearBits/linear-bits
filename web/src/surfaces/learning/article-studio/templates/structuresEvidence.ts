import { articleStructure, callout } from './articleStructure';
import { AUDIENCE, CONCEPT, LEARNING_SOURCES, LEVEL, sourceFrom } from './articleVariables';

export const EVIDENCE_STRUCTURES = [
  articleStructure({
    id: 'research-mental-model',
    title: 'From research to a rule you can use',
    description: 'What a study measured, where it stops, and the working rule that is left.',
    when: 'You want to turn findings into advice without stretching them.',
    category: 'evidence',
    tags: ['research', 'mental model', 'evidence', 'studies'],
    variables: [
      { ...CONCEPT, placeholder: 'spaced practice' },
      {
        key: 'finding',
        label: 'The finding',
        placeholder:
          'people who spread their study over several days remembered more a month later',
        help: 'What was measured, in one plain sentence.',
      },
      {
        key: 'practice',
        label: 'Where the reader will use it',
        placeholder: 'planning a week of interview practice',
      },
      AUDIENCE,
      LEVEL,
      LEARNING_SOURCES,
    ],
    article: {
      title: 'What the research on {{concept}} really supports',
      dek: 'A finding, the conditions it was measured under, and a rule small enough to use.',
      question: 'How much of what people say about {{concept}} does the evidence support?',
      bigIdea:
        'The evidence supports a smaller claim about {{concept}} than most advice makes, and the smaller claim is still worth using.',
      category: 'Memory science',
      tags: 'research, evidence, {{concept | slug}}',
      lead: 'ness',
      support: ['link', 'tya'],
    },
    hook: [
      'You have heard the advice about {{concept}}. It usually arrives without the study behind it.',
      'Here is the study: {{finding}}.',
      '~ Say how the advice is normally worded, so the reader can hear the difference.',
      '{{#if audience}}This is for {{audience}}.{{/if}}',
    ],
    shortAnswer:
      'Researchers found that {{finding}}. That is useful for {{practice}}, inside the limits below.',
    sections: [
      {
        heading: 'The result that surprised people',
        room: {
          name: 'Two jar archive',
          setting: 'archive',
          cast: 'ness',
          action: 'sets a small jar and a large jar on a balance, and the small one goes down.',
          probe: 'What must be inside the small jar?',
          meaning: 'A surprising result is a reason to look inside, not yet a reason to believe.',
          next: 'The tilted balance sends us to the people who filled the jars.',
        },
        body: [
          'State the result the way the authors do: {{finding}}.',
          '~ Say what most people would have predicted, and why that was a fair guess.',
        ],
      },
      {
        heading: 'How it was measured',
        room: {
          name: 'Two clock observatory',
          setting: 'observatory',
          cast: 'ness',
          with: 'link',
          interaction: 'Link writes down each reading before Ness is allowed to open the next jar.',
          action: 'starts two clocks at the same moment and stops them on different days.',
          probe: 'What would be unfair about stopping both clocks today?',
          meaning: 'When you test decides what you find. So does who you test, and on what.',
          next: 'The written readings draw a circle around what the study can say.',
        },
        body: [
          callout(
            'evidence',
            'From the study',
            'Fill these in from the paper, not from a summary of it.',
            [
              '<strong>Who took part:</strong> how many, and who they were.',
              '<strong>What they did:</strong> the task, and what the other group did instead.',
              '<strong>When they were tested:</strong> the delay, in days.',
              '<strong>How big the difference was:</strong> the number, with its unit.',
            ],
          ),
          '{{#if level is "advanced"}}~ Say whether the result has been repeated, and by whom.{{else}}~ Explain in one sentence why there had to be a second group.{{/if}}',
        ],
      },
      {
        heading: 'Where the finding ends',
        room: {
          name: 'Lit floor gallery',
          setting: 'gallery',
          cast: 'link',
          with: 'ness',
          interaction: 'Ness holds the lamp still, so the edge of the light cannot be argued with.',
          action: 'walks to the edge of the lit floor and ties a rope there.',
          probe: 'What is beyond the rope: a wrong answer, or no answer?',
          meaning:
            'Outside the conditions of the study we do not know that it fails. We do not know.',
          next: 'What is left inside the rope is small enough to carry.',
        },
        body: [
          'A study speaks for the people, the task and the delay it used.',
          '~ Name one place where the finding was tested and did not hold, or say that you found none.',
          callout(
            'myth',
            'Common trap',
            'Reading “helps in this case” as “always works”, then giving up on it the first time it does not.',
          ),
        ],
      },
      {
        heading: 'The rule you take with you',
        room: {
          name: 'Key cutter workshop',
          setting: 'workshop',
          cast: 'ness',
          action: 'cuts a key from the measured shape and tries it in a new door.',
          probe: 'Would you cut the key first and measure afterwards?',
          meaning: 'A working rule is a finding cut to fit one job.',
          next: 'The key turns, and the opening question gets a smaller, stronger answer.',
        },
        body: [
          'For {{practice}}, the evidence supports this much:',
          '~ Write the rule as something the reader can do this week. Add when to stop using it.',
          'It is a rule of thumb with a study behind it. It is not a law.',
        ],
      },
    ],
    remember: [
      'The finding: {{finding}}.',
      'It speaks for the people and the delay that were tested.',
      'Use it for {{practice}}, and keep the rope in view.',
    ],
    tryIt:
      'Find one piece of advice about {{concept}} that you follow. Write down which study would have to be true for it to be right.',
  }),
  articleStructure({
    id: 'paper-reading',
    title: 'Walk through one paper',
    description:
      'Read a paper with someone: the question, the setup, the result and what it leaves open.',
    when: 'A paper is worth reading and hard to get into.',
    category: 'evidence',
    tags: ['paper', 'reading', 'research', 'summary'],
    variables: [
      {
        key: 'paper',
        label: 'Paper',
        placeholder: 'Attention Is All You Need',
        help: 'The title as printed.',
      },
      { key: 'authors', label: 'Authors and year', placeholder: 'Vaswani and others, 2017' },
      { ...CONCEPT, label: 'What it is about', placeholder: 'attention' },
      {
        key: 'claim',
        label: 'What it claims',
        placeholder: 'a translation model can be built from attention alone',
      },
      AUDIENCE,
      LEVEL,
      sourceFrom(undefined),
    ],
    article: {
      title: 'Reading “{{paper}}”',
      dek: 'What {{authors}} asked, what they did, what they found, and what they were careful not to say.',
      question: 'What did “{{paper}}” show about {{concept}}, and how do we know?',
      bigIdea: 'The paper shows that {{claim}}, and it is honest about what that does not settle.',
      category: 'Practice & method',
      tags: 'paper, {{concept | slug}}',
      lead: 'link',
      support: ['tya', 'ness'],
    },
    hook: [
      '“{{paper}}” gets quoted more often than it gets read. It is shorter than its reputation.',
      'Open it beside this page. We will go through it in the order that makes sense, which is not the order it is printed in.',
      '{{#if audience}}This guide is for {{audience}}.{{/if}}',
    ],
    shortAnswer:
      '{{authors}} claim that {{claim}}. The rest of the paper is the reason to believe them.',
    sections: [
      {
        heading: 'The question nobody had answered',
        room: {
          name: 'Missing tile hall',
          setting: 'hall',
          cast: 'link',
          action: 'walks across a finished floor and stops at the one missing tile.',
          probe: 'How did everybody else get across?',
          meaning: 'A paper starts where the work before it stopped.',
          next: 'The gap has a shape. Somebody has to cut a tile to fit it.',
        },
        body: [
          'Read the first page and the last paragraph of the introduction. Skip the rest for now.',
          '~ Say what people could already do, and the one thing they could not.',
        ],
      },
      {
        heading: 'What they set up',
        room: {
          name: 'Measured bench workshop',
          setting: 'workshop',
          cast: 'link',
          with: 'tya',
          interaction: 'Tya hands over the same clay twice, so only the mold is different.',
          action: 'presses two tiles from the same clay in two different molds.',
          probe: 'If one tile fits and the other does not, what made the difference?',
          meaning: 'The setup decides what the result can prove.',
          next: 'Two tiles leave the bench together and only one will fit.',
        },
        body: [
          'Now go to the figure that shows the method. Read its caption before the text around it.',
          '~ Redraw that figure with half as many boxes.',
          '{{#if level is "beginner"}}~ Explain each symbol the first time you use it.{{/if}}',
        ],
      },
      {
        heading: 'What they found',
        room: {
          name: 'Fitted floor gallery',
          setting: 'gallery',
          cast: 'tya',
          with: 'link',
          interaction: 'Link shines a lamp along the floor to look for a raised edge.',
          action: 'drops both tiles over the gap, and one of them sits flush.',
          probe: 'How flush is flush enough?',
          meaning: 'A result is a size and a comparison, not a yes.',
          next: 'The tile fits here. Whether it fits other floors is still open.',
        },
        body: [
          'There is one table that carries the paper. Find it.',
          '~ Copy the two numbers that matter, with their units. Say what the difference would mean in practice.',
          callout(
            'evidence',
            'Check it yourself',
            'Give the table number and the page, so a reader can find it in a minute.',
          ),
        ],
      },
      {
        heading: 'What they were careful not to say',
        room: {
          name: 'Closed drawer archive',
          setting: 'archive',
          cast: 'link',
          action: 'finds three drawers with labels and nothing inside.',
          probe: 'Were they emptied, or never filled?',
          meaning: 'The limits section is where the authors tell you what to try next.',
          next: 'The empty drawers turn into a list of things to look for.',
        },
        body: [
          'Good papers mark their own edges. People who quote them usually do not.',
          '~ List two things the authors say they did not test, and one that you noticed.',
        ],
      },
      {
        heading: 'What to do with it',
        room: {
          name: 'Your own floor study',
          setting: 'study',
          cast: 'link',
          with: 'ness',
          interaction: 'Ness lifts the corner of the rug, and Link checks the gap underneath.',
          action: 'carries the spare tile home and looks for a gap of the same shape.',
          probe: 'Do you have this gap, or did you only like the tile?',
          meaning: 'A paper is useful when its question is also yours.',
          next: 'The spare tile answers the opening question for one more floor.',
        },
        body: [
          '~ Name one decision this paper could change, and one that it should not.',
          '{{#if level is "advanced"}}~ Point to the paper that disagrees with it most.{{/if}}',
        ],
      },
    ],
    remember: [
      '{{authors}} asked one question about {{concept}} that earlier work had left open.',
      'Their claim: {{claim}}.',
      'What they did not test is printed in the paper. Read that part too.',
    ],
    tryIt:
      'Say the claim, the setup and one limit of “{{paper}}” out loud in under a minute, with the paper closed.',
  }),
  articleStructure({
    id: 'myth-and-evidence',
    title: 'Correct a common belief',
    description:
      'Take a belief seriously, show the case that breaks it, and leave something better behind.',
    when: 'Smart people repeat something that is not quite true.',
    category: 'evidence',
    tags: ['myth', 'misconception', 'correction', 'short'],
    variables: [
      { ...CONCEPT, placeholder: 'database indexes' },
      {
        key: 'belief',
        label: 'What people believe',
        placeholder: 'more indexes always make a database faster',
      },
      {
        key: 'better',
        label: 'What to believe instead',
        placeholder: 'an index speeds up one kind of read and slows down every write',
      },
      AUDIENCE,
      LEVEL,
      sourceFrom([
        {
          label: 'Misinformation and its correction, 2012',
          value:
            'Lewandowsky, S., Ecker, U. K. H., Seifert, C. M., Schwarz, N., & Cook, J. (2012). Misinformation and its correction: Continued influence and successful debiasing. Psychological Science in the Public Interest, 13(3), 106-131.',
        },
      ]),
    ],
    article: {
      title: 'The half-truth about {{concept}}',
      dek: 'Why the belief feels right, the case that breaks it, and what to put in its place.',
      question: 'Is it true that {{belief}}?',
      bigIdea: 'Not quite: {{better}}.',
      category: 'Practice & method',
      tags: 'myths, {{concept | slug}}',
      lead: 'tya',
      support: ['leo', 'ness'],
    },
    hook: [
      'You have probably heard that {{belief}}. You may have said it. It is a reasonable thing to think.',
      '~ Say where the belief comes from. There is nearly always a case where it is true.',
      '{{#if audience}}For {{audience}}, it is also an expensive thing to be wrong about.{{/if}}',
    ],
    shortAnswer: '{{better | capitalize}}.',
    sections: [
      {
        heading: 'Why it feels right',
        room: {
          name: 'Painted door hall',
          setting: 'hall',
          cast: 'tya',
          with: 'leo',
          interaction: 'Leo holds out a handle, and there is nowhere on the door to fit it.',
          action:
            'knocks on a door that is painted on the wall and looks exactly like the real one.',
          probe: 'What would have to be true for this door to open?',
          meaning: 'A wrong belief usually copies the outside of a right one.',
          next: 'The handle with no door goes looking for the wall where it fits.',
        },
        body: [
          'Give the belief its best case. If the reader does not feel understood here, the rest will not land.',
          '~ Describe one situation where {{belief}} and it really does work out that way.',
        ],
      },
      {
        heading: 'The case that breaks it',
        room: {
          name: 'Two door workshop',
          setting: 'workshop',
          cast: 'tya',
          action: 'pushes both doors with the same weight, and only one of them moves.',
          probe: 'What is different, if they look the same?',
          meaning: 'One clear counterexample teaches more than ten warnings.',
          next: 'The door that moved is standing open without its handle.',
        },
        body: [
          'Now change one thing about that situation and run it again.',
          '~ Show the same example with one detail changed and a different ending. Use numbers.',
          callout('myth', 'The belief', '{{belief | capitalize}}.'),
          callout(
            'evidence',
            'What happens',
            'Put the measurement or the source here, right next to the claim it answers.',
          ),
        ],
      },
      {
        heading: 'What to believe instead',
        room: {
          name: 'Fitted handle study',
          setting: 'study',
          cast: 'leo',
          with: 'tya',
          interaction: 'Tya holds the open door still while Leo tightens the last screw.',
          action: 'fits the handle to the real door, so nobody has to guess again.',
          probe: 'How will the next person know which door is real?',
          meaning: 'Taking a belief away leaves a hole. Something has to go in it.',
          next: 'The fitted handle returns to the opening question with a better answer in its place.',
        },
        body: [
          'Here is the sentence to carry instead: {{better}}.',
          '~ Say it a second way, as something to do: “Before you …, check …”.',
          '{{#if level is "advanced"}}~ Add the case where the old belief is still the right shortcut.{{/if}}',
        ],
      },
    ],
    remember: [
      'The belief feels right because it is right somewhere.',
      'One changed detail is enough to break it.',
      'Carry this instead: {{better}}.',
    ],
    tryIt:
      'The next time you hear that {{belief}}, ask one question: “In which case?” Then listen for the detail.',
  }),
];
