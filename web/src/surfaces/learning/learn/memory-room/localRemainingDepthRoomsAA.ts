import type { DepthRoom } from './localAuthorBeastDepthRooms';

type Stage = Readonly<{
  id: string;
  slot: 'data' | 'anchor' | 'turn';
  label: string;
  value: string;
  detail: string;
  code: string;
  x: number;
  y: number;
}>;

type Seed = Omit<DepthRoom, 'facts' | 'hotspots'> &
  Readonly<{ stages: readonly [Stage, Stage, Stage] }>;

function build(seed: Seed): DepthRoom {
  const { stages, ...room } = seed;
  return {
    ...room,
    facts: stages.map(({ id, slot, label, value, detail, code }) => ({
      id,
      slot,
      label,
      value,
      detail,
      code,
    })),
    hotspots: stages.map(({ id, label, value, code, x, y }) => ({
      id,
      label,
      x,
      y,
      detail: value,
      characterId: room.performer,
      factId: id,
      placement: 'authored' as const,
      code,
    })),
  };
}

export const remainingDepthRoomsAA: Readonly<Record<string, DepthRoom>> = {
  'prep-intervals-count-intervals-range': build({
    roomId: 'intervals-count-covered-range-depth-v3-2026-10-27',
    canonicalName: 'Count Intervals Range',
    domain: 'Intervals · sort and merge inclusive integer coverage',
    imagePath:
      '/assets/memory-scene-previews/intervals-count-covered-range-depth-v6-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Bruno joins four overlapping paper strips into two covered runs and leaves tile 7 bare.',
    performer: 'bruno',
    mode: 'merge touching integer intervals and sum distinct tiles',
    action: 'Bruno points to the uncovered 7 between the two joined strips.',
    stages: [
      {
        id: 'strips',
        slot: 'data',
        label: 'Read every inclusive strip',
        value: 'Four source strips read [1,3], [2,6], [8,10], and [9,11].',
        detail:
          'Full verified input: intervals=[[1,3],[2,6],[8,10],[9,11]]. Target: 10 distinct covered integers.',
        code: 'sorted := make([]Interval, len(ins)); copy(sorted, ins); sort.Slice(sorted, func(i, j int) bool { return sorted[i].Start < sorted[j].Start })',
        x: 54,
        y: 78,
      },
      {
        id: 'merge',
        slot: 'anchor',
        label: 'Join overlap and touching tiles',
        value:
          'The first pair becomes [1,6]; the second pair becomes [8,11]. Tile 7 stays uncovered.',
        detail:
          'With integer coverage, next.Start <= current.End+1 belongs in the same run; a bare integer creates a gap.',
        code: 'rangeSum := 0; i := 0; for i < len(sorted) { start := sorted[i].Start; end := sorted[i].End; j := i + 1; for j < len(sorted) && sorted[j].Start <= end+1 { if sorted[j].End > end { end = sorted[j].End }; j++ }',
        x: 61,
        y: 55,
      },
      {
        id: 'count',
        slot: 'turn',
        label: 'Count each merged span once',
        value: '[1,6] covers 6 integer tiles and [8,11] covers 4; 6+4=10.',
        detail: 'Return 10. Counting raw strip lengths would double-count overlaps.',
        code: 'rangeSum += end - start + 1; i = j }; return rangeSum',
        x: 46,
        y: 89,
      },
    ],
    probe: {
      room: 'the Brass Sunbeam Chronometer numbered tile rail and four translucent interval strips',
      who: 'canonical Bruno pressing paired strips into covered runs',
      impossible:
        'Four strips cover only ten distinct tiles because overlaps repeat numbers, while 7 remains uncovered.',
      means: 'Merge overlapping or touching integer ranges before summing inclusive span lengths.',
    },
  }),
  'prep-intervals-distance-of-nearest-stores': build({
    roomId: 'intervals-nearest-stores-depth-v3-2026-10-27',
    canonicalName: 'Distance of Nearest Stores',
    domain: 'Intervals · per-customer minimum squared distance',
    imagePath: '/assets/memory-scene-previews/intervals-nearest-stores-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Bruno measures each customer pin to its nearest shop on a tiny street map.',
    performer: 'bruno',
    mode: 'scan every store for each customer',
    action: 'Bruno holds a brass ruler over the nearer customer-to-store twine.',
    stages: [
      {
        id: 'map',
        slot: 'data',
        label: 'Read the full street map',
        value: 'Stores are S0=(0,0), S1=(4,0); customers are C0=(1,1), C1=(3,2).',
        detail:
          'Full verified input: stores=[(0,0),(4,0)], customers=[(1,1),(3,2)]. Target result, in customer order: [2,5].',
        code: 'res := make([]float64, len(customers)); for i, cust := range customers { best := -1.0',
        x: 49,
        y: 64,
      },
      {
        id: 'measure',
        slot: 'anchor',
        label: 'Compare squared twine lengths',
        value: 'C0 to S0 has d²=2 versus 10 to S1; C1 to S1 has d²=5 versus 13 to S0.',
        detail:
          'For each customer, use dx*dx+dy*dy and keep the smallest value; a square root is unnecessary.',
        code: 'for _, store := range stores { d := distED(cust, store); if best < 0 || d < best { best = d } }',
        x: 68,
        y: 58,
      },
      {
        id: 'results',
        slot: 'turn',
        label: 'Keep customer order',
        value: 'The two-slot output drawer reads 2 then 5, matching C0 then C1.',
        detail:
          'Store order never determines result order; return one minimum squared distance per input customer: [2,5].',
        code: 'res[i] = best }; return res',
        x: 87,
        y: 76,
      },
    ],
    probe: {
      room: 'the Brass Sunbeam Chronometer street-map table with two store kiosks and two customer pins',
      who: 'canonical Bruno measuring taut twine from customer to store',
      impossible:
        'The nearer shop differs by customer even though both shops share one street edge.',
      means:
        'Compare every store for each customer and record the minimum squared distance in customer order.',
    },
  }),
  'prep-intervals-insert-interval': build({
    roomId: 'intervals-insert-depth-v3-2026-10-27',
    canonicalName: 'Insert Interval',
    domain: 'Intervals · before, overlap merge, after',
    imagePath: '/assets/memory-scene-previews/intervals-insert-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Bruno slides a new [2,5] appointment strip over [1,3] but leaves [6,9] separate.',
    performer: 'bruno',
    mode: 'copy before, absorb overlaps, copy after',
    action: 'Bruno presses the new blue appointment strip into the first green strip.',
    stages: [
      {
        id: 'calendar',
        slot: 'data',
        label: 'Read the sorted source strips',
        value: 'The calendar starts with [1,3] and [6,9]; the new strip is [2,5].',
        detail:
          'Full verified input: intervals=[[1,3],[6,9]], newInterval=[2,5]. Target: [[1,5],[6,9]].',
        code: 'res := make([][]int, 0, len(ins)+1); i := 0; for i < len(ins) && ins[i][1] < x[0] { res = append(res, ins[i]); i++ }',
        x: 42,
        y: 58,
      },
      {
        id: 'absorb',
        slot: 'anchor',
        label: 'Absorb a closed overlap',
        value: '[2,5] overlaps [1,3], so the joined span is [1,5].',
        detail:
          'Closed endpoints count as overlap. Expand the inserted strip while next.Start <= added.End.',
        code: 'start, end := x[0], x[1]; for i < len(ins) && ins[i][0] <= end { if ins[i][0] < start { start = ins[i][0] }; if ins[i][1] > end { end = ins[i][1] }; i++ }',
        x: 51,
        y: 58,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Keep the following strip separate',
        value: 'The lower result row reads [1,5] then [6,9].',
        detail:
          'The first merged strip ends at 5, before the next starts at 6; return both sorted non-overlapping intervals.',
        code: 'res = append(res, []int{start, end}); for i < len(ins) { res = append(res, ins[i]); i++ }; return res',
        x: 72,
        y: 76,
      },
    ],
    probe: {
      room: 'the Brass Sunbeam Chronometer two-row calendar rail with a new blue appointment strip',
      who: 'canonical Bruno pinning a newly arrived strip to the source row',
      impossible:
        'The new strip changes the first old appointment but cannot bridge the gap before the second.',
      means:
        'Preserve earlier intervals, expand the new interval across all closed overlaps, then append later intervals.',
    },
  }),
  'prep-intervals-is-overlapped': build({
    roomId: 'intervals-positive-overlap-depth-v3-2026-10-27',
    canonicalName: 'Is Overlapped',
    domain: 'Intervals · positive-area rectangle intersection',
    imagePath:
      '/assets/memory-scene-previews/intervals-positive-overlap-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Bruno measures a real purple floor patch shared by two translucent rectangular rugs.',
    performer: 'bruno',
    mode: 'require positive intersection on both axes',
    action: 'Bruno opens a brass caliper over the shared purple patch.',
    stages: [
      {
        id: 'rugs',
        slot: 'data',
        label: 'Read both floor-mat bounds',
        value: 'A spans (1,1) to (6,6); B spans (4,3) to (9,7).',
        detail:
          'Full verified input: A bottom-left=(1,1), top-right=(6,6); B bottom-left=(4,3), top-right=(9,7). Target: true.',
        code: 'min(p2.X, q2.X) > max(p1.X, q1.X)',
        x: 49,
        y: 61,
      },
      {
        id: 'shared',
        slot: 'anchor',
        label: 'Measure the shared patch',
        value: 'The overlap extends from x=4 to 6 and y=3 to 6, so it has width 2 and height 3.',
        detail:
          'Both strict inequalities must hold: right>left and top>bottom. Edge-only or corner-only contact has zero area.',
        code: 'min(p2.Y, q2.Y) > max(p1.Y, q1.Y)',
        x: 53,
        y: 61,
      },
      {
        id: 'verdict',
        slot: 'turn',
        label: 'Confirm positive area',
        value: 'The lamp reads TRUE because the purple shared floor has positive area.',
        detail:
          'For A=[1,1]–[6,6] and B=[4,3]–[9,7], both axes overlap by positive lengths; return true.',
        code: 'return min(p2.X, q2.X) > max(p1.X, q1.X) && min(p2.Y, q2.Y) > max(p1.Y, q1.Y)',
        x: 18,
        y: 30,
      },
    ],
    probe: {
      room: 'the Brass Sunbeam Chronometer miniature apartment floor with two translucent mats',
      who: 'canonical Bruno measuring the purple shared mat patch',
      impossible: 'Two mats overlap as real floor area, not merely at a line or corner.',
      means:
        'Intersect the x ranges and y ranges separately and require strict positive length on both.',
    },
  }),
  'prep-intervals-is-square': build({
    roomId: 'intervals-valid-square-depth-v3-2026-10-27',
    canonicalName: 'Is Square',
    domain: 'Intervals · six pairwise squared distances',
    imagePath: '/assets/memory-scene-previews/intervals-valid-square-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Bruno tensions twine around four corner posts and groups four equal side beads beside two diagonal beads.',
    performer: 'bruno',
    mode: 'count six pair distances and test square multiplicities',
    action: 'Bruno pulls the top twine taut between the two upper posts.',
    stages: [
      {
        id: 'posts',
        slot: 'data',
        label: 'Read all four corner posts',
        value: 'Four posts stand at (0,0), (0,2), (2,2), and (2,0).',
        detail: 'Full verified input: points=[(0,0),(0,2),(2,2),(2,0)]. Target: true.',
        code: 'd1 := distPoint(p1, p2); d2 := distPoint(p1, p3); d3 := distPoint(p1, p4)',
        x: 46,
        y: 70,
      },
      {
        id: 'twine',
        slot: 'anchor',
        label: 'Compare all six pair lengths',
        value:
          'The front tray groups six pair distances as four 4s and two 8s: four side twines and two diagonals.',
        detail:
          'A positive-side square has exactly four equal smallest squared distances and two equal larger diagonals.',
        code: 'side := min(d1, d2, d3); diag := max(d1, d2, d3); if side == 0 { return false }; d4 := distPoint(p2, p3); d5 := distPoint(p2, p4); d6 := distPoint(p3, p4); pairs := []int{d1, d2, d3, d4, d5, d6}; counts := make(map[int]int); for _, d := range pairs { counts[d]++ }',
        x: 51,
        y: 55,
      },
      {
        id: 'square',
        slot: 'turn',
        label: 'Seal the four-post square',
        value:
          'The side²=4 and diagonal²=8 plaques satisfy the square test; the green seal reads TRUE.',
        detail:
          'Return true for this four-corner input. A rectangle with unequal side lengths would fail the four-equal-sides check.',
        code: 'return counts[side] == 4 && counts[diag] == 2 && side != diag',
        x: 83,
        y: 62,
      },
    ],
    probe: {
      room: 'the Brass Sunbeam Chronometer carpentry bench with four posts and taut side and diagonal twine',
      who: 'canonical Bruno testing a handmade four-corner frame',
      impossible:
        'The twine forms a square even before the points are listed in any particular order.',
      means:
        'Use all six pairwise squared distances: four equal positive sides and two equal longer diagonals.',
    },
  }),
  'prep-intervals-schedule-meetings': build({
    roomId: 'intervals-schedule-meetings-depth-v3-2026-10-27',
    canonicalName: 'Schedule Meetings',
    domain: 'Intervals · sort starts and detect strict overlap',
    imagePath:
      '/assets/memory-scene-previews/intervals-schedule-meetings-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Bruno stops the booking cursor at time 5 because a long meeting still occupies the room; Destiny offers the forbidden second booking from a small floor door.',
    performer: 'bruno',
    mode: 'compare each sorted start with the previous end',
    action: 'Bruno points the brass cursor at 5 as the conflict lamp lights.',
    stages: [
      {
        id: 'bookings',
        slot: 'data',
        label: 'Read every meeting card',
        value: 'The rail carries [0,30], [5,10], and [15,20].',
        detail:
          'Full verified input: meetings=[[0,30],[5,10],[15,20]]. Target: false, because one person cannot attend all.',
        code: 'sorted := make([]Interval, len(ins)); copy(sorted, ins); sort.Slice(sorted, func(i, j int) bool { return sorted[i].Start < sorted[j].Start })',
        x: 57,
        y: 68,
      },
      {
        id: 'conflict',
        slot: 'anchor',
        label: 'Check the next start against the prior end',
        value: 'The blue [5,10] starts at 5 while red [0,30] remains active until 30.',
        detail:
          'A strict start<previous.End means real overlap. A start exactly equal to the prior end is allowed.',
        code: 'for i := 1; i < len(sorted); i++ { if sorted[i].Start < sorted[i-1].End { return false } }',
        x: 36,
        y: 58,
      },
      {
        id: 'verdict',
        slot: 'turn',
        label: 'Reject the impossible schedule',
        value:
          'The conflict lamp and FALSE seal reject Destiny’s duplicate [5,10] card at the trap door.',
        detail:
          'Return false at time 5 for [0,30],[5,10],[15,20]; carrying [5,10] onward would double-book [0,30].',
        code: 'if sorted[i].Start < sorted[i-1].End { return false }',
        x: 18,
        y: 81,
      },
    ],
    probe: {
      room: 'the Brass Sunbeam Chronometer meeting-rail with three felt booking cards',
      who: 'canonical Bruno stopping the time cursor at the first collision',
      impossible: 'A short meeting card begins while the long room booking still covers that time.',
      means: 'Sort meetings by start and reject any next start before the previous end.',
    },
  }),
};
