import type { PatternQuestQuestion, PatternQuestTopicId } from './types';

export interface PatternQuestExample {
  input: string;
  output: string;
}

type ExampleTuple = readonly [input: string, output: string];

const EXAMPLES = {
  arrays: [
    ['[2, 7, 11, 15] · target 9', '[2, 7]'],
    ['[2, 7, 11, 15] · target 9', '[0, 1]'],
    ['[1, 2, 3, 4, 5] · k 2', '[4, 5, 1, 2, 3]'],
    ['[0, 1, 0, 3, 12]', '[1, 3, 12, 0, 0]'],
    ['[2, 3, -2, 4]', '6'],
    ['[1, 2, 3]', '[1, 3, 2]'],
    ['[1, 2, 3, 4]', '[24, 12, 8, 6]'],
    ['[2, 2, 1, 1, 1, 2, 2]', '2'],
    ['a [1,2,3,0,0,0] · b [2,5,6]', '[1, 2, 2, 3, 5, 6]'],
    ['[100, 4, 200, 1, 3, 2]', '4'],
    ['[1,8,6,2,5,4,8,3,7]', '49'],
    ['[0,1,0,2,1,0,1,3,2,1,2,1]', '6'],
    ['[-1,0,1,2,-1,-4]', '[[-1,-1,2], [-1,0,1]]'],
    ['[7, 1, 5, 3, 6, 4]', '5'],
    ['[1, 1, 2, 2, 3]', 'length 3 · [1, 2, 3]'],
    ['[3, 4, -1, 1]', '2'],
  ],
  strings: [
    ['waterbottle · erbottlewat', 'true'],
    ['babad', 'bab'],
    ['{[()]}', 'true'],
    ['haystack sadbutsad · needle sad', '0'],
    ['[eat, tea, tan, ate]', '[[eat, tea, ate], [tan]]'],
    ['[flower, flow, flight]', 'fl'],
    ['3[a2[c]]', 'accaccacc'],
    ['1994', 'MCMXCIV'],
    ['/a/./b/../../c/', '/c'],
    ['n 5', '111221'],
    ['A man, a plan, a canal: Panama', 'true'],
    ['PAYPALISHIRING · rows 3', 'PAHNAPLSIIGYIR'],
    ['123 × 45', '5535'],
    ['AAAAACCCCCAAAAACCCCCCAAAAAGGGTTT', '[AAAAACCCCC, CCCCCAAAAA]'],
    ['1-(2+3)', '-4'],
    ['abba · dog cat cat dog', 'true'],
  ],
  'hash-maps': [
    ['[2, 7, 11, 15] · target 9', '[0, 1]'],
    ['notebook', 'n'],
    ['[{a:1,b:x}, {a:1,b:y}, {a:1,b:x}]', '(1,x) → 2 · (1,y) → 1'],
    ['[1, 1, 1] · k 2', '2'],
    ['egg · add', 'true'],
    ['eceba · k 2', '3'],
    ['[1, 3, 4, 2, 2]', '2'],
    ['[1,1,1,2,2,3] · k 2', '[1, 2]'],
    ['[100, 4, 200, 1, 3, 2]', '4'],
    ['put(1,A), put(2,B), get(1)', 'A · key 1 becomes recent'],
    ['[1,2,1,3,4,2,3] · k 4', '[3, 4, 4, 3]'],
    ['note aa · magazine aab', 'true'],
    ['[1,2,2,1] ∩ [2,2]', '[2, 2]'],
    ['[tree, b, aa, ccc]', '[b, aa, tree, ccc]'],
    ['[1,0,-1,0,-2,2] · target 0', '3 unique quadruplets'],
    ['foo@1s · foo@8s · foo@11s', 'allow · block · allow'],
  ],
  'linked-lists': [
    ['1 → 2 → 3 → ∅', '3 → 2 → 1 → ∅'],
    ['3 → 2 → 0 → -4 ↗ node 2', 'true'],
    ['1 → 2 → 4 · 1 → 3 → 4', '1 → 1 → 2 → 3 → 4 → 4'],
    ['1 → 2 → 3 → 4 → 5 · n 2', '1 → 2 → 3 → 5'],
    ['1 → 2 → 3 → 4', '1 → 4 → 2 → 3'],
    ['1 → 2 → 2 → 1', 'true'],
    ['A: 4 → 1 → 8 · B: 5 → 6 → 1 → 8', 'node 8'],
    ['2 → 4 → 3 + 5 → 6 → 4', '7 → 0 → 8'],
    ['4 → 2 → 1 → 3', '1 → 2 → 3 → 4'],
    ['7(random ∅) → 13(random 7)', 'deep copy with same links'],
    ['1 → 2 → 3 → 4 → 5 · k 2', '4 → 5 → 1 → 2 → 3'],
    ['1 → 1 → 2 → 3 → 3', '1 → 2 → 3'],
    ['1 → 2 → 3 → 4', '2 → 1 → 4 → 3'],
    ['1 → 2 → 3 → 4 → 5', '1 → 3 → 5 → 2 → 4'],
    ['1 ⇄ 2(child 3 ⇄ 4) ⇄ 5', '1 ⇄ 2 ⇄ 3 ⇄ 4 ⇄ 5'],
    ['get A · put B · touch A', 'A moves to most-recent end'],
  ],
  'stacks-queues': [
    ['{[()]}', 'true'],
    ['[2, 1, +, 3, *]', '9'],
    ['[73,74,75,71,69,72,76,73]', '[1,1,4,2,1,1,0,0]'],
    ['[1,3,-1,-3,5,3,6,7] · k 3', '[3,3,5,5,6,7]'],
    ['push 1 · push 2 · pop', '1'],
    ['S . # / . . # / # . E', '4 steps'],
    ['3[a2[c]]', 'accaccacc'],
    ['[2, 1, 5, 6, 2, 3]', '10'],
    ['push -2, 0, -3 · getMin', '-3'],
    ['push 1 · push 2 · top', '2'],
    ['1432219 · k 3', '1219'],
    ['[2, 1, 2, 4, 3]', '[4,2,4,-1,-1]'],
    ['A A A B B B · cooldown 2', '8 intervals'],
    ['ping 1 · 100 · 3001 · 3002', '[1, 2, 3, 3]'],
    ['/a/./b/../../c/', '/c'],
    ['tree [3,9,20,null,null,15,7]', '[[3], [9,20], [15,7]]'],
  ],
  trees: [
    ['[3,9,20,null,null,15,7]', '[[3], [9,20], [15,7]]'],
    ['[2,1,3]', 'true'],
    ['root 3 · nodes 5 and 1', '3'],
    ['[1,2,3,null,null,4,5]', '1,2,#,#,3,4,#,#,5,#,#'],
    ['[-10,9,20,null,null,15,7]', '42'],
    ['[4,2,7,1,3,6,9]', '[4,7,2,9,6,3,1]'],
    ['[1,2,3,4,5]', '3 edges'],
    ['pre [3,9,20,15,7] · in [9,3,15,20,7]', '[3,9,20,null,null,15,7]'],
    ['BST [3,1,4,null,2] · k 1', '1'],
    ['[1,2,3] · [1,2,3]', 'true'],
    ['[1,2,3,null,5,null,4]', '[1, 3, 4]'],
    ['[1,2,5,3,4]', '1 → 2 → 3 → 4 → 5'],
    ['[5,4,8,11,null,13,4] · target 22', 'true'],
    ['complete tree with 6 nodes', '6'],
    ['[3,9,20,null,null,15,7]', '[[3], [20,9], [15,7]]'],
    ['BST [3,1,4,null,null,2]', '[2,1,4,null,null,3]'],
  ],
  tries: [
    ['words [car, card, care] · prefix car', '[car, card, care]'],
    ['board [[A,B],[C,D]] · word ABD', 'true'],
    ['insert apple · search app · startsWith app', 'false · true'],
    ['roots [cat, bat, rat] · cattle battery', 'cat bat'],
    ['[3, 10, 5, 25, 2, 8]', '28'],
    ['products [mobile, mouse] · typed mou', '[mobile, mouse] → [mouse]'],
    ['[w, wo, wor, worl, world]', 'world'],
    ['insert apple 3 · app 2 · sum ap', '5'],
    ['add bad, dad, mad · search .ad', 'true'],
    ['[cat, cats, dog, catsdog]', '[catsdog]'],
    ['[bat, tab, cat]', '[[0,1], [1,0]]'],
    ['stream a,b,c,d · query cd', 'true'],
    ['words [apple, app, app] · prefix app', '3'],
    ['[a, b, a]', '[[0,2], [2,0]]'],
    ['[flower, flow, flight]', 'fl'],
    ['words [apple] · prefix ap · suffix le', 'index 0'],
  ],
  heaps: [
    ['[3,2,1,5,6,4] · k 2', '5'],
    ['1→4→5 · 1→3→4 · 2→6', '1→1→2→3→4→4→5→6'],
    ['[i:2, love:2, coding:1] · k 2', '[i, love]'],
    ['add 1 · add 2 · median · add 3', '1.5 · 2'],
    ['A A A B B B · cooldown 2', '8 intervals'],
    ['[(1,3), (-2,2), (5,8)] · k 2', '[(-2,2), (1,3)]'],
    ['[4,10,15] · [1,12] · [7,8,10]', '[10,12]'],
    ['aaabc', 'abaca'],
    ['n 10', '12'],
    ['a [1,7,11] · b [2,4,6] · k 3', '[(1,2), (1,4), (1,6)]'],
    ['[2,7,4,1,8,1]', '1'],
    ['[[0,30], [5,10], [15,20]]', '2 rooms'],
    ['[[1,5,9],[10,11,13],[12,13,15]] · k 8', '13'],
    ['user follows 2,3 · recent posts 8,9,10', '[10, 9, 8]'],
    ['n 3 · flights · src 0 · dst 3 · k 1', '700'],
    ['A(p3,d5), B(p1,d2), C(p2,d4)', 'A → C → B'],
  ],
  matrices: [
    ['[[1,4,7],[2,5,8],[3,6,9]] · target 6', 'true'],
    ['[[1,2,3],[4,5,6],[7,8,9]]', '[[7,4,1],[8,5,2],[9,6,3]]'],
    ['[[1,1,1],[1,0,1],[1,1,1]]', '[[1,0,1],[0,0,0],[1,0,1]]'],
    ['[[1,1,0],[0,1,0],[1,0,1]]', '2'],
    ['[[1,2,3],[4,5,6],[7,8,9]]', '[1,2,3,6,9,8,7,4,5]'],
    ['[[1,3,1],[1,5,1],[4,2,1]]', '7'],
    ['board [oath,pea,eat,rain]', '[oath, eat]'],
    ['[[1,2,2,3],[3,2,3,4],[2,4,5,3]]', 'cells reaching both oceans'],
    ['[[0,1,0],[0,0,1],[1,1,1]]', '[[0,0,0],[1,0,1],[0,1,1]]'],
    ['[[1,2,3],[4,5,6],[7,8,9]]', '[1,2,4,7,5,3,6,8,9]'],
    ['[[1,3,5],[7,9,11]] · target 9', 'true'],
    ['[[1,0,1,0,0],[1,0,1,1,1],[1,1,1,1,1]]', '6'],
    ['grid 3×3 · k 1 obstacle removal', '4 steps'],
    ['[[1,2],[3,4]]', 'transpose [[1,3],[2,4]]'],
    ['heights [[1,2],[4,3]]', '[(0,1), (1,0), (1,1)]'],
    ['[[1,0,1],[1,1,1],[1,1,1]]', '11 squares'],
  ],
  database: [
    ['customers {1,2} · orders by {2}', '[customer 1]'],
    ['A salaries [100,90] · B [120,80]', 'A 90 · B 80'],
    ['sales 10, 20, 5 by day', '10, 30, 35'],
    ['a@x.com, b@x.com, a@x.com', '[a@x.com]'],
    ['salaries [100, 90, 80] · n 2', '90'],
    ['Amy 90 → mgr 80 · Bob 70 → mgr 100', '[Amy]'],
    ['seats [0,1,1,0,1,1]', '[(2,3), (5,6)]'],
    ['(1,a@x), (2,a@x), (3,b@x)', 'keep ids 1 and 3'],
    ['A:3 · B:2 · C:5', 'columns A=3, B=2, C=5'],
    ['orders {A+B, A+C, A+B}', 'A+B → 2'],
    ['temps [14,21,28,35,42,49,56]', '7-day average 35'],
    ['WHERE user_id=7 AND created_at>July 1', '(user_id, created_at) index'],
    ['daily logins over 30 days', 'rolling distinct users per day'],
    ['East: A10 B8 C7 D2 · top 3', '[A10, B8, C7]'],
    ['invoice ids [100,101,103,106]', '[102, 104, 105]'],
    ['seats [1:A, 2:B, 3:C, 4:D]', '[1:B, 2:A, 3:D, 4:C]'],
  ],
  backtracking: [
    ['[1, 2]', '[[], [1], [2], [1,2]]'],
    ['n 4', '2 valid boards'],
    ['candidates [2,3,6,7] · target 7', '[[2,2,3], [7]]'],
    ['[1, 2, 3]', '6 permutations'],
    ['board [[A,B],[C,D]] · word ABD', 'true'],
    ['4×4 board with empty cells', 'one valid completed board'],
    ['aab', '[[a,a,b], [aa,b]]'],
    ['digits 23', '[ad,ae,af,bd,be,bf,cd,ce,cf]'],
    ['25525511135', '[255.255.11.135, 255.255.111.35]'],
    ['n 3', '[((())), (()()), (())(), ()(()), ()()()]'],
    ['[1, 2, 2]', '[[],[1],[2],[1,2],[2,2],[1,2,2]]'],
    ['[10,1,2,7,6,1,5] · target 8', '4 unique combinations'],
    ['catsanddog · [cat,cats,and,sand,dog]', '[cat sand dog, cats and dog]'],
    ['triangle graph · colors 3', 'valid coloring exists'],
    ['[4,3,2,3,5,2,1] · k 4', 'true'],
    ['2×2 open maze', '[DR, RD]'],
  ],
  graphs: [
    ['S . . / # # . / . . E', '4 steps'],
    ['[[1,1,0],[0,1,0],[1,0,1]]', '2 islands'],
    ['courses 4 · prereqs [[1,0],[2,0],[3,1],[3,2]]', '[0,1,2,3]'],
    ['edges [[1,2],[1,3],[2,4],[3,4]]', 'true'],
    ['0→1 $100 · 1→2 $100 · 0→2 $500 · k 1', '$200'],
    ['n 5 · edges [[0,1],[1,2],[3,4]]', '2 components'],
    ['1—2, 1—3', 'new graph with identical edges'],
    ['A→B 4 · A→C 1 · C→B 2', 'A→C→B cost 3'],
    ['A→B→C→A', 'cycle true'],
    ['hit → hot → dot → dog → cog', '5 words'],
    ['[[1,1,1],[1,1,0],[1,0,1]] · click (1,1)', 'connected 1s recolored'],
    ['edges [[0,1],[1,2],[2,0],[1,3]]', 'bridge [1,3]'],
    ['1→2 time1 · 2→3 time2', '3'],
    ['tickets [JFK→SFO, JFK→ATL, ATL→JFK]', '[JFK, ATL, JFK, SFO]'],
    ['words [wrt, wrf, er, ett, rftt]', 'wertf'],
    ['a/b=2 · b/c=3 · query a/c', '6'],
  ],
  'binary-search': [
    ['[1,3,5,7,9] · target 7', 'index 3'],
    ['versions 1..5 · first bad 4', '4'],
    ['[4,5,6,7,0,1,2] · target 0', 'index 4'],
    ['[1,2,3,1] ', 'index 2'],
    ['x 8', '2'],
    ['weights [1,2,3,1,1] · days 4', 'capacity 3'],
    ['piles [3,6,7,11] · hours 8', 'speed 4'],
    ['[7,2,5,10,8] · m 2', '18'],
    ['[3,4,5,1,2]', '1'],
    ['[[1,4,7],[2,5,8],[3,6,9]] · target 6', 'true'],
    ['[1,3] · [2]', '2'],
    ['[1,2,3,4,5] · x 3 · k 4', '[1,2,3,4]'],
    ['[1,1,2,3,3,4,4]', '2'],
    ['stalls [1,2,4,8,9] · cows 3', '3'],
    ['set(foo, bar, 1), set(foo, baz, 4), get(foo, 3)', 'bar'],
    ['[1,3,5,7] · target 4', 'index 1'],
  ],
  'dynamic-programming': [
    ['n 5', '8 ways'],
    ['weights [1,3,4] · values [15,20,30] · cap 4', '35'],
    ['abcde · ace', '3'],
    ['coins [1,2,5] · amount 11', '3'],
    ['[2,7,9,3,1]', '12'],
    ['horse → ros', '3 edits'],
    ['grid 3×7', '28 paths'],
    ['[10,9,2,5,3,7,101,18]', '4'],
    ['226', '3 decodings'],
    ['[1,5,11,5]', 'true'],
    ['rainbow · [rain, bow]', 'true'],
    ['[[1,0,1],[1,1,1],[1,1,1]]', 'area 4'],
    ['aaa', '6'],
    ['[[1,3,1],[1,5,1],[4,2,1]]', '7'],
    ['[3,1,5,8]', '167 coins'],
    ['[1,2,3,0,2]', '3'],
  ],
  greedy: [
    ['[(1,2),(3,4),(0,6),(5,7)]', '3 meetings'],
    ['[2,3,1,1,4]', 'true'],
    ['greed [1,2,3] · cookies [1,1]', '1 child'],
    ['[[10,16],[2,8],[1,6],[7,12]]', '2 arrows'],
    ['ababcbacadefegdehijhklij', '[9,7,8]'],
    ['gas [1,2,3,4,5] · cost [3,4,5,1,2]', 'start 3'],
    ['1432219 · k 3', '1219'],
    ['[[7,0],[4,4],[7,1],[5,0],[6,1],[5,2]]', '[[5,0],[7,0],[5,2],[6,1],[4,4],[7,1]]'],
    ['ratings [1,0,2]', '5 candies'],
    ['[[1,3],[2,6],[8,10],[15,18]]', '[[1,6],[8,10],[15,18]]'],
    ['A A A B B B · cooldown 2', '8 intervals'],
    ['weights [3,2,2,1] · limit 3', '3 boats'],
    ['[[1,2],[2,3],[3,4],[1,3]]', '1 removal'],
    ['[3,30,34,5,9]', '9534330'],
    ['target 100 · start 10 · stations [[10,60],[20,30],[60,40]]', '2 stops'],
    ['[[7,0],[4,4],[7,1],[5,0]]', '[[5,0],[7,0],[7,1],[4,4]]'],
  ],
  'sliding-window': [
    ['abcabcbb', '3'],
    ['s ADOBECODEBANC · t ABC', 'BANC'],
    ['[2,1,5,1,3,2] · k 3', '9'],
    ['s cbaebabacd · p abc', '[0, 6]'],
    ['AABABBA · k 1', '4'],
    ['[1,2,1,2,3]', '4'],
    ['[1,1,1,0,0,0,1,1,1,1,0] · k 2', '6'],
    ['[10,5,2,6] · k 100', '8'],
    ['YazaAay', 'aAa'],
    ['[1,3,-1,-3,5,3,6,7] · k 3', '[3,3,5,5,6,7]'],
    ['s1 ab · s2 eidbaooo', 'true'],
    ['[1,1,1] · k 2', '2'],
    ['[1,1,0,1] ', '3'],
    ['[1,2,3,1] · k 3', 'true'],
    ['[1,2,3,4,5,6,1] · k 3', '12'],
    ['[4,10,15] · [1,12] · [7,8,10]', '[10,12]'],
  ],
  sorting: [
    ['[2,0,2,1,1,0]', '[0,0,1,1,2,2]'],
    ['[[1,3],[2,6],[8,10],[15,18]]', '[[1,6],[8,10],[15,18]]'],
    ['[3,30,34,5,9]', '9534330'],
    ['[2,3,1,3,2]', '[1,3,3,2,2]'],
    ['[1,3,4,2,2]', '2'],
    ['[[0,30],[5,10],[15,20]]', 'false'],
    ['a [2,3,1,3,2,4,6,7,9,2,19] · order [2,1,4,3,9,6]', '[2,2,2,1,4,3,3,9,6,7,19]'],
    ['4 → 2 → 1 → 3', '1 → 2 → 3 → 4'],
    ['[3,2,1,5,6,4] · k 2', '5'],
    ['anagram · nagaram', 'true'],
    ['[[1,3],[6,9]] · add [2,5]', '[[1,5],[6,9]]'],
    ['[(90,Amy),(90,Bob),(80,Zoe)]', '[(90,Amy),(90,Bob),(80,Zoe)]'],
    ['[1,5,1,1,6,4]', '[1,6,1,5,1,4]'],
    ['[9,1,5,3]', '4'],
    ['[dig1 8 1, let1 art can, let2 own kit]', '[let1 art can, let2 own kit, dig1 8 1]'],
    ['[9,4,1,7] · k 2', '2'],
  ],
  intervals: [
    ['[[1,3],[2,6],[8,10],[15,18]]', '[[1,6],[8,10],[15,18]]'],
    ['[[1,3],[6,9]] · add [2,5]', '[[1,5],[6,9]]'],
    ['[[0,30],[5,10],[15,20]]', '2 rooms'],
    ['[[1,2],[2,3],[3,4],[1,3]]', '3 kept'],
    ['A [[0,2],[5,10]] · B [[1,5],[8,12]]', '[[1,2],[5,5],[8,10]]'],
    ['[[1,3],[6,7]] · [[2,4],[8,10]]', '[[4,6],[7,8]]'],
    ['book [10,20] · then [15,25]', 'true · false'],
    ['add [10,20] · remove [14,16]', 'tracked [10,14] and [16,20]'],
    ['add 1, 3, 7, 2, 6', '[[1,3],[6,7]]'],
    ['[[10,16],[2,8],[1,6],[7,12]]', '2 arrows'],
    ['ababcbacadefegdehijhklij', '[9,7,8]'],
    ['[[1,4],[3,6],[2,8]]', '[[1,4]]'],
    ['[[0,30],[5,10],[15,20]]', 'max overlap 2'],
    ['[[7,10],[2,4]]', 'true'],
    ['[0,1,2,4,5,7]', '[0→2, 4→5, 7]'],
    ['jobs [(1,2,$50),(2,3,$60),(1,3,$80)]', '$110'],
  ],
  'prefix-sum': [
    ['[1,2,3,4] · sum(1,3)', '9'],
    ['[1,1,1] · k 2', '2'],
    ['[1,2,3,4]', '[24,12,8,6]'],
    ['[23,2,4,6,7] · k 6', 'true'],
    ['n 5 · add 2 to range [1,3]', '[0,2,2,2,0]'],
    ['[1,7,3,6,5,6]', 'index 3'],
    ['[[1,2],[3,4]] · rect (0,0)→(1,1)', '10'],
    ['[1,-1,5,-2,3] · k 3', '4'],
    ['n 5 · bookings [[1,2,10],[2,3,20]]', '[10,30,20,0,0]'],
    ['[-3,2,-3,4,2]', 'start value 5'],
    ['[1,1,2,1,1] · k 3', '2'],
    ['indices of value 3: [0,2,5]', 'pick each with probability 1/3'],
    ['[[1,2],[3,4]] · add 2 to rect', 'updated rectangle sums'],
    ['[9,9,6,0,6,6,9] · >8 is +1', '3'],
    ['[-2,1,-3,4,-1,2,1,-5,4]', '6'],
    ['[1,-1,3,-3,4,-4]', '6'],
  ],
  math: [
    ['n 10', '[2,3,5,7]'],
    ['2^10', '1024'],
    ['48, 18', '6'],
    ['1221', 'true'],
    ['AB', '28'],
    ['19', 'true'],
    ['123', '321'],
    ['25!', '6 trailing zeroes'],
    ['2^100 mod 1000', '376'],
    ['16', 'true'],
    ['[4,1,2,1,2]', '4'],
    ['[9,9,9]', '[1,0,0,0]'],
    ['123 × 45', '5535'],
    ['1 / 6', '0.1(6)'],
    ['n 2', '91'],
    ['weights [1,3] · random pick', 'index 1 ≈ 75%'],
  ],
  'streams-io': [
    ['10 GB app.log', 'one line emitted at a time'],
    ['A [1,4,7] · B [2,3,8]', '[1,2,3,4,7,8]'],
    ['Ada,"Austin, TX",42', '[Ada, Austin, TX, 42]'],
    ['tokens arriving: ai, web, ai, data', 'top 2 [ai, data]'],
    ['capacity 3 · refill 1/s · 4 instant requests', 'allow 3 · block 1'],
    ['blocks abc · def', 'checksum for abcdef'],
    ['{"id":1}\n{"id":2}', 'object 1 · object 2'],
    ['aaaabbc', '4a2b1c'],
    ['ids 1,2,1,3 with window 3', '1,2,3'],
    ['events e1,e2,e3 · batch 2', 'write [e1,e2] · then [e3]'],
    ['<a><b>x</b></a>', 'start a · start b · text x · end b · end a'],
    ['sensor 2,4,6,8 · window 3', '2 · 3 · 4 · 6'],
    ['file values [9,1,5,2] · RAM 2', '[1,2,5,9]'],
    ['producer 100/s · consumer 10/s', 'producer pauses'],
    ['# note\nhost=api\nport=443', '{host: api, port: 443}'],
    ['A [1:a,4:d] · B [2:b,3:c]', '[1:a,2:b,3:c,4:d]'],
  ],
} satisfies Record<PatternQuestTopicId, readonly ExampleTuple[]>;

