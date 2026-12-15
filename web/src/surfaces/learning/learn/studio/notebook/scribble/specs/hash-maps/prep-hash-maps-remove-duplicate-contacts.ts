import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: contacts 1:[a, b], 2:[c], 3:[d, b], 4:[e, c], 5:[f, d], 6:[g]
 *   → [5:[f, d], 4:[e, c], 6:[g]].
 * Trace from the catalog solution (instrumented):
 *   1 claims a, b. 2 claims c.
 *   3 claims d; b is owned by 1 → union(3, 1): roots 3, 1 → parent[1] = 3.
 *   4 claims e; c is owned by 2 → union(4, 2): roots 4, 2 → parent[2] = 4.
 *   5 claims f; d is owned by 3 → union(5, 3): roots 5, 3 → parent[3] = 5.
 *   6 claims g.  parent = {1: 3, 2: 4, 3: 5, 4: 4, 5: 5, 6: 6}.
 *   output pass: find(1) walks 1 → 3 → 5 and halves the path (parent[1] = 5),
 *   emit 5; find(2) = 4, emit 4; 3, 4, 5 → leaders already seen; find(6) = 6, emit 6.
 * The contact slice is walked in order, so Go and Python behave the same.
 */

/** Shared-email lines run leader → newcomer so each parent arrow bows aside. */
const shares = [
  { from: '3', to: '1', weight: 'b' },
  { from: '4', to: '2', weight: 'c' },
  { from: '5', to: '3', weight: 'd' },
];

const people: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 10, y: 15 },
    { id: '3', x: 45, y: 42 },
    { id: '5', x: 80, y: 15 },
    { id: '2', x: 10, y: 85 },
    { id: '4', x: 45, y: 85 },
    { id: '6', x: 85, y: 80 },
  ],
  edges: shares.map((edge) => ({ ...edge, hidden: true })),
};

const withArrows: Omit<GraphScene, 'frames' | 'headline'> = {
  ...people,
  edges: [
    { from: '1', to: '3', hidden: true, directed: true },
    { from: '2', to: '4', hidden: true, directed: true },
    { from: '3', to: '5', hidden: true, directed: true },
    ...people.edges,
  ],
};

/** The output pass adds the 1 → 5 shortcut that path halving draws. */
const withShortcut: Omit<GraphScene, 'frames' | 'headline'> = {
  ...withArrows,
  edges: [{ from: '1', to: '5', hidden: true, directed: true }, ...withArrows.edges],
};

type Mark = NonNullable<GraphFrame['edges']>[number];
const share = (from: string, to: string): Mark => ({ from, to, tone: 'green' });
const arrow = (from: string, to: string): Mark => ({ from, to, tone: 'purple' });

const groupTones = {
  '1': 'blue',
  '3': 'blue',
  '5': 'blue',
  '2': 'orange',
  '4': 'orange',
  '6': 'teal',
} as const;

