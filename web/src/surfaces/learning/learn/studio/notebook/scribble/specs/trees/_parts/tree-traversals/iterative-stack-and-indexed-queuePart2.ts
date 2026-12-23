import type { SpecStep } from '../../../../spec/scribbleSpec';

export const stepsPart2: SpecStep[] = [
  {
    id: 'levelorder',
    label: 'Levelorder walk',
    title: 'Levelorder: a line with a moving head',
    tone: 'purple',
    body: [
      'Levelorder uses a [[purple|queue]]: rooms join a line at the back. Instead of cutting the front room off the line, a number called **head** just walks along it.',
      'Everything before head has already been written. When head reaches the end of the line, every room is done.',
    ],
    note: 'The main way cuts the front off with q[1:]. Here nothing is ever removed: the line only grows, and head moves.',
    scene: {
      kind: 'array',
      headline: 'head walks along the queue',
      rows: [
        { label: 'queue', values: [1, '', '', '', ''] },
        { label: 'notebook', values: ['', '', '', '', ''], showIndex: false },
      ],
      frames: [
        {
          hint: 'The queue starts with room 1 alone, and head is 0. The notebook is empty.',
          pointers: [{ at: 0, label: 'head', tone: 'purple' }],
          board: [
            { label: 'head', value: '0', tone: 'purple' },
            { label: 'queue size', value: '1' },
          ],
        },
        {
          hint: 'head 0: take room 1 and write it. Its rooms 2 and 3 join the back.',
          values: [
            [1, 2, 3, '', ''],
            [1, '', '', '', ''],
          ],
          pointers: [{ at: 0, label: 'head', tone: 'purple' }],
          marks: [
            { row: 0, from: 0, tone: 'orange', style: 'ring' },
            { row: 0, from: 1, to: 2, tone: 'yellow', style: 'fill' },
          ],
          links: [{ from: [0, 0], to: [1, 0], tone: 'orange' }],
          board: [
            { label: 'head', value: '0', tone: 'purple' },
            { label: 'queue size', value: '3' },
          ],
        },
        {
          hint: 'head 1: take room 2 and write it. Its rooms 4 and 5 join the back.',
          values: [
            [1, 2, 3, 4, 5],
            [1, 2, '', '', ''],
          ],
          pointers: [{ at: 1, label: 'head', tone: 'purple' }],
          marks: [
            { row: 0, from: 0, tone: 'green', style: 'done' },
            { row: 0, from: 1, tone: 'orange', style: 'ring' },
            { row: 0, from: 3, to: 4, tone: 'yellow', style: 'fill' },
          ],
          links: [{ from: [0, 1], to: [1, 1], tone: 'orange' }],
          board: [
            { label: 'head', value: '1', tone: 'purple' },
            { label: 'queue size', value: '5' },
          ],
        },
        {
          hint: 'head 2: take room 3 and write it. No rooms join, and nothing is cut off.',
          values: [
            [1, 2, 3, 4, 5],
            [1, 2, 3, '', ''],
          ],
          pointers: [{ at: 2, label: 'head', tone: 'purple' }],
          marks: [
            { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
            { row: 0, from: 2, tone: 'orange', style: 'ring' },
          ],
          links: [{ from: [0, 2], to: [1, 2], tone: 'orange' }],
          board: [
            { label: 'head', value: '2', tone: 'purple' },
            { label: 'queue size', value: '5' },
          ],
        },
        {
          hint: 'head 3: take room 4 and write it. Nothing below it.',
          values: [
            [1, 2, 3, 4, 5],
            [1, 2, 3, 4, ''],
          ],
          pointers: [{ at: 3, label: 'head', tone: 'purple' }],
          marks: [
            { row: 0, from: 0, to: 2, tone: 'green', style: 'done' },
            { row: 0, from: 3, tone: 'orange', style: 'ring' },
          ],
          links: [{ from: [0, 3], to: [1, 3], tone: 'orange' }],
          board: [
            { label: 'head', value: '3', tone: 'purple' },
            { label: 'queue size', value: '5' },
          ],
        },
        {
          hint: 'head 4: take room 5 and write it. Nothing below it.',
          values: [
            [1, 2, 3, 4, 5],
            [1, 2, 3, 4, 5],
          ],
          pointers: [{ at: 4, label: 'head', tone: 'purple' }],
          marks: [
            { row: 0, from: 0, to: 3, tone: 'green', style: 'done' },
            { row: 0, from: 4, tone: 'orange', style: 'ring' },
          ],
          links: [{ from: [0, 4], to: [1, 4], tone: 'orange' }],
          board: [
            { label: 'head', value: '4', tone: 'purple' },
            { label: 'queue size', value: '5' },
          ],
        },
        {
          hint: 'head becomes 5, the end of the queue, so the loop stops.',
          pointers: [{ at: 5, label: 'head', tone: 'purple' }],
          marks: [{ row: 0, from: 0, to: 4, tone: 'green', style: 'done' }],
          board: [
            { label: 'head', value: '5', tone: 'purple' },
            { label: 'queue size', value: '5' },
          ],
          say: { text: 'levelorder: 1 2 3 4 5', tone: 'purple' },
        },
      ],
    },
  },
  {
    id: 'answer',
    label: 'Four notebooks',
    title: 'Read the four notebooks',
    tone: 'pink',
    body: [
      'Same five rooms, four different notebooks, and exactly the same answers as the main way. The order name picks the row.',
      'Notice room 1: first in preorder and levelorder, in the middle for inorder, last for postorder.',
    ],
    note: 'preorder [1,2,4,5,3] · inorder [4,2,5,1,3] · postorder [4,5,2,3,1] · levelorder [1,2,3,4,5].',
    scene: {
      kind: 'grid',
      headline: 'One tree, four orders',
      rowLabels: ['pre', 'in', 'post', 'lvl'],
      cells: [
        [1, 2, 4, 5, 3],
        [4, 2, 5, 1, 3],
        [4, 5, 2, 3, 1],
        [1, 2, 3, 4, 5],
      ],
      frames: [
        {
          hint: 'Each row is what treeTraversals returns for that order name.',
          marks: [
            { r: 0, c: 0, c2: 4, tone: 'orange', style: 'fill' },
            { r: 1, c: 0, c2: 4, tone: 'blue', style: 'fill' },
            { r: 2, c: 0, c2: 4, tone: 'green', style: 'fill' },
            { r: 3, c: 0, c2: 4, tone: 'purple', style: 'fill' },
          ],
        },
        {
          hint: 'Room 1 (circled) moves around: first, middle, last, first.',
          marks: [
            { r: 0, c: 0, tone: 'pink', style: 'ring' },
            { r: 1, c: 3, tone: 'pink', style: 'ring' },
            { r: 2, c: 4, tone: 'pink', style: 'ring' },
            { r: 3, c: 0, tone: 'pink', style: 'ring' },
          ],
          say: { text: 'the order name decides where the room lands', tone: 'pink' },
        },
      ],
    },
  },
];