function exampleIndex(question: PatternQuestQuestion): number {
  const match = question.id.match(/(\d+)$/);
  if (!match) return 0;
  const ordinal = Number.parseInt(match[1]!, 10);
  return Number.isFinite(ordinal) ? (Math.max(ordinal, 1) - 1) % 16 : 0;
}

export function patternQuestExample(
  topicId: string,
  question: PatternQuestQuestion,
): PatternQuestExample {
  const bank = EXAMPLES[topicId as PatternQuestTopicId];
  const tuple = bank?.[exampleIndex(question)];
  if (tuple) return { input: tuple[0], output: tuple[1] };
  return {
    input: question.highlights.filter(Boolean).join(' · ') || question.prompt,
    output: 'Expected result for the given constraints',
  };
}

export function patternQuestExampleCount(topicId: string): number {
  return EXAMPLES[topicId as PatternQuestTopicId]?.length ?? 0;
}

interface PatternQuestDecisionCue {
  /** Primary problem-statement cue that points to this wing's core technique. */
  signal: string;
  /** Constraint or twist that disqualifies the naive version of the pattern. */
  counterSignal: string;
  /** Typical time and auxiliary space complexity target. */
  targetComplexity: string;
}

const PATTERN_QUEST_DECISION_CUES: Readonly<Record<PatternQuestTopicId, PatternQuestDecisionCue>> =
  {
    arrays: {
      signal:
        'Contiguous indexed sequence requiring in-place partitioning, two pointers, or prefix/suffix scans',
      counterSignal:
        'Frequent arbitrary middle insertions or deletions (prefer linked structure or balanced tree)',
      targetComplexity: 'O(n) time · O(1) auxiliary space',
    },
    strings: {
      signal:
        'Character window, palindrome symmetry, anagram frequency signature, or rolling hash match',
      counterSignal: 'Repeated string concatenation inside a loop without a mutable buffer/builder',
      targetComplexity: 'O(n) time · O(|Σ|) or O(n) space',
    },
    'hash-maps': {
      signal:
        'Need O(1) average complement lookup, frequency counting, or canonical equivalence grouping',
      counterSignal: 'Range queries or nearest-neighbor order lookups (prefer sorted array or BST)',
      targetComplexity: 'O(n) expected time · O(n) space',
    },
    'linked-lists': {
      signal: 'In-place pointer rewiring, cycle detection (tortoise/hare), or k-group reversal',
      counterSignal: 'Binary search by index (no O(1) random access across `.next` chains)',
      targetComplexity: 'O(n) time · O(1) auxiliary space',
    },
    'stacks-queues': {
      signal: 'Nested brackets/expressions, next-greater monotonic span, or FIFO level frontier',
      counterSignal: 'Need arbitrary priority extraction rather than LIFO/FIFO order (prefer heap)',
      targetComplexity: 'O(n) amortized time · O(n) space',
    },
    trees: {
      signal: 'Hierarchical subtree recursion, ancestor bounds, or BFS level-order aggregation',
      counterSignal:
        'Shared nodes with multiple parents or cycles (model as general graph with visited set)',
      targetComplexity: 'O(n) time · O(h) recursion or O(w) queue space',
    },
    tries: {
      signal:
        'Prefix autocomplete, multi-word dictionary matching, or bitwise maximum-XOR path walk',
      counterSignal: 'Exact whole-word membership only (a flat hash set is simpler and smaller)',
      targetComplexity: 'O(L) per query of length L · O(total characters) space',
    },
    heaps: {
      signal:
        'Streaming top-k, repeated min/max extraction, k-way merge, or two-heap running median',
      counterSignal: 'Static array where a single final sort or Quickselect suffices',
      targetComplexity: 'O(n log k) time · O(k) heap space',
    },
    matrices: {
      signal:
        '2D grid BFS/DFS flood fill, staircase search on row/col sorted grid, or layer rotation',
      counterSignal:
        'Forgetting boundary guards `0 <= r < R && 0 <= c < C` or mutating cells needed later',
      targetComplexity: 'O(R · C) time · O(1) to O(R · C) space',
    },
    database: {
      signal: 'Set-based aggregation, window functions (`DENSE_RANK`, `LAG`), or self/anti-joins',
      counterSignal:
        'Using `WHERE` instead of `HAVING` on aggregate predicates or `RANK` when gaps are forbidden',
      targetComplexity: 'O(n log n) sort/window plan · index-backed join',
    },
    backtracking: {
      signal:
        'Exhaustive enumeration of subsets, permutations, or constraint-satisfaction boards with pruning',
      counterSignal: 'Asking only for a count or optimal value over overlapping states (prefer DP)',
      targetComplexity: 'O(b^d) pruned search tree · O(d) call stack',
    },
    graphs: {
      signal:
        'Shortest path (BFS/Dijkstra), connected components (DFS/Union-Find), or DAG dependency order',
      counterSignal: 'Using BFS on weighted edges or Dijkstra on negative edge weights',
      targetComplexity: 'O(V + E) traversal or O((V + E) log V) shortest path',
    },
    'binary-search': {
      signal:
        'Sorted array lookup or monotonic feasibility predicate `can(x)` over a bounded answer range',
      counterSignal: 'Predicate is not monotonic (true and false regions interleave)',
      targetComplexity: 'O(log n) or O(n log(max - min)) time · O(1) space',
    },
    'dynamic-programming': {
      signal:
        'Optimal substructure + overlapping subproblems (min/max cost, count of ways, string alignment)',
      counterSignal:
        'Subproblems are never revisited (divide-and-conquer) or greedy choice property holds',
      targetComplexity: 'O(|states| × |transitions|) time · rolling state space',
    },
    greedy: {
      signal:
        'Local extremal choice (earliest finish, largest jump, cheapest cut) provable by exchange argument',
      counterSignal:
        'Future penalty depends on exact subset sum (e.g. arbitrary coin denominations → use DP)',
      targetComplexity: 'O(n log n) sort + O(n) scan · O(1) to O(n) space',
    },
    'sliding-window': {
      signal:
        'Longest/shortest/count of contiguous subarrays or substrings under a monotonic validity rule',
      counterSignal:
        'Negative array values in a sum constraint break two-pointer monotonicity (use prefix sum)',
      targetComplexity: 'O(n) time (≤ 2n pointer moves) · O(1) or O(k) space',
    },
    sorting: {
      signal:
        'Order elements first so duplicates, closest pairs, or interval overlaps become adjacent',
      counterSignal:
        'Original relative order of non-equal elements must stay untouched and indices aren’t saved',
      targetComplexity: 'O(n log n) comparison sort or O(n + K) bucket/counting sort',
    },
    intervals: {
      signal:
        'Overlapping ranges `[start, end]`, meeting-room concurrency, or calendar merge/insert',
      counterSignal:
        'Unsorted intervals or off-by-one confusion between touching `[1,2],[2,3]` vs overlapping',
      targetComplexity: 'O(n log n) sort + O(n) sweep · O(n) output space',
    },
    'prefix-sum': {
      signal:
        'Repeated range-sum queries `sum(L..R) = P[R+1] - P[L]` or subarray sum equals k via hash map',
      counterSignal:
        'Frequent point updates interspersed with range queries (prefer Fenwick / Segment Tree)',
      targetComplexity: 'O(n) build · O(1) range query · O(n) space',
    },
    math: {
      signal:
        'Modular exponentiation, GCD/primes, combinatorics, or digit-by-digit overflow-safe arithmetic',
      counterSignal:
        'Floating-point drift on exact integer divisibility or 64-bit multiplication overflow',
      targetComplexity: 'O(log n) to O(√n) time · O(1) space',
    },
    'streams-io': {
      signal:
        'Unbounded or multi-gigabyte input requiring lazy line iteration, bounded buffers, or backpressure',
      counterSignal:
        'Slurping the entire stream into memory (`readAll`) when O(1) or O(window) buffer suffices',
      targetComplexity: 'O(1) per-event latency · O(B) bounded buffer memory',
    },
  };

export function patternQuestDecisionCue(topicId: string): PatternQuestDecisionCue | undefined {
  return PATTERN_QUEST_DECISION_CUES[topicId as PatternQuestTopicId];
}