const allShares = [share('3', '1'), share('4', '2'), share('5', '3')];
const finalArrows = [arrow('1', '3'), arrow('2', '4'), arrow('3', '5')];
const owners = ['a:1', 'b:1', 'c:2', 'd:3', 'e:4', 'f:5', 'g:6'];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-remove-duplicate-contacts',
  title: 'How Remove Duplicate Contacts works',
  kicker: 'Six phone contacts, seven email addresses, and a leader for every person',
  steps: [
    {
      id: 'story',
      label: 'The messy phone',
      title: 'Which contacts are the same person?',
      tone: 'teal',
      body: [
        'Your phone has six contacts, numbered 1 to 6. Each holds some email addresses, which we will call **a** to **g**.',
        'Two contacts are the **same person** if they share an email, or are linked through a [[purple|chain]] of shared emails. Keep just one contact per person.',
      ],
      note: 'Contacts: 1 has a, b · 2 has c · 3 has d, b · 4 has e, c · 5 has f, d · 6 has g.',
      scene: {
        kind: 'story',
        headline: 'Six contacts, but how many people?',
        props: [
          {
            icon: 'phone',
            label: 'Six contacts',
            sub: 'numbered 1 to 6',
            tone: 'blue',
            badge: '6',
          },
          { icon: 'envelope', label: 'Emails', sub: 'seven, a to g', tone: 'orange' },
          { icon: 'person', label: 'One per person', sub: 'duplicates gone', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'group', tone: 'faint', dashed: true },
        ],
        footer: 'Sharing even one email means the same person.',
      },
    },
    {
      id: 'chains',
      label: 'Links and chains',
      title: 'A chain joins contacts that share nothing',
      tone: 'purple',
      body: [
        'Draw a line between two contacts whenever they share an email. 1 and 3 share **b**, 3 and 5 share **d**, 2 and 4 share **c**.',
        'Contact 1 and contact 5 share no email at all. But both are linked to 3, so all three are the [[blue|same person]]. That gives **3 people**.',
      ],
      scene: {
        ...people,
        headline: 'Lines = a shared email',
        frames: [
          {
            hint: 'Three shared emails: b joins 1 and 3, d joins 3 and 5, c joins 2 and 4.',
            edges: allShares,
          },
          {
            hint: 'Follow the lines: {1, 3, 5} is one person, {2, 4} another, 6 is alone.',
            edges: allShares,
            tones: groupTones,
            board: [{ label: 'people', value: '3', tone: 'purple' }],
            say: { text: '1 and 5 are joined through 3', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Compare every pair?',
      title: 'Compare every pair, or use an owner book?',
      tone: 'pink',
      body: [
        'One way: compare every contact with every other one, looking for a shared email. Six contacts already make 15 pairs, and chains like 1–3–5 need even more passes.',
        'A better way: keep an [[orange|owner book]] that says which contact first used each email, and give each group one [[purple|leader]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the groups',
        cards: [
          {
            title: 'Every pair',
            lines: ['15 pairs for 6 contacts', 'chains need more passes', 'grows very fast'],
            value: 'slow',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Owner book',
            lines: ['email → first contact', 'seen it? join groups', 'one walk over contacts'],
            value: 'fast',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Joining groups with leaders is called union-find.',
      },
    },
    {
      id: 'walk',
      label: 'Walk the contacts',
      title: 'Claim new emails, join on old ones',
      tone: 'orange',
      body: [
        'Every contact starts as its own [[purple|leader]], tagged lead. For each email: if no one owns it yet, the contact **claims** it in the owner book.',
        'If someone already owns it, the two groups **join**: the old group’s leader gets an [[purple|arrow]] pointing to the new contact’s leader.',
      ],
      note: 'An arrow 1 → 3 means “ask 3 who my leader is”. Follow arrows until a contact marked lead.',
      scene: {
        ...withArrows,
        headline: 'Owner book and leader arrows',
        frames: [
          {
            hint: 'Six contacts, six leaders, and an empty owner book.',
            tags: { '1': 'lead', '2': 'lead', '3': 'lead', '4': 'lead', '5': 'lead', '6': 'lead' },
            strip: { label: 'owners', items: [] },
          },
          {
            hint: 'Contact 1: emails a and b are new. 1 claims both.',
            nodes: { '1': 'current' },
            tags: { '1': 'lead', '2': 'lead', '3': 'lead', '4': 'lead', '5': 'lead', '6': 'lead' },
            strip: { label: 'owners', items: owners.slice(0, 2) },
          },
          {
            hint: 'Contact 2: email c is new. 2 claims it.',
            nodes: { '2': 'current' },
            tags: { '1': 'lead', '2': 'lead', '3': 'lead', '4': 'lead', '5': 'lead', '6': 'lead' },
            strip: { label: 'owners', items: owners.slice(0, 3) },
          },
          {
            hint: 'Contact 3: claims d. But b belongs to 1! Join: leader 1 now points to 3.',
            nodes: { '3': 'current' },
            tones: { '1': 'blue', '3': 'blue' },
            tags: { '2': 'lead', '3': 'lead', '4': 'lead', '5': 'lead', '6': 'lead' },
            edges: [share('3', '1'), arrow('1', '3')],
            strip: { label: 'owners', items: owners.slice(0, 4) },
          },
          {
            hint: 'Contact 4: claims e. But c belongs to 2! Join: leader 2 now points to 4.',
            nodes: { '4': 'current' },
            tones: { '1': 'blue', '3': 'blue', '2': 'orange', '4': 'orange' },
            tags: { '3': 'lead', '4': 'lead', '5': 'lead', '6': 'lead' },
            edges: [share('3', '1'), share('4', '2'), arrow('1', '3'), arrow('2', '4')],
            strip: { label: 'owners', items: owners.slice(0, 5) },
          },
          {
            hint: 'Contact 5: claims f. But d belongs to 3, whose leader is 3. Now 3 points to 5.',
            nodes: { '5': 'current' },
            tones: { '1': 'blue', '3': 'blue', '5': 'blue', '2': 'orange', '4': 'orange' },
            tags: { '4': 'lead', '5': 'lead', '6': 'lead' },
            edges: [...allShares, ...finalArrows],
            strip: { label: 'owners', items: owners.slice(0, 6) },
          },
          {
            hint: 'Contact 6: claims g. Nobody else has g, so 6 stays alone.',
            nodes: { '6': 'current' },
            tones: groupTones,
            tags: { '4': 'lead', '5': 'lead', '6': 'lead' },
            edges: [...allShares, ...finalArrows],
            strip: { label: 'owners', items: owners },
            board: [{ label: 'leaders', value: '5, 4, 6', tone: 'purple' }],
            say: { text: 'the newest contact in a group becomes its leader', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'pick',
      label: 'One per leader',
      title: 'Walk again, keep one contact per leader',
      tone: 'green',
      body: [
        'Walk the contacts in order once more. For each, follow the arrows to its [[purple|leader]]. The first time a leader shows up, keep that **leader’s** contact. After that, skip.',
        'Following arrows also takes a shortcut: a contact jumps to point at its grandparent, so the next walk is shorter.',
      ],
      note: 'The kept contact is the leader itself, with its own emails, not a merge of the group.',
      scene: {
        ...withShortcut,
        headline: 'Find each leader, keep it once',
        frames: [
          {
            hint: 'Contact 1: its arrow goes to 3, and 3’s arrow goes to 5, its grandparent.',
            nodes: { '1': 'current' },
            tones: groupTones,
            tags: { '4': 'lead', '5': 'lead', '6': 'lead' },
            edges: [
              ...allShares,
              { from: '1', to: '3', tone: 'orange', style: 'bold' },
              { from: '3', to: '5', tone: 'orange', style: 'bold' },
              arrow('2', '4'),
            ],
            strip: { label: 'kept', items: [] },
          },
          {
            hint: 'Shortcut: 1 now points straight at 5 and jumps there. Leader 5 is new: keep it.',
            nodes: { '1': 'current', '5': 'done' },
            tones: groupTones,
            tags: { '4': 'lead', '5': 'lead', '6': 'lead' },
            edges: [
              ...allShares,
              { from: '1', to: '5', tone: 'orange', style: 'bold' },
              arrow('2', '4'),
              arrow('3', '5'),
            ],
            strip: { label: 'kept', items: ['5'] },
            say: { text: 'parent[1] = parent[parent[1]] = 5', tone: 'teal' },
          },
          {
            hint: 'Contact 2: follow 2 → 4. Leader 4 is new: keep contact 4.',
            nodes: { '2': 'current', '5': 'done', '4': 'done' },
            tones: groupTones,
            tags: { '4': 'lead', '5': 'lead', '6': 'lead' },
            edges: [
              ...allShares,
              arrow('1', '5'),
              { from: '2', to: '4', tone: 'orange', style: 'bold' },
              arrow('3', '5'),
            ],
            strip: { label: 'kept', items: ['5', '4'] },
          },
          {
            hint: 'Contacts 3, 4 and 5 lead to 5, 4 and 5. Already kept: skip all three.',
            nodes: { '3': 'dim', '5': 'done', '4': 'done' },
            tones: groupTones,
            tags: { '4': 'lead', '5': 'lead', '6': 'lead' },
            edges: [...allShares, arrow('1', '5'), arrow('2', '4'), arrow('3', '5')],
            strip: { label: 'kept', items: ['5', '4'] },
          },
          {
            hint: 'Contact 6 is its own leader, and new: keep contact 6.',
            nodes: { '6': 'done', '5': 'done', '4': 'done' },
            tones: groupTones,
            tags: { '4': 'lead', '5': 'lead', '6': 'lead' },
            edges: [...allShares, arrow('1', '5'), arrow('2', '4'), arrow('3', '5')],
            strip: { label: 'kept', items: ['5', '4', '6'] },
            board: [{ label: 'people', value: '3', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three contacts, one per person',
      tone: 'pink',
      body: [
        'The phone keeps contact **5** (f, d), contact **4** (e, c) and contact **6** (g). That is three people, in the order their groups first appeared.',
        'Each kept contact is the group’s [[pink|last]] one in the list, unchanged. Emails a and b from contact 1 are not copied over.',
      ],
      note: 'Answer: [5: f, d] [4: e, c] [6: g].',
      scene: {
        kind: 'array',
        headline: 'The cleaned-up phone',
        showIndex: false,
        rows: [
          { label: 'contact', values: [5, 4, 6] },
          { label: 'emails', values: ['f,d', 'e,c', 'g'] },
        ],
        frames: [
          {
            hint: 'Group 1, 3, 5 keeps 5. Group 2, 4 keeps 4. Contact 6 keeps itself.',
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'fill' },
              { row: 0, from: 1, tone: 'orange', style: 'fill' },
              { row: 0, from: 2, tone: 'teal', style: 'fill' },
            ],
            board: [{ label: 'kept', value: '3 contacts', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'parent holds the leader arrows. emailOwner is the owner book. The first loop claims or joins. The second loop follows arrows to each leader and keeps the leader once.',
      ],
      note: 'The shortcut in find keeps arrow chains short, so each find takes only a few hops.',
      scene: {
        kind: 'code',
        code: 'type Contact struct {\n\tID     int\n\tEmails []string\n}\n\nfunc removeDuplicateContacts(contacts []Contact) []Contact {\n\tparent := make(map[int]int)\n\tfind := func(x int) int {\n\t\tfor parent[x] != x {\n\t\t\tparent[x] = parent[parent[x]]\n\t\t\tx = parent[x]\n\t\t}\n\t\treturn x\n\t}\n\tunion := func(a, b int) {\n\t\tra, rb := find(a), find(b)\n\t\tif ra != rb {\n\t\t\tparent[rb] = ra\n\t\t}\n\t}\n\temailOwner := make(map[string]int)\n\tbyID := make(map[int]Contact)\n\tfor _, c := range contacts {\n\t\tparent[c.ID] = c.ID\n\t\tbyID[c.ID] = c\n\t\tfor _, e := range c.Emails {\n\t\t\tif owner, ok := emailOwner[e]; ok {\n\t\t\t\tunion(c.ID, owner)\n\t\t\t} else {\n\t\t\t\temailOwner[e] = c.ID\n\t\t\t}\n\t\t}\n\t}\n\tseen := make(map[int]bool)\n\tvar out []Contact\n\tfor _, c := range contacts {\n\t\troot := find(c.ID)\n\t\tif seen[root] {\n\t\t\tcontinue\n\t\t}\n\t\tseen[root] = true\n\t\tout = append(out, byID[root])\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'parent := make(map[int]int)',
            note: 'leader arrows: contact → its leader',
            tone: 'purple',
            role: 'setup',
            why: 'Each contact points toward the leader of its group; same leader means same person.',
          },
          {
            match: 'find := func(x int) int',
            note: 'find: who leads this contact?',
            tone: 'purple',
            role: 'setup',
            why: 'Groups are chains of arrows, so finding a leader means following them to the end.',
          },
          {
            match: 'for parent[x] != x',
            note: 'follow arrows until a leader',
            tone: 'purple',
            role: 'loop',
            why: 'A leader points at itself, so the walk stops there.',
          },
          {
            match: 'parent[x] = parent[parent[x]]',
            note: 'shortcut: point at the grandparent',
            tone: 'teal',
            role: 'update',
            why: 'Skipping a step on every visit keeps the chains short, so later finds are fast.',
          },
          {
            match: 'x = parent[x]',
            note: 'step up the chain',
            tone: 'purple',
            role: 'move',
            why: 'Move one arrow closer to the leader.',
          },
          {
            match: 'return x',
            note: "the group's leader",
            tone: 'purple',
            role: 'result',
            why: 'Two contacts are the same person exactly when find gives the same leader.',
          },
          {
            match: 'union := func(a, b int)',
            note: 'union: merge two groups',
            tone: 'green',
            role: 'setup',
            why: 'A shared email proves two contacts are one person, so their groups must join.',
          },
          {
            match: 'ra, rb := find(a), find(b)',
            note: 'the two leaders',
            tone: 'green',
            role: 'lookup',
            why: 'Groups are joined at their leaders, not at the contacts themselves, so chains stay connected.',
          },
          {
            match: 'if ra != rb',
            note: 'different groups?',
            tone: 'green',
            role: 'compare',
            why: 'If both already share a leader, joining again would do nothing — or make a loop.',
          },
          {
            match: 'parent[rb] = ra',
            note: 'old leader points to the new one',
            tone: 'purple',
            role: 'store',
            why: "When 3 meets b, contact 1's leader now points at 3; later d makes 3 point at 5.",
          },
          {
            match: 'emailOwner := make(map[string]int)',
            note: 'the owner book: email → contact',
            tone: 'orange',
            role: 'setup',
            why: 'The book remembers the first contact with each email, so a repeat is spotted instantly.',
          },
          {
            match: 'byID := make(map[int]Contact)',
            note: 'contacts by number',
            tone: 'blue',
            role: 'setup',
            why: "At the end we keep each leader's own contact, so we must find it by its ID.",
          },
          {
            match: 'for _, c := range contacts',
            note: 'each contact once',
            tone: 'blue',
            role: 'loop',
            why: 'One walk over the contacts and their emails builds every group.',
          },
          {
            match: 'parent[c.ID] = c.ID',
            note: 'every contact starts as a leader',
            tone: 'purple',
            role: 'store',
            why: 'Before any email is shared, each contact is its own one-person group.',
          },
          {
            match: 'byID[c.ID] = c',
            note: 'file the contact by number',
            tone: 'blue',
            role: 'store',
            why: 'So byID[5] later hands back contact 5 with its emails f, d.',
          },
          {
            match: 'for _, e := range c.Emails',
            note: 'each of its emails',
            tone: 'orange',
            role: 'loop',
            why: 'Sharing even one email means the same person, so every email is checked.',
          },
          {
            match: 'if owner, ok := emailOwner[e]; ok',
            note: 'is this email already owned?',
            tone: 'orange',
            role: 'lookup',
            why: 'ok says if an earlier contact already listed this email, like b for contact 1.',
          },
          {
            match: 'union(c.ID, owner)',
            note: 'email already owned: join groups',
            tone: 'green',
            role: 'recurse',
            why: 'Contact 3 has b, owned by 1, so 1 and 3 become one group.',
          },
          {
            match: 'emailOwner[e] = c.ID',
            note: 'new email: claim it',
            tone: 'orange',
            role: 'store',
            why: 'The first contact to list an email owns it; later ones will join its group.',
          },
          {
            match: 'seen := make(map[int]bool)',
            note: 'leaders already kept',
            tone: 'red',
            role: 'setup',
            why: 'Each group must show up once, so we remember which leaders were kept.',
          },
          {
            match: 'var out []Contact',
            note: 'the cleaned-up phone',
            tone: 'pink',
            role: 'setup',
            why: 'One contact per person goes here.',
          },
          {
            match: 'for _, c := range contacts',
            note: 'second walk over the contacts',
            tone: 'pink',
            role: 'loop',
            why: 'Walking in the original order keeps the output order fixed.',
          },
          {
            match: 'root := find(c.ID)',
            note: "this contact's leader",
            tone: 'purple',
            role: 'lookup',
            why: 'Contacts 1, 3 and 5 all lead to 5; 2 and 4 lead to 4.',
          },
          {
            match: 'if seen[root]',
            note: 'leader already kept: skip',
            tone: 'red',
            role: 'compare',
            why: 'Contacts 3 and 5 have the same leader as 1, so they add nothing new.',
          },
          {
            match: 'continue',
            note: 'next contact',
            tone: 'red',
            role: 'guard',
            why: 'Duplicates are dropped here.',
          },
          {
            match: 'seen[root] = true',
            note: 'mark this leader as kept',
            tone: 'red',
            role: 'store',
            why: 'Any later contact in the same group will now be skipped.',
          },
          {
            match: 'out = append(out, byID[root])',
            note: 'keep the leader’s own contact',
            tone: 'pink',
            role: 'push',
            why: 'Each group is shown by its leader: 5, 4 and 6.',
          },
          {
            match: 'return out',
            note: 'three contacts, one per person',
            tone: 'pink',
            role: 'result',
            why: 'Six contacts were really three people.',
          },
        ],
        cost: {
          time: 'each email once, short finds → O(E log n) at worst',
          space: 'owner book, arrows and contacts by ID → O(E + n)',
        },
      },
    },
  ],
};

export default spec;
