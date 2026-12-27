import { articleStructure, callout } from './articleStructure';
import { AUDIENCE, CONCEPT, LEVEL, SYSTEM_SOURCES } from './articleVariables';

export const EXPLAIN_STRUCTURES = [
  articleStructure({
    id: 'deep-dive-mechanism',
    title: 'How it works inside',
    description: 'Follow one input through a system, step by step, until it comes out right.',
    when: 'The reader can use it but cannot say what it does.',
    category: 'explain',
    tags: ['mechanism', 'internals', 'systems', 'deep dive'],
    variables: [CONCEPT, AUDIENCE, LEVEL, SYSTEM_SOURCES],
    article: {
      title: 'Inside {{concept}}',
      dek: 'One input, followed from the moment it arrives to the result it leaves behind.',
      question:
        'What happens inside {{concept}}, step by step, and why does the result come out right?',
      bigIdea:
        'Inside {{concept}}, each step leaves the next one exactly what it needs, and that is why the result comes out right.',
      category: 'Systems & mechanisms',
      tags: 'mechanism, internals, {{concept | slug}}',
      lead: 'tya',
      support: ['leo', 'bruno'],
    },
    hook: [
      'Most of us have used {{concept}} without looking under the lid. Nothing goes wrong, so we do not ask how. Then one day something does, and the lid is all we can see.',
      '~ Replace this with one moment when not knowing what happens inside cost somebody an hour.',
      '{{#if audience}}This article is for {{audience}}.{{/if}} {{#if level is "beginner"}}You need no background. Every new word is explained where it first appears.{{else}}{{#if level is "advanced"}}It skips the basics and spends its time on the step that surprises people.{{else}}It assumes you have used {{concept}} at least once.{{/if}}{{/if}}',
    ],
    shortAnswer:
      'Inside {{concept}}, one step changes the input, a rule checks it, and the next step takes over. The rule is what makes the result safe to trust.',
    sections: [
      {
        heading: 'One input arrives',
        room: {
          name: 'Covered machine hall',
          setting: 'hall',
          cast: 'tya',
          with: 'leo',
          interaction:
            'Leo holds an empty cup under the outlet, so the ball has to come out somewhere.',
          action: 'drops one brass ball into the open top of a covered machine.',
          probe: 'Where will the ball come out, and what could change it on the way?',
          meaning: 'A mechanism is easier to follow when a single input makes the whole trip.',
          next: 'The covered machine hands over a question: what is under the lid?',
        },
        body: [
          'Take the smallest real input you can name and keep it for the whole article. Every section moves that same input one step further.',
          '~ Show the input here, exactly as it looks. Then ask the reader to guess the output before you go on.',
        ],
      },
      {
        heading: 'The step that does the work',
        room: {
          name: 'Open lid workshop',
          setting: 'workshop',
          cast: 'tya',
          action: 'lifts the lid and stops the one wheel that turns the ball around.',
          probe: 'Which wheel would you take out to break this machine?',
          meaning: 'Most parts of {{concept}} are support. One step changes the outcome.',
          next: 'The stopped wheel goes to the test bench, where its work can be checked.',
        },
        body: [
          'Strip away the parts that only carry the input from place to place. What is left is one step that changes it.',
          '~ Describe that step in two sentences. Then show the input before and after it.',
          '{{#if level is "advanced"}}~ Name the cost of this step, in time and in memory, and what it depends on.{{else}}~ Compare this step to something the reader has done by hand.{{/if}}',
        ],
      },
      {
        heading: 'What has to stay true',
        room: {
          name: 'Brass ring study',
          setting: 'study',
          cast: 'leo',
          with: 'tya',
          interaction: 'Tya turns the crank one notch at a time and waits until Leo nods.',
          action: 'checks the ball against a brass ring after every turn.',
          probe: 'What does the ring let through, and what does it stop?',
          meaning:
            'The ring is a rule that holds after every step. If it holds at the end, the result is right.',
          next: 'Every ball has passed the ring so far. The last room brings one that will not.',
        },
        body: [
          'A list of steps shows what happens. A rule that holds after each step shows why the result can be trusted.',
          '~ State the rule in one sentence. Then check it on the input you have been following, step by step.',
          callout(
            'note',
            'Say it plainly',
            'If the rule needs more than one sentence, it is probably two rules. Give the second one its own section.',
          ),
        ],
      },
      {
        heading: 'Where it stops working',
        room: {
          name: 'Too-wide ball archive',
          setting: 'archive',
          cast: 'tya',
          with: 'bruno',
          interaction: 'Bruno pushes the ball with one thumb, and the machine does not move.',
          action: 'sets a ball that is too wide on the rim and watches it sit there.',
          probe: 'Is the machine broken, or was it never built for this ball?',
          meaning: 'A limit is part of the explanation, not an apology at the end of it.',
          next: 'The stuck ball returns to the opening question with a sharper answer.',
        },
        body: [
          'Every mechanism is built for some inputs and not for others. Naming the edge is what lets a reader decide when to use it.',
          '- <strong>Works well when</strong> the input looks like the one you followed.',
          '- <strong>Slows down when</strong> one part of the input grows much faster than the rest.',
          '- <strong>Breaks when</strong> the rule from the last section can no longer hold.',
          '~ Replace the three lines with real cases, each with a number the reader can check.',
        ],
      },
    ],
    remember: [
      'One input goes in, one step changes it, and one rule keeps the result right.',
      'The rule holds after every step, not only at the end.',
      'You do not know {{concept}} until you know where the limits are.',
    ],
    tryIt:
      'Close the page and draw the route of one input through {{concept}}. Mark the step that does the work and write the rule beside it.',
  }),
  articleStructure({
    id: 'layer-by-layer',
    title: 'Simple first, then exact',
    description:
      'Explain one idea three times: as a picture, as a working model and as it really is.',
    when: 'The exact definition scares people away.',
    category: 'explain',
    tags: ['beginner', 'analogy', 'definition', 'levels'],
    variables: [
      CONCEPT,
      {
        key: 'everyday',
        label: 'Everyday picture',
        placeholder: 'a coat check that gives every coat a numbered hook',
        help: 'Something the reader has seen and could draw.',
      },
      AUDIENCE,
      LEVEL,
      SYSTEM_SOURCES,
    ],
    article: {
      title: '{{concept | capitalize}}, from simple to exact',
      dek: 'Start with a picture you already know and trade it, one piece at a time, for the real thing.',
      question: 'How far does the simple picture of {{concept}} go before it starts to mislead?',
      bigIdea:
        'A picture gets you started with {{concept}}, a working model lets you predict what happens, and the exact version tells you when both are wrong.',
      category: 'Systems & mechanisms',
      tags: 'foundations, {{concept | slug}}',
      lead: 'ness',
      support: ['tya', 'link'],
    },
    hook: [
      'Think of {{everyday}}. If you can picture that, you already hold the first half of {{concept}}.',
      'The other half is where the picture stops being true. This article goes there on purpose.',
      '{{#if audience}}It is written for {{audience}}.{{/if}}',
    ],
    shortAnswer:
      'For {{concept}}, picture {{everyday}}. That holds up to a point, and the exact version is for what lies past it.',
    sections: [
      {
        heading: 'The picture',
        room: {
          name: 'Wooden model hall',
          setting: 'hall',
          cast: 'ness',
          with: 'tya',
          interaction:
            'Tya reaches for the real tool, and Ness puts the wooden one in the open hand instead.',
          action: 'carves a wooden copy that has the shape of the tool and none of its edges.',
          probe: 'What can you learn from the wooden copy, and what can it never do?',
          meaning: 'A picture is safe to hold and easy to remember. It is not the thing itself.',
          next: 'The wooden copy moves to the bench, where it has to do some work.',
        },
        body: [
          'Here is the picture again: {{everyday}}.',
          '~ Point at three parts of the picture and say what each one stands for. Stop at three.',
        ],
      },
      {
        heading: 'A model you can predict with',
        room: {
          name: 'Hinge workshop',
          setting: 'workshop',
          cast: 'ness',
          action: 'adds one metal hinge to the wooden copy, and now it opens and closes.',
          probe: 'What can this model do that the carved one could not?',
          meaning: 'A working model lets you say what will happen before it happens.',
          next: 'The model gives an answer. The next room measures how close it is.',
        },
        body: [
          'A picture tells you what something is like. A model tells you what it will do next.',
          '~ Give the reader a small case and ask for a prediction. Then show the answer.',
          '{{#if level is "beginner"}}~ Use numbers small enough to check on paper.{{else}}~ Use a case where a careless reader predicts the wrong thing.{{/if}}',
        ],
      },
      {
        heading: 'The exact version',
        room: {
          name: 'Steel gauge study',
          setting: 'study',
          cast: 'link',
          with: 'ness',
          interaction: 'Ness slides the model into the gauge, and Link reads the gap that is left.',
          action: 'measures the model against a steel gauge and marks where light shows through.',
          probe: 'How wide is the gap, and does it matter for this job?',
          meaning:
            'The exact version is the gauge. It is slower to use and settles every argument.',
          next: 'The marked gap becomes a warning sign in the last room.',
        },
        body: [
          'Now the careful sentence, with every word doing a job.',
          '~ Write the exact definition. Under it, take each word in turn and say what would change without it.',
          callout(
            'evidence',
            'Where this comes from',
            'Give the definition as your source states it, and say which edition or version you used.',
          ),
        ],
      },
      {
        heading: 'Where the picture lies',
        room: {
          name: 'Warning sign gallery',
          setting: 'gallery',
          cast: 'ness',
          action:
            'hangs the wooden copy on the wall with a red string tied to the part that is wrong.',
          probe: 'Which part would mislead somebody who only ever saw the copy?',
          meaning: 'A picture you know the limits of is more useful than one you trust completely.',
          next: 'The tagged copy goes home with the reader, safe to use again.',
        },
        body: [
          'Something is missing from every picture of {{concept}}. This is the part that costs people time.',
          '~ Name one thing the picture suggests that is not true, and what happens to someone who believes it.',
        ],
      },
    ],
    remember: [
      'Use the picture to remember {{concept}}, and the model to predict what happens.',
      'Reach for the exact version when two people disagree.',
      'Keep the picture, and keep the string on the part that is wrong.',
    ],
    tryIt:
      'Explain {{concept}} out loud with the picture only. Then say one sentence that starts with “The picture is wrong when”.',
  }),
  articleStructure({
    id: 'two-approaches',
    title: 'Compare two approaches',
    description:
      'Give two options the same job, then find the one question that picks between them.',
    when: 'Readers keep asking which one they should use.',
    category: 'explain',
    tags: ['comparison', 'decision', 'versus', 'trade-off'],
    variables: [
      { ...CONCEPT, label: 'The job to be done', placeholder: 'loading a long list page by page' },
      { key: 'first_option', label: 'First approach', placeholder: 'offset paging' },
      { key: 'second_option', label: 'Second approach', placeholder: 'cursor paging' },
      {
        key: 'deciding_fact',
        label: 'What decides it',
        placeholder: 'rows are added while people are reading',
        help: 'One fact about the situation, not about the tools.',
      },
      AUDIENCE,
      LEVEL,
      SYSTEM_SOURCES,
    ],
    article: {
      title: '{{first_option | capitalize}} or {{second_option}}?',
      dek: 'Two ways to handle {{concept}}, the price of each, and the one question that settles it.',
      question:
        'When is it worth the extra work to choose {{second_option}} over {{first_option}}?',
      bigIdea:
        'Choose between {{first_option}} and {{second_option}} by asking whether {{deciding_fact}}, not by asking which one is better.',
      category: 'Systems & mechanisms',
      tags: 'comparison, decisions, {{first_option | slug}}, {{second_option | slug}}',
      lead: 'link',
      support: ['ness', 'tya'],
    },
    hook: [
      'Two people on the same team solve {{concept}} in two different ways. Both of them are right, for the problem each one has in mind.',
      '~ Replace this with the real disagreement you saw, and what each side was worried about.',
      '{{#if audience}}This is for {{audience}}.{{/if}}',
    ],
    shortAnswer: 'Start with {{first_option}}. Move to {{second_option}} when {{deciding_fact}}.',
    sections: [
      {
        heading: 'One job, two roads',
        room: {
          name: 'Fork in the road hall',
          setting: 'hall',
          cast: 'link',
          with: 'ness',
          interaction:
            'Ness ties the same label to both parcels, so neither road gets an easier load.',
          action: 'sets two equal parcels at the start of two roads.',
          probe: 'What has to be the same before this race is fair?',
          meaning: 'A comparison only means something when both options carry the same load.',
          next: 'One parcel goes down each road, and each road charges its own price.',
        },
        body: [
          'Before comparing answers, agree on the job. Here it is {{concept}}.',
          '~ List what the job needs: how much data, how fast, how often, and what must never go wrong.',
        ],
      },
      {
        heading: '{{first_option | capitalize}}: quick to start',
        room: {
          name: 'Toll gate gallery',
          setting: 'gallery',
          cast: 'link',
          action: 'takes the straight road and pays a coin at every gate.',
          probe: 'What happens to the purse when the road gets longer?',
          meaning:
            'You can begin with {{first_option}} today. The price arrives a little at a time.',
          next: 'The lighter purse makes the longer road worth a look.',
        },
        body: [
          '~ Show {{first_option}} doing the job in the fewest lines or steps you can.',
          '- <strong>What you get:</strong> little to build and little to explain.',
          '- <strong>What you pay:</strong> the cost that grows with use.',
        ],
      },
      {
        heading: '{{second_option | capitalize}}: more to set up',
        room: {
          name: 'Marker trail workshop',
          setting: 'workshop',
          cast: 'ness',
          with: 'link',
          interaction: 'Link hammers in each marker while Ness holds the line tight.',
          action: 'walks the long road once and leaves a marker at every turn.',
          probe: 'What do the markers save on the second trip?',
          meaning:
            'With {{second_option}}, the work comes first and pays you back on every later trip.',
          next: 'Two honest prices now lie side by side. One question can choose between them.',
        },
        body: [
          '~ Show {{second_option}} doing the same job, with the same input as before.',
          '- <strong>What you get:</strong> a cost that stays flat as use grows.',
          '- <strong>What you pay:</strong> more to build, and one more thing that can be wrong.',
          '{{#if level is "advanced"}}~ Add the failure that only {{second_option}} can have.{{/if}}',
        ],
      },
      {
        heading: 'The question that decides',
        room: {
          name: 'Parcel scale study',
          setting: 'study',
          cast: 'link',
          with: 'ness',
          interaction: 'Ness waits at the fork with both maps until Link reads the scale.',
          action: 'weighs the parcel before choosing a road.',
          probe: 'Which road would you take if the scale moved the other way?',
          meaning: 'The situation chooses. The tools do not.',
          next: 'The weighed parcel answers the opening question and names what would change the answer.',
        },
        body: [
          'Ask whether {{deciding_fact}}. If yes, choose {{second_option}}. If no, stay with {{first_option}}.',
          '~ Give one real case on each side of the line, and one case that sits on it.',
          callout(
            'myth',
            'Common trap',
            'Picking the option that scales furthest, for a job that will never grow that far.',
          ),
        ],
      },
    ],
    remember: [
      'Give both options the same job before comparing them.',
      'With {{first_option}} you pay later. With {{second_option}} you pay first.',
      'The deciding question is whether {{deciding_fact}}.',
    ],
    tryIt:
      'Think of a place where you use {{first_option}} or {{second_option}} today. Answer the deciding question for it and write down what would change your mind.',
  }),
  articleStructure({
    id: 'trade-off-map',
    title: 'Explain a trade-off',
    description:
      'One dial, two good things, and why turning toward one gives up some of the other.',
    when: 'There is no best setting, only a right one for now.',
    category: 'explain',
    tags: ['trade-off', 'tuning', 'configuration', 'limits'],
    variables: [
      { ...CONCEPT, label: 'The setting', placeholder: 'how long a cache keeps an answer' },
      {
        key: 'low_end',
        label: 'Turned down, you get',
        placeholder: 'fresh answers and a busy database',
      },
      {
        key: 'high_end',
        label: 'Turned up, you get',
        placeholder: 'a quiet database and older answers',
      },
      AUDIENCE,
      LEVEL,
      SYSTEM_SOURCES,
    ],
    article: {
      title: 'Choosing {{concept}}',
      dek: 'What you gain at each end, what you give up, and how to find your own setting.',
      question: 'How do you choose {{concept}} when both directions cost something?',
      bigIdea:
        'There is no best value for {{concept}}: decide which loss you can live with, then measure that one.',
      category: 'Systems & mechanisms',
      tags: 'trade-offs, tuning',
      lead: 'link',
      support: ['bruno', 'ness'],
    },
    hook: [
      'Somebody set {{concept}} once, years ago, and nobody remembers why. Changing it feels risky. Leaving it alone is also a choice.',
      '~ Replace this with a time when the setting was wrong and how people noticed.',
    ],
    shortAnswer:
      'Turned down, you get {{low_end}}. Turned up, you get {{high_end}}. Pick the loss your users will forgive.',
    sections: [
      {
        heading: 'One dial, two good things',
        room: {
          name: 'Two-bucket hall',
          setting: 'hall',
          cast: 'link',
          with: 'bruno',
          interaction: 'Bruno carries in one jug of water and shows that there is no second jug.',
          action: 'holds one jug over two empty buckets that both need filling.',
          probe: 'How can both buckets be full?',
          meaning: 'A trade-off exists because both sides are worth having.',
          next: 'The jug tips all the way to one side to see what is lost.',
        },
        body: [
          'Both ends of this dial are good. That is what makes it hard.',
          '~ Name the two good things in the words your users would use, not in the words of the settings page.',
          '{{#if audience}}For {{audience}}, the first one is usually felt sooner.{{/if}}',
        ],
      },
      {
        heading: 'Turned all the way down',
        room: {
          name: 'Left bucket workshop',
          setting: 'workshop',
          cast: 'link',
          action: 'pours the whole jug to the left and hears the right bucket ring empty.',
          probe: 'Who notices the empty bucket first?',
          meaning: 'At this end you get {{low_end}}.',
          next: 'The empty bucket asks for the opposite test.',
        },
        body: [
          'Turn {{concept}} down to the lowest useful value and watch what happens.',
          '~ Give a number you measured at this end, and how you measured it.',
        ],
      },
      {
        heading: 'Turned all the way up',
        room: {
          name: 'Right bucket workshop',
          setting: 'workshop',
          cast: 'ness',
          with: 'link',
          interaction: 'Link keeps one hand on the left bucket and calls out when it runs dry.',
          action: 'pours the whole jug to the right until it runs over the rim.',
          probe: 'What is the water on the floor worth?',
          meaning: 'At this end you get {{high_end}}, and past some point the extra buys nothing.',
          next: 'Two extremes leave a line on each bucket. The setting lives between the lines.',
        },
        body: [
          'Now the other end. Most of the gain comes early, and the last part costs the most.',
          '~ Show the point where turning further stopped helping.',
          '{{#if level is "advanced"}}~ Plot both costs on one chart and mark where they cross.{{/if}}',
        ],
      },
      {
        heading: 'Find your setting',
        room: {
          name: 'Marked glass observatory',
          setting: 'observatory',
          cast: 'link',
          with: 'ness',
          interaction:
            'Ness draws a line on the glass, and Link stops pouring when the water touches it.',
          action: 'pours slowly and watches one mark instead of both buckets.',
          probe: 'Which bucket got the mark, and why that one?',
          meaning: 'You cannot watch everything. Mark the loss that matters most and stop there.',
          next: 'The mark turns an argument about settings into something you can check.',
        },
        body: [
          '1. Write down the worst result your users would accept on each side.',
          '2. Start in the middle and move one step at a time.',
          '3. Watch the side you marked. Stop when it touches the line.',
          '4. Write the reason next to the number, so the next person does not have to guess.',
        ],
      },
    ],
    remember: [
      'Both ends of the dial are good. That is why it is a trade-off.',
      'The first turn helps the most. The last one costs the most.',
      'Mark the loss you will not accept, and write down why.',
    ],
    tryIt:
      'Open one real configuration that sets {{concept}}. Write one sentence beside the number that says which loss it accepts.',
  }),
];
