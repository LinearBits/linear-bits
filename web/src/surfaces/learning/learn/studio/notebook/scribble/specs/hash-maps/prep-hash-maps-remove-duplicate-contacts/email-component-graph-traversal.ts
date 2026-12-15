import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference's): contacts 1:[a, b], 2:[c], 3:[d, b], 4:[e, c], 5:[f, d], 6:[g]
 *   → [5:[f, d], 4:[e, c], 6:[g]].
 * Trace of the graph-traversal variant (instrumented Go; the code stores list
 * positions 0..5, drawn here as contact numbers 1..6):
 *   index: a:1, b:1,3, c:2,4, d:3,5, e:4, f:5, g:6.
 *   start 1: push 1. pop 1 (rep 1): a → [1], b → [1, 3] push 3; a, b deleted.
 *            pop 3 (rep 3): d → [3, 5] push 5; b already gone.
 *            pop 5 (rep 5): f → [5]; d gone. stack empty → keep 5.
 *   start 2: push 2. pop 2 (rep 2): c → [2, 4] push 4. pop 4 (rep 4): e → [4]; c gone → keep 4.
 *   starts 3, 4, 5 visited → skip. start 6: pop 6, g → [6] → keep 6.
 */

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
  edges: [
    { from: '3', to: '1', weight: 'b' },
    { from: '4', to: '2', weight: 'c' },
    { from: '5', to: '3', weight: 'd' },
  ],
};

type Mark = NonNullable<GraphFrame['edges']>[number];
const walked = (from: string, to: string): Mark => ({ from, to, tone: 'green' });
const walking = (from: string, to: string): Mark => ({ from, to, tone: 'green', style: 'bold' });

const groupTones = {
  '1': 'blue',
  '3': 'blue',
  '5': 'blue',
  '2': 'orange',
  '4': 'orange',
  '6': 'teal',
} as const;
const emails = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-remove-duplicate-contacts',
  solution: {
    approachId: 'email-component-graph-traversal',
    label: 'Email-component graph traversal',
    file: 'variants/email-component-graph.go',
  },
  title: 'Duplicate Contacts by exploring groups',
  kicker: 'An email index, a stack of contacts to visit, and each group’s last contact',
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
          { from: 1, to: 2, label: 'explore', tone: 'faint', dashed: true },
        ],
        footer: 'This time: index the emails, then explore each group.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Leader arrows, or explore each group?',
      tone: 'pink',
      body: [
        'The main way keeps an owner book (email → first contact) and joins groups by pointing one [[purple|leader]] at another, union-find style.',
        'This way builds an [[orange|email index]] (email → every contact that has it), then starts at an unvisited contact and visits everyone it can reach, with a stack as its to-do pile.',
      ],
      note: 'Both read each email about once. The index stores a list per email instead of one owner, and there are no leader arrows to follow.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the groups',
        cards: [
          {
            title: 'Leader arrows',
            lines: ['email → first owner', 'shared? join leaders', 'keep one per leader'],
            value: 'union-find',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Explore groups',
            lines: ['email → all its contacts', 'a stack visits a group', 'keep its last contact'],
            value: 'O(c + e)',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'Here we explore. c = contacts, e = email entries.',
      },
    },
    {
      id: 'key-idea',
      label: 'Groups you can reach',
      title: 'A person is everything you can reach',
      tone: 'purple',
      body: [
        'Draw a line between two contacts whenever they share an email. Then one person is a whole [[blue|group]]: every contact you can reach by walking lines.',
        'For each group, the answer keeps the contact that comes [[pink|last]] in the list, unchanged. Groups are listed in the order their first contact appears.',
      ],
      scene: {
        ...people,
        headline: 'Lines = a shared email',
        frames: [
          {
            hint: 'Three shared emails: b joins 1 and 3, d joins 3 and 5, c joins 2 and 4.',
            edges: [walked('3', '1'), walked('4', '2'), walked('5', '3')],
          },
          {
            hint: 'Walk the lines: {1, 3, 5} is one person, {2, 4} another, and 6 is alone.',
            edges: [walked('3', '1'), walked('4', '2'), walked('5', '3')],
            tones: groupTones,
            board: [{ label: 'people', value: '3', tone: 'purple' }],
          },
          {
            hint: 'Each group keeps its last contact in the list: 5, then 4, then 6.',
            edges: [walked('3', '1'), walked('4', '2'), walked('5', '3')],
            tones: groupTones,
            nodes: { '5': 'done', '4': 'done', '6': 'done' },
            tags: { '5': 'keep', '4': 'keep', '6': 'keep' },
            say: { text: '1 and 5 share nothing, but 3 links them', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'index',
      label: 'The email index',
      title: 'List every contact under each email',
      tone: 'orange',
      body: [
        'Walk the contacts once. Under each of a contact’s emails, write that contact’s number. That is the [[orange|email index]].',
        'An email with **two** numbers under it is a line between two contacts. b lists 1 and 3: there is the line from 1 to 3.',
      ],
      note: 'The code writes list positions 0 to 5. We draw contact numbers 1 to 6, which here is the same order.',
      scene: {
        kind: 'array',
        headline: 'byEmail: email → contacts',
        showIndex: false,
        rows: [
          { label: 'email', values: emails },
          { label: 'contacts', values: ['', '', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Seven emails, nothing written under them yet.',
          },
          {
            hint: 'Contact 1 has a and b: write 1 under both.',
            values: [emails, ['1', '1', '', '', '', '', '']],
            marks: [{ row: 1, from: 0, to: 1, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'Contact 2 has c: write 2 under c.',
            values: [emails, ['1', '1', '2', '', '', '', '']],
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'Contact 3 has d and b: d gets 3, and b now lists 1 and 3.',
            values: [emails, ['1', '1,3', '2', '3', '', '', '']],
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: 'Contact 4 has e and c: e gets 4, and c now lists 2 and 4.',
            values: [emails, ['1', '1,3', '2,4', '3', '4', '', '']],
            marks: [
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 4, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: 'Contact 5 has f and d; contact 6 has g. The index is complete.',
            values: [emails, ['1', '1,3', '2,4', '3,5', '4', '5', '6']],
            marks: [
              { row: 1, from: 1, to: 3, tone: 'purple', style: 'ring' },
              { row: 1, from: 5, to: 6, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'shared', value: 'b, c, d', tone: 'purple' }],
            say: { text: 'two numbers under an email = one line', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'explore-first',
      label: 'Explore a group',
      title: 'Pop a contact, push everyone it touches',
      tone: 'green',
      body: [
        'Contact 1 is not in a group yet, so start a new one: mark it **visited** and push it on the [[green|stack]]. Then repeat: pop the top contact, read the index under each of its emails, and push every unvisited contact listed there.',
        'Each email is torn out of the index once it is read, so no list is scanned twice. rep remembers the contact seen that comes **latest** in the list.',
      ],
      note: 'A contact is marked visited when it is pushed, so it can never be pushed twice.',
      scene: {
        ...people,
        headline: 'Group of contact 1',
        frames: [
          {
            hint: 'Contact 1 is not visited. Mark it and push it on the stack. rep = 1.',
            nodes: { '1': 'frontier' },
            tags: { '1': 'rep' },
            strip: { label: 'stack', items: ['1'] },
            board: [{ label: 'rep', value: '1' }],
          },
          {
            hint: 'Pop 1. a lists only 1. b lists 1 and 3: 3 is new, so mark and push it.',
            nodes: { '1': 'current', '3': 'frontier' },
            tags: { '1': 'rep' },
            edges: [walking('3', '1')],
            strip: { label: 'stack', items: ['3'] },
            board: [
              { label: 'rep', value: '1' },
              { label: 'torn out', value: 'a, b', tone: 'orange' },
            ],
          },
          {
            hint: 'Pop 3, later in the list: rep = 3. d lists 3 and 5: push 5. b was torn out already.',
            nodes: { '1': 'visited', '3': 'current', '5': 'frontier' },
            tags: { '3': 'rep' },
            edges: [walked('3', '1'), walking('5', '3')],
            strip: { label: 'stack', items: ['5'] },
            board: [
              { label: 'rep', value: '3' },
              { label: 'torn out', value: 'a, b, d', tone: 'orange' },
            ],
          },
          {
            hint: 'Pop 5: rep = 5. f lists only 5, and d is gone. Nothing new: the stack is empty.',
            nodes: { '1': 'visited', '3': 'visited', '5': 'current' },
            tags: { '5': 'rep' },
            edges: [walked('3', '1'), walked('5', '3')],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'rep', value: '5' },
              { label: 'torn out', value: 'a, b, d, f', tone: 'orange' },
            ],
          },
          {
            hint: 'Group {1, 3, 5} is complete. Keep its rep: contact 5, the last of the three.',
            nodes: { '1': 'done', '3': 'done', '5': 'done' },
            tones: { '1': 'blue', '3': 'blue', '5': 'blue' },
            tags: { '5': 'keep' },
            edges: [walked('3', '1'), walked('5', '3')],
            board: [{ label: 'kept', value: '5', tone: 'pink' }],
            say: { text: 'stack empty → the whole group is found', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'explore-rest',
      label: 'The other groups',
      title: 'Next unvisited contact, next group',
      tone: 'blue',
      body: [
        'The outer loop moves on through the list. Contact 2 is not visited, so it starts the second group. Contacts already visited are skipped.',
        'Each group is kept in the order its **first** contact turned up: 1’s group, then 2’s, then 6’s.',
      ],
      scene: {
        ...people,
        headline: 'The outer loop: contacts 2 to 6',
        frames: [
          {
            hint: 'Contact 2 is not visited: mark it, push it. rep = 2.',
            nodes: { '1': 'dim', '3': 'dim', '5': 'dim', '2': 'frontier' },
            tones: { '1': 'blue', '3': 'blue', '5': 'blue' },
            tags: { '2': 'rep' },
            edges: [walked('3', '1'), walked('5', '3')],
            strip: { label: 'stack', items: ['2'] },
            board: [
              { label: 'rep', value: '2' },
              { label: 'kept', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop 2. c lists 2 and 4: 4 is new, so mark and push it.',
            nodes: { '1': 'dim', '3': 'dim', '5': 'dim', '2': 'current', '4': 'frontier' },
            tones: { '1': 'blue', '3': 'blue', '5': 'blue' },
            tags: { '2': 'rep' },
            edges: [walked('3', '1'), walked('5', '3'), walking('4', '2')],
            strip: { label: 'stack', items: ['4'] },
            board: [
              { label: 'rep', value: '2' },
              { label: 'kept', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop 4: rep = 4. e lists only 4, and c is gone. Stack empty: keep contact 4.',
            nodes: { '1': 'dim', '3': 'dim', '5': 'dim', '2': 'done', '4': 'done' },
            tones: { '1': 'blue', '3': 'blue', '5': 'blue', '2': 'orange', '4': 'orange' },
            tags: { '4': 'keep' },
            edges: [walked('3', '1'), walked('5', '3'), walked('4', '2')],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'rep', value: '4' },
              { label: 'kept', value: '5, 4', tone: 'pink' },
            ],
          },
          {
            hint: 'Contacts 3, 4 and 5 were visited already: the outer loop skips them.',
            nodes: { '1': 'dim', '2': 'dim', '3': 'visited', '4': 'visited', '5': 'visited' },
            tones: { '1': 'blue', '3': 'blue', '5': 'blue', '2': 'orange', '4': 'orange' },
            tags: { '3': 'skip', '4': 'skip', '5': 'skip' },
            edges: [walked('3', '1'), walked('5', '3'), walked('4', '2')],
            board: [{ label: 'kept', value: '5, 4', tone: 'pink' }],
          },
          {
            hint: 'Contact 6: push it, pop it. g lists only 6. Nothing to add: keep contact 6.',
            nodes: { '6': 'done', '5': 'done', '4': 'done' },
            tones: groupTones,
            tags: { '5': 'keep', '4': 'keep', '6': 'keep' },
            edges: [walked('3', '1'), walked('5', '3'), walked('4', '2')],
            board: [
              { label: 'kept', value: '5, 4, 6', tone: 'pink' },
              { label: 'index', value: 'empty', tone: 'orange' },
            ],
            say: { text: 'every email was read exactly once', tone: 'green' },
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
        'Each kept contact is the group’s [[pink|last]] one in the list, unchanged, the same answer the leader arrows give.',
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
        'byEmail is the email index. The outer loop starts a group at each unvisited contact. The inner loop pops from the stack, tears each email out of the index, and pushes the new contacts it lists.',
      ],
      note: 'representative holds a list position, so the biggest one is the contact that comes last in the list.',
      scene: {
        kind: 'code',
        code: 'type Contact struct {\n\tID     int\n\tEmails []string\n}\n\nfunc removeDuplicateContacts(contacts []Contact) []Contact {\n\tbyEmail := make(map[string][]int)\n\tfor index, contact := range contacts {\n\t\tfor _, email := range contact.Emails {\n\t\t\tbyEmail[email] = append(byEmail[email], index)\n\t\t}\n\t}\n\tvisited := make([]bool, len(contacts))\n\tresult := make([]Contact, 0)\n\tfor start := range contacts {\n\t\tif visited[start] {\n\t\t\tcontinue\n\t\t}\n\t\tvisited[start] = true\n\t\tstack := []int{start}\n\t\trepresentative := start\n\t\tfor len(stack) > 0 {\n\t\t\tcurrent := stack[len(stack)-1]\n\t\t\tstack = stack[:len(stack)-1]\n\t\t\tif current > representative {\n\t\t\t\trepresentative = current\n\t\t\t}\n\t\t\tfor _, email := range contacts[current].Emails {\n\t\t\t\tneighbors := byEmail[email]\n\t\t\t\tdelete(byEmail, email)\n\t\t\t\tfor _, neighbor := range neighbors {\n\t\t\t\t\tif !visited[neighbor] {\n\t\t\t\t\t\tvisited[neighbor] = true\n\t\t\t\t\t\tstack = append(stack, neighbor)\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tresult = append(result, contacts[representative])\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'byEmail := make(map[string][]int)',
            note: 'the index: email → contacts',
            tone: 'blue',
            role: 'setup',
            why: 'Instead of union-find, this method links contacts through a shared-email index and walks it like a graph.',
          },
          {
            match: 'for index, contact := range contacts',
            note: 'each contact once',
            tone: 'blue',
            role: 'loop',
            why: 'One pass over the contacts builds the whole index.',
          },
          {
            match: 'for _, email := range contact.Emails',
            note: 'each of its emails',
            tone: 'blue',
            role: 'loop',
            why: 'Every email is a possible link to another contact.',
          },
          {
            match: 'byEmail[email] = append(byEmail[email], index)',
            note: 'list this contact under the email',
            tone: 'blue',
            role: 'push',
            why: 'b ends up listing contacts 1 and 3 — the edge that joins them.',
          },
          {
            match: 'visited := make([]bool, len(contacts))',
            note: 'who is already in a group',
            tone: 'purple',
            role: 'setup',
            why: 'Each contact belongs to exactly one group, so it must be reached only once.',
          },
          {
            match: 'result := make([]Contact, 0)',
            note: 'one kept contact per group',
            tone: 'green',
            role: 'setup',
            why: 'The answer gets one contact for every group found.',
          },
          {
            match: 'for start := range contacts',
            note: 'try each contact as a group start',
            tone: 'blue',
            role: 'loop',
            why: 'Any contact not yet reached starts a brand-new group.',
          },
          {
            match: 'if visited[start] {',
            note: 'already in a group: skip',
            tone: 'red',
            role: 'guard',
            why: 'Contacts 3, 4 and 5 were reached from 1 and 2, so they start nothing.',
          },
          {
            match: 'continue',
            note: 'next start',
            tone: 'red',
            role: 'guard',
            why: 'Skipping keeps each group from being counted twice.',
          },
          {
            match: 'visited[start] = true',
            note: 'mark the start',
            tone: 'purple',
            role: 'store',
            why: 'Marking before the walk stops the start from being pushed again.',
          },
          {
            match: 'stack := []int{start}',
            note: 'a new group starts here',
            tone: 'orange',
            role: 'setup',
            why: 'A stack holds contacts reached but not yet explored — a depth-first walk.',
          },
          {
            match: 'representative := start',
            note: 'the group’s rep so far',
            tone: 'green',
            role: 'setup',
            why: 'The kept contact is the group’s last one in the list; start is the first guess.',
          },
          {
            match: 'for len(stack) > 0',
            note: 'until the group has no new contacts',
            tone: 'orange',
            role: 'loop',
            why: 'An empty stack means every contact sharing an email has been reached.',
          },
          {
            match: 'current := stack[len(stack)-1]',
            note: 'pop the top contact',
            tone: 'orange',
            role: 'pop',
            why: 'Taking the newest contact explores deep first: 1, then 3, then 5.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'remove it from the stack',
            tone: 'orange',
            role: 'pop',
            why: 'Shrinking the slice completes the pop.',
          },
          {
            match: 'if current > representative {',
            note: 'later in the list: new rep',
            tone: 'green',
            role: 'compare',
            why: 'The answer keeps the last contact of each group, so the rep becomes 3, then 5.',
          },
          {
            match: 'representative = current',
            note: 'this one is the rep now',
            tone: 'green',
            role: 'update',
            why: 'The highest position seen in the group wins.',
          },
          {
            match: 'for _, email := range contacts[current].Emails',
            note: 'follow each of its emails',
            tone: 'blue',
            role: 'loop',
            why: 'Each email leads to the other contacts that share it.',
          },
          {
            match: 'neighbors := byEmail[email]',
            note: 'who shares this email?',
            tone: 'blue',
            role: 'lookup',
            why: 'For b this gives contacts 1 and 3.',
          },
          {
            match: 'delete(byEmail, email)',
            note: 'tear the email out: read once',
            tone: 'red',
            role: 'store',
            why: 'Deleting means each email list is read only once, so the walk stays linear in total emails.',
          },
          {
            match: 'for _, neighbor := range neighbors',
            note: 'each contact on that email',
            tone: 'blue',
            role: 'loop',
            why: 'Every one of them belongs in this group.',
          },
          {
            match: 'if !visited[neighbor] {',
            note: 'new contact: mark and push',
            tone: 'purple',
            role: 'guard',
            why: 'Contact 1 is already marked, so only 3 is pushed from b.',
          },
          {
            match: 'visited[neighbor] = true',
            note: 'mark it as in this group',
            tone: 'purple',
            role: 'store',
            why: 'Marking at push time stops it being pushed twice.',
          },
          {
            match: 'stack = append(stack, neighbor)',
            note: 'explore it later',
            tone: 'orange',
            role: 'push',
            why: 'Its own emails will be followed when it is popped.',
          },
          {
            match: 'result = append(result, contacts[representative])',
            note: 'keep the group’s last contact',
            tone: 'green',
            role: 'push',
            why: 'Group {1, 3, 5} keeps 5, {2, 4} keeps 4, and {6} keeps 6.',
          },
          {
            match: 'return result',
            note: '5, 4 and 6: one per person',
            tone: 'green',
            role: 'result',
            why: 'Each group added exactly one contact, its last one, so six contacts come back as three.',
          },
        ],
        cost: {
          time: 'each contact pushed once, each email read once → O(c + e)',
          space: 'index, visited marks, stack, answer → O(c + e)',
        },
      },
    },
  ],
};

export default spec;
