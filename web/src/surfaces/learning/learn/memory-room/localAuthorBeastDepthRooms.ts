import designRooms from '@linearbits/course-design/memory-rooms/featured';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import { roomHookLine } from '@/lib/memory/roomHookCopy';
import { DESIGN_PROBLEMS } from '@/content/designProblems';
import { SCENE_BOOK_PROBLEM_ALIASES } from '@/content/sceneBookProblemAliases';
import { getPluginMeta } from '@/core/pluginMetaLookup';
import type { MemoryRoomCharacterId, MemoryRoomSceneSpec } from './decoder/types';
import { arraysDepthRooms } from './localArraysDepthRooms';
import { ARRAYS_SECOND_SOLUTION_SEEDS } from './localArraysSecondSolutionSeeds';
import {
  ARRAYS_DEPTH_ITEM_IDS,
  SORTING_ALGORITHM_DEPTH_ITEM_IDS,
  COURSE_DEPTH_PLUGIN_ALIASES,
  DYNAMIC_PROGRAMMING_DEPTH_ITEM_IDS,
} from './localCourseDepthInventory';
import { designDepthRoomsA } from './localDesignDepthRoomsA';
import { designDepthRoomsB } from './localDesignDepthRoomsB';
import { designDepthRoomsC } from './localDesignDepthRoomsC';
import { dynamicProgrammingDepthRooms } from './localDynamicProgrammingDepthRooms';
import { LOCAL_DEPTH_ROOM_ALIASES } from './localDepthRoomAliases';
import { remainingDepthRooms } from './localRemainingDepthRooms';
import { depthRoomAsset } from './depthRoomAsset';
import type { DepthRoomSummarySource, LocalAuthorBeastRoomSummary } from './depthRoomSummaries';
import { withSceneBookMemoryRoom } from './localSceneBookMemoryRooms';
import {
  localThreeSumSecondSolutionRoom,
  withThreeSumSecondSolutionScene,
} from './localThreeSumSecondSolutionRoom';
import {
  localTwoSumFamilySecondSolutionDepthRoom,
  localTwoSumFamilySecondSolutionRoom,
} from './localTwoSumFamilySecondSolutionRooms';

export type DepthRoom = Readonly<{
  roomId: string;
  canonicalName?: string;
  domain?: string;
  imagePath: string;
  // Course listing and exact-photo review are separate claims for test candidates.
  plateApproved?: boolean;
  plateReviewed?: boolean;
  imageWidth?: number;
  imageHeight?: number;
  codeLanguage?: 'go' | 'sql';
  turn: string;
  performer: MemoryRoomCharacterId;
  supportingCharacters?: MemoryRoomSceneSpec['characters'] | undefined;
  mode: string;
  action: string;
  facts: MemoryRoomSceneSpec['facts'];
  hotspots: MemoryRoomSceneSpec['hotspots'];
  probe: NonNullable<MemoryRoomSceneSpec['probe']>;
}>;

export const AUTHOR_BEAST_PAGE_ITEM_IDS = [
  'imp-2-alien-dictionary',
  'course-schedule',
  'imp-15-find-all-possible-recipes-from-given-supplies',
  'imp-0-07-shortest-distance-from-all-buildings',
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati',
  'imp-5-swim-in-rising-water',
  'imp-10-word-ladder',
  'dijkstra',
  'imp-12-shortest-path-in-binary-matrix',
  'imp-18-number-of-good-paths',
  'imp-9-similar-string-groups',
  'union-find',
  'imp-14-the-earliest-moment-when-everyone-become-friends',
  'imp-25-critical-connections-in-a-network',
  'imp-13-robot-room-cleaner',
  'imp-0-02-clone-graph',
  'imp-45-word-search-ii',
  'prep-trees-binary-tree-maximum-path-sum',
  'prep-trees-serialize-and-deserialize-binary-tree',
  'imp-70-maximal-rectangle',
  'prep-matrices-longest-increasing-path-in-a-matrix',
  'prep-matrices-min-distance-of-meeting-point',
  'minimum-window-substring-core',
  'prep-stacks-queues-find-max-in-sliding-window',
  'prep-math-maximum-number-of-visible-points',
  'prep-strings-shortest-subarray-contains-all',
  'prep-strings-find-anagram-substring-indices',
  'longest-substring',
  'prep-arrays-max-rectangle-in-histogram',
  'prep-stacks-queues-trapping-rain-water',
  'prep-sorting-max-chunks-to-make-sorted-ii',
  'imp-46-search-in-rotated-sorted-array',
  'subarray-sum-k-core',
  'imp-82-regular-expression-matching',
  'imp-76-distinct-subsequences',
  'imp-85-valid-palindrome-iii',
  'edit-distance',
  'imp-59-coin-change',
  'prep-intervals-weighted-job-scheduler',
  'prep-intervals-draw-skyline',
  'prep-design-meeting-rooms-iii',
  'prep-intervals-meeting-rooms-ii',
  'prep-design-find-median-from-data-stream',
  'prep-linked-lists-merge-k-sorted-lists',
  'prep-design-sequentially-ordinal-rank-tracker',
] as const;

export const AUTHOR_BEAST_STANDALONE_ITEM_IDS = [
  'lc-4-median-of-two-sorted-arrays',
  'lc-410-split-array-largest-sum',
  'lc-862-shortest-subarray-with-sum-at-least-k',
  'lc-327-count-of-range-sum',
] as const;

const courseCount =
  'course, pre := p[0], p[1]; adj[pre] = append(adj[pre], course); indeg[course]++';
const courseRelease =
  'if indeg[i] == 0 { q = append(q, i) }; v := q[0]; q = q[1:]; order = append(order, v); for _, nb := range adj[v] { indeg[nb]--; if indeg[nb] == 0 { q = append(q, nb) } }';
const courseReject = 'if len(order) != numCourses { return nil }; return order';
const recipeCount =
  'for i, r := range recipes { inDeg[r] = len(ingredients[i]); for _, ing := range ingredients[i] { adj[ing] = append(adj[ing], r) } }';
const recipeSeed = 'q := make([]string, len(supplies)); copy(q, supplies)';
const recipeRelease =
  'for _, nb := range adj[cur] { inDeg[nb]--; if inDeg[nb] == 0 { q = append(q, nb); res = append(res, nb) } }';
const buildingSetup =
  'totalDist := make([][]int, m); reach := make([][]int, m); if grid[r][c] == 1 { buildings++ }';
const buildingWalk =
  'if nr >= 0 && nr < m && nc >= 0 && nc < n && !vis[nr][nc] && grid[nr][nc] == 0 { vis[nr][nc] = true; totalDist[nr][nc] += dist; reach[nr][nc]++; q = append(q, [2]int{nr, nc}) }';
const buildingChoose =
  'if grid[r][c] == 0 && reach[r][c] == buildings && totalDist[r][c] < res { res = totalDist[r][c] }; if res == 1<<30 { return -1 }; return res';
const obstacleStart =
  'q := [][3]int{{0, 0, k}}; vis[0][0][k] = true; dirs := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}';
const obstacleState =
  'nextRem := rem - grid[nr][nc]; if nextRem < 0 || vis[nr][nc][nextRem] { continue }; vis[nr][nc][nextRem] = true; q = append(q, [3]int{nr, nc, nextRem})';
const obstacleFinish = 'steps++; sz := len(q); if nr == m-1 && nc == n-1 { return steps }';
const swimSeed =
  'h := &minHeap{{grid[0][0], 0, 0}}; vis[0][0] = true; dirs := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}';
const swimExpand =
  'cur := heap.Pop(h).([3]int); if nr >= 0 && nr < n && nc >= 0 && nc < n && !vis[nr][nc] { vis[nr][nc] = true; heap.Push(h, [3]int{grid[nr][nc], nr, nc}) }';
const swimFinish =
  'if cur[0] > res { res = cur[0] }; if cur[1] == n-1 && cur[2] == n-1 { return res }';
const ladderSeed =
  'wordSet := map[string]bool{}; for _, w := range wordList { wordSet[w] = true }; if !wordSet[endWord] { return 0 }; q := []string{beginWord}';
const ladderExpand = `buf := []byte(cur); for j := 0; j < len(buf); j++ { orig := buf[j]; for c := byte('a'); c <= 'z'; c++ { if c == orig { continue }; buf[j] = c; w := string(buf); if wordSet[w] { q = append(q, w); delete(wordSet, w) } }; buf[j] = orig }`;
const ladderFinish =
  'for len(q) > 0 { steps++; sz := len(q); for i := 0; i < sz; i++ { cur := q[0]; q = q[1:]; if cur == endWord { return steps } } }; return 0';
const dijkstraSeed =
  'dist := make([]int, len(adj)); for i := range dist { dist[i] = int(^uint(0) >> 1) }; dist[src] = 0; h := &distHeap{{0, src}}';
const dijkstraRelax =
  'for _, e := range adj[cur.node] { if nd := cur.dist + e.Weight; nd < dist[e.Next] { dist[e.Next] = nd; heap.Push(h, distItem{nd, e.Next}) } }';
const dijkstraFinish = 'cur := heap.Pop(h).(distItem); if cur.dist > dist[cur.node] { continue }';
const binarySeed =
  'if grid[0][0] != 0 || grid[n-1][n-1] != 0 { return -1 }; q := [][2]int{{0, 0}}; grid[0][0] = 1; steps := 1';
const binaryExpand =
  'dirs := [8][2]int{{-1,-1},{-1,0},{-1,1},{0,-1},{0,1},{1,-1},{1,0},{1,1}}; if nr >= 0 && nr < n && nc >= 0 && nc < n && grid[nr][nc] == 0 { grid[nr][nc] = 1; q = append(q, [2]int{nr, nc}) }';
const binaryFinish = 'if r == n-1 && c == n-1 { return steps }; steps++';
const goodPathsSort =
  'ids := make([]int, n); for i := range ids { ids[i] = i }; sort.Sort(idsByVal{vals: vals, ids: ids}); res := n';
const goodPathsUnion =
  'for k := i; k < j; k++ { u := ids[k]; for _, v := range adj[u] { if vals[v] <= vals[u] { goodPathsUnion(parent, vals, u, v) } } }';
const goodPathsCount =
  'cnt := map[int]int{}; for k := i; k < j; k++ { cnt[goodPathsFind(parent, ids[k])]++ }; for _, c := range cnt { res += c * (c - 1) / 2 }';
const similarSeed =
  'parent := make([]int, n); size := make([]int, n); for i := range parent { parent[i] = i; size[i] = 1 }; groups := n';
const similarCompare =
  'diffs := 0; for k := 0; k < len(strs[i]); k++ { if strs[i][k] != strs[j][k] { diffs++; if diffs > 2 { break } } }; if diffs == 0 || diffs == 2 { similarGroupsUnion(parent, size, &groups, i, j) }';
const similarUnion =
  'rx, ry := similarGroupsFind(parent, x), similarGroupsFind(parent, y); if rx == ry { return }; if size[rx] < size[ry] { rx, ry = ry, rx }; parent[ry] = rx; size[rx] += size[ry]; *groups--';
const kruskalSort =
  'sort.SliceStable(edges, func(i, j int) bool { return edges[i][2] < edges[j][2] }); dsu := newDSU(n); mst = [][3]int{}';
const kruskalUnion =
  'ra, rb := d.find(a), d.find(b); if ra == rb { return false }; if d.rank[ra] < d.rank[rb] { ra, rb = rb, ra }; d.parent[rb] = ra; if d.rank[ra] == d.rank[rb] { d.rank[ra]++ }; return true';
const kruskalFinish =
  'for _, e := range edges { if len(mst) == n-1 { break }; if dsu.union(e[0], e[1]) { mst = append(mst, e); total += e[2] } }; return mst, total';
const friendsSort =
  'sort.Sort(logsByTimestamp{logs: logs}); parent := make([]int, n); size := make([]int, n); for i := range parent { parent[i] = i; size[i] = 1 }; groups := n';
const friendsUnion =
  'rx, ry := earliestAcqFind(parent, x), earliestAcqFind(parent, y); if rx == ry { return }; if size[rx] < size[ry] { rx, ry = ry, rx }; parent[ry] = rx; size[rx] += size[ry]; *groups--';
const friendsFinish =
  'for _, l := range logs { earliestAcqUnion(parent, size, &groups, l[1], l[2]); if groups == 1 { return l[0] } }; return -1';
const bridgesSeed =
  'adj := make([][]int, n); for _, c := range connections { adj[c[0]] = append(adj[c[0]], c[1]); adj[c[1]] = append(adj[c[1]], c[0]) }; disc := make([]int, n); low := make([]int, n); for i := range disc { disc[i] = -1 }; timer := 0; var res [][]int; btTarjan(adj, 0, -1, disc, low, &timer, &res)';
const bridgesLow =
  'disc[u] = *timer; low[u] = *timer; *timer++; if v == parent { continue }; if disc[v] == -1 { btTarjan(adj, v, u, disc, low, timer, res); if low[v] < low[u] { low[u] = low[v] } } else if disc[v] < low[u] { low[u] = disc[v] }';
const bridgesFinish = 'if low[v] > disc[u] { *res = append(*res, []int{u, v}) }';
const robotSeed =
  'dirs := [4][2]int{{-1, 0}, {0, 1}, {1, 0}, {0, -1}}; vis := map[[2]int]bool{}; btCleanRoom(robot, dirs, vis, 0, 0, 0)';
const robotExplore =
  'vis[[2]int{r, c}] = true; robot.Clean(); for i := 0; i < 4; i++ { nd := (d+i)%4; nr, nc := r+dirs[nd][0], c+dirs[nd][1]; if !vis[[2]int{nr, nc}] && robot.Move() { btCleanRoom(robot, dirs, vis, nr, nc, nd); robot.TurnRight(); robot.TurnRight(); robot.Move(); robot.TurnRight(); robot.TurnRight() }; robot.TurnRight() }';
const robotBacktrack =
  'robot.TurnRight(); robot.TurnRight(); robot.Move(); robot.TurnRight(); robot.TurnRight()';
const wordSearchBuild =
  "root := &trieNode{}; for _, w := range words { cur := root; for i := 0; i < len(w); i++ { idx := w[i]-'a'; if cur.children[idx] == nil { cur.children[idx] = &trieNode{} }; cur = cur.children[idx] }; cur.word = w }";
const wordSearchExplore =
  "if r < 0 || r >= m || c < 0 || c >= n || board[r][c] == '#' { return }; ch := board[r][c]; child := node.children[ch-'a']; if child == nil { return }; board[r][c] = '#'; btWordSearchII(board,m,n,r+1,c,child,res); btWordSearchII(board,m,n,r-1,c,child,res); btWordSearchII(board,m,n,r,c+1,child,res); btWordSearchII(board,m,n,r,c-1,child,res); board[r][c] = ch";
const wordSearchFinish =
  'if child.word != "" { *res = append(*res, child.word); child.word = "" }; return res';
const cloneSeed = 'clone(start): handle nil, then create an original-to-copy map';
const cloneRegister =
  'clone(node): reuse a recorded copy; otherwise record the new copy before exploring edges';
const cloneNeighbors = 'clone(edges): attach each neighbor copy and return this node copy';
const treePathSeed =
  'res := -1 << 31; if node == nil { return 0 }; left := dfs(node.Left); right := dfs(node.Right)';
const treePathClamp = 'if left < 0 { left = 0 }; if right < 0 { right = 0 }';
const treePathScore =
  'if node.Val+left+right > res { res = node.Val+left+right }; if left > right { return node.Val+left }; return node.Val+right';
const treeCodecWrite =
  'if node == nil { sb.WriteString("null,"); return }; sb.WriteString(strconv.Itoa(node.Val)+","); dfs(node.Left); dfs(node.Right)';
const treeCodecCursor =
  'tokens := strings.Split(data, ","); idx := 0; if idx >= len(tokens) || tokens[idx] == "" || tokens[idx] == "null" { idx++; return nil }';
const treeCodecBuild =
  'val, _ := strconv.Atoi(tokens[idx]); idx++; return &TreeNode{Val: val, Left: dfs(), Right: dfs()}';
const maximalRectHeights =
  "if matrix[r][c] == '1' { heights[c]++ } else { heights[c] = 0 }; res = max(res, btMaxRectHistogram(heights))";
const maximalRectPop =
  'for len(stack) > 0 && heights[stack[len(stack)-1]] > h { height := heights[stack[len(stack)-1]]; stack = stack[:len(stack)-1]; width := i; if len(stack) > 0 { width = i-stack[len(stack)-1]-1 }; res = max(res,height*width) }';
const maximalRectSentinel = 'heights = append(heights, 0)';
const incPathSeed =
  'memo := make([][]int, m); for i := range memo { memo[i] = make([]int, n) }; dirs := [4][2]int{{0,1},{0,-1},{1,0},{-1,0}}';
const incPathMemo =
  'if memo[r][c] > 0 { return memo[r][c] }; if nr>=0 && nr<m && nc>=0 && nc<n && matrix[nr][nc] > matrix[r][c] { if v:=1+dfs(nr,nc); v>mx { mx=v } }; memo[r][c]=mx; return mx';
const incPathMax =
  'for i:=0; i<m; i++ { for j:=0; j<n; j++ { if v:=dfs(i,j); v>res { res=v } } }; return res';
const meetingCollect =
  'var rows, cols []int; for r := range grid { for c, v := range grid[r] { if v == 1 { rows = append(rows, r); cols = append(cols, c) } } }';
const meetingMedian = 'sort.Ints(a); lo, hi := 0, len(a)-1; dist := 0';
const meetingDistance =
  'for lo < hi { dist += a[hi] - a[lo]; lo++; hi-- }; return minDist1D(rows) + minDist1D(cols)';
const minWindowSeed =
  'var freq [128]int; for i:=0; i<len(t); i++ { freq[t[i]]++ }; need := len(t); minLen, minStart := len(s)+1, 0';
const minWindowExpand = 'if freq[s[r]] > 0 { need-- }; freq[s[r]]--';
const minWindowShrink =
  'for need == 0 { if r-l+1 < minLen { minLen=r-l+1; minStart=l }; freq[s[l]]++; if freq[s[l]] > 0 { need++ }; l++ }; if minLen > len(s) { return "" }; return s[minStart:minStart+minLen]';
const slidingMaxSeed = 'var dq []int; var res []int';
const slidingMaxDrop =
  'for len(dq)>0 && nums[dq[len(dq)-1]]<=x { dq=dq[:len(dq)-1] }; dq=append(dq,i)';
const slidingMaxFront =
  'if dq[0]<=i-k { dq=dq[1:] }; if i>=k-1 { res=append(res,nums[dq[0]]) }; return res';
const visibleAngles =
  'if p[0]==location[0] && p[1]==location[1] { same++ } else { a:=math.Atan2(float64(p[1]-location[1]),float64(p[0]-location[0]))*180/math.Pi; angles=append(angles,a) }';
const visibleDuplicate =
  'sort.Float64s(angles); n:=len(angles); for i:=0;i<n;i++ { angles=append(angles,angles[i]+360) }';
const visibleSlide =
  'n := len(angles)/2; j := 0; for i:=0;i<n;i++ { if j<i { j=i }; for j<i+n && angles[j]-angles[i]<=limit+1e-12 { j++ }; if j-i>res { res=j-i } }; return res+same';
const shortSumSeed = 'sum,l,best := 0,0,int(^uint(0)>>1); sum += nums[r]';
const shortSumShrink = 'for sum>=target { if r-l+1<best { best=r-l+1 }; sum-=nums[l]; l++ }';
const shortSumFinish = 'if best==int(^uint(0)>>1) { return 0 }; return best';
const anagramSeed =
  "diff:=make([]int,26); for i:=0;i<len(p);i++ { diff[p[i]-'a']++ }; out:=[]int{}";
const anagramSlide = "diff[s[i]-'a']--; if i>=len(p) { diff[s[i-len(p)]-'a']++ }";
const anagramRecord =
  'if i>=len(p)-1 { ok:=true; for _,d:=range diff { if d!=0 { ok=false; break } }; if ok { out=append(out,i-len(p)+1) } }; return out';
const alienSeed =
  'for _, w := range words { for i := 0; i < len(w); i++ { if adj[w[i]] == nil { adj[w[i]] = map[byte]bool{} }; inDeg[w[i]] += 0 } }';
const alienPrefixGuard = 'if len(w1) > len(w2) && w1[:len(w2)] == w2 { return "" }';
const alienEdges =
  'for j := 0; j < len(w1) && j < len(w2); j++ { if w1[j] != w2[j] { if !adj[w1[j]][w2[j]] { adj[w1[j]][w2[j]] = true; inDeg[w2[j]]++ }; break } }';
const alienRelease =
  'for ch := range inDeg { if inDeg[ch] == 0 { q = append(q, ch) } }; for len(q) > 0 { ch := q[0]; q = q[1:]; res = append(res, ch); for nb := range adj[ch] { inDeg[nb]--; if inDeg[nb] == 0 { q = append(q, nb) } } }; if len(res) != len(inDeg) { return "" }; return string(res)';
const uniqueSeed =
  'seen := make(map[byte]int); best, left := 0, 0; for right := 0; right < len(s); right++ { c := s[right] }';
const uniqueJump = 'if i, ok := seen[c]; ok && i >= left { left = i + 1 }';
const uniqueBest = 'seen[c] = right; if right-left+1 > best { best = right-left+1 }; return best';
const histogramSeed = `stack := []int{}; best := 0
for i := 0; i <= len(heights); i++ {
  h := 0; if i < len(heights) { h = heights[i] }
  for len(stack) > 0 && h < heights[stack[len(stack)-1]] {
    top := stack[len(stack)-1]; stack = stack[:len(stack)-1]
    width := i; if len(stack) > 0 { width = i - stack[len(stack)-1] - 1 }
    if area := heights[top] * width; area > best { best = area }
  }
  stack = append(stack, i)
}
return best`;
const histogramPop =
  'for len(stack) > 0 && h < heights[stack[len(stack)-1]] { top := stack[len(stack)-1]; stack = stack[:len(stack)-1]; width := i; if len(stack) > 0 { width = i - stack[len(stack)-1] - 1 }; if area := heights[top]*width; area > best { best = area } }';
const histogramMeasure =
  'width := i; if len(stack) > 0 { width = i - stack[len(stack)-1] - 1 }; if area := heights[top]*width; area > best { best = area }';
const rainSeed = 'l, r := 0, len(height)-1; maxL, maxR := 0, 0; water := 0';
const rainLeft =
  'if height[l] < height[r] { if height[l] >= maxL { maxL = height[l] } else { water += maxL - height[l] }; l++ }';
const rainFinish =
  'else { if height[r] >= maxR { maxR = height[r] } else { water += maxR - height[r] }; r-- }; return water';
const chunksSeed = 'var stack []int; for _, val := range arr { mx := val';
const chunksMerge =
  'for len(stack) > 0 && stack[len(stack)-1] > val { top := stack[len(stack)-1]; stack = stack[:len(stack)-1]; if top > mx { mx = top } }';
const chunksFinish = 'stack = append(stack, mx) }; return len(stack)';
const partitionSplit =
  'left, right := nums[:n], nums[n:]; ls, rs := genSubsetSums(left), genSubsetSums(right); for i := range rs { sort.Ints(rs[i]) }';
const partitionSearch =
  'rSz := n-sz; t := target-lSum; arr := rs[rSz]; idx := sort.Search(len(arr), func(i int) bool { return arr[i] >= t })';
const partitionResult =
  'if idx < len(arr) { d := absInt(total - 2*(lSum+arr[idx])); if d < res { res = d } }; if idx > 0 { d := absInt(total - 2*(lSum+arr[idx-1])); if d < res { res = d } }; return res';
const ribbonProbe =
  'low, high := 1, 0; for _, r := range ribbons { if r > high { high = r } }; mid := low + (high-low)/2';
const ribbonCount = 'cnt := 0; for _, r := range ribbons { cnt += r / mid }';
const ribbonBounds = 'if cnt >= k { res = mid; low = mid + 1 } else { high = mid - 1 }; return res';
const rotatedProbe = 'low, high := 0, len(a)-1; mid := low + (high-low)/2; if a[low] <= a[mid]';
const rotatedDiscard = 'if a[low] <= key && key < a[mid] { high = mid - 1 } else { low = mid + 1 }';
const rotatedFind = 'if a[mid] == key { return mid }; return -1';
const continuousSeed = 'modMap := map[int]int{0: -1}; prefix := 0';
const continuousRepeat =
  'prefix = (prefix + num) % k; if prefix < 0 { prefix += k }; if prev, ok := modMap[prefix]; ok { if i-prev >= 2 { return true } } else { modMap[prefix] = i }';
const continuousFinish = 'if i-prev >= 2 { return true }; return false';
const rangeSeed =
  'diff := make([]int64, n+2); for _, q := range queries { a, b, k := q[0], q[1], int64(q[2]); diff[a] += k; diff[b+1] -= k }';
const rangeScan = 'for i := int32(1); i <= n; i++ { cur += diff[i] }';
const rangeMax = 'if cur > res { res = cur }; return res';
const exactSumSeed = 'prefixMap := map[int]int{0: 1}; sum, cnt := 0, 0';
const exactSumMatch = 'sum += num; if c, ok := prefixMap[sum-k]; ok { cnt += c }; prefixMap[sum]++';
const exactSumFinish = 'return cnt';
const regexSeed =
  'memo := make([][]int, len(s)+1); for i := range memo { memo[i] = make([]int, len(p)+1); for j := range memo[i] { memo[i][j] = -1 } }; return btIsMatch(s, p, 0, 0, memo)';
const regexBranch = `if j < len(p) { match := i < len(s) && (s[i] == p[j] || p[j] == '.'); if j+1 < len(p) && p[j+1] == '*' { res = btIsMatch(s,p,i,j+2,memo) || (match && btIsMatch(s,p,i+1,j,memo)) } else { res = match && btIsMatch(s,p,i+1,j+1,memo) } }`;
const regexFinish =
  'if j == len(p) { res = i == len(s) }; if res { memo[i][j] = 1 } else { memo[i][j] = 0 }; return res';
const distinctSeed =
  'dp := make([][]int, m+1); for i := 0; i <= m; i++ { dp[i] = make([]int, n+1); dp[i][0] = 1 }';
const distinctBranch = 'dp[i][j] = dp[i-1][j]; if s[i-1] == t[j-1] { dp[i][j] += dp[i-1][j-1] }';
const distinctFinish = 'return dp[m][n]';
const palindromeSeed = 'n := len(s); dp := make([]int, n); for i := range dp { dp[i] = 1 }';
const palindromeUpdate =
  'tmp := dp[j]; if s[i] == s[j] { dp[j] = prev + 2 } else if dp[j-1] > dp[j] { dp[j] = dp[j-1] }; prev = tmp';
const palindromeFinish = 'return n-dp[n-1] <= k';
const editSeed =
  'for i := 0; i <= m; i++ { dp[i][0] = i }; for j := 0; j <= n; j++ { dp[0][j] = j }';
const editChoice =
  'if word1[i-1] == word2[j-1] { dp[i][j] = dp[i-1][j-1] } else { dp[i][j] = 1 + min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1]) }';
const editFinish = 'return dp[m][n]';
const coinSeed =
  'const inf = 1 << 30; dp := make([]int, amount+1); for i := 1; i <= amount; i++ { dp[i] = inf }';
const coinChoice =
  'for a := 1; a <= amount; a++ { for _, c := range coins { if c <= a && dp[a-c]+1 < dp[a] { dp[a] = dp[a-c]+1 } } }';
const coinFinish = 'if dp[amount] == inf { return -1 }; return dp[amount]';
const jobsSort =
  'sorted := make([]Job, len(jobs)); copy(sorted, jobs); sort.Slice(sorted, func(i, j int) bool { return sorted[i].End < sorted[j].End }); n := len(sorted); dp := make([]int, n); dp[0] = sorted[0].Profit';
const jobsPredecessor =
  'if jobs[mid].End <= jobs[idx].Start { res = mid; lo = mid + 1 } else { hi = mid - 1 }';
const jobsChoice =
  'for i := 1; i < n; i++ { profit := sorted[i].Profit; prev := lastNotOverlapJob(sorted, i); if prev != -1 { profit += dp[prev] }; if dp[i-1] > profit { dp[i] = dp[i-1] } else { dp[i] = profit } }; return dp[n-1]';
const skylineEvents =
  'events := make([]SkyEvent, 0, len(buildings)*2); for _, b := range buildings { events = append(events, SkyEvent{X: b[0], Height: -b[2]}); events = append(events, SkyEvent{X: b[1], Height: b[2]}) }; sort.Slice(events, func(i, j int) bool { if events[i].X != events[j].X { return events[i].X < events[j].X }; return events[i].Height < events[j].Height })';
const skylineHeights =
  'heights := map[int]int{0: 1}; currMax := 0; res := make([][]int, 0); for _, ev := range events { if ev.Height < 0 { heights[-ev.Height]++ } else { heights[ev.Height]--; if heights[ev.Height] == 0 { delete(heights, ev.Height) } }; newMax := 0; for h := range heights { if h > newMax { newMax = h } }';
const skylineOutput =
  'if newMax != currMax { res = append(res, []int{ev.X, newMax}); currMax = newMax } }; return res';

const streamsSeed =
  'for si, s := range streams { if len(s) > 0 { h.push(streamItem{val: s[0], stream: si, idx: 0}) } }';
const streamsRefill =
  'it := h.popMin(); out = append(out, it.val); next := it.idx + 1; if next < len(streams[it.stream]) { h.push(streamItem{val: streams[it.stream][next], stream: it.stream, idx: next}) }';
const streamsFinish =
  'for len(h.items) > 0 { it := h.popMin(); out = append(out, it.val); next := it.idx + 1; if next < len(streams[it.stream]) { h.push(streamItem{val: streams[it.stream][next], stream: it.stream, idx: next}) } }; return out';
const medianPush = 'm.pushLow(v); m.pushHigh(m.popLow())';
const medianBalance = 'if len(m.low) < len(m.high) { m.pushLow(m.popHigh()) }';
const medianRead =
  'if len(m.low) > len(m.high) { return float64(m.peekLow()) }; return float64(m.peekLow()+m.peekHigh()) / 2';

const meetingRoomsTwoSort =
  'n := len(intervals); starts := make([]int, n); ends := make([]int, n); for i, v := range intervals { starts[i] = v[0]; ends[i] = v[1] }; sort.Ints(starts); sort.Ints(ends)';
const meetingRoomsTwoSweep =
  'rooms, endIdx := 0, 0; for i := 0; i < n; i++ { if starts[i] < ends[endIdx] { rooms++ } else { endIdx++ } }';
const meetingRoomsTwoAnswer = 'return rooms';

const mergeListsPairs =
  'if len(lists) == 0 { return nil }; for len(lists) > 1 { merged := []*ListNode{}; for i := 0; i < len(lists); i += 2 { l1 := lists[i]; var l2 *ListNode; if i+1 < len(lists) { l2 = lists[i+1] }; merged = append(merged, mergeTwo(l1, l2)) }; lists = merged }; return lists[0]';
const mergeListsWalk =
  'dummy := &ListNode{}; cur := dummy; for a != nil && b != nil { if a.Val < b.Val { cur.Next = a; a = a.Next } else { cur.Next = b; b = b.Next }; cur = cur.Next }';
const mergeListsTail = 'if a != nil { cur.Next = a } else { cur.Next = b }; return dummy.Next';

const featuredDesignRooms = designRooms as unknown as Readonly<Record<string, DepthRoom>>;

const depthRooms: Readonly<Record<string, DepthRoom>> = {
  ...arraysDepthRooms,
  ...designDepthRoomsA,
  ...designDepthRoomsB,
  ...designDepthRoomsC,
  ...dynamicProgrammingDepthRooms,
  ...remainingDepthRooms,
  'imp-2-alien-dictionary': {
    roomId: 'problem-alternate-alien-dictionary-prefix-trap-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/alien-dictionary-prefix-trap-buffer-v5-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1669,
    imageHeight: 942,
    turn: 'First mismatches constrain the build; a longer word before its prefix returns empty. Find your wheel first, take care of it, then the next level.',
    performer: 'gigabyte',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'string iteration',
        action: 'Buffer holds a letter tile beside the five input word rails.',
      },
    ],
    mode: "first-mismatch graph construction and Kahn's topological sort",
    action:
      'One canonical Gigabyte lifts the free w wheel toward a bare bicycle jig; the word rail and graph board retain earlier static evidence.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Seed every letter',
        value:
          'The five cards wrt, wrf, er, ett, rftt contain five distinct letters: w, e, r, t, f.',
        detail:
          'Even a letter without a mismatch needs a graph node and an initial zero incoming count.',
        code: alienSeed,
      },
      {
        id: 'edges',
        slot: 'anchor',
        label: '2 · Fasten first-mismatch edges',
        value: 'Adjacent comparisons give t→f, w→e, r→t, e→r. Only w has no incoming string.',
        detail: 'Add only the first differing pair and never count a duplicate edge twice.',
        code: alienEdges,
      },
      {
        id: 'release',
        slot: 'turn',
        label: '3 · Release the free wheel',
        value:
          'Gigabyte lifts w; its outgoing string to e slackens and e’s waiting latch opens. Repeating yields wertf.',
        detail:
          'Only zero-in-degree letters enter the queue. If the final order is shorter than the distinct-letter count, return empty for a cycle.',
        code: alienRelease,
      },
      {
        id: 'prefix-trap',
        slot: 'trap',
        label: 'Destiny · reversed prefix',
        value: 'The separate pair abc, ab cannot be sorted by any alphabet.',
        detail:
          'The matching a/b tiles end on the lower rail while c overhangs above. The longer word is listed first, so return empty before adding an edge; ab, abc has no such prefix violation.',
        code: alienPrefixGuard,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Inspect all five words',
        x: 25,
        y: 76,
        detail: 'The five foreground cedar cards seed every distinct letter.',
        factId: 'seed',
        placement: 'authored',
        code: alienSeed,
      },
      {
        id: 'edges',
        label: '2 · Connect prerequisites',
        x: 59,
        y: 43,
        detail: 'The middle board keeps one directed string for each first mismatch.',
        factId: 'edges',
        placement: 'authored',
        code: alienEdges,
      },
      {
        id: 'release',
        label: '3 · Lift only free w',
        x: 69,
        y: 22,
        detail: 'Gigabyte takes w from the zero-in-degree tray, leaving its socket bare.',
        characterId: 'gigabyte',
        factId: 'release',
        placement: 'authored',
        code: alienRelease,
      },
      {
        id: 'unlocked-e',
        label: 'e · Last prerequisite removed',
        x: 54,
        y: 44,
        detail: 'The w→e cord sags and e’s waiting latch opens while r, t and f stay closed.',
        factId: 'release',
        placement: 'authored',
        code: alienRelease,
      },
      {
        id: 'prefix-trap',
        label: 'Destiny · abc before ab',
        x: 15,
        y: 28,
        detail:
          'The side rails match a/b, then the upper c extends beyond the lower word’s end. Continuing past this stop is Destiny’s wrong turn.',
        factId: 'prefix-trap',
        placement: 'authored',
        code: alienPrefixGuard,
      },
    ],
    probe: {
      room: 'the arched bicycle workshop with five cedar word cards and one boarded side door',
      who: 'Gigabyte lifts w; horned, pointed-eared Destiny waits behind the side door',
      impossible: 'w rises and e’s latch opens while r, t and f remain clipped',
      means:
        'seed every letter, use first mismatches, release zero-in-degree letters, and reject a longer word before its own prefix',
    },
  },
  'course-schedule': {
    roomId: 'problem-alternate-course-schedule-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/course-schedule-everyday-v5-rug-2026-10-29.png',
    plateApproved: true,
    turn: 'Count unfinished prerequisites, release ready lessons, and reject the order if a cycle keeps any lesson locked.',
    performer: 'gigabyte',
    mode: "Kahn's breadth-first topological sort",
    supportingCharacters: [
      {
        id: 'destiny',
        role: 'support',
        mode: 'cycle rejection exit',
        action:
          'Destiny opens the bench hatch when the queue drains after only courses 3 and 4, forcing nil.',
      },
    ],
    action:
      'Three growing echoes count incoming prerequisites, release ready courses, and reject the incomplete order.',
    facts: [
      {
        id: 'count',
        slot: 'data',
        label: '1 · Count prerequisites',
        value: 'Four cards give in-degree [1,1,1,0,1].',
        detail: 'Input pairs are [course, pre], so each edge points pre→course.',
        code: courseCount,
      },
      {
        id: 'release',
        slot: 'anchor',
        label: '2 · Release ready courses',
        value: 'Only 3 starts free; removing it frees 4, then the tray drains.',
        detail: 'The output rack contains 3 then 4. The 3→4 cord hangs slack.',
        code: courseRelease,
      },
      {
        id: 'reject',
        slot: 'oddity',
        label: '3 · Check the whole order',
        value: 'Three of five courses remain held by the 0→1→2→0 cycle.',
        detail: 'A drained queue alone does not prove the schedule is complete.',
        code: courseReject,
      },
    ],
    hotspots: [
      {
        id: 'count',
        label: '1 · Count prerequisites',
        x: 30,
        y: 72,
        detail: 'Four directed cards produce in-degree [1,1,1,0,1].',
        characterId: 'gigabyte',
        factId: 'count',
        placement: 'authored',
        code: courseCount,
      },
      {
        id: 'release',
        label: '2 · Release 3 and 4',
        x: 43,
        y: 48,
        detail: 'Only 3 starts free; removing it releases 4 into the queue.',
        characterId: 'gigabyte',
        factId: 'release',
        placement: 'authored',
        code: courseRelease,
      },
      {
        id: 'reject',
        label: '3 · Reject the short order',
        x: 82,
        y: 27,
        detail: 'The queue is empty, but three course tiles remain in a cycle.',
        characterId: 'gigabyte',
        factId: 'reject',
        placement: 'authored',
        code: courseReject,
      },
    ],
    probe: {
      room: 'the deep bicycle workshop with four prerequisite cards',
      who: 'three growing echoes of the canonical Gigabyte',
      impossible: 'the queue is empty while 0, 1 and 2 remain tied in a cycle',
      means: 'release zero-indegree courses, then return nil when fewer than all courses finish',
    },
  },
  'imp-15-find-all-possible-recipes-from-given-supplies': {
    roomId: 'problem-alternate-recipes-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/recipes-given-supplies-implementation-depth-v4-rug-2026-10-29.png',
    plateApproved: true,
    turn: 'Original supplies make bread; finished bread becomes a supply and releases sandwich.',
    performer: 'gigabyte',
    mode: "Kahn's breadth-first topological sort",
    action:
      'Three growing echoes map ingredients, enqueue bread, and lift the sandwich it unlocks.',
    facts: [
      {
        id: 'map',
        slot: 'data',
        label: '1 · Map missing ingredients',
        value: 'Bread needs yeast and flour; sandwich needs bread and meat.',
        detail:
          'Each recipe starts with two missing ingredients; ingredient names point to the recipes that need them.',
        code: recipeCount,
      },
      {
        id: 'seed',
        slot: 'anchor',
        label: '2 · Start with supplies',
        value: 'Yeast, flour and meat seed the queue; bread reaches zero and joins it.',
        detail: 'The new loaf can now act as a supply for another recipe.',
        code: `${recipeSeed}; ${recipeRelease}`,
      },
      {
        id: 'make',
        slot: 'oddity',
        label: '3 · Release the sandwich',
        value: 'Processing bread clears sandwich’s last missing ingredient.',
        detail: 'The result rack holds bread then sandwich.',
        code: `${recipeRelease}; return res`,
      },
    ],
    hotspots: [
      {
        id: 'map',
        label: '1 · Map missing ingredients',
        x: 30,
        y: 70,
        detail: 'Bread needs yeast and flour; sandwich needs bread and meat.',
        characterId: 'gigabyte',
        factId: 'map',
        placement: 'authored',
        code: recipeCount,
      },
      {
        id: 'seed',
        label: '2 · Enqueue bread',
        x: 55,
        y: 68,
        detail: 'When yeast and flour are processed, bread joins the supply queue.',
        characterId: 'gigabyte',
        factId: 'seed',
        placement: 'authored',
        code: `${recipeSeed}; ${recipeRelease}`,
      },
      {
        id: 'make',
        label: '3 · Make sandwich',
        x: 79,
        y: 23,
        detail: 'Processing bread clears the last missing ingredient for sandwich.',
        characterId: 'gigabyte',
        factId: 'make',
        placement: 'authored',
        code: `${recipeRelease}; return res`,
      },
    ],
    probe: {
      room: 'the deep bicycle kitchen with three supply baskets and two recipe cards',
      who: 'three growing echoes of the canonical Gigabyte',
      impossible: 'the bread loaf joins the supply queue and releases a sandwich',
      means: 'enqueue completed recipes so they can decrement downstream ingredient counts',
    },
  },
  'imp-0-07-shortest-distance-from-all-buildings': {
    roomId: 'problem-alternate-all-buildings-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/shortest-distance-all-buildings-everyday-v5-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1672,
    imageHeight: 941,
    turn: 'Walk outward from every home; only a vacant lot every household can reach may host the shared meeting.',
    performer: 'gigabyte',
    mode: 'breadth-first distance walk from every building',
    action:
      'Three growing echoes map the grid, trace separate walks, and pour their distances into the winning lot.',
    facts: [
      {
        id: 'map',
        slot: 'data',
        label: '1 · Map the lots',
        value: 'The 3×5 board has houses at (0,0), (0,4), (2,2) and one obstacle at (0,2).',
        detail: 'Only empty 0 cells can be walked through or chosen as the meeting lot.',
        code: buildingSetup,
      },
      {
        id: 'walk',
        slot: 'anchor',
        label: '2 · Walk from each house',
        value: 'Three independent orthogonal walks reach empty tile (1,2) in 3, 3 and 1 steps.',
        detail:
          'Each building gets its own visited board; the distance sum and reach count accumulate on empty cells.',
        code: buildingWalk,
      },
      {
        id: 'choose',
        slot: 'oddity',
        label: '3 · Choose a fully reached lot',
        value: 'The center cup holds 3+3+1=7 and has been reached by all three houses.',
        detail:
          'Consider only empty cells with reach equal to the number of buildings; return -1 if none qualify.',
        code: buildingChoose,
      },
    ],
    hotspots: [
      {
        id: 'map',
        label: '1 · Map the lots',
        x: 24,
        y: 60,
        detail: 'The near Gigabyte holds the exact 3×5 input grid.',
        characterId: 'gigabyte',
        factId: 'map',
        placement: 'authored',
        code: buildingSetup,
      },
      {
        id: 'walk',
        label: '2 · Walk from each house',
        x: 48,
        y: 47,
        detail: 'Three separate four-directional routes avoid the obstacle.',
        characterId: 'gigabyte',
        factId: 'walk',
        placement: 'authored',
        code: buildingWalk,
      },
      {
        id: 'choose',
        label: '3 · Compare valid totals',
        x: 54,
        y: 41,
        detail: 'The full-size Gigabyte pours distances 3, 3 and 1 into the empty center lot.',
        characterId: 'gigabyte',
        factId: 'choose',
        placement: 'authored',
        code: buildingChoose,
      },
    ],
    probe: {
      room: 'the cool tiled cellar with one exact three-by-five floor',
      who: 'three growing echoes of the canonical Gigabyte',
      impossible: 'a single empty lot receives distance beads from all three fixed houses',
      means:
        'separate BFS walks accumulate total distance and reach; the best fully reached empty cell totals 7',
    },
  },
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati': {
    roomId: 'problem-alternate-obstacle-elimination-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/shortest-path-obstacle-elimination-everyday-v5-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1448,
    imageHeight: 1086,
    turn: 'Carry the remaining wall-break charge with each maze position; the first route to the exit is shortest.',
    performer: 'gigabyte',
    mode: 'breadth-first search over position and remaining eliminations',
    action:
      'Three growing echoes start the triple-state queue, retain both arrivals at one tile, and spend the preserved charge at the far wall.',
    facts: [
      {
        id: 'start',
        slot: 'data',
        label: '1 · Start with one charge',
        value: 'The 5×3 bridge starts at (0,0,1); four-way moves enter one BFS queue.',
        detail: 'Each token stores row, column and remaining eliminations, not position alone.',
        code: obstacleStart,
      },
      {
        id: 'state',
        slot: 'anchor',
        label: '2 · Keep both tile states',
        value: 'Tile (2,2) has separate zero-charge and one-charge arrivals.',
        detail: 'Entering a brick subtracts one charge; the visited key includes the charge left.',
        code: obstacleState,
      },
      {
        id: 'finish',
        slot: 'oddity',
        label: '3 · Break the far wall',
        value: 'The one-charge state breaks (3,2) and first reaches (4,2) in 6 moves.',
        detail:
          'Complete each BFS layer before advancing the step count; the first valid goal is shortest.',
        code: obstacleFinish,
      },
    ],
    hotspots: [
      {
        id: 'start',
        label: '1 · Queue triple states',
        x: 37,
        y: 79,
        detail: 'Tiny Gigabyte holds the start tile and its single charge.',
        characterId: 'gigabyte',
        factId: 'start',
        placement: 'authored',
        code: obstacleStart,
      },
      {
        id: 'state',
        label: '2 · Keep both arrivals',
        x: 67,
        y: 43,
        detail: 'Two drawers for tile (2,2) preserve zero and one remaining charges.',
        characterId: 'gigabyte',
        factId: 'state',
        placement: 'authored',
        code: obstacleState,
      },
      {
        id: 'finish',
        label: '3 · Spend one charge',
        x: 65,
        y: 26,
        detail: 'Full-size Gigabyte breaks the far right brick and reaches GOAL in six moves.',
        characterId: 'gigabyte',
        factId: 'finish',
        placement: 'authored',
        code: obstacleFinish,
      },
    ],
    probe: {
      room: 'the deep five-by-three canal bridge with two state drawers',
      who: 'three growing echoes of the canonical Gigabyte',
      impossible:
        'one stone tile has two visited states, and only the one with a charge opens the far brick',
      means:
        'subtract obstacles from the budget, visit triples, and return the first BFS layer reaching GOAL',
    },
  },
  'imp-5-swim-in-rising-water': {
    roomId: 'problem-alternate-swim-rising-water-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/swim-rising-water-everyday-v5-rug-2026-10-29.png',
    plateApproved: true,
    turn: 'Open the lowest flooded stepping stone first, remembering the highest water crossed on the way out.',
    performer: 'ness',
    supportingCharacters: [
      {
        id: 'destiny',
        role: 'support',
        mode: 'destination-pop guard',
        action:
          'Destiny peeks from the left trap door as the popped goal buoy 3 raises the gauge to 3 and ends the search.',
      },
    ],
    mode: 'minimax Dijkstra traversal with an elevation min-heap',
    action:
      'Three growing echoes seed the four-stone grid, order the frontier buoys, and raise the tide at the goal.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Seed the heap',
        value: 'The exact 2×2 grid is [[0,2],[1,3]]; start at elevation 0.',
        detail: 'A heap entry stores elevation, row and column; neighbors move only four ways.',
        code: swimSeed,
      },
      {
        id: 'expand',
        slot: 'anchor',
        label: '2 · Choose the lowest frontier',
        value: 'The heap offers elevation 1 before 2; a new cell is stamped when queued.',
        detail: 'The goal buoy 3 can enter the heap after 1, but 2 is still popped first.',
        code: swimExpand,
      },
      {
        id: 'finish',
        slot: 'oddity',
        label: '3 · Raise the waterline',
        value: 'When goal buoy 3 is popped, the maximum elevation becomes 3.',
        detail: 'Update the running maximum before checking whether the popped cell is the goal.',
        code: swimFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Seed the heap',
        x: 30,
        y: 61,
        detail: 'The little Ness starts at stone 0 and explores its two neighbors.',
        characterId: 'ness',
        factId: 'seed',
        placement: 'authored',
        code: swimSeed,
      },
      {
        id: 'expand',
        label: '2 · Pop 1 before 2',
        x: 31,
        y: 36,
        detail: 'The midground heap places 1 at its extraction mouth ahead of 2.',
        characterId: 'ness',
        factId: 'expand',
        placement: 'authored',
        code: swimExpand,
      },
      {
        id: 'finish',
        label: '3 · Extract GOAL at 3',
        x: 77,
        y: 26,
        detail: 'Full-size Ness lifts goal buoy 3; the tide gauge reaches 3.',
        characterId: 'ness',
        factId: 'finish',
        placement: 'authored',
        code: swimFinish,
      },
    ],
    probe: {
      room: 'the deep four-stone canal lock with a brass min-heap rack',
      who: 'three growing echoes of canonical Ness',
      impossible: 'the tide gauge stays low until Ness extracts the goal buoy marked 3',
      means:
        'pop frontier cells by elevation, track the highest popped value, and return it at the goal',
    },
  },
  'imp-10-word-ladder': {
    roomId: 'problem-alternate-word-ladder-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/word-ladder-buffer-v6-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1448,
    imageHeight: 1086,
    turn: 'Change one letter at a time, remove a word when it joins the queue, and stop at the first goal.',
    performer: 'gigabyte',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'string iteration',
        action:
          'Buffer holds the I tile beside the HIT queue seed while the three Gigabyte echoes advance the BFS ladder.',
      },
    ],
    mode: 'breadth-first search over one-letter word mutations',
    action:
      'Three growing echoes seed HIT, unhook HOT when queued, and lift COG at the fifth word level.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Seed the word queue',
        value: 'The word set holds hot, dot, dog, lot, log and cog; HIT starts the queue.',
        detail: 'If the end word COG is missing from the set, return 0 immediately.',
        code: ladderSeed,
      },
      {
        id: 'expand',
        slot: 'anchor',
        label: '2 · Change one letter',
        value: 'HIT becomes HOT by changing only I to O; HOT joins the queue.',
        detail:
          'The vacant HOT dictionary hook means it was removed on enqueue, so no other parent can queue it again.',
        code: ladderExpand,
      },
      {
        id: 'finish',
        slot: 'oddity',
        label: '3 · Count five words',
        value: 'HIT → HOT → DOT → DOG → COG uses five word levels and four edits.',
        detail:
          'Increase the level counter before processing each BFS layer; return it when COG leaves the queue.',
        code: ladderFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Start with HIT',
        x: 20,
        y: 79,
        detail: 'The near Gigabyte places HIT in the queue beside the dictionary.',
        characterId: 'gigabyte',
        factId: 'seed',
        placement: 'authored',
        code: ladderSeed,
      },
      {
        id: 'expand',
        label: '2 · Queue HOT once',
        x: 39,
        y: 50,
        detail: 'The I tile becomes O and HOT leaves the dictionary hook when queued.',
        characterId: 'gigabyte',
        factId: 'expand',
        placement: 'authored',
        code: ladderExpand,
      },
      {
        id: 'finish',
        label: '3 · Reach COG at five',
        x: 77,
        y: 27,
        detail: 'Full-size Gigabyte lifts COG from the fifth stair; the counter reads 5 WORDS.',
        characterId: 'gigabyte',
        factId: 'finish',
        placement: 'authored',
        code: ladderFinish,
      },
    ],
    probe: {
      room: 'the deep canal courtyard with a five-step word stair',
      who: 'three growing echoes of the canonical Gigabyte',
      impossible: 'HOT leaves the dictionary before it is processed, while COG clicks 5 WORDS',
      means:
        'generate one-letter neighbors, remove words when queued, and return the first goal BFS level',
    },
  },
  dijkstra: {
    roomId: 'problem-alternate-dijkstra-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/dijkstra-everyday-v4-rug-2026-10-29.png',
    plateApproved: true,
    turn: 'Choose the cheapest travel ticket, relax neighboring tolls, and discard tickets made stale by a better route.',
    performer: 'ness',
    mode: 'Dijkstra shortest-path relaxation with a distance min-heap',
    action:
      'Three growing echoes seed source 4, relax cheaper weighted routes, and lift the current distance-4 ticket for node 1.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Seed source 4',
        value: 'The first tentative tickets are (1,2) and (6,1), in (distance,node) order.',
        detail: 'Set dist[4] to zero and all other distances to infinity before pushing source 4.',
        code: dijkstraSeed,
      },
      {
        id: 'relax',
        slot: 'anchor',
        label: '2 · Relax cheaper roads',
        value: 'The four one-weight bridges 4→2→0→3→1 improve node 1 from 6 to 5 to 4.',
        detail:
          'An edge creates a new heap ticket only when its accumulated cost improves the best-known distance.',
        code: dijkstraRelax,
      },
      {
        id: 'finish',
        slot: 'oddity',
        label: '3 · Ignore stale tickets',
        value:
          'Ticket (4,1) is current; (5,1) and (6,1) are stale. The full vector is [2,4,1,3,0].',
        detail:
          'The code drains the heap, skips tickets worse than dist[node], and returns distances to every node.',
        code: dijkstraFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Seed source 4',
        x: 14,
        y: 55,
        detail: 'Little Ness queues the first two (distance,node) tickets.',
        characterId: 'ness',
        factId: 'seed',
        placement: 'authored',
        code: dijkstraSeed,
      },
      {
        id: 'relax',
        label: '2 · Prefer the four tolls',
        x: 51,
        y: 47,
        detail: 'Four weight-one roads total 4, below the direct weight-six bridge.',
        characterId: 'ness',
        factId: 'relax',
        placement: 'authored',
        code: dijkstraRelax,
      },
      {
        id: 'finish',
        label: '3 · Settle cost 4',
        x: 86,
        y: 38,
        detail: 'Full-size Ness lifts (4,1) while the worse node-1 tickets wait in the stale tray.',
        characterId: 'ness',
        factId: 'finish',
        placement: 'authored',
        code: dijkstraFinish,
      },
    ],
    probe: {
      room: 'the deep lantern-lit canal junction with five weighted nodes',
      who: 'three growing echoes of canonical Ness',
      impossible: 'four bridges beat one direct bridge and its old tickets stay in the heap',
      means: 'pop the smallest tentative distance, relax only improvements, and skip stale tickets',
    },
  },
  'imp-12-shortest-path-in-binary-matrix': {
    roomId: 'problem-alternate-shortest-path-binary-matrix-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/shortest-path-binary-matrix-everyday-v5-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1448,
    imageHeight: 1086,
    turn: 'Cross open floor tiles in every allowed direction; the first arrival counts the shortest route.',
    performer: 'gigabyte',
    mode: 'eight-direction breadth-first search',
    action:
      'Three growing echoes seed the open start, stamp eight-way neighbors, and lift the fourth goal bead.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Check both endpoints',
        value: 'The exact rows are 000 / 110 / 110; START and GOAL are open.',
        detail: 'The start enters a FIFO queue at cell count one and is stamped visited.',
        code: binarySeed,
      },
      {
        id: 'expand',
        slot: 'anchor',
        label: '2 · Use eight neighbors',
        value: 'The legal diagonal crosses from (0,1) to open (1,2), bypassing blocked (1,1).',
        detail: 'Mark each zero cell as it enters the queue, including diagonal neighbors.',
        code: binaryExpand,
      },
      {
        id: 'finish',
        slot: 'oddity',
        label: '3 · Count four cells',
        value: 'The first goal path is (0,0)→(0,1)→(1,2)→(2,2): four cells.',
        detail: 'Three moves visit four cells, so the answer is 4 and not 3.',
        code: binaryFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Seed at one cell',
        x: 17,
        y: 76,
        detail: 'The small Gigabyte holds bead 1 and queues open START.',
        characterId: 'gigabyte',
        factId: 'seed',
        placement: 'authored',
        code: binarySeed,
      },
      {
        id: 'expand',
        label: '2 · Cross the diagonal',
        x: 53,
        y: 44,
        detail: 'The compass includes all eight neighbors; the corner bridge reaches (1,2).',
        characterId: 'gigabyte',
        factId: 'expand',
        placement: 'authored',
        code: binaryExpand,
      },
      {
        id: 'finish',
        label: '3 · Return four cells',
        x: 82,
        y: 21,
        detail: 'Full-size Gigabyte lifts bead 4 at GOAL, counting START as bead 1.',
        characterId: 'gigabyte',
        factId: 'finish',
        placement: 'authored',
        code: binaryFinish,
      },
    ],
    probe: {
      room: 'the deep three-by-three canal maze with a diagonal copper bridge',
      who: 'three growing echoes of canonical Gigabyte',
      impossible: 'the route crosses the corner beside a wall and still counts four open cells',
      means:
        'explore eight open neighbors with BFS, stamp on enqueue, and start the path length at one',
    },
  },
  'imp-18-number-of-good-paths': {
    roomId: 'problem-alternate-number-of-good-paths-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/number-of-good-paths-bruno-v6-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1671,
    imageHeight: 941,
    turn: 'Open trail gates from low to high value and count matching landmarks once they share a connected path.',
    performer: 'bruno',
    mode: 'ascending-value union-find component counting',
    action:
      'Three growing Bruno echoes keep value-1 endpoints apart, join lower-value bridges, and link the two value-3 endpoints.',
    facts: [
      {
        id: 'sort',
        slot: 'data',
        label: '1 · Open lowest values',
        value:
          'The five brass value gates visibly read 1,1,2,3,3 in sorted order; all five single-node paths already count.',
        detail:
          'Value-1 nodes 0 and 3 remain apart because their tree route passes through closed value-3 node 1.',
        code: goodPathsSort,
      },
      {
        id: 'union',
        slot: 'anchor',
        label: '2 · Join allowed neighbors',
        value: 'At value 2, node 2 joins node 3; node 0 stays isolated.',
        detail:
          'For each current-value node, union only neighboring nodes with value at most the current value.',
        code: goodPathsUnion,
      },
      {
        id: 'count',
        slot: 'oddity',
        label: '3 · Count equal endpoints',
        value:
          'At value 3, nodes 1 and 4 share a root through node 2. One pair joins five singles: 6.',
        detail: 'Count current-value nodes per component, then add c·(c−1)/2 for each root.',
        code: goodPathsCount,
      },
    ],
    hotspots: [
      {
        id: 'sort',
        label: '1 · Keep ones apart',
        x: 20,
        y: 64,
        detail:
          'Little Bruno opens value 1, but nodes 0 and 3 cannot connect through closed value-3 node 1.',
        characterId: 'bruno',
        factId: 'sort',
        placement: 'authored',
        code: goodPathsSort,
      },
      {
        id: 'union',
        label: '2 · Open value 2',
        x: 49,
        y: 49,
        detail: 'Node 2 joins node 3; the path to node 0 remains blocked.',
        characterId: 'bruno',
        factId: 'union',
        placement: 'authored',
        code: goodPathsUnion,
      },
      {
        id: 'count',
        label: '3 · Add one pair',
        x: 78,
        y: 28,
        detail: 'Full-size Bruno links value-3 nodes 1 and 4. Five singles plus one pair make six.',
        characterId: 'bruno',
        factId: 'count',
        placement: 'authored',
        code: goodPathsCount,
      },
    ],
    probe: {
      room: 'the deep Graph Wing tree conservatory with three ordered value gates',
      who: 'three growing echoes of canonical Bruno in his black UNO tee',
      impossible:
        'two value-1 endpoints remain apart while the distant value-3 endpoints form one pair',
      means: 'union allowed lower-value paths, then count equal-value endpoints per component',
    },
  },
  'imp-9-similar-string-groups': {
    roomId: 'problem-alternate-similar-string-groups-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/similar-string-groups-bruno-buffer-v6-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1448,
    imageHeight: 1086,
    turn: 'One swap makes a direct friendship; chains of such swaps form separate word families.',
    performer: 'bruno',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'string comparison',
        action: 'Buffer holds one letter tile at the separate STAR table.',
      },
    ],
    mode: 'pairwise similarity with union-find by size',
    action:
      'Three growing Bruno echoes count four roots, check two-swap links, and slide the connected family tables together.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Start four families',
        value: 'tars, rats, arts and star begin as four singleton groups.',
        detail: 'Each string has its own root and size one; groups starts at n=4.',
        code: similarSeed,
      },
      {
        id: 'compare',
        slot: 'anchor',
        label: '2 · Compare each pair',
        value: 'tars↔rats differ at positions 0,2; rats↔arts differ at 0,1.',
        detail:
          'A valid direct link has zero or two mismatches. tars and arts have three and are not directly linked.',
        code: similarCompare,
      },
      {
        id: 'union',
        slot: 'oddity',
        label: '3 · Count two roots',
        value: 'The chain tars↔rats↔arts occupies one table; star alone occupies the second.',
        detail:
          'Each union of different roots subtracts one group; union by size keeps parent trees shallow.',
        code: similarUnion,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Start four roots',
        x: 19,
        y: 57,
        detail: 'Little Bruno starts with one family root for each wooden string rail.',
        characterId: 'bruno',
        factId: 'seed',
        placement: 'authored',
        code: similarSeed,
      },
      {
        id: 'compare',
        label: '2 · See the swap links',
        x: 46,
        y: 53,
        detail:
          'Medium Bruno compares pairs; the only direct chain links are tars↔rats and rats↔arts.',
        characterId: 'bruno',
        factId: 'compare',
        placement: 'authored',
        code: similarCompare,
      },
      {
        id: 'union',
        label: '3 · Leave two groups',
        x: 61,
        y: 52,
        detail:
          'Full-size Bruno joins the three-word family; star stays alone and the abacus reads two.',
        characterId: 'bruno',
        factId: 'union',
        placement: 'authored',
        code: similarUnion,
      },
    ],
    probe: {
      room: 'the deep Graph Wing compositor hall with three descending worktables',
      who: 'three growing echoes of canonical Bruno in his black UNO tee',
      impossible: 'tars and arts share a family table despite three direct mismatches',
      means:
        'check given pairs for zero or two differences, then count union-find roots after transitive merges',
    },
  },
  'union-find': {
    roomId: 'problem-alternate-union-find-kruskal-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/union-find-kruskal-bruno-v5-rug-2026-10-29.png',
    plateApproved: true,
    turn: 'Choose the lightest rope that joins separate islands and leave every cycle on the floor.',
    performer: 'bruno',
    mode: 'Kruskal minimum spanning tree with union-find by rank',
    action:
      'Three growing Bruno echoes sort eight ropes, merge distinct root rings, and inspect five gold edges totaling thirteen.',
    facts: [
      {
        id: 'sort',
        slot: 'data',
        label: '1 · Sort eight ropes',
        value: 'Candidate weights are 1,2,2,3,4,4,5,6 in stable order.',
        detail:
          'The two equal-weight tickets retain input order; an empty non-nil MST list awaits safe edges.',
        code: kruskalSort,
      },
      {
        id: 'union',
        slot: 'anchor',
        label: '2 · Compare roots',
        value: 'Before edge 0–2:3, root 0 is separate from the ring holding 1,2,3,4.',
        detail:
          'Join different roots; later 0–1:4 and 2–3:4 already have matching roots and would close cycles.',
        code: kruskalUnion,
      },
      {
        id: 'finish',
        slot: 'oddity',
        label: '3 · Stop at five edges',
        value: 'Gold weights 1+2+2+3+5=13 connect all six nodes; 4–5:6 is unused.',
        detail:
          'Two weight-four candidates go into the cycle tray, then safe edge 2–5:5 finishes the tree.',
        code: kruskalFinish,
      },
    ],
    hotspots: [
      {
        id: 'sort',
        label: '1 · Offer cheapest first',
        x: 23,
        y: 70,
        detail: 'Little Bruno orders eight weighted rope tickets before the DSU checks.',
        characterId: 'bruno',
        factId: 'sort',
        placement: 'authored',
        code: kruskalSort,
      },
      {
        id: 'union',
        label: '2 · Join different roots',
        x: 25,
        y: 42,
        detail:
          'Medium Bruno compares the singleton root 0 with the component holding nodes 1 through 4.',
        characterId: 'bruno',
        factId: 'union',
        placement: 'authored',
        code: kruskalUnion,
      },
      {
        id: 'finish',
        label: '3 · Read total thirteen',
        x: 50,
        y: 38,
        detail: 'Full-size Bruno checks the five-edge tree; two weight-four ropes are crossed out.',
        characterId: 'bruno',
        factId: 'finish',
        placement: 'authored',
        code: kruskalFinish,
      },
    ],
    probe: {
      room: 'the deep Graph Wing attic with a weighted rope corkboard and root rings',
      who: 'three growing echoes of canonical Bruno in his black UNO tee',
      impossible: 'two cheaper ropes are rejected while a weight-five rope completes the tree',
      means: 'sort edges, union only different roots, then stop after n−1 accepted edges',
    },
  },
  'imp-14-the-earliest-moment-when-everyone-become-friends': {
    roomId: 'problem-alternate-earliest-moment-friends-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/earliest-moment-friends-everyday-v5-rug-2026-10-29.png',
    plateApproved: true,
    turn: 'Join friend tables in date order and stop when every chair belongs to one shared table.',
    performer: 'bruno',
    mode: 'timestamp-ordered union-find with a group counter',
    action:
      'Three growing Bruno echoes order the date cards, hold two groups apart, and push their tables together on 20190301.',
    facts: [
      {
        id: 'sort',
        slot: 'data',
        label: '1 · Order eight dates',
        value: 'Eight friendship logs run from 20190101 to 20190322; six people start apart.',
        detail: 'Sort by timestamp first and initialize one DSU root for each numbered chair.',
        code: friendsSort,
      },
      {
        id: 'union',
        slot: 'anchor',
        label: '2 · Keep two groups',
        value: 'Before 20190301, the tables are {0,1,5} and {2,3,4}.',
        detail: 'The earlier 20190224 2–4 card is a no-op because both nodes already share a root.',
        code: friendsUnion,
      },
      {
        id: 'finish',
        slot: 'oddity',
        label: '3 · Stop on 20190301',
        value: 'The 0–3 log joins the last two tables, reducing the group count from two to one.',
        detail: 'Return that log’s timestamp immediately; the two later cards stay behind STOP.',
        code: friendsFinish,
      },
    ],
    hotspots: [
      {
        id: 'sort',
        label: '1 · Sort the date cards',
        x: 21,
        y: 64,
        detail: 'Little Bruno begins with six people and a time-ordered log rail.',
        characterId: 'bruno',
        factId: 'sort',
        placement: 'authored',
        code: friendsSort,
      },
      {
        id: 'union',
        label: '2 · Ignore the repeat',
        x: 51,
        y: 39,
        detail: 'Medium Bruno sees that the 2–4 card connects chairs already at one table.',
        characterId: 'bruno',
        factId: 'union',
        placement: 'authored',
        code: friendsUnion,
      },
      {
        id: 'finish',
        label: '3 · Return the first one',
        x: 78,
        y: 39,
        detail:
          'Full-size Bruno pushes the tables together at 20190301; all six chairs now share one group.',
        characterId: 'bruno',
        factId: 'finish',
        placement: 'authored',
        code: friendsFinish,
      },
    ],
    probe: {
      room: 'the deep Graph Wing night office with a dated rail and two family tables',
      who: 'three growing echoes of canonical Bruno Uno',
      impossible: 'an earlier friendship changes nothing, but one later card unites every chair',
      means:
        'sort logs by time, union distinct roots, and return the first date with one component',
    },
  },
  'imp-25-critical-connections-in-a-network': {
    roomId: 'problem-alternate-critical-connections-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/critical-connections-everyday-v4-rug-2026-10-29.png',
    imageWidth: 1671,
    imageHeight: 941,
    plateApproved: true,
    turn: 'A back rope protects a loop; only a span with no alternate return path is a bridge.',
    performer: 'badger',
    mode: 'Tarjan depth-first bridge detection with discovery and low-link arrays',
    action:
      'Three growing Badger echoes mark discovery times, trace a blue return rope, and raise a pickaxe beside the two fragile tail spans.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Enter the five nodes',
        value: 'Edges 0–1,1–2,0–2 form a triangle; 2–3–4 is the tail.',
        detail: 'DFS from 0 enters 0→1→2→3→4 and sets discovery times [0,1,2,3,4].',
        code: bridgesSeed,
      },
      {
        id: 'low',
        slot: 'anchor',
        label: '2 · Carry back the low',
        value: 'The blue back-rope from 2 to 0 makes low[2]=0, then low[1]=0.',
        detail:
          'Skip the parent edge; a real back edge lowers the earliest reachable discovery time.',
        code: bridgesLow,
      },
      {
        id: 'finish',
        slot: 'oddity',
        label: '3 · Mark two bridges',
        value: 'low[4]=4>disc[3]=3 and low[3]=3>disc[2]=2.',
        detail:
          'Strict greater-than appends [3,4] then [2,3]; equality at 0–1 does not make a bridge.',
        code: bridgesFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Stamp discovery',
        x: 23,
        y: 64,
        detail: 'Little Badger places discovery pebbles along the five-node route.',
        characterId: 'badger',
        factId: 'seed',
        placement: 'authored',
        code: bridgesSeed,
      },
      {
        id: 'low',
        label: '2 · See the blue back-rope',
        x: 43,
        y: 53,
        detail: 'Medium Badger points to the 2→0 return route that protects the triangle.',
        characterId: 'badger',
        factId: 'low',
        placement: 'authored',
        code: bridgesLow,
      },
      {
        id: 'finish',
        label: '3 · Return two bridges',
        x: 76,
        y: 41,
        detail: 'Full-size Badger tests the tail; [3,4] and [2,3] enter the result tray.',
        characterId: 'badger',
        factId: 'finish',
        placement: 'authored',
        code: bridgesFinish,
      },
    ],
    probe: {
      room: 'the deep Graph Wing lighthouse stairwell with a protected triangle and two tail spans',
      who: 'three growing echoes of canonical Badger',
      impossible:
        'the walked triangle ropes stay safe while two later ropes glow as fragile bridges',
      means:
        'carry low-link reachability up the DFS tree and report an edge only when low[child] exceeds disc[parent]',
    },
  },
  'imp-13-robot-room-cleaner': {
    roomId: 'problem-alternate-robot-room-cleaner-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/robot-room-cleaner-implementation-depth-v4-rug-2026-10-29.png',
    plateApproved: true,
    turn: 'Clean each reachable offset once, then turn twice, step back, and turn twice to restore the caller’s pose.',
    performer: 'badger',
    mode: 'depth-first search with relative offsets and pose-restoring backtracking',
    action:
      'Three growing Badger echoes mark START, explore the open ring, and operate the four-turn return gear.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Set relative START',
        value: 'Room rows 111/101/111 start at (1,0); center is the only wall.',
        detail:
          'Treat START as offset (0,0), direction zero facing north, with an empty visited set.',
        code: robotSeed,
      },
      {
        id: 'explore',
        slot: 'anchor',
        label: '2 · Clean the open ring',
        value: 'The blue route visits all eight open tiles without crossing the center wall.',
        detail:
          'Mark a relative offset visited, clean once, test four headings and recurse only when Move succeeds.',
        code: robotExplore,
      },
      {
        id: 'backtrack',
        slot: 'oddity',
        label: '3 · Restore the pose',
        value:
          'Right, right, move back, right, right returns to the parent cell facing the original way.',
        detail:
          'Both position and heading must be restored before the caller tries its next branch.',
        code: robotBacktrack,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Start facing north',
        x: 25,
        y: 59,
        detail: 'Little Badger stands at middle-left START, the relative origin.',
        characterId: 'badger',
        factId: 'seed',
        placement: 'authored',
        code: robotSeed,
      },
      {
        id: 'explore',
        label: '2 · Visit eight open tiles',
        x: 55,
        y: 65,
        detail: 'Medium Badger watches the blue thread go around the black center wall.',
        characterId: 'badger',
        factId: 'explore',
        placement: 'authored',
        code: robotExplore,
      },
      {
        id: 'backtrack',
        label: '3 · Turn, return, turn',
        x: 88,
        y: 42,
        detail: 'Full-size Badger works four clockwise turns around one backward step.',
        characterId: 'badger',
        factId: 'backtrack',
        placement: 'authored',
        code: robotBacktrack,
      },
    ],
    probe: {
      room: 'the deep Catacomb Maze Tunnels with nine parquet test tiles and a brass return gear',
      who: 'three growing echoes of canonical Badger',
      impossible: 'the blind cleaner covers an open ring and comes back facing exactly as before',
      means:
        'track relative offsets, clean on first visit, and restore position and heading after each DFS branch',
    },
  },
  'imp-45-word-search-ii': {
    roomId: 'problem-alternate-word-search-ii-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/word-search-ii-everyday-v4-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1448,
    imageHeight: 1086,
    turn: 'One branching word guide steers all board walks; a missing next letter closes a corridor.',
    performer: 'badger',
    mode: 'trie-guided orthogonal grid DFS with temporary marks and restoration',
    action:
      'Three growing Badger echoes build a shared prefix wall, trace matching letters, and lift eat’s terminal flag once.',
    facts: [
      {
        id: 'build',
        slot: 'data',
        label: '1 · Share one trie',
        value:
          'The 4×4 board reads oaan / etae / ihkr / iflv; the word cards are oath, pea, eat and rain.',
        detail:
          'Insert every word into the same nested drawer wall before searching any board tile.',
        code: wordSearchBuild,
      },
      {
        id: 'explore',
        slot: 'anchor',
        label: '2 · Follow matching tiles',
        value: 'Blue oath follows (0,0)→(0,1)→(1,1)→(2,1); amber eat follows (1,3)→(1,2)→(1,1).',
        detail:
          'A missing trie child prunes a route. Mark the current tile # during recursion and restore its letter afterward.',
        code: wordSearchExplore,
      },
      {
        id: 'finish',
        slot: 'oddity',
        label: '3 · Collect each word once',
        value:
          'Only oath and eat enter the two-slot result tray; pea and rain have no complete board path.',
        detail:
          'After collecting a terminal word, clear child.word so another path cannot append it again.',
        code: wordSearchFinish,
      },
    ],
    hotspots: [
      {
        id: 'build',
        label: '1 · Load four words',
        x: 16,
        y: 65,
        detail: 'Little Badger places four word cards into one shared trie wall.',
        characterId: 'badger',
        factId: 'build',
        placement: 'authored',
        code: wordSearchBuild,
      },
      {
        id: 'explore',
        label: '2 · Prune absent children',
        x: 48,
        y: 60,
        detail:
          'Medium Badger follows orthogonal board tiles and stops when the next drawer is missing.',
        characterId: 'badger',
        factId: 'explore',
        placement: 'authored',
        code: wordSearchExplore,
      },
      {
        id: 'finish',
        label: '3 · Lift eat once',
        x: 67,
        y: 20,
        detail: 'Full-size Badger clears the eat terminal flag after adding it to the result tray.',
        characterId: 'badger',
        factId: 'finish',
        placement: 'authored',
        code: wordSearchFinish,
      },
    ],
    probe: {
      room: 'the deep Catacomb Maze Tunnels with a sixteen-tile board and nested trie drawers',
      who: 'three growing echoes of canonical Badger',
      impossible:
        'two colored paths share a tile in separate searches while two dictionary branches go dark',
      means:
        'carry a trie node through orthogonal DFS, prune missing children, restore board tiles, and clear found words',
    },
  },
  'imp-0-02-clone-graph': {
    roomId: 'problem-alternate-clone-graph-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/clone-graph-everyday-v5-rug-2026-10-29.png',
    plateApproved: true,
    turn: 'File each original-to-copy twin before walking neighbors; a cycle return reuses the filed twin.',
    performer: 'badger',
    mode: 'depth-first clone with a map from original nodes to new nodes',
    action:
      'Three growing Badger echoes register clay twins, trace a cycle, and point to the completed memo when it loops back.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Start one memo',
        value: 'The original 0–1–2–3–0 cycle has four nodes and four undirected edges.',
        detail:
          'Return nil for an empty source; otherwise create a map keyed by original node identity.',
        code: cloneSeed,
      },
      {
        id: 'register',
        slot: 'anchor',
        label: '2 · File the twin first',
        value: 'Each original 0,1,2,3 maps to one new clay node 0′,1′,2′,3′.',
        detail:
          'Store memo[n]=copy before any recursive neighbor call, so a cycle return can find it.',
        code: cloneRegister,
      },
      {
        id: 'neighbors',
        slot: 'oddity',
        label: '3 · Reconnect the copy',
        value: 'The far aqueduct has the same four-edge cycle and no cross-canal graph rope.',
        detail:
          'Append each recursively found copy in original neighbor order; reused memo entries prevent extra nodes.',
        code: cloneNeighbors,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Begin at original 0',
        x: 20,
        y: 55,
        detail: 'Little Badger opens the map beside the original four-node cycle.',
        characterId: 'badger',
        factId: 'seed',
        placement: 'authored',
        code: cloneSeed,
      },
      {
        id: 'register',
        label: '2 · File before following',
        x: 50,
        y: 52,
        detail: 'Medium Badger sees one distinct twin per original before walking the next rope.',
        characterId: 'badger',
        factId: 'register',
        placement: 'authored',
        code: cloneRegister,
      },
      {
        id: 'neighbors',
        label: '3 · Return the four twins',
        x: 80,
        y: 55,
        detail: 'Full-size Badger points to the completed memo while the far cycle stays separate.',
        characterId: 'badger',
        factId: 'neighbors',
        placement: 'authored',
        code: cloneNeighbors,
      },
    ],
    probe: {
      room: 'two deep Roman-brick aqueduct arches over a teal catacomb lagoon',
      who: 'three growing echoes of canonical Badger',
      impossible:
        'the same four-node cycle appears on a separate arch without any shared clay peg or graph rope',
      means: 'allocate and memo each new node before recursively cloning its ordered neighbors',
    },
  },
  'prep-trees-binary-tree-maximum-path-sum': {
    roomId: 'problem-alternate-binary-tree-maximum-path-sum-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/binary-tree-maximum-path-sum-everyday-v4-rug-2026-10-29.png',
    plateApproved: true,
    turn: 'Score both child gains at a landing; return only the better one to its parent.',
    performer: 'badger',
    mode: 'postorder DFS with a global path score and one-sided return gain',
    action:
      'Three growing Badger echoes gather child gains, close the negative-gain gate, and score the two-sided path at node 20.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Gather child gains',
        value: 'The five-node tree is [-10,9,20,null,null,15,7].',
        detail:
          'A nil child contributes zero. Start the best score at negative infinity so all-negative trees still work.',
        code: treePathSeed,
      },
      {
        id: 'clamp',
        slot: 'anchor',
        label: '2 · Floor negative gains',
        value: 'Each child gain is max(0, gain); a harmful branch stays closed.',
        detail:
          'The gate shows the general rule, not a sixth node in this sample. Both gains at node 20 are positive.',
        code: treePathClamp,
      },
      {
        id: 'score',
        slot: 'oddity',
        label: '3 · Score both, return one',
        value: 'The golden 15–20–7 path scores 42; the blue return gain from 20 is 35.',
        detail:
          'A full path may use both children, but a parent can extend only one; update res before returning node value plus the larger child gain.',
        code: treePathScore,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Read child gains',
        x: 16,
        y: 74,
        detail:
          'Little Badger watches two unlabeled gain spools while postorder reaches the leaves.',
        characterId: 'badger',
        factId: 'seed',
        placement: 'authored',
        code: treePathSeed,
      },
      {
        id: 'clamp',
        label: '2 · Close a harmful branch',
        x: 39,
        y: 50,
        detail: 'Medium Badger shows that a negative child gain is replaced by zero.',
        characterId: 'badger',
        factId: 'clamp',
        placement: 'authored',
        code: treePathClamp,
      },
      {
        id: 'score',
        label: '3 · Count 42, return 35',
        x: 61,
        y: 32,
        detail:
          'Full-size Badger points at the golden two-sided path and separate blue one-sided return.',
        characterId: 'badger',
        factId: 'score',
        placement: 'authored',
        code: treePathScore,
      },
    ],
    probe: {
      room: 'the mahogany-and-marble Grand Spiral Stairwells with five suspended tree medallions',
      who: 'three growing echoes of canonical Badger',
      impossible:
        'both lower ropes glow gold for the best path but only one blue gain ascends to the parent',
      means:
        'score node plus both nonnegative child gains globally, then return node plus only the better gain',
    },
  },
  'prep-trees-serialize-and-deserialize-binary-tree': {
    roomId: 'problem-alternate-serialize-binary-tree-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/serialize-binary-tree-everyday-v4-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1448,
    imageHeight: 1086,
    turn: 'Write node, left, right with every null; one shared cursor rebuilds the same shape.',
    performer: 'badger',
    mode: 'preorder DFS serialization and recursive reconstruction with one shared token index',
    action:
      'Three growing Badger echoes write the eleven tiles, advance one reader cursor, and point at the restored five-node tree.',
    facts: [
      {
        id: 'write',
        slot: 'data',
        label: '1 · Write every slot',
        value: 'The tree [1,2,3,null,null,4,5] becomes 1,2,null,null,3,4,null,null,5,null,null.',
        detail:
          'Preorder records each node before its left and right children. A missing child writes its own null token.',
        code: treeCodecWrite,
      },
      {
        id: 'cursor',
        slot: 'anchor',
        label: '2 · Share one cursor',
        value:
          'One brass reader points at the next unread tile after the entire left subtree has been consumed.',
        detail:
          'Keep idx outside the recursive decoder and increment it for both values and nulls.',
        code: treeCodecCursor,
      },
      {
        id: 'build',
        slot: 'oddity',
        label: '3 · Rebuild both children',
        value: 'The separately built tree has the same five nodes and shape: 5 / 5 restored.',
        detail:
          'Parse the current value, advance the shared cursor, then recursively build left and right in that order.',
        code: treeCodecBuild,
      },
    ],
    hotspots: [
      {
        id: 'write',
        label: '1 · Inscribe the preorder',
        x: 15,
        y: 42,
        detail: 'Little Badger writes five values and six explicit nulls.',
        characterId: 'badger',
        factId: 'write',
        placement: 'authored',
        code: treeCodecWrite,
      },
      {
        id: 'cursor',
        label: '2 · Advance one reader',
        x: 50,
        y: 66,
        detail: 'Medium Badger advances the same cursor across each consumed subtree.',
        characterId: 'badger',
        factId: 'cursor',
        placement: 'authored',
        code: treeCodecCursor,
      },
      {
        id: 'build',
        label: '3 · Restore the five-node shape',
        x: 88,
        y: 40,
        detail: 'Full-size Badger points at a distinct new tree with the original shape.',
        characterId: 'badger',
        factId: 'build',
        placement: 'authored',
        code: treeCodecBuild,
      },
    ],
    probe: {
      room: 'deep mahogany-and-marble Grand Spiral Stairwells with a brass eleven-tile ribbon between two landings',
      who: 'three growing echoes of canonical Badger',
      impossible:
        'a second five-node staircase grows from one ribbon without borrowing a wooden node from the first',
      means:
        'emit preorder values and nulls, then reconstruct with one shared monotonically advancing token index',
    },
  },
  'imp-70-maximal-rectangle': {
    roomId: 'problem-alternate-maximal-rectangle-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/maximal-rectangle-implementation-depth-v4-2026-10-29.png',
    plateApproved: true,
    turn: 'Carry stacked tile heights down the wall; the closing edge releases the widest marked rectangle.',
    performer: 'tya',
    mode: 'row histograms with a monotonic increasing stack and zero sentinel',
    action:
      'Three growing Tya echoes stack consecutive ones, measure popped bars, and insert the sentinel that completes the scan.',
    facts: [
      {
        id: 'heights',
        slot: 'data',
        label: '1 · Carry heights down',
        value: 'At the third row of the 4×5 board, column heights are [3,1,3,2,2].',
        detail: 'A 1 extends its column bar; a 0 resets it. Each row becomes one histogram.',
        code: maximalRectHeights,
      },
      {
        id: 'pop',
        slot: 'anchor',
        label: '2 · Measure falling bars',
        value:
          'The last three columns share height 2 across width 3, enclosing six 1s in rows 2–3.',
        detail:
          'When the next bar is lower, pop each taller bar and measure its width between the new stack top and current index.',
        code: maximalRectPop,
      },
      {
        id: 'sentinel',
        slot: 'oddity',
        label: '3 · Drain with zero',
        value:
          'The final zero-height tile forces remaining bars to pop; the best plaque reads area 6.',
        detail:
          'Without the sentinel, bars that never see a shorter bar can be skipped at row end.',
        code: maximalRectSentinel,
      },
    ],
    hotspots: [
      {
        id: 'heights',
        label: '1 · Stack consecutive ones',
        x: 19,
        y: 32,
        detail: 'Little Tya counts upward from each current-row 1 and resets at every 0.',
        characterId: 'tya',
        factId: 'heights',
        placement: 'authored',
        code: maximalRectHeights,
      },
      {
        id: 'pop',
        label: '2 · Bound a width',
        x: 47,
        y: 69,
        detail: 'Medium Tya reads the five bars 3,1,3,2,2 while a smaller bar bounds the width.',
        characterId: 'tya',
        factId: 'pop',
        placement: 'authored',
        code: maximalRectPop,
      },
      {
        id: 'sentinel',
        label: '3 · Add the closing zero',
        x: 86,
        y: 38,
        detail: 'Full-size Tya drops the zero sentinel, emptying unmeasured stack bars.',
        characterId: 'tya',
        factId: 'sentinel',
        placement: 'authored',
        code: maximalRectSentinel,
      },
    ],
    probe: {
      room: 'the deep Subterranean Stone Vaults with a 4×5 tile board, five wood bars and brass stack machine',
      who: 'three growing echoes of canonical Tya',
      impossible:
        'six floor tiles light as one 2×3 rectangle when a zero-height tile is dropped far from the board',
      means:
        'turn each row into column heights, measure widths on monotonic-stack pops, and drain remaining bars with zero',
    },
  },
  'prep-matrices-longest-increasing-path-in-a-matrix': {
    roomId: 'problem-alternate-longest-increasing-path-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/longest-increasing-path-implementation-depth-v6-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1670,
    imageHeight: 942,
    turn: 'Walk only to larger orthogonal tiles; a cached suffix ends each repeated walk.',
    performer: 'leo',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'memoized depth-first search',
        action: 'Badger digs the deepest uphill branch before returning to the cached shelf.',
      },
    ],
    mode: 'strictly increasing four-direction DFS with one memoized answer per cell',
    action:
      'One large-headed Leo traces the uphill path, files its suffix lengths, and stamps the global length four.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Draw four directions',
        value: 'The 2×3 stone floor is 9 9 4 / 6 2 1; the gold route climbs 1→2→6→9.',
        detail:
          'Only orthogonal neighbors with strictly greater values are reachable; equal-value gates remain closed.',
        code: incPathSeed,
      },
      {
        id: 'memo',
        slot: 'anchor',
        label: '2 · File each suffix',
        value: 'Along the highlighted route, the cached lengths are 9→1, 6→2, 2→3 and 1→4.',
        detail:
          'Each dfs(r,c) returns the longest uphill path starting at that cell and stores the finished answer in memo[r][c].',
        code: incPathMemo,
      },
      {
        id: 'max',
        slot: 'oddity',
        label: '3 · Take the longest start',
        value: 'The global answer plaque reads LONGEST = 4.',
        detail:
          'Run the memoized DFS from each cell and retain the maximum; repeated subpaths return their cached length.',
        code: incPathMax,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Step strictly uphill',
        x: 75,
        y: 68,
        detail: 'Leo stands beside 1 and follows the gold 1→2→6→9 route.',
        characterId: 'leo',
        factId: 'seed',
        placement: 'authored',
        code: incPathSeed,
      },
      {
        id: 'memo',
        label: '2 · Save solved lengths',
        x: 87,
        y: 31,
        detail: 'Leo finds the saved 6→9 suffix on the memo shelf.',
        characterId: 'leo',
        factId: 'memo',
        placement: 'authored',
        code: incPathMemo,
      },
      {
        id: 'max',
        label: '3 · Stamp length four',
        x: 24,
        y: 24,
        detail: 'Leo holds the taut summit cord after scanning all starts.',
        characterId: 'leo',
        factId: 'max',
        placement: 'authored',
        code: incPathMax,
      },
    ],
    probe: {
      room: 'the deep Subterranean Stone Vaults with six stone pedestals, an orthogonal cord, and a memo shelf',
      who: 'one canonical child Leo with short black hair, round glasses, olive jacket, oversized black boots, and a memoized top-down head at least three times his tiny chin-to-sole body',
      impossible:
        'a path is known at every tile on the lit climb before a later walker tries it again',
      means:
        'follow only strictly larger orthogonal neighbors and cache each starting-cell suffix length once',
    },
  },
  'prep-matrices-min-distance-of-meeting-point': {
    roomId: 'problem-alternate-meeting-point-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/meeting-point-implementation-depth-canonical-v5-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1670,
    imageHeight: 941,
    turn: 'Three neighbors choose one shared pickup point. Separate middle positions along the crossing streets lead Tya to an empty, fair meeting place.',
    performer: 'tya',
    mode: 'independent row and column medians for Manhattan distance',
    action:
      'Small Tya gathers home positions, medium Tya settles two perpendicular calipers, and full-size Tya plants one meeting pin where they cross.',
    facts: [
      {
        id: 'collect',
        slot: 'data',
        label: '1 · Visit each doorstep',
        value:
          'Three homes face a shared network of right-angle streets; the crossing itself has no home.',
        detail:
          'Collect a row and column position for each home: the sample occupies (0,0), (1,2), and (2,1).',
        code: meetingCollect,
      },
      {
        id: 'median',
        slot: 'anchor',
        label: '2 · Set the street calipers',
        value:
          'One caliper settles along each street direction; their middle-home positions cross at the empty junction.',
        detail:
          'Sort rows and columns separately; each list is [0,1,2]. Pair the extremes around the middle 1.',
        code: meetingMedian,
      },
      {
        id: 'distance',
        slot: 'oddity',
        label: '3 · Follow the walks to one pin',
        value: 'Each household follows an orthogonal route to the same empty meeting place.',
        detail:
          'The Go helper adds each extreme pair difference on both axes: (2-0)+(2-0)=4, equal to the walks to (1,1).',
        code: meetingDistance,
      },
    ],
    hotspots: [
      {
        id: 'collect',
        label: '1 · Collect home positions',
        x: 20,
        y: 31,
        detail: 'Small Tya begins at a real doorstep and records both street directions.',
        characterId: 'tya',
        factId: 'collect',
        placement: 'authored',
        code: meetingCollect,
      },
      {
        id: 'median',
        label: '2 · Set independent calipers',
        x: 40,
        y: 21,
        detail: 'Medium Tya compares the homes along two perpendicular streets.',
        characterId: 'tya',
        factId: 'median',
        placement: 'authored',
        code: meetingMedian,
      },
      {
        id: 'distance',
        label: '3 · Plant the shared meeting pin',
        x: 48,
        y: 47,
        detail:
          'Full-size Tya plants the pin at the empty crossing where all three walking cords meet.',
        characterId: 'tya',
        factId: 'distance',
        placement: 'authored',
        code: meetingDistance,
      },
    ],
    probe: {
      room: 'the miniature neighborhood with three doorsteps, crossing streets, and a shared meeting pin',
      who: 'three growing echoes of canonical Tya',
      impossible:
        'two independent street calipers select one empty junction where the three household walks meet',
      means:
        'collect both coordinate projections, choose each median, and sum the separate absolute distances',
    },
  },
  'minimum-window-substring-core': {
    roomId: 'problem-alternate-minimum-window-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/minimum-window-implementation-depth-v6-buffer-destiny-2026-10-29.png',
    imageWidth: 1672,
    imageHeight: 941,
    plateApproved: true,
    turn: 'Expand until all target letters are covered, then shrink left while coverage survives.',
    performer: 'ness',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'source and target string comparison',
        action: 'Buffer lays target letter patches beside the source cloth rail.',
      },
    ],
    mode: 'counting sliding window with a frequency deficit array',
    action:
      'Ness uses the target drawers and earlier candidate thread, then locks the shortest valid CBA frame.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Load target deficits',
        value: 'Source ADBECBANC has nine indexed tiles; target ABC needs one each of A, B and C.',
        detail:
          'The fixed frequency case counts missing copies; need starts at len(t), including repeats in a general target.',
        code: minWindowSeed,
      },
      {
        id: 'expand',
        slot: 'anchor',
        label: '2 · Expand to cover',
        value: 'An earlier complete window is ADBEC at indices 0..4, length 5.',
        detail:
          'Read each right-edge tile. A positive deficit before decrement means it satisfies a still-missing copy.',
        code: minWindowExpand,
      },
      {
        id: 'shrink',
        slot: 'oddity',
        label: '3 · Shrink and keep best',
        value: 'The current framed window is CBA at indices 4..6, length 3; need is zero.',
        detail:
          'While valid, record a shorter window and return the left tile. Coverage breaks only when its incremented deficit turns positive.',
        code: minWindowShrink,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Fill A, B and C cases',
        x: 25,
        y: 68,
        detail:
          'Buffer loads the target letters into three labeled type-case compartments as Ness prepares the rail.',
        characterId: 'buffer',
        factId: 'seed',
        placement: 'authored',
        code: minWindowSeed,
      },
      {
        id: 'expand',
        label: '2 · Cover all three letters',
        x: 44,
        y: 30,
        detail:
          'Ness watches the right edge reach a complete letter window, marked by the pale earlier thread.',
        characterId: 'ness',
        factId: 'expand',
        placement: 'authored',
        code: minWindowExpand,
      },
      {
        id: 'shrink',
        label: '3 · Lock CBA',
        x: 62,
        y: 40,
        detail: 'Ness locks the current three-tile frame after shrinking the left edge.',
        characterId: 'ness',
        factId: 'shrink',
        placement: 'authored',
        code: minWindowShrink,
      },
    ],
    probe: {
      room: 'the deep Tile Weaver’s Gallery with one nine-tile source board and two labeled time-snapshot frames',
      who: 'canonical Ness at the brass frame with Buffer at the target drawers',
      impossible: 'a five-tile frame becomes a three-tile complete frame without losing A, B or C',
      means:
        'track positive character deficits, expand right until need is zero, then shrink left while valid',
    },
  },
  'prep-stacks-queues-find-max-in-sliding-window': {
    roomId: 'problem-alternate-sliding-window-max-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/sliding-window-max-implementation-depth-v4-daily-life-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1448,
    imageHeight: 1086,
    turn: 'Drop dominated indices from the deque back, expire old indices from the front, and read each maximum there.',
    performer: 'bruno',
    mode: 'monotonic decreasing deque of indices',
    action:
      'Three growing Bruno echoes read three cartons, discard a dominated rear tag, expire the tall front tag, and return tall then medium.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Read the sliding frame',
        value: 'Tall, short, and medium cartons encode [3,1,2]; the window width is two.',
        detail: 'Keep indices in the deque so both values and expiry positions stay available.',
        code: slidingMaxSeed,
      },
      {
        id: 'drop',
        slot: 'anchor',
        label: '2 · Remove dominated backs',
        value: 'When medium value 2 arrives at index 2, short index 1 falls from the back.',
        detail:
          'A new value at least as large as a back candidate outlasts it, so that candidate cannot become a future maximum.',
        code: slidingMaxDrop,
      },
      {
        id: 'front',
        slot: 'oddity',
        label: '3 · Expire and read front',
        value:
          'The first window returns tall value 3; after index 0 expires, the second returns medium value 2.',
        detail:
          'Expire a front index once it falls left of the current window; after i reaches k-1, read nums[dq[0]].',
        code: slidingMaxFront,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Read three cartons',
        x: 31,
        y: 50,
        detail:
          'Little Bruno sees one ordered tall, short, medium input line and its first two-carton frame.',
        characterId: 'bruno',
        factId: 'seed',
        placement: 'authored',
        code: slidingMaxSeed,
      },
      {
        id: 'drop',
        label: '2 · Discard the short rear tag',
        x: 18,
        y: 75,
        detail:
          'Medium Bruno removes short index 1 when the medium carton arrives and dominates it.',
        characterId: 'bruno',
        factId: 'drop',
        placement: 'authored',
        code: slidingMaxDrop,
      },
      {
        id: 'front',
        label: '3 · Expire tall, read medium',
        x: 79,
        y: 61,
        detail:
          'Full-size Bruno lifts the expired tall front tag; medium becomes the active maximum.',
        characterId: 'bruno',
        factId: 'front',
        placement: 'authored',
        code: slidingMaxFront,
      },
    ],
    probe: {
      room: 'the deep Sunlit Linear Pantry and Workshop Runways with three height-coded cartons, a brass deque, and two output trays',
      who: 'three growing echoes of canonical Bruno Uno',
      impossible:
        'the tallest carton is retired when it leaves the moving frame, while the newly arrived medium carton displaces the short rear candidate',
      means:
        'store decreasing candidate indices, remove dominated backs and expired fronts, then read the front value',
    },
  },
  'prep-math-maximum-number-of-visible-points': {
    roomId: 'problem-alternate-visible-points-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/visible-points-everyday-v5-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1536,
    imageHeight: 1024,
    turn: 'Sort sight lines around the compass, bridge the circular seam, and sweep a viewing wedge.',
    performer: 'tya',
    mode: 'atan2 bearings, sorted circular duplication and angular sliding window',
    action:
      'Three growing Tya echoes measure lamp bearings, continue the cards past one full turn, and aim a narrow slit along a shared sight line.',
    facts: [
      {
        id: 'angles',
        slot: 'data',
        label: '1 · Measure bearings',
        value:
          'From (1,1), lamps at (2,1) and (3,1) share the eastward bearing; (2,2) sits diagonally away.',
        detail: 'Count coincident points separately; use atan2 on each remaining point’s offset.',
        code: visibleAngles,
      },
      {
        id: 'duplicate',
        slot: 'anchor',
        label: '2 · Unroll the circle',
        value: 'Sorted bearings [0,0,45] continue as pale calculation copies [360,360,405].',
        detail:
          'Appending angle+360 duplicates angle values for a linear scan; it does not create more input points.',
        code: visibleDuplicate,
      },
      {
        id: 'slide',
        slot: 'oddity',
        label: '3 · Fit the narrow view',
        value:
          'A zero-width slit admits both eastward lamps and excludes the diagonal lamp; the visible count is two.',
        detail:
          'Advance the right pointer across only the original number of bearings, maximize j-i, then add coincident points.',
        code: visibleSlide,
      },
    ],
    hotspots: [
      {
        id: 'angles',
        label: '1 · Read three bearings',
        x: 20,
        y: 65,
        detail:
          'Little Tya sights two lamps along one straight groove and the third along a diagonal.',
        characterId: 'tya',
        factId: 'angles',
        placement: 'authored',
        code: visibleAngles,
      },
      {
        id: 'duplicate',
        label: '2 · Copy bearings past one turn',
        x: 51,
        y: 38,
        detail:
          'Medium Tya places pale bearing copies after the three original cards without adding lamps.',
        characterId: 'tya',
        factId: 'duplicate',
        placement: 'authored',
        code: visibleDuplicate,
      },
      {
        id: 'slide',
        label: '3 · Rotate the slit',
        x: 66,
        y: 70,
        detail:
          'Full-size Tya aligns a zero-width slit with the common groove; the diagonal lamp stays out.',
        characterId: 'tya',
        factId: 'slide',
        placement: 'authored',
        code: visibleSlide,
      },
    ],
    probe: {
      room: 'the deep Obsidian Mirror Crypt street-photography bay with a fixed tripod, brass bearing rail, and quartz slit',
      who: 'three growing echoes of canonical Tya',
      impossible:
        'one hairline slit frames two differently distant lamps on the same groove while an off-groove lamp stays outside',
      means:
        'sort point bearings, append +360 copies, slide an angular window and add coincident points separately',
    },
  },
  'prep-strings-shortest-subarray-contains-all': {
    roomId: 'problem-alternate-shortest-target-subarray-depth-v2-2026-10-26',
    canonicalName: 'Shortest Subarray with Sum at Least Target',
    imagePath:
      '/assets/memory-scene-previews/shortest-target-subarray-everyday-v5-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1672,
    imageHeight: 941,
    turn: 'Fill the basket until it has enough, then shed the leftmost item while it still meets the need.',
    performer: 'link',
    mode: 'positive-integer sliding window for shortest sum at least target',
    action:
      'Three growing Link Lincoln echoes fill the running sum, repeatedly pull the left lever, and lock the final two-bin frame.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Add each incoming bin',
        value: 'Six positive bins are [2,3,1,2,4,3], with target 7.',
        detail:
          'The running sum equals the contents of the current contiguous frame; positivity makes expansion increase it.',
        code: shortSumSeed,
      },
      {
        id: 'shrink',
        slot: 'anchor',
        label: '2 · Repeat the left subtraction',
        value: 'An earlier [2,4,3] window sums to 9, and the final [4,3] still sums to 7.',
        detail:
          'Use while, not if: record each qualifying length, subtract its left bin and advance l until the sum falls below target.',
        code: shortSumShrink,
      },
      {
        id: 'finish',
        slot: 'oddity',
        label: '3 · Keep length two',
        value: 'Indices 4..5 hold 4+3=7, so the best qualifying length is 2.',
        detail:
          'Return zero if no qualifying frame was recorded; otherwise return the smallest length.',
        code: shortSumFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Pour the right value',
        x: 12,
        y: 55,
        detail: 'Little Link adds the next positive bin to the sum vessel.',
        characterId: 'link',
        factId: 'seed',
        placement: 'authored',
        code: shortSumSeed,
      },
      {
        id: 'shrink',
        label: '2 · Pull left while valid',
        x: 34,
        y: 42,
        detail:
          'Medium Link keeps using the left subtraction lever while the vessel reaches seven.',
        characterId: 'link',
        factId: 'shrink',
        placement: 'authored',
        code: shortSumShrink,
      },
      {
        id: 'finish',
        label: '3 · Lock the two-bin best',
        x: 76,
        y: 62,
        detail:
          'Full-size Link points to the final frame around 4 and 3 and its best-length plaque.',
        characterId: 'link',
        factId: 'finish',
        placement: 'authored',
        code: shortSumFinish,
      },
    ],
    probe: {
      room: 'deep Sunlit Linear Pantry and Workshop Runways with six bins, a movable frame and a target-line sum vessel',
      who: 'three growing echoes of canonical Link Lincoln',
      impossible:
        'the window loses its leftmost bin yet still reaches the target with only 4 and 3',
      means:
        'add right values, repeatedly shrink left while sum remains at least target, and record the shortest valid length',
    },
  },
  'prep-strings-find-anagram-substring-indices': {
    roomId: 'problem-alternate-anagram-indices-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/anagram-indices-everyday-v5-rug-2026-10-29.png',
    imageWidth: 1671,
    imageHeight: 941,
    plateApproved: true,
    turn: 'Slide a letter stencil across the row, trading the outgoing tile for the incoming one.',
    performer: 'tya',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'string matching',
        action: 'Buffer holds one letter tile below the source rail.',
      },
    ],
    mode: 'fixed-width sliding window with a 26-letter count-difference array',
    action:
      'Three growing Tya echoes load abc, slide the frame across ten tiles, and place matching start indices 0 and 6 in a tray.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Load pattern counts',
        value: 'Source cbaebabacd has ten indexed tiles; pattern abc fixes frame width three.',
        detail:
          'diff starts with the pattern letter counts in 26 slots, including repeated letters when a pattern has them.',
        code: anagramSeed,
      },
      {
        id: 'slide',
        slot: 'anchor',
        label: '2 · One in, one out',
        value: 'The checked frames are cba at 0..2 and bac at 6..8 on the same source rail.',
        detail:
          'Subtract the entering right tile from diff and add back the tile that leaves when the frame exceeds pattern width.',
        code: anagramSlide,
      },
      {
        id: 'record',
        slot: 'oddity',
        label: '3 · Record zero-diff starts',
        value: 'At starts 0 and 6, every count difference is zero; the result tray reads [0,6].',
        detail:
          'Check all 26 slots only after the frame has width len(p); all-zero counts mean a rearrangement, not merely the same letter set.',
        code: anagramRecord,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Fill pattern case',
        x: 12,
        y: 63,
        detail: 'Little Tya loads abc into the type case before the source frame moves.',
        characterId: 'tya',
        factId: 'seed',
        placement: 'authored',
        code: anagramSeed,
      },
      {
        id: 'slide',
        label: '2 · Exchange edge letters',
        x: 51,
        y: 54,
        detail: 'Medium Tya holds the brass frame while one source letter enters and one leaves.',
        characterId: 'tya',
        factId: 'slide',
        placement: 'authored',
        code: anagramSlide,
      },
      {
        id: 'record',
        label: '3 · File starts 0 and 6',
        x: 82,
        y: 54,
        detail: 'Full-size Tya places both checked frame starts into the result tray.',
        characterId: 'tya',
        factId: 'record',
        placement: 'authored',
        code: anagramRecord,
      },
    ],
    probe: {
      room: 'the deep Tile Weaver’s Gallery with one ten-tile rail, a 26-slot type case and two checked width-three frames',
      who: 'three growing echoes of canonical Tya',
      impossible: 'two different orderings of three letters make the same count case level to zero',
      means:
        'initialize pattern counts, exchange one incoming and outgoing letter per slide, and record all-zero windows',
    },
  },
  'longest-substring': {
    roomId: 'problem-alternate-longest-unique-substring-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/longest-unique-substring-implementation-depth-v5-2026-10-28.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    plateReviewed: true,
    turn: 'A repeated cloth patch pushes the window past its earlier copy; the left wall never retreats.',
    performer: 'tya',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'string iteration',
        action: 'Buffer carries a cloth letter tile along the abba rail.',
      },
    ],
    mode: 'variable sliding window with guarded last-seen jumps',
    action:
      'Tya ratchets the left wall beyond the earlier b; the last-seen cards and valid ba result remain visible.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Remember last seats',
        value:
          'On the single abba rail, seen ultimately holds a:3 and b:2, each character’s latest position.',
        detail:
          'right walks each source position once; seen remembers the most recent seat for each character.',
        code: uniqueSeed,
      },
      {
        id: 'jump',
        slot: 'anchor',
        label: '2 · Jump beyond repeated b',
        value:
          'At right=2, the second b repeats the b at 1 inside the active window, so left jumps to 2.',
        detail:
          'The one-way ratchet makes the guard visible: only a previous index at or beyond left can move the wall.',
        code: uniqueJump,
      },
      {
        id: 'best',
        slot: 'turn',
        label: '3 · Do not retreat for old a',
        value:
          'At right=3, previous a=0 lies outside [2,3]. Keep left=2; final ba has length 2, and best is 2.',
        detail:
          'Moving left backward would falsely count bba as unique. Update seen[a] to 3 after the guard.',
        code: uniqueBest,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Log a and b',
        x: 57,
        y: 81,
        detail: 'The foreground cabinet holds the latest a:3 and b:2 last-seen cards.',
        characterId: 'tya',
        factId: 'seed',
        placement: 'authored',
        code: uniqueSeed,
      },
      {
        id: 'jump',
        label: '2 · Ratchet left to 2',
        x: 30,
        y: 44,
        detail: 'Tya turns one brass ratchet click to move the left wall beyond the previous b.',
        characterId: 'tya',
        factId: 'jump',
        placement: 'authored',
        code: uniqueJump,
      },
      {
        id: 'best',
        label: '3 · Keep ba, best 2',
        x: 80,
        y: 24,
        detail: 'The valid ba frame remains length two when old a is already behind the wall.',
        characterId: 'tya',
        factId: 'best',
        placement: 'authored',
        code: uniqueBest,
      },
    ],
    probe: {
      room: 'the deep Tile Weaver’s Gallery with one abba rail, a spring-loaded left wall, and a one-way brass pawl',
      who: 'canonical Tya in her pink hoodie and red-T shirt',
      impossible:
        'the wall leaps forward for repeated b but refuses to retreat when old a reappears',
      means:
        'jump left past a duplicate only if its previous index remains inside the active window; then update seen and best',
    },
  },
  'prep-arrays-max-rectangle-in-histogram': {
    roomId: 'problem-alternate-histogram-max-rectangle-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/histogram-max-rectangle-everyday-v7-rug-2026-10-29.png',
    imageWidth: 1672,
    imageHeight: 941,
    plateApproved: true,
    plateReviewed: true,
    turn: 'A shorter shelf block closes taller spans and reveals the widest rectangle each height can hold.',
    performer: 'dex',
    mode: 'monotonic increasing stack with a zero-height sentinel',
    action:
      'Dex scans the three crate heights, holds unresolved index tickets in the brass stack, and pulls the zero-sentinel lever to release them.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Scan bars and final zero',
        value:
          'The three fixed unit-width columns have heights [2,1,2]; a separate artificial zero is at i=3.',
        detail:
          'Scanning through i=len(heights) makes the sentinel flush any rectangles still open after the input.',
        code: histogramSeed,
      },
      {
        id: 'pop',
        slot: 'anchor',
        label: '2 · Pop when shorter arrives',
        value:
          'The unresolved stack holds indices 1 then 2. At sentinel height zero, index 2 pops before index 1.',
        detail: 'A popped bar has found its exclusive right boundary at the current i.',
        code: histogramPop,
      },
      {
        id: 'measure',
        slot: 'turn',
        label: '3 · Measure the whole span',
        value:
          'When index 1 pops at i=3, the stack is empty: height 1 × width 3 gives the correct best area 3.',
        detail:
          'If the stack is not empty, subtract its new top and one from i; if empty, width is i.',
        code: histogramMeasure,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Scan three columns',
        x: 30,
        y: 71,
        detail: 'The three fixed crate heights 2,1,2 feed index tickets to the spring stack.',
        characterId: 'dex',
        factId: 'seed',
        placement: 'authored',
        code: histogramSeed,
      },
      {
        id: 'pop',
        label: '2 · Keep the rising stack',
        x: 82,
        y: 62,
        detail:
          'The brass spring machine ejects index 2 then index 1 as the zero sentinel arrives.',
        characterId: 'dex',
        factId: 'pop',
        placement: 'authored',
        code: histogramPop,
      },
      {
        id: 'measure',
        label: '3 · Close width three',
        x: 44,
        y: 64,
        detail: 'The amber height-one slab spans all three numbered crate widths for area 3.',
        characterId: 'dex',
        factId: 'measure',
        placement: 'authored',
        code: histogramMeasure,
      },
    ],
    probe: {
      room: 'the deep Sunlit Linear Pantry with three cedar columns and a brass clockwork stack alcove',
      who: 'canonical Dex Spellman in his purple patterned coat and round glasses',
      impossible:
        'a one-unit-high amber slab spans all three bars when a separate zero sentinel ejects the center ticket',
      means:
        'pop bars on a shorter arrival; measure between i and the new stack top, or from zero when none remains',
    },
  },
  'prep-stacks-queues-trapping-rain-water': {
    roomId: 'problem-alternate-trapping-rain-water-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/trapping-rain-water-everyday-v4-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1448,
    imageHeight: 1086,
    turn: 'Rain collects between walls only as high as the shorter wall can hold it.',
    performer: 'tya',
    mode: 'two inward pointers with running left and right maxima',
    action:
      'Three growing Tya echoes set maxL, advance the shorter left pointer, and read water four.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Set the end walls',
        value: 'The four bar heights are [3,0,2,4]. Left begins at height 3 and right at height 4.',
        detail:
          'Initialize both pointers, both running maxima, and the water sum before the inward walk.',
        code: rainSeed,
      },
      {
        id: 'left',
        slot: 'anchor',
        label: '2 · Move the shorter side',
        value:
          'Right stays at height 4. Left max 3 traps depth 3 over index 1 and depth 1 over index 2.',
        detail:
          'Update maxL before adding any water at a new high bar, so no negative depth is counted.',
        code: rainLeft,
      },
      {
        id: 'sum',
        slot: 'turn',
        label: '3 · Return water four',
        value:
          'The two blue pockets measure 3+1=4. The pointers meet without moving the right boundary in this example.',
        detail:
          'When right is the shorter side on another input, the symmetric maxR branch applies.',
        code: rainFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Record maxL three',
        x: 14,
        y: 60,
        detail: 'Little Tya records the first left wall height while the right wall remains four.',
        characterId: 'tya',
        factId: 'seed',
        placement: 'authored',
        code: rainSeed,
      },
      {
        id: 'left',
        label: '2 · Slide left inward',
        x: 42,
        y: 48,
        detail: 'Medium Tya moves only the left brass pointer across the two pockets.',
        characterId: 'tya',
        factId: 'left',
        placement: 'authored',
        code: rainLeft,
      },
      {
        id: 'sum',
        label: '3 · Read water four',
        x: 53,
        y: 52,
        detail: 'Full-size Tya reads 3+1=4 from the result gauge.',
        characterId: 'tya',
        factId: 'sum',
        placement: 'authored',
        code: rainFinish,
      },
    ],
    probe: {
      room: 'the deep Sunlit Linear Pantry with one four-bar glass rain trough and a bolted right pointer',
      who: 'three growing echoes of canonical Tya in her pink hoodie and red-T shirt',
      impossible:
        'the right wall never moves, yet the left pointer settles all four trapped water units',
      means:
        'move only the shorter endpoint, update that side’s running maximum, and add nonnegative depth',
    },
  },
  'prep-sorting-max-chunks-to-make-sorted-ii': {
    roomId: 'problem-alternate-max-chunks-sorted-ii-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/max-chunks-sorted-ii-implementation-depth-v5-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1673,
    imageHeight: 940,
    turn: 'Fold a divider only when every parcel to its left belongs before every parcel to its right.',
    performer: 'h',
    mode: 'monotonic stack of candidate chunk maxima',
    action:
      'Three growing H Detective echoes merge 2 and 1, keep later maxima ordered, and preserve the equal-4 boundary.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Inspect five lockers',
        value:
          'The fixed input rail reads [2,1,3,4,4]. Each new value begins as its own candidate chunk maximum.',
        detail: 'A stack stores candidate chunk maxima, not all input values permanently.',
        code: chunksSeed,
      },
      {
        id: 'merge',
        slot: 'anchor',
        label: '2 · Fold invalid boundary',
        value:
          'Incoming 1 is below previous maximum 2, so H folds their divider and carries maximum 2 forward.',
        detail:
          'Pop while the previous maximum is strictly greater than the incoming value; retain the largest popped maximum.',
        code: chunksMerge,
      },
      {
        id: 'count',
        slot: 'turn',
        label: '3 · Count four chunks',
        value:
          'The surviving maxima [2,3,4,4] define [2,1] | [3] | [4] | [4]. Equal 4s remain separate.',
        detail: 'Push one maximum after each merge decision, then return the final stack length.',
        code: chunksFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Start candidate maxima',
        x: 26,
        y: 77,
        detail: 'Small H begins the indexed five-locker sweep at values 2 and 1.',
        characterId: 'h',
        factId: 'seed',
        placement: 'authored',
        code: chunksSeed,
      },
      {
        id: 'merge',
        label: '2 · Fold the 2/1 divider',
        x: 49,
        y: 66,
        detail: 'Medium H collapses only the boundary made invalid by incoming 1.',
        characterId: 'h',
        factId: 'merge',
        placement: 'authored',
        code: chunksMerge,
      },
      {
        id: 'count',
        label: '3 · Keep equal 4s apart',
        x: 78,
        y: 59,
        detail: 'Full-size H counts four rack compartments, including two distinct 4 chunks.',
        characterId: 'h',
        factId: 'count',
        placement: 'authored',
        code: chunksFinish,
      },
    ],
    probe: {
      room: 'the deep Sunlit Linear Pantry boot-room with five indexed cedar lockers and a four-compartment chunk rack',
      who: 'three growing echoes of canonical H Detective in his navy shirt and gold badge',
      impossible:
        'the 2/1 divider folds away while the boundary between equal 4 lockers remains upright',
      means:
        'pop only when a previous chunk maximum exceeds the incoming value, carry forward the greatest maximum, then count surviving stack entries',
    },
  },
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-': {
    roomId: 'problem-alternate-partition-minimum-difference-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/partition-minimum-difference-implementation-depth-v5-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1536,
    imageHeight: 1024,
    turn: 'Split the groceries, match equal-size choices, and balance the two baskets as closely as possible.',
    performer: 'bruno',
    mode: 'meet in the middle with count-matched subset sums and binary search',
    action:
      'Three growing Bruno Uno echoes split the input, search one-card right sums, and balance the two selected groups.',
    facts: [
      {
        id: 'split',
        slot: 'data',
        label: '1 · Split and group sums',
        value:
          'The four tiles [3,9,7,3] split into [3,9] and [7,3]; subset sums are grouped by chosen-card count.',
        detail:
          'Sort each right-side cardinality bucket so a complement can be found by binary search.',
        code: partitionSplit,
      },
      {
        id: 'search',
        slot: 'anchor',
        label: '2 · Search matching count',
        value:
          'Choosing left card 9 requires one right card. The target sum 11 leaves complement 2; sorted candidates 3 and 7 put 3 nearest.',
        detail:
          'For every left subset of size sz, search only right subsets of size n-sz and inspect both sides of the insertion point.',
        code: partitionSearch,
      },
      {
        id: 'gap',
        slot: 'turn',
        label: '3 · Balance the gap',
        value:
          'Chosen cards 9+3 sum to 12; remaining cards 3+7 sum to 10, so the minimum difference is 2.',
        detail: 'Evaluate abs(total-2*chosenSum) and retain the smallest difference.',
        code: partitionResult,
      },
    ],
    hotspots: [
      {
        id: 'split',
        label: '1 · Divide four tiles',
        x: 25,
        y: 49,
        detail: 'Small Bruno fixes the center split and sorts right subset jars by card count.',
        characterId: 'bruno',
        factId: 'split',
        placement: 'derived',
        code: partitionSplit,
      },
      {
        id: 'search',
        label: '2 · Point to complement 3',
        x: 50,
        y: 32,
        detail:
          'Medium Bruno picks left 9 and points the binary-search caliper at right one-card jar 3.',
        characterId: 'bruno',
        factId: 'search',
        placement: 'derived',
        code: partitionSearch,
      },
      {
        id: 'gap',
        label: '3 · Read difference two',
        x: 78,
        y: 22,
        detail: 'Full-size Bruno compares selected twelve against remaining ten.',
        characterId: 'bruno',
        factId: 'gap',
        placement: 'derived',
        code: partitionResult,
      },
    ],
    probe: {
      room: 'the deep vaulted pantry with one four-tile rail, counted subset jars, and a two-pan brass balance',
      who: 'three growing echoes of canonical Bruno Uno in his black UNO shirt and work boots',
      impossible:
        'a search for complement 2 points to jar 3 yet produces the nearest legal two-card balance',
      means:
        'pair each left subset size with complementary right size, search its sorted sums around the desired half-total, and minimize the two-pan difference',
    },
  },
  'imp-47-maximum-length-of-ribbon-cut': {
    roomId: 'problem-alternate-ribbon-cut-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/ribbon-cut-implementation-depth-v4-2026-10-29.png',
    plateApproved: true,
    turn: 'Try a ribbon cut length, count complete equal pieces, and keep the longest length that fills the order.',
    performer: 'bruno',
    mode: 'binary search on a monotonic piece-count predicate',
    action:
      'Three growing Bruno Uno echoes set a candidate length, count complete cuts, and save the last feasible size.',
    facts: [
      {
        id: 'probe',
        slot: 'data',
        label: '1 · Probe a cut length',
        value:
          'Three source spools measure 5, 7, and 9; the order asks for at least four equal pieces.',
        detail: 'Binary-search candidate lengths from one through the longest ribbon.',
        code: ribbonProbe,
      },
      {
        id: 'count',
        slot: 'anchor',
        label: '2 · Count complete pieces',
        value: 'At length four, integer divisions 5/4, 7/4, 9/4 produce 1+1+2=4 usable pieces.',
        detail: 'Discard short scraps; each source ribbon contributes its floor-division count.',
        code: ribbonCount,
      },
      {
        id: 'bounds',
        slot: 'turn',
        label: '3 · Save the last feasible',
        value: 'Length five gives only 1+1+1=3 pieces, so the maximum feasible length is four.',
        detail: 'A feasible midpoint searches higher; an infeasible midpoint searches lower.',
        code: ribbonBounds,
      },
    ],
    hotspots: [
      {
        id: 'probe',
        label: '1 · Set candidate four',
        x: 16,
        y: 74,
        detail: 'Small Bruno sets the caliper between one and nine.',
        characterId: 'bruno',
        factId: 'probe',
        placement: 'authored',
        code: ribbonProbe,
      },
      {
        id: 'count',
        label: '2 · Count four cuts',
        x: 46,
        y: 66,
        detail: 'Medium Bruno cuts one blue, one red, and two green complete strips.',
        characterId: 'bruno',
        factId: 'count',
        placement: 'authored',
        code: ribbonCount,
      },
      {
        id: 'bounds',
        label: '3 · Return maximum four',
        x: 82,
        y: 38,
        detail: 'Full-size Bruno compares feasible four against infeasible five.',
        characterId: 'bruno',
        factId: 'bounds',
        placement: 'authored',
        code: ribbonBounds,
      },
    ],
    probe: {
      room: 'the deep stone-and-cedar measuring hall with three ribbon spools and one brass guillotine',
      who: 'three growing echoes of canonical Bruno Uno in his black UNO shirt',
      impossible: 'a longer proposed piece yields fewer complete cuts from the same fixed spools',
      means:
        'count sum(r/mid), keep a feasible midpoint and search higher, or discard an infeasible midpoint and search lower',
    },
  },
  'imp-46-search-in-rotated-sorted-array': {
    roomId: 'problem-alternate-rotated-array-search-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/rotated-array-search-implementation-depth-v6-2026-10-29.png',
    plateApproved: true,
    turn: 'Find the ordered half of the rotated shelf and discard the half that cannot hold the target.',
    performer: 'tya',
    mode: 'binary search with a sorted-half range test',
    action:
      'Three growing Tya echoes identify the sorted half, move low past mid, and reveal the target cubby.',
    facts: [
      {
        id: 'probe',
        slot: 'data',
        label: '1 · Find the sorted half',
        value: 'The rotated rail reads [4,5,6,7,0,1,2]; at low 0 and high 6, mid 3 holds 7.',
        detail: 'The comparison a[low] <= a[mid] establishes that the left half is sorted.',
        code: rotatedProbe,
      },
      {
        id: 'discard',
        slot: 'anchor',
        label: '2 · Discard impossible half',
        value:
          'Target zero is outside sorted [4,5,6,7], so the left shutter closes and low moves to four.',
        detail:
          'Keep only the side that may contain the key; exactly one bound moves in this frozen step.',
        code: rotatedDiscard,
      },
      {
        id: 'find',
        slot: 'turn',
        label: '3 · Return index four',
        value:
          'The single zero is the fifth value in the seven-cubby rail, at zero-based index four.',
        detail:
          'Return mid immediately when its value equals the key; return -1 only after the interval empties.',
        code: rotatedFind,
      },
    ],
    hotspots: [
      {
        id: 'probe',
        label: '1 · See sorted left half',
        x: 25,
        y: 48,
        detail: 'Small Tya checks the four increasing values left of the pivot.',
        characterId: 'tya',
        factId: 'probe',
        placement: 'authored',
        code: rotatedProbe,
      },
      {
        id: 'discard',
        label: '2 · Move low to four',
        x: 58,
        y: 49,
        detail: 'Medium Tya slides the only moving pointer beyond mid three.',
        characterId: 'tya',
        factId: 'discard',
        placement: 'authored',
        code: rotatedDiscard,
      },
      {
        id: 'find',
        label: '3 · Reveal the zero',
        x: 64,
        y: 55,
        detail: 'Full-size Tya reads index four from the only value-zero cubby.',
        characterId: 'tya',
        factId: 'find',
        placement: 'authored',
        code: rotatedFind,
      },
    ],
    probe: {
      room: 'the deep wooden search hall with one rotated seven-cubby rail and a bisection shutter',
      who: 'three growing echoes of canonical Tya in her pink hoodie and red-T shirt',
      impossible:
        'a rotated rail still permits one whole sorted side to close without losing the target',
      means:
        'identify the sorted side, test whether the key lies inside its range, and move the bound past mid accordingly',
    },
  },
  'prep-prefix-sum-continuous-subarray-sum': {
    roomId: 'problem-alternate-continuous-subarray-sum-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/continuous-subarray-sum-shared-cabinet-v1.png',
    imageWidth: 1672,
    imageHeight: 941,
    plateApproved: true,
    turn: 'A repeated remainder hook encloses a run whose total fits the divisor exactly.',
    performer: 'dex',
    mode: 'prefix remainder with earliest-index map',
    action: 'Dex turns the modulo wheel while Quest watches the first-seen remainder cabinet.',
    supportingCharacters: [
      {
        id: 'prof-quest',
        role: 'witness',
        mode: 'shared remainder cabinet',
        action: 'Quest holds his lens over the first remainder-five pouch at index zero.',
      },
    ],
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Seed the remainder map',
        value:
          'The rail reads [23,2,4,6,7] and k=6. Remainder zero is recorded at virtual index -1.',
        detail: 'The virtual seed lets a qualifying span begin at the first input value.',
        code: continuousSeed,
      },
      {
        id: 'repeat',
        slot: 'anchor',
        label: '2 · Revisit remainder five',
        value:
          'Prefix 23 leaves remainder five at index zero; prefix 23+2+4=29 leaves five again at index two.',
        detail:
          'Store only the first index for each remainder, and require the repeated indices to differ by at least two.',
        code: continuousRepeat,
      },
      {
        id: 'finish',
        slot: 'turn',
        label: '3 · Confirm the two-value span',
        value: 'The enclosed values are [2,4], whose sum six is divisible by six; return true.',
        detail: 'Equal prefix remainders imply their difference is a multiple of k.',
        code: continuousFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Place the virtual zero',
        x: 17,
        y: 68,
        detail: 'Dex starts the first-seen ledger at remainder zero and virtual index -1.',
        characterId: 'dex',
        factId: 'seed',
        placement: 'authored',
        code: continuousSeed,
      },
      {
        id: 'repeat',
        label: '2 · Match first remainder five',
        x: 25,
        y: 23,
        detail: 'Dex returns the later five token to the unchanged index-zero hook.',
        characterId: 'dex',
        factId: 'repeat',
        placement: 'authored',
        code: continuousRepeat,
      },
      {
        id: 'finish',
        label: '3 · Read true for [2,4]',
        x: 50,
        y: 52,
        detail: 'Dex encloses two adjacent sacks whose sum is six.',
        characterId: 'dex',
        factId: 'finish',
        placement: 'authored',
        code: continuousFinish,
      },
    ],
    probe: {
      room: 'the amber timber hall with five grocery sacks, a modulo-six wheel, and the shared brass key cabinet',
      who: 'canonical Dex turning the wheel while Quest watches the first-seen remainder pouches',
      impossible:
        'a remainder-five token comes back to its old hook and an intervening two-tile arch reads divisible by six',
      means:
        'equal prefix remainders enclose a multiple of k, and earliest stored index proves sufficient span length',
    },
  },
  'prep-prefix-sum-array-manipulation': {
    roomId: 'problem-alternate-array-manipulation-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/array-manipulation-everyday-v4-2026-10-29.png',
    plateApproved: true,
    turn: 'Clip each garden range at its entrance and exit, then sweep the beds to find the highest growth.',
    performer: 'link',
    mode: 'difference-array boundary updates followed by a prefix maximum',
    action:
      'Three growing Link Lincoln echoes install start/stop clips, sweep the rail, and lift MAX 200.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Clip the boundaries',
        value:
          'The three +100 queries cover inclusive ranges [1,2], [2,5], and [3,4] on a 1-indexed five-slot rail.',
        detail:
          'Add at a and subtract immediately after b, using n+2 storage for a stop beyond the last slot.',
        code: rangeSeed,
      },
      {
        id: 'scan',
        slot: 'anchor',
        label: '2 · Rebuild the values',
        value: 'One prefix sweep makes final values 100, 200, 200, 200, 100.',
        detail: 'A boundary update remains in effect until its paired stop clip cancels it.',
        code: rangeScan,
      },
      {
        id: 'max',
        slot: 'turn',
        label: '3 · Keep the maximum',
        value: 'The largest reconstructed value is 200, shared by positions two, three, and four.',
        detail: 'Compare each running value against the best so far during the same scan.',
        code: rangeMax,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Place sparse clips',
        x: 23,
        y: 51,
        detail: 'Small Link attaches +100 at each start and -100 after each inclusive end.',
        characterId: 'link',
        factId: 'seed',
        placement: 'authored',
        code: rangeSeed,
      },
      {
        id: 'scan',
        label: '2 · Slide the prefix pointer',
        x: 46,
        y: 45,
        detail: 'Medium Link sums the clips once to rebuild the five values.',
        characterId: 'link',
        factId: 'scan',
        placement: 'authored',
        code: rangeScan,
      },
      {
        id: 'max',
        label: '3 · Raise MAX 200',
        x: 59,
        y: 45,
        detail: 'Full-size Link records the highest reconstructed value.',
        characterId: 'link',
        factId: 'max',
        placement: 'authored',
        code: rangeMax,
      },
    ],
    probe: {
      room: 'the deep chain-repair workshop with three colored range bands, sparse clips, and five result boxes',
      who: 'three growing echoes of canonical Link Lincoln with green hoodie and blue goggles',
      impossible:
        'only the edges of the range bands change, but the middle three result boxes rise to 200',
      means:
        'store +k at the inclusive start and -k just after the end, reconstruct by one prefix sweep, and retain the maximum',
    },
  },
  'subarray-sum-k-core': {
    roomId: 'problem-alternate-subarray-sum-k-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/subarray-sum-k-shared-cabinet-v1.png',
    plateApproved: true,
    imageWidth: 1678,
    imageHeight: 937,
    turn: 'File each running total; every earlier total at the needed offset completes a matching stretch.',
    performer: 'tya',
    mode: 'prefix-sum frequency map',
    action:
      'Tya counts two overlapping grocery-bag spans using earlier prefix hooks in Quest’s cabinet.',
    supportingCharacters: [
      {
        id: 'prof-quest',
        role: 'witness',
        mode: 'shared prefix-frequency cabinet',
        action: 'Quest watches the empty-prefix and prefix-one hooks through his lens.',
      },
    ],
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Seed empty prefix',
        value:
          'The three indexed tiles read [1,1,1] and target k=2; sum zero has one virtual occurrence before the rail.',
        detail: 'Seeding zero lets an answer begin at the first tile.',
        code: exactSumSeed,
      },
      {
        id: 'match',
        slot: 'anchor',
        label: '2 · Count earlier complements',
        value:
          'Current prefix two finds earlier sum zero; current prefix three finds earlier sum one.',
        detail:
          'Add the frequency of sum-k before incrementing the current sum, so only earlier prefixes count.',
        code: exactSumMatch,
      },
      {
        id: 'finish',
        slot: 'turn',
        label: '3 · Return two subarrays',
        value: 'The two qualifying spans are indices 0..1 and 1..2; each sums to two.',
        detail: 'A prefix frequency can count multiple distinct starts for the same endpoint.',
        code: exactSumFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Hang sum-zero hook',
        x: 13,
        y: 62,
        detail: 'Tya places the empty prefix in the frequency map.',
        characterId: 'tya',
        factId: 'seed',
        placement: 'authored',
        code: exactSumSeed,
      },
      {
        id: 'match',
        label: '2 · Find prior sum one',
        x: 51,
        y: 42,
        detail: 'Tya matches prefix three to earlier prefix one.',
        characterId: 'tya',
        factId: 'match',
        placement: 'authored',
        code: exactSumMatch,
      },
      {
        id: 'finish',
        label: '3 · Count two arches',
        x: 81,
        y: 28,
        detail: 'Tya raises the two-subarray result.',
        characterId: 'tya',
        factId: 'finish',
        placement: 'authored',
        code: exactSumFinish,
      },
    ],
    probe: {
      room: 'the amber timber hall with three adjacent grocery bags and the shared brass prefix-frequency cabinet',
      who: 'canonical Tya in her pink hoodie while Quest witnesses the prefix hooks',
      impossible:
        'the middle value belongs to two valid arches, yet each earlier prefix contributes exactly one start',
      means:
        'for each current prefix, count frequencies of currentSum-k before recording the current prefix',
    },
  },
  'imp-82-regular-expression-matching': {
    roomId: 'problem-alternate-regex-matching-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/regex-matching-buffer-destiny-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Let the star gear consume or skip repeated tiles while the source and pattern needles stay aligned.',
    performer: 'tya',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'source and pattern string comparison',
        action: 'Two small Buffer puppets hold a tiles beside the source aa and pattern a* rails.',
      },
    ],
    mode: 'memoized recursion over source and pattern indices',
    action:
      'Giant-headed Tya follows cached state cards as a* consumes both a tiles, then takes the terminal skip branch.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Enter state zero-zero',
        value: 'Source aa and pattern a* enter a two-axis memo grid at state (i=0,j=0).',
        detail: 'Unknown cells start at -1 so cached true and false remain distinct.',
        code: regexSeed,
      },
      {
        id: 'branch',
        slot: 'anchor',
        label: '2 · Repeat on the star',
        value: 'Both source letters match a. Tya advances i from 0 to 2 while j stays 0 on a*.',
        detail:
          'A star either skips itself with j+2 or consumes one matching source letter with i+1 while retaining j.',
        code: regexBranch,
      },
      {
        id: 'finish',
        slot: 'turn',
        label: '3 · Match both ends',
        value:
          'Once i=2, the star skips to j=2; both source and pattern are exhausted, so the match is true.',
        detail: 'Cache the answer for visited states so each pair is solved once.',
        code: regexFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Prepare memo states',
        x: 19,
        y: 58,
        detail: 'Tya enters the source and pattern problem at state zero-zero.',
        characterId: 'tya',
        factId: 'seed',
        placement: 'authored',
        code: regexSeed,
      },
      {
        id: 'branch',
        label: '2 · Keep j on a-star',
        x: 48,
        y: 61,
        detail: 'Tya passes two a tiles while the starred pattern cursor stays put.',
        characterId: 'tya',
        factId: 'branch',
        placement: 'authored',
        code: regexBranch,
      },
      {
        id: 'finish',
        label: '3 · Open the match door',
        x: 75,
        y: 61,
        detail:
          'Tya takes the skip branch at empty input and records true before the Destiny trap door.',
        characterId: 'tya',
        factId: 'finish',
        placement: 'authored',
        code: regexFinish,
      },
    ],
    probe: {
      room: 'the deep Tile Weaver’s Gallery pattern theater with two a tiles, a-star gear, two branch doors, and a memo wall',
      who: 'one canonical Tya with high ponytail, pink T hoodie, and a physical memoization head over three times her entire tiny body',
      impossible:
        'the source cursor advances twice while the pattern gear holds j zero, then the skip door opens',
      means:
        'for star, try zero copies via j+2 or consume one match via i+1 at the same j; memoize and require both ends',
    },
  },
  'imp-76-distinct-subsequences': {
    roomId: 'problem-alternate-distinct-subsequences-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/distinct-subsequences-buffer-v6-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1536,
    imageHeight: 1024,
    turn: 'For each target letter, count every ordered way to select it from the source cloth.',
    performer: 'dex',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'source and target string comparison',
        action: 'Two small Buffer puppets hold a tiles beside the source aab and target ab rails.',
      },
    ],
    mode: 'two-dimensional skip-or-use subsequence DP',
    action:
      'Dex points from the empty-target spool to the red and blue skip/use threads that complete two distinct paths.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Seed one empty way',
        value: 'Every prefix of source aab can form the empty target in exactly one way.',
        detail: 'The first DP column is one before any nonempty target prefix is processed.',
        code: distinctSeed,
      },
      {
        id: 'branch',
        slot: 'anchor',
        label: '2 · Skip or use a match',
        value:
          'Either source a can begin the target ab; both choices must later use the same source b.',
        detail:
          'Always carry ways that skip this source character; when letters match, add ways that use it.',
        code: distinctBranch,
      },
      {
        id: 'finish',
        slot: 'turn',
        label: '3 · Return both ways',
        value: 'The red A₁→B and blue A₂→B cords are the two source-index selections forming ab.',
        detail: 'Return the final source-prefix and target-prefix DP cell.',
        code: distinctFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Seed the empty thread',
        x: 15,
        y: 53,
        detail: 'Dex points to one way for an empty target.',
        characterId: 'dex',
        factId: 'seed',
        placement: 'authored',
        code: distinctSeed,
      },
      {
        id: 'branch',
        label: '2 · Thread the matching a fork',
        x: 43,
        y: 54,
        detail: 'Dex compares skip and use routes at the second source a.',
        characterId: 'dex',
        factId: 'branch',
        placement: 'authored',
        code: distinctBranch,
      },
      {
        id: 'finish',
        label: '3 · Count two complete threads',
        x: 82,
        y: 63,
        detail: 'Dex counts the patch reached by both complete A→B cords.',
        characterId: 'dex',
        factId: 'finish',
        placement: 'authored',
        code: distinctFinish,
      },
    ],
    probe: {
      room: 'the deep Tile Weaver’s Gallery with source aab, target ab, and two colored selection cords',
      who: 'one canonical Dex Spellman with short spiky violet hair, round glasses, purple rune coat, and exceptionally long bottom-up DP legs',
      impossible:
        'one target ab gains two physical paths by selecting a different source a while sharing the same b',
      means:
        'carry skip ways for every source letter and add use ways when the current source and target letters match',
    },
  },
  'imp-85-valid-palindrome-iii': {
    roomId: 'problem-alternate-valid-palindrome-iii-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/valid-palindrome-iii-everyday-v6-buffer-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Spare the mirrored letters and remove the few tiles that keep the word from reflecting cleanly.',
    performer: 'ness',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'palindrome string comparison',
        action:
          'Two Buffer puppets lift matching a tiles from opposite ends of the retained aceca rail.',
      },
    ],
    mode: 'longest palindromic subsequence with compressed interval DP',
    action:
      'Ness lifts the discarded b tile beside an exact compressed DP row, then compares two deletions with the budget.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Seed single letters',
        value:
          'The seven indexed letters are a b c d e c a; every single letter starts a palindrome of length one.',
        detail: 'Initialize one DP row because each one-letter interval has LPS length one.',
        code: palindromeSeed,
      },
      {
        id: 'update',
        slot: 'anchor',
        label: '2 · Preserve the inner diagonal',
        value:
          'Ness scans left endpoints backward and right endpoints forward; matching ends add two to the old inner result.',
        detail:
          'Save old dp[j] before overwriting it, then carry that old value as prev for the next right endpoint.',
        code: palindromeUpdate,
      },
      {
        id: 'finish',
        slot: 'turn',
        label: '3 · Spend two deletions',
        value: 'The LPS aceca has length five; 7-5=2, no greater than k=2, so the answer is true.',
        detail: 'Longest retained palindromic subsequence minimizes the number of removed letters.',
        code: palindromeFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Set seven ones',
        x: 17,
        y: 53,
        detail: 'Ness initializes the DP row for one-letter palindromes.',
        characterId: 'ness',
        factId: 'seed',
        placement: 'authored',
        code: palindromeSeed,
      },
      {
        id: 'update',
        label: '2 · Carry prev',
        x: 45,
        y: 51,
        detail: 'Ness protects the old diagonal while she overwrites a DP cell.',
        characterId: 'ness',
        factId: 'update',
        placement: 'authored',
        code: palindromeUpdate,
      },
      {
        id: 'finish',
        label: '3 · Read true at the mirror',
        x: 87,
        y: 42,
        detail: 'Ness sees aceca after b and d are discarded.',
        characterId: 'ness',
        factId: 'finish',
        placement: 'authored',
        code: palindromeFinish,
      },
    ],
    probe: {
      room: 'the deep Tile Weaver’s Gallery detective archive with seven letter tiles, one DP row, and a far mirror',
      who: 'one canonical child Ness with brown wavy side-parted hair, black detective coat, gold badge, and exceptionally long bottom-up DP legs',
      impossible:
        'two letters leave a seven-letter rail and the remaining five align in a perfect mirror',
      means:
        'find the longest palindromic subsequence with a preserved inner diagonal, then test n-LPS against k',
    },
  },
  'edit-distance': {
    roomId: 'problem-alternate-edit-distance-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/edit-distance-everyday-v6-buffer-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Repair one letter at a time by replacing, inserting, or deleting, following the least costly path.',
    performer: 'link',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'source and target string comparison',
        action: 'Two Buffer puppets lay letter tiles beside the horse and ros strips.',
      },
    ],
    mode: 'two-dimensional edit-distance DP',
    action:
      'Link Lincoln points from the source and target strips to three predecessor edits and the final dp[5][3]=3 repair.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Seed empty prefixes',
        value:
          'Source horse has five letters and target ros has three; the DP border holds costs zero through five and zero through three.',
        detail: 'Editing from or to an empty prefix requires one operation per remaining letter.',
        code: editSeed,
      },
      {
        id: 'choice',
        slot: 'anchor',
        label: '2 · Choose the cheapest predecessor',
        value:
          'At a mismatch, arrows enter from delete, insert, and replace neighbors; the cheapest receives one added edit.',
        detail: 'Equal trailing letters copy the diagonal without an extra operation.',
        code: editChoice,
      },
      {
        id: 'finish',
        slot: 'turn',
        label: '3 · Return three edits',
        value:
          'One replacement and two deletions turn horse into ros; the bottom-right DP cell reads three.',
        detail: 'The final cell compares full source and target prefixes.',
        code: editFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Prepare border costs',
        x: 14,
        y: 49,
        detail: 'Link counts edits against an empty source or target.',
        characterId: 'link',
        factId: 'seed',
        placement: 'authored',
        code: editSeed,
      },
      {
        id: 'choice',
        label: '2 · Compare three repairs',
        x: 51,
        y: 50,
        detail: 'Link checks delete, insert, and replace arrows at the cell.',
        characterId: 'link',
        factId: 'choice',
        placement: 'authored',
        code: editChoice,
      },
      {
        id: 'finish',
        label: '3 · Read three',
        x: 82,
        y: 51,
        detail: 'Link points at final dp[5][3] and the three-edit plaque.',
        characterId: 'link',
        factId: 'finish',
        placement: 'authored',
        code: editFinish,
      },
    ],
    probe: {
      room: 'the deep letter-repair workshop with two word rails, a two-axis DP workbench, and three edit tickets',
      who: 'one canonical child Link Lincoln with brown hair, blue goggles, green jacket, belt chains, and exceptionally long bottom-up DP legs',
      impossible:
        'five source letters become three target letters after just one replacement and two removals',
      means:
        'seed empty-prefix costs, use minimum delete/insert/replace predecessor for mismatches, and return the full-prefix DP cell',
    },
  },
  'imp-59-coin-change': {
    roomId: 'problem-alternate-coin-change-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/coin-change-everyday-v7-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Keep the cheapest coin recipe for each price tag; the tempting largest coin can lose.',
    performer: 'ness',
    mode: 'bottom-up minimum-coin dynamic programming',
    action:
      'Ness touches the empty amount-zero drawer, compares legal last coins across the growing drawer row, and opens the two-coin result drawer.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Seed amount zero',
        value:
          'Coin denominations are [1,3,4]; amount-zero drawer needs no coins and other drawers begin unreachable.',
        detail: 'A large sentinel marks amounts not yet solved.',
        code: coinSeed,
      },
      {
        id: 'choice',
        slot: 'anchor',
        label: '2 · Compare last coins',
        value:
          'For amount six, last 1 yields three coins, last 3 yields two, and last 4 yields three.',
        detail: 'Each legal last coin uses an already solved amount a-c and adds one coin.',
        code: coinChoice,
      },
      {
        id: 'finish',
        slot: 'turn',
        label: '3 · Return two threes',
        value: 'Two denomination-three coins reach six; greedy 4+1+1 requires three coins.',
        detail: 'Return the minimum or -1 if the target remains unreachable.',
        code: coinFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Open the zero drawer',
        x: 24,
        y: 47,
        detail: 'Ness starts with zero coins for amount zero.',
        characterId: 'ness',
        factId: 'seed',
        placement: 'authored',
        code: coinSeed,
      },
      {
        id: 'choice',
        label: '2 · Slide the last three',
        x: 54,
        y: 47,
        detail: 'Ness tests the amount-three solution plus one three-coin.',
        characterId: 'ness',
        factId: 'choice',
        placement: 'authored',
        code: coinChoice,
      },
      {
        id: 'finish',
        label: '3 · Read minimum two',
        x: 87,
        y: 47,
        detail: 'Ness opens the amount-six drawer containing two threes.',
        characterId: 'ness',
        factId: 'finish',
        placement: 'authored',
        code: coinFinish,
      },
    ],
    probe: {
      room: 'the deep detective coin vault with seven amount drawers, a last-coin board, and a subordinate greedy tray',
      who: 'one canonical child Ness with brown wavy side-parted hair, black detective jacket, gold badge, and exceptionally long bottom-up DP legs',
      impossible:
        'two smaller three-coins beat a larger four-coin followed by two ones; a separate unreachable target 2 has no legal coin',
      means:
        'for each amount take the minimum over dp[a-c]+1 for every legal last coin, then return the target cell',
    },
  },
  'prep-intervals-weighted-job-scheduler': {
    roomId: 'problem-alternate-weighted-job-scheduler-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/weighted-job-scheduler-everyday-v5-rug-2026-10-29.png',
    imageWidth: 1672,
    imageHeight: 941,
    plateApproved: true,
    turn: "Compare one job's pay plus the last compatible job with the best schedule that skips it.",
    performer: 'leo',
    mode: 'end-sorted weighted interval DP with predecessor binary search',
    action:
      'Leo sorts jobs by end, tests the midpoint of the compatible-end jars, and chooses profit 200.',
    facts: [
      {
        id: 'sort',
        slot: 'data',
        label: '1 · Sort by ending time',
        value: 'The four jobs A, B, C, D end at 3, 5, 19, 100, respectively.',
        detail: 'End-time order allows compatible predecessors to be found by binary search.',
        code: jobsSort,
      },
      {
        id: 'predecessor',
        slot: 'anchor',
        label: '2 · Find the last compatible job',
        value:
          'B ends at five before C starts at six. Their best prior profit 70 plus C profit 100 gives 170.',
        detail: 'A job ending exactly when the next starts is compatible.',
        code: jobsPredecessor,
      },
      {
        id: 'choice',
        slot: 'turn',
        label: '3 · Take D for 200',
        value:
          'D starts at two and has no compatible earlier job; its profit 200 beats skip value 170.',
        detail:
          'At each end-sorted job, keep the larger of taking it with the best compatible prefix or skipping it.',
        code: jobsChoice,
      },
    ],
    hotspots: [
      {
        id: 'sort',
        label: '1 · Rack four jobs',
        x: 17,
        y: 59,
        detail: 'Leo orders cards by end times three, five, nineteen, one hundred.',
        characterId: 'leo',
        factId: 'sort',
        placement: 'authored',
        code: jobsSort,
      },
      {
        id: 'predecessor',
        label: '2 · Match B before C',
        x: 49,
        y: 47,
        detail:
          'Leo tests the middle jar, then narrows the range to B as the last job ending before C starts.',
        characterId: 'leo',
        factId: 'predecessor',
        placement: 'authored',
        code: jobsPredecessor,
      },
      {
        id: 'choice',
        label: '3 · Choose D over 170',
        x: 77,
        y: 50,
        detail: 'Leo slides the 200-profit D card into the selected track.',
        characterId: 'leo',
        factId: 'choice',
        placement: 'authored',
        code: jobsChoice,
      },
    ],
    probe: {
      room: 'the deep scheduling station with four end-sorted cards, a compatible-end caliper, and take/skip tracks',
      who: 'canonical child Leo with short black hair, round glasses, olive jacket and oversized black boots, with bottom-up long legs',
      impossible:
        'one long interval blocks the shorter compatible chain yet produces a greater profit',
      means:
        'sort by end, binary-search the latest nonoverlap, add its best DP profit to taking this job, and compare with skipping',
    },
  },
  'prep-intervals-draw-skyline': {
    roomId: 'problem-alternate-draw-skyline-depth-v2-2026-10-26',
    imagePath: '/assets/memory-scene-previews/draw-skyline-everyday-v4-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1532,
    imageHeight: 1027,
    turn: 'Sweep past building edges and draw a corner only when the tallest roofline changes.',
    performer: 'h',
    mode: 'sorted sweep events with a counted active-height multiset',
    action:
      'Three growing H echoes sort start and end tickets, update active heights, and trace each changed roofline.',
    facts: [
      {
        id: 'events',
        slot: 'data',
        label: '1 · Sort edge tickets',
        value: 'A spans 1–4 at height 5; B begins inside A and continues from 2–6 at height 3.',
        detail:
          'A start carries negative height and an end carries positive height; sort edge tickets by x.',
        code: skylineEvents,
      },
      {
        id: 'heights',
        slot: 'anchor',
        label: '2 · Keep active heights',
        value: 'When taller A ends, shorter B still covers the street.',
        detail:
          'Apply each sorted edge event, then read the active maximum; the ground remains at zero.',
        code: skylineHeights,
      },
      {
        id: 'output',
        slot: 'turn',
        label: '3 · Trace changed maxima',
        value: 'The roof thread turns at (1,5), (4,3), and (6,0).',
        detail:
          'Emit a point after an event only when the active maximum differs from the last roof height.',
        code: skylineOutput,
      },
    ],
    hotspots: [
      {
        id: 'events',
        label: '1 · Lay edge tickets',
        x: 24,
        y: 73,
        detail: 'Small H lays the A and B start and end tokens along the foreground ruler.',
        characterId: 'h',
        factId: 'events',
        placement: 'authored',
        code: skylineEvents,
      },
      {
        id: 'heights',
        label: '2 · Remove A, retain B',
        x: 49,
        y: 50,
        detail: 'Medium H removes A at its end token; B still supports the shorter roof.',
        characterId: 'h',
        factId: 'heights',
        placement: 'authored',
        code: skylineHeights,
      },
      {
        id: 'output',
        label: '3 · Pull the roof thread',
        x: 74,
        y: 73,
        detail: 'Full-size H traces the final drop to ground after B ends.',
        characterId: 'h',
        factId: 'output',
        placement: 'authored',
        code: skylineOutput,
      },
    ],
    probe: {
      room: 'the deep timber skyline survey shop with two overlapping facades, edge tokens, and one roof thread',
      who: 'three growing echoes of canonical Detective H with navy shirt and gold badge',
      impossible:
        'the taller roof leaves but the line stays above ground because the shorter building still covers that street',
      means:
        'sort edge events, update all active heights at one x, and append a point only when the maximum changes',
    },
  },
  'prep-design-meeting-rooms-iii': featuredDesignRooms['prep-design-meeting-rooms-iii']!,
  'prep-design-find-servers-that-handled-most-number-of-requests':
    featuredDesignRooms['prep-design-find-servers-that-handled-most-number-of-requests']!,
  'prep-streams-io-merge-k-sorted-streams-in-one': {
    roomId: 'problem-alternate-merge-k-streams-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/merge-k-streams-implementation-depth-v4-daily-life-2026-10-29.png',
    plateApproved: true,
    turn: 'Only one current head per sorted stream enters the heap; each popped minimum is followed by the next value from its own stream.',
    performer: 'link',
    mode: 'K-way min-heap merge with one current head per stream',
    action:
      'Three growing Link echoes seed three heads, replace a popped one with four, and finish the nine-value merged track.',
    facts: [
      {
        id: 'seed',
        slot: 'data',
        label: '1 · Seed three heads',
        value: 'Streams [1,4,7], [2,5,8], [3,6,9] place only 1,2,3 into the min-heap initially.',
        detail: 'Each nonempty stream contributes its smallest unconsumed head.',
        code: streamsSeed,
      },
      {
        id: 'refill',
        slot: 'anchor',
        label: '2 · Pop one, refill four',
        value:
          'Pop 1 to the output; its own red stream advances to 4, leaving current heads 4,2,3.',
        detail:
          'The popped item stores its stream index and position so only that stream advances.',
        code: streamsRefill,
      },
      {
        id: 'finish',
        slot: 'turn',
        label: '3 · Finish all nine',
        value: 'Repeated pop and refill yields [1,2,3,4,5,6,7,8,9].',
        detail: 'The loop stops when every stream is exhausted and the heap is empty.',
        code: streamsFinish,
      },
    ],
    hotspots: [
      {
        id: 'seed',
        label: '1 · Place current heads',
        x: 31,
        y: 52,
        detail: 'Small Link seeds one tile from each colored stream.',
        characterId: 'link',
        factId: 'seed',
        placement: 'authored',
        code: streamsSeed,
      },
      {
        id: 'refill',
        label: '2 · Replace one with four',
        x: 42,
        y: 31,
        detail: 'Medium Link pops one and pushes the next red tile four.',
        characterId: 'link',
        factId: 'refill',
        placement: 'authored',
        code: streamsRefill,
      },
      {
        id: 'finish',
        label: '3 · Read merged track',
        x: 91,
        y: 49,
        detail: 'Full-size Link reads all nine values in ascending order.',
        characterId: 'link',
        factId: 'finish',
        placement: 'authored',
        code: streamsFinish,
      },
    ],
    probe: {
      room: 'the deep three-channel merge workshop with a three-head min-heap and long output conveyor',
      who: 'three growing echoes of canonical Link with blue goggles and green hoodie',
      impossible:
        'a later four may enter the heap only after its stream head one has been emitted, yet all nine values emerge globally sorted',
      means:
        'seed one head per stream, repeatedly pop minimum and refill only from its source stream',
    },
  },
  'prep-streams-io-find-median-in-stream': {
    roomId: 'problem-alternate-median-stream-depth-v2-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/median-stream-implementation-depth-v4-daily-life-2026-10-29.png',
    plateApproved: true,
    turn: 'Bruno pushes through the low max-heap into the high min-heap, balances their sizes, then reads the middle one or two tops.',
    performer: 'bruno',
    mode: 'balanced low max-heap and high min-heap',
    action:
      'Three growing Bruno echoes route incoming tiles, balance the heap trays, and read the fifth median as three.',
    facts: [
      {
        id: 'push',
        slot: 'data',
        label: '1 · Push through both heaps',
        value: 'Incoming 1 and 2 split into low={1} and high={2}, giving median 1.5.',
        detail: 'Every new value enters low, then low’s greatest moves to high to preserve order.',
        code: medianPush,
      },
      {
        id: 'balance',
        slot: 'anchor',
        label: '2 · Keep low at least as large',
        value: 'After four arrivals, low={1,2} and high={3,4}; the two tops are 2 and 3.',
        detail: 'If high grows larger than low, move high’s minimum back to low.',
        code: medianBalance,
      },
      {
        id: 'read',
        slot: 'turn',
        label: '3 · Read the fifth median',
        value: 'After five arrivals, low={1,2,3} and high={4,5}; median is low top 3.',
        detail: 'Odd count reads low’s top; even count averages low and high tops.',
        code: medianRead,
      },
    ],
    hotspots: [
      {
        id: 'push',
        label: '1 · Split one and two',
        x: 43,
        y: 78,
        detail: 'Small Bruno puts one in low and two in high.',
        characterId: 'bruno',
        factId: 'push',
        placement: 'authored',
        code: medianPush,
      },
      {
        id: 'balance',
        label: '2 · Balance four arrivals',
        x: 49,
        y: 54,
        detail: 'Medium Bruno keeps two values in each heap and reads 2.5.',
        characterId: 'bruno',
        factId: 'balance',
        placement: 'authored',
        code: medianBalance,
      },
      {
        id: 'read',
        label: '3 · Read middle three',
        x: 63,
        y: 28,
        detail: 'Full-size Bruno reads low top three after the fifth arrival.',
        characterId: 'bruno',
        factId: 'read',
        placement: 'authored',
        code: medianRead,
      },
    ],
    probe: {
      room: 'the deep two-heap median workshop with red low and blue high trays across three raised stages',
      who: 'three growing echoes of canonical Bruno in his black UNO shirt',
      impossible:
        'the median remains at the two tray tops even as more tiles arrive without sorting the entire stream',
      means:
        'push into low, move its maximum to high, rebalance high back to low if needed, then read one or two tops',
    },
  },
  'prep-design-sequentially-ordinal-rank-tracker':
    featuredDesignRooms['prep-design-sequentially-ordinal-rank-tracker']!,
  'prep-intervals-meeting-rooms-ii': {
    roomId: 'problem-alternate-meeting-rooms-ii-everyday-depth-v3-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/meeting-rooms-ii-everyday-depth-v5-rug-2026-10-29.png',
    plateApproved: true,
    turn: 'At the community hall, overlapping clubs need separate room keys; a club arriving exactly as another leaves can reuse its key.',
    performer: 'bruno',
    mode: 'interval sweep with separately sorted starts and ends',
    action:
      'Small Bruno sorts appointment beginnings and endings; medium Bruno sees every key occupied; full-size Bruno passes one just-returned key to the next club.',
    facts: [
      {
        id: 'sort',
        slot: 'data',
        label: '1 · Sort the two ticket chutes',
        value: 'Each club contributes a start ticket and an end ticket to separate ordered chutes.',
        detail:
          'The sample is [[0,9],[4,6],[1,4],[6,8],[2,5]]; sort starts and ends independently.',
        code: meetingRoomsTwoSort,
      },
      {
        id: 'sweep',
        slot: 'anchor',
        label: '2 · Compare arrival with release',
        value:
          'When a club arrives before the earliest booking ends, all current room keys remain occupied.',
        detail:
          'A strict earlier start increases rooms; at a tie or later start, advance the end pointer and reuse a key.',
        code: meetingRoomsTwoSweep,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: '3 · Keep the peak key count',
        value:
          'The busiest overlap requires three real doors; later key handoffs require no new door.',
        detail:
          'The maximum number of simultaneously needed keys is returned as the minimum room capacity.',
        code: meetingRoomsTwoAnswer,
      },
    ],
    hotspots: [
      {
        id: 'sort',
        label: '1 · Split and sort appointment tickets',
        x: 30,
        y: 44,
        detail:
          'The two independent wooden chutes hold starts and ends; the strips still show the original meetings.',
        characterId: 'bruno',
        factId: 'sort',
        placement: 'authored',
        code: meetingRoomsTwoSort,
      },
      {
        id: 'sweep',
        label: '2 · Inspect occupied room keys',
        x: 63,
        y: 62,
        detail: 'Three club members hold three keys while their meetings overlap.',
        factId: 'sweep',
        placement: 'authored',
        code: meetingRoomsTwoSweep,
      },
      {
        id: 'answer',
        label: '3 · Reuse the returned key',
        x: 86,
        y: 29,
        detail: 'Bruno passes the freed key to the next club at the end-time tie.',
        characterId: 'bruno',
        factId: 'answer',
        placement: 'authored',
        code: meetingRoomsTwoAnswer,
      },
    ],
    probe: {
      room: 'the community hall booking office with appointment strips, two sorting chutes, and reusable door keys',
      who: 'three growing echoes of Bruno and the club members who hold the keys',
      impossible: 'a new club takes a returned key at the same instant another meeting ends',
      means:
        'sort starts and ends independently; increase rooms for an earlier start, otherwise advance the end pointer and reuse a room',
    },
  },
  'prep-design-find-median-from-data-stream':
    featuredDesignRooms['prep-design-find-median-from-data-stream']!,
  'prep-linked-lists-merge-k-sorted-lists': {
    roomId: 'problem-alternate-merge-k-sorted-lists-everyday-depth-v3-2026-10-26',
    imagePath:
      '/assets/memory-scene-previews/merge-k-sorted-lists-everyday-depth-exact-v6-rug-2026-10-29.png',
    plateApproved: true,
    imageWidth: 1672,
    imageHeight: 941,
    turn: 'Link joins sorted garlands [1], [1,2], and [3] in paired rounds, rehooking the original rings into 1→1→2→3.',
    performer: 'link',
    mode: 'pairwise merge of sorted linked lists using a dummy head',
    action:
      'Small Link receives three chains, medium Link pairs and merges their exposed fronts, and full-size Link rehooks the final untouched tail.',
    facts: [
      {
        id: 'pairs',
        slot: 'data',
        label: '1 · Pair the source chains',
        value:
          'Three sorted household garlands enter the workshop; the odd one waits intact for the next merging tier.',
        detail: 'For A=[1], B=[1→2], and C=[3], merge A with B and carry C to the next tier.',
        code: mergeListsPairs,
      },
      {
        id: 'walk',
        slot: 'anchor',
        label: '2 · Rehook the smaller front',
        value:
          'Only two exposed front rings face the comparison jaws; the chosen original ring joins the chain after an empty starter hook.',
        detail:
          'Take a.Val when it is strictly smaller; equality takes b.Val. Advance cur after relinking, never copy a node.',
        code: mergeListsWalk,
      },
      {
        id: 'tail',
        slot: 'turn',
        label: '3 · Attach the untouched remainder',
        value:
          'Once one chain empties, Link hooks the other entire sorted tail onto the result and omits the dummy hook.',
        detail: 'The original rings finish B₁→A₁→B₂→C₃, with values 1→1→2→3.',
        code: mergeListsTail,
      },
    ],
    hotspots: [
      {
        id: 'pairs',
        label: '1 · Receive three ordered garlands',
        x: 15,
        y: 27,
        detail:
          'Small Link receives source hooks and the peg record: A has one ring, B has two, and C has one.',
        characterId: 'link',
        factId: 'pairs',
        placement: 'authored',
        code: mergeListsPairs,
      },
      {
        id: 'walk',
        label: '2 · Compare two exposed fronts',
        x: 50,
        y: 52,
        detail:
          'Medium Link’s bench holds the dummy hook and only the current front rings under the jaws.',
        characterId: 'link',
        factId: 'walk',
        placement: 'authored',
        code: mergeListsWalk,
      },
      {
        id: 'tail',
        label: '3 · Rehook the surviving tail',
        x: 84,
        y: 65,
        detail: 'Full-size Link fastens the final green original ring to the sorted exit garland.',
        characterId: 'link',
        factId: 'tail',
        placement: 'authored',
        code: mergeListsTail,
      },
    ],
    probe: {
      room: 'the neighborhood garland craft shop with three linked chains, a pairwise bench, and one long exit chain',
      who: 'three growing echoes of cedarwood Link',
      impossible:
        'one sorted garland emerges from three without copying any paper ring, and the empty starter hook is excluded',
      means:
        'merge pairs of linked lists, compare only two front nodes, relink the smaller, attach the surviving tail, and return dummy.Next',
    },
  },
  'lc-4-median-of-two-sorted-arrays': {
    roomId: 'median-two-sorted-arrays-everyday-depth-v3',
    canonicalName: 'Median of Two Sorted Arrays',
    imagePath:
      '/assets/memory-scene-previews/median-two-sorted-arrays-everyday-depth-v5-2026-10-28.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya finds the middle grocery basket by bisecting the shorter sorted checkout line, without merging either line.',
    performer: 'tya',
    mode: 'binary search on a partition of the shorter sorted array',
    action:
      'Tya adjusts the shorter-line caliper until both cross-boundary basket comparisons pass.',
    facts: [
      {
        id: 'choose',
        slot: 'data',
        label: 'Choose the shorter line',
        value:
          'The two checkout lines are already sorted; Tya attaches the moving caliper to the shorter one.',
        detail:
          'For a=[1,3] and b=[2], search the shorter one-element line; treat out-of-range partition edges as negative or positive infinity.',
        code: 'if len(a) > len(b) { a, b = b, a }; lo, hi := 0, len(a)',
      },
      {
        id: 'partition',
        slot: 'anchor',
        label: 'Balance the two dividers',
        value:
          'The paired cuts leave half the combined baskets on the left. An overweight left boundary tells Tya which half of the shorter line to discard.',
        detail: 'Set j=(m+n+1)/2-i. Move left if aLeft>bRight; move right if bLeft>aRight.',
        code: 'i := (lo+hi)/2; j := (len(a)+len(b)+1)/2-i; if aLeft > bRight { hi = i-1 } else if bLeft > aRight { lo = i+1 }',
      },
      {
        id: 'middle',
        slot: 'turn',
        label: 'Read the exposed middle',
        value:
          'When both boundary comparisons pass, the heaviest left basket is the middle for an odd total; an even total averages the touching edges.',
        detail: 'For [1,3] and [2], the answer is 2.',
        code: 'if total%2 == 1 { return float64(max(aLeft,bLeft)) }; return float64(max(aLeft,bLeft))/2 + float64(min(aRight,bRight))/2',
      },
    ],
    hotspots: [
      {
        id: 'choose',
        label: 'The shorter grocery line',
        x: 17,
        y: 59,
        detail: 'Small Tya selects the shorter sorted line before placing a divider.',
        characterId: 'tya',
        factId: 'choose',
        placement: 'authored',
        code: 'if len(a) > len(b) { a, b = b, a }; lo, hi := 0, len(a)',
      },
      {
        id: 'partition',
        label: 'The paired calipers',
        x: 50,
        y: 54,
        detail:
          'Only the short-line caliper moves; the opposite cut follows from the required left count.',
        characterId: 'tya',
        factId: 'partition',
        placement: 'authored',
        code: 'i := (lo+hi)/2; j := (len(a)+len(b)+1)/2-i; if aLeft > bRight { hi = i-1 } else if bLeft > aRight { lo = i+1 }',
      },
      {
        id: 'middle',
        label: 'The middle basket',
        x: 82,
        y: 42,
        detail: 'Full-size Tya reads the exposed middle without joining the two lines.',
        characterId: 'tya',
        factId: 'middle',
        placement: 'authored',
        code: 'if total%2 == 1 { return float64(max(aLeft,bLeft)) }; return float64(max(aLeft,bLeft))/2 + float64(min(aRight,bRight))/2',
      },
    ],
    probe: {
      room: 'two sorted neighborhood grocery queues with a paired brass divider',
      who: 'canonical Tya at three stages of the partition search',
      impossible: 'one middle basket is identified without merging the queues',
      means:
        'binary-search the shorter queue, keep the paired left count fixed, test both cross-boundary orders, then read the median from the boundary',
    },
  },
  'lc-410-split-array-largest-sum': {
    roomId: 'split-array-largest-sum-everyday-depth-v3',
    canonicalName: 'Split Array Largest Sum',
    imagePath:
      '/assets/memory-scene-previews/split-array-largest-sum-everyday-depth-canonical-v3-2026-10-26.png',
    plateApproved: true,
    turn: 'Bruno packs ordered household boxes into vans and bisects the load limit until he finds the smallest safe maximum.',
    performer: 'bruno',
    mode: 'binary search on a monotonic maximum-load predicate with greedy contiguous packing',
    action:
      'Bruno clicks the capacity caliper into its smallest position that still fits the ordered boxes in two vans.',
    facts: [
      {
        id: 'bounds',
        slot: 'data',
        label: 'Set the possible load range',
        value:
          'One van must hold the heaviest box, while a van that holds every box is certainly enough.',
        detail:
          'For [7,2,5,10,8] and two vans, the answer must lie between max(nums) and sum(nums).',
        code: 'lo, hi := max(nums), sum(nums)',
      },
      {
        id: 'pack',
        slot: 'anchor',
        label: 'Pack without reordering',
        value:
          'Each van takes the longest next run of consecutive boxes that fits under the trial safety stop.',
        detail:
          'Start another van only when the next box would exceed cap. The predicate is vansUsed<=k.',
        code: 'used, load := 1, 0; for _, box := range nums { if load+box > cap { used++; load = box } else { load += box } }',
      },
      {
        id: 'bisect',
        slot: 'turn',
        label: 'Find the first feasible stop',
        value:
          'If a capacity works, every larger one works too; if it fails, all smaller stops fail.',
        detail:
          'The final two vans carry [7,2,5] and [10,8], so the smallest feasible maximum load is 18.',
        code: 'for lo < hi { mid := (lo+hi)/2; if vansNeeded(nums,mid) <= k { hi = mid } else { lo = mid+1 } }; return lo',
      },
    ],
    hotspots: [
      {
        id: 'bounds',
        label: 'The heaviest box and full row',
        x: 17,
        y: 57,
        detail: 'Small Bruno marks the unavoidable lower and safe upper capacity bounds.',
        characterId: 'bruno',
        factId: 'bounds',
        placement: 'authored',
        code: 'lo, hi := max(nums), sum(nums)',
      },
      {
        id: 'pack',
        label: 'The consecutive van loads',
        x: 50,
        y: 56,
        detail: 'Taller Bruno leaves the ordered boxes in place as the second van begins.',
        characterId: 'bruno',
        factId: 'pack',
        placement: 'authored',
        code: 'used, load := 1, 0; for _, box := range nums { if load+box > cap { used++; load = box } else { load += box } }',
      },
      {
        id: 'bisect',
        label: 'The final capacity stop',
        x: 81,
        y: 45,
        detail: 'Full-size Bruno sets the smallest stop that does not force a third trip.',
        characterId: 'bruno',
        factId: 'bisect',
        placement: 'authored',
        code: 'for lo < hi { mid := (lo+hi)/2; if vansNeeded(nums,mid) <= k { hi = mid } else { lo = mid+1 } }; return lo',
      },
    ],
    probe: {
      room: 'the family moving depot with ordered boxes and spring-floor vans',
      who: 'canonical Bruno at the bounds, packing trial, and final caliper',
      impossible: 'a tiny capacity change forces an extra trip although the box order is unchanged',
      means:
        'greedily pack contiguous groups under each trial cap, then binary-search the smallest feasible maximum sum',
    },
  },
  'lc-862-shortest-subarray-with-sum-at-least-k': {
    roomId: 'shortest-subarray-at-least-k-everyday-depth-v3',
    canonicalName: 'Shortest Subarray with Sum at Least K',
    imagePath:
      '/assets/memory-scene-previews/shortest-subarray-at-least-k-everyday-depth-canonical-v4-2026-10-28.png',
    plateApproved: true,
    turn: 'Ness tracks a family savings streak with a two-ended receipt tray because spending days can lower the balance.',
    performer: 'ness',
    mode: 'prefix sums with a monotonic deque for the shortest threshold subarray',
    action:
      'Ness lifts a qualifying start ticket from the tray front after discarding dominated balances from its back.',
    facts: [
      {
        id: 'prefix',
        slot: 'data',
        label: 'Keep a balance before every day',
        value:
          'Earning and spending envelopes change the balance, and the empty balance before day one must also have a token.',
        detail: 'For [2,-1,2] and target 3, the prefix balances are [0,2,1,3].',
        code: 'prefix[0] = 0; for i, x := range nums { prefix[i+1] = prefix[i]+x }',
      },
      {
        id: 'back',
        slot: 'anchor',
        label: 'Discard weaker starts from the back',
        value: 'A newer lower balance dominates an older higher one for every future ending.',
        detail: 'Keep candidate prefix balances strictly increasing along the deque.',
        code: 'for len(dq)>0 && prefix[i] <= prefix[dq[len(dq)-1]] { dq = dq[:len(dq)-1] }; dq = append(dq,i)',
      },
      {
        id: 'front',
        slot: 'turn',
        label: 'Measure and remove a qualifying start',
        value:
          'Once the current balance covers the train fare from the oldest start, Ness records the span and removes that start; a later end cannot shorten it.',
        detail: 'The pictured savings streak takes three days; if no start qualifies, return -1.',
        code: 'for len(dq)>0 && prefix[i]-prefix[dq[0]] >= k { best = min(best,i-dq[0]); dq = dq[1:] }; if best == INF { return -1 }; return best',
      },
    ],
    hotspots: [
      {
        id: 'prefix',
        label: 'Daily savings envelopes',
        x: 17,
        y: 55,
        detail: 'Small Ness records the running balance, including the empty starting token.',
        characterId: 'ness',
        factId: 'prefix',
        placement: 'authored',
        code: 'prefix[0] = 0; for i, x := range nums { prefix[i+1] = prefix[i]+x }',
      },
      {
        id: 'back',
        label: 'Back of the candidate tray',
        x: 51,
        y: 54,
        detail: 'Taller Ness removes a balance that can never beat a later lower start.',
        characterId: 'ness',
        factId: 'back',
        placement: 'authored',
        code: 'for len(dq)>0 && prefix[i] <= prefix[dq[len(dq)-1]] { dq = dq[:len(dq)-1] }; dq = append(dq,i)',
      },
      {
        id: 'front',
        label: 'Front of the candidate tray',
        x: 82,
        y: 48,
        detail:
          'Full-size Ness measures the qualifying consecutive span and lifts its start ticket.',
        characterId: 'ness',
        factId: 'front',
        placement: 'authored',
        code: 'for len(dq)>0 && prefix[i]-prefix[dq[0]] >= k { best = min(best,i-dq[0]); dq = dq[1:] }; if best == INF { return -1 }; return best',
      },
    ],
    probe: {
      room: 'the family savings shelf with signed daily envelopes and a two-ended receipt tray',
      who: 'canonical Ness at the balance jar and both ends of the tray',
      impossible:
        'a bad savings day lowers the jar, yet a later lower start improves all future intervals',
      means:
        'compute prefix balances, maintain increasing candidate balances, remove qualifying starts from the front, and retain the shortest span',
    },
  },
  'lc-327-count-of-range-sum': {
    roomId: 'count-of-range-sum-everyday-depth-v3',
    canonicalName: 'Count of Range Sum',
    imagePath: '/assets/memory-scene-previews/count-of-range-sum-everyday-depth-v4-2026-10-28.png',
    plateApproved: true,
    turn: 'Tya counts household budget periods through a sliding band between separately sorted prefix-balance rails.',
    performer: 'tya',
    mode: 'prefix sums with merge-sort cross-half range counting',
    action:
      'Tya slides one edge of the budget band forward while the sorted balance rails preserve date-half order.',
    facts: [
      {
        id: 'prefix',
        slot: 'data',
        label: 'Record a balance before every date',
        value:
          'Each income or expense envelope updates a prefix balance; the empty balance before the first date matters.',
        detail: 'For [-2,5,-1] with band [-2,2], three date spans qualify.',
        code: 'prefix[0] = 0; for i, x := range nums { prefix[i+1] = prefix[i]+x }',
      },
      {
        id: 'band',
        slot: 'anchor',
        label: 'Count the sorted right-side band',
        value:
          'For each left start balance, eligible endings form one contiguous band on the sorted right rail.',
        detail:
          'Recursively count and sort each date half first. Then advance lowerPtr and upperPtr only forward and add the band width.',
        code: 'answer := count(lo,mid)+count(mid,hi); for left:=lo; left<mid; left++ { for lowerPtr<hi && prefix[lowerPtr]-prefix[left]<lower { lowerPtr++ }; for upperPtr<hi && prefix[upperPtr]-prefix[left]<=upper { upperPtr++ }; answer += upperPtr-lowerPtr }',
      },
      {
        id: 'merge',
        slot: 'turn',
        label: 'Merge for the parent level',
        value:
          'Only after counting cross-half date spans do the two ordered balance rails merge for the next level.',
        detail:
          'Keep original date halves distinct during counting so an ending cannot precede its start.',
        code: 'merge(prefix[lo:mid],prefix[mid:hi]); return answer',
      },
    ],
    hotspots: [
      {
        id: 'prefix',
        label: 'The dated budget envelopes',
        x: 17,
        y: 55,
        detail: 'Small Tya includes the starting balance before all household dates.',
        characterId: 'tya',
        factId: 'prefix',
        placement: 'authored',
        code: 'prefix[0] = 0; for i, x := range nums { prefix[i+1] = prefix[i]+x }',
      },
      {
        id: 'band',
        label: 'The sliding budget band',
        x: 38,
        y: 48,
        detail: 'Taller Tya counts eligible endings between two forward-only pointers.',
        characterId: 'tya',
        factId: 'band',
        placement: 'authored',
        code: 'answer := count(lo,mid)+count(mid,hi); for left:=lo; left<mid; left++ { for lowerPtr<hi && prefix[lowerPtr]-prefix[left]<lower { lowerPtr++ }; for upperPtr<hi && prefix[upperPtr]-prefix[left]<=upper { upperPtr++ }; answer += upperPtr-lowerPtr }',
      },
      {
        id: 'merge',
        label: 'The merged balance rail',
        x: 82,
        y: 45,
        detail: 'Full-size Tya feeds the ordered halves into a single parent rail.',
        characterId: 'tya',
        factId: 'merge',
        placement: 'authored',
        code: 'merge(prefix[lo:mid],prefix[mid:hi]); return answer',
      },
    ],
    probe: {
      room: 'the household budget desk with dated envelopes, sorted balance rails, and one brass band',
      who: 'canonical Tya at three stages of the merge-sort count',
      impossible:
        'many consecutive date spans are counted by one sliding band despite spending days',
      means:
        'subtract prefix balances, count eligible cross-half endings with forward-only bounds, then merge the sorted halves',
    },
  },
};

/** Every id `depthRoomFor` resolves: the rooms' own ids and their aliases. */
export function depthRoomItemIds(): readonly string[] {
  return [
    ...Object.keys(depthRooms),
    ...Object.keys(LOCAL_DEPTH_ROOM_ALIASES),
    ...Object.keys(SCENE_BOOK_PROBLEM_ALIASES),
  ];
}

function depthRoomFor(itemId: string): { sourceId: string; room: DepthRoom } | null {
  const sourceId = depthRooms[itemId]
    ? itemId
    : (LOCAL_DEPTH_ROOM_ALIASES[itemId] ?? SCENE_BOOK_PROBLEM_ALIASES[itemId]);
  const room = sourceId ? depthRooms[sourceId] : undefined;
  return room && sourceId ? { sourceId, room } : null;
}

function isArraysDepthItem(itemId: string): boolean {
  return ARRAYS_DEPTH_ITEM_IDS.includes(itemId as (typeof ARRAYS_DEPTH_ITEM_IDS)[number]);
}

function isPublishedArraysDepthRoom(room: DepthRoom): boolean {
  return room.plateApproved === true && room.plateReviewed === true;
}

function depthRoomImageAsset(room: DepthRoom, arraysCandidate: boolean) {
  if (!arraysCandidate || !import.meta.env.DEV || isPublishedArraysDepthRoom(room))
    return depthRoomAsset(room.imagePath);
  const filename = /^\/assets\/memory-scene-previews\/([a-z0-9][a-z0-9.-]*\.png)$/.exec(
    room.imagePath,
  )?.[1];
  if (!filename) throw new Error(`Invalid depth room image path: ${room.imagePath}`);
  const key = `memory-room-drafts/${filename}`;
  return {
    logicalPath: key,
    assetKey: key,
    imageUrl: room.imagePath,
    imageWidth: room.imageWidth ?? 1536,
    imageHeight: room.imageHeight ?? 1024,
  };
}

export function localArraysSecondSolutionDepthRoom(itemId: string): DepthRoom | null {
  const match = depthRoomFor(itemId);
  const seed = match ? ARRAYS_SECOND_SOLUTION_SEEDS[match.sourceId] : undefined;
  if (!seed || !match) return null;
  const primary = match.room;
  const slug = match.sourceId.replace(/^prep-arrays-/, '');
  const roomId = `arrays-${slug}-solution-2-v1-2026-10-28`;
  const previewAssetVersion = seed.previewAssetVersion ?? 1;
  const positions = [20, 50, 80] as const;
  const slots = ['data', 'anchor', 'turn'] as const;
  return {
    roomId,
    ...(primary.canonicalName ? { canonicalName: primary.canonicalName } : {}),
    ...(primary.domain ? { domain: primary.domain } : {}),
    imagePath: `/assets/memory-scene-previews/arrays-${slug}-solution-2-v${previewAssetVersion}-${seed.previewAssetDate ?? '2026-10-28'}.png`,
    imageWidth:
      seed.previewImageWidth ??
      (slug === 'max-rectangle-in-histogram' && previewAssetVersion === 1 ? 1535 : 1536),
    imageHeight:
      seed.previewImageHeight ??
      (slug === 'max-rectangle-in-histogram' && previewAssetVersion === 1 ? 1025 : 1024),
    plateApproved: seed.plateApproved === true,
    plateReviewed: seed.plateReviewed === true,
    turn: seed.action,
    performer: primary.performer,
    mode: seed.method,
    action: seed.action,
    facts: seed.stages.map(([label, visual, code], index) => ({
      id: `step-${index + 1}`,
      slot: slots[index]!,
      label,
      value: visual,
      code,
    })),
    hotspots: seed.stages.map(([label, visual, code], index) => ({
      id: `step-${index + 1}`,
      label,
      x: seed.hotspotPositions?.[index]?.[0] ?? positions[index]!,
      y: seed.hotspotPositions?.[index]?.[1] ?? 54,
      detail: visual,
      characterId: primary.performer,
      factId: `step-${index + 1}`,
      placement: 'derived' as const,
      code,
    })),
    probe: {
      room: primary.probe.room,
      who: `${primary.performer} using ${seed.method}`,
      impossible: seed.paradox,
      means: seed.invariant,
    },
  };
}

export function localArraysSecondSolutionRoom(
  itemId: string,
  label: string,
): ProblemMemoryRoom | null {
  const room = localArraysSecondSolutionDepthRoom(itemId);
  if (!room || (!import.meta.env.DEV && !isPublishedArraysDepthRoom(room))) return null;
  const sourceId = depthRoomFor(itemId)?.sourceId;
  const seed = sourceId ? ARRAYS_SECOND_SOLUTION_SEEDS[sourceId] : undefined;
  if (!seed) return null;
  const asset = depthRoomImageAsset(room, true);
  return {
    id: room.roomId,
    kind: 'problem',
    sceneId: 'problem',
    name: label || room.canonicalName || itemId,
    variant: `2nd Solution · ${seed.method} · Arrays Depth${isPublishedArraysDepthRoom(room) ? '' : ' Preview'}`,
    approachId: seed.approachId,
    blurb: roomHookLine(room.turn),
    imageLogicalPath: asset.logicalPath,
    imageAssetKey: asset.assetKey,
    imageWidth: room.imageWidth ?? null,
    imageHeight: room.imageHeight ?? null,
    imageUrl: asset.imageUrl,
    gifUrl: null,
    videoUrl: null,
  };
}

export function localProblemSecondSolutionRoom(
  itemId: string,
  label: string,
): ProblemMemoryRoom | null {
  return (
    localArraysSecondSolutionRoom(itemId, label) ??
    localThreeSumSecondSolutionRoom(itemId, label) ??
    localTwoSumFamilySecondSolutionRoom(itemId, label)
  );
}

export type { LocalAuthorBeastRoomSummary } from './depthRoomSummaries';

/**
 * One card before its painting URL is resolved. `draft` marks an Arrays room
 * whose plate is not reviewed yet: only the local authoring build lists it, and
 * it shows the source painting rather than a catalog asset.
 */
type DepthRoomSummaryRow = DepthRoomSummarySource & Readonly<{ cue?: string; draft?: true }>;

function toSummary({
  imagePath,
  draft,
  ...card
}: DepthRoomSummaryRow): LocalAuthorBeastRoomSummary {
  return { ...card, imageUrl: draft ? imagePath : depthRoomAsset(imagePath).imageUrl };
}

function authorBeastSummaryRows(drafts: boolean): DepthRoomSummaryRow[] {
  return [...AUTHOR_BEAST_PAGE_ITEM_IDS, ...AUTHOR_BEAST_STANDALONE_ITEM_IDS].flatMap((itemId) => {
    const room = depthRooms[itemId]!;
    const draft = isArraysDepthItem(itemId) && !isPublishedArraysDepthRoom(room);
    if (draft && !drafts) return [];
    return [
      {
        itemId,
        ...(room.canonicalName ? { canonicalName: room.canonicalName } : {}),
        imagePath: room.imagePath,
        collection: 'author-beast' as const,
        ...(draft ? { draft: true as const } : {}),
      },
    ];
  });
}

export function localAuthorBeastDepthRoomSummaries(): readonly LocalAuthorBeastRoomSummary[] {
  return authorBeastSummaryRows(import.meta.env.DEV).map(toSummary);
}

const recentCourseDomains: Readonly<Record<string, string>> = {
  'longest-substring': 'Variable sliding window',
  'prep-arrays-max-rectangle-in-histogram': 'Monotonic stack',
  'edit-distance': 'String DP',
  'imp-59-coin-change': '1-D DP',
  'imp-70-maximal-rectangle': 'Grid heights and monotonic stack',
  'imp-76-distinct-subsequences': 'String DP',
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-': 'Meet in the middle',
  'imp-82-regular-expression-matching': 'String DP',
  'imp-85-valid-palindrome-iii': 'Interval DP',
};

type CourseDepthRoomSummaryArgs = Readonly<{
  itemId: string;
  pluginId?: string;
  label: string;
  collection: 'arrays' | 'dynamic-programming';
  fallbackDomain: string;
}>;

function courseSummaryRow(
  { itemId, pluginId, label, collection, fallbackDomain }: CourseDepthRoomSummaryArgs,
  drafts: boolean,
): DepthRoomSummaryRow | null {
  const room = depthRoomFor(itemId)?.room ?? (pluginId ? depthRoomFor(pluginId)?.room : undefined);
  if (!room?.plateApproved) return null;
  const draft = collection === 'arrays' && !isPublishedArraysDepthRoom(room);
  if (draft && !drafts) return null;
  return {
    itemId,
    canonicalName: room.canonicalName ?? label,
    imagePath: room.imagePath,
    collection,
    domain:
      room.domain ??
      recentCourseDomains[itemId] ??
      (pluginId ? recentCourseDomains[pluginId] : undefined) ??
      fallbackDomain,
    cue: roomHookLine(room.turn),
    ...(draft ? { draft: true as const } : {}),
  };
}

export function localCourseDepthRoomSummary(
  args: CourseDepthRoomSummaryArgs,
): LocalAuthorBeastRoomSummary | null {
  const row = courseSummaryRow(args, import.meta.env.DEV);
  return row ? toSummary(row) : null;
}

function courseSummaryRows(drafts: boolean): DepthRoomSummaryRow[] {
  const rows: DepthRoomSummaryRow[] = [];
  for (const [collection, itemIds] of [
    ['arrays', ARRAYS_DEPTH_ITEM_IDS],
    ['dynamic-programming', DYNAMIC_PROGRAMMING_DEPTH_ITEM_IDS],
  ] as const) {
    for (const itemId of itemIds) {
      const pluginId = COURSE_DEPTH_PLUGIN_ALIASES[itemId] ?? itemId;
      const label = getPluginMeta(pluginId)?.title ?? itemId;
      const row = courseSummaryRow(
        {
          itemId,
          pluginId,
          label,
          collection,
          fallbackDomain:
            collection !== 'arrays'
              ? 'Dynamic Programming'
              : SORTING_ALGORITHM_DEPTH_ITEM_IDS.has(itemId)
                ? 'Sorting'
                : 'Arrays',
        },
        drafts,
      );
      if (row) rows.push(row);
    }
  }
  return rows;
}

export function localCourseDepthRoomSummaries(): readonly LocalAuthorBeastRoomSummary[] {
  return courseSummaryRows(import.meta.env.DEV).map(toSummary);
}

function designSummaryRows(): DepthRoomSummaryRow[] {
  return DESIGN_PROBLEMS.flatMap((problem) => {
    const room = depthRooms[problem.id];
    if (!room) return [];
    return [
      {
        itemId: problem.id,
        canonicalName: room.canonicalName ?? problem.title,
        imagePath: room.imagePath,
        collection: 'design' as const,
        domain: problem.family,
        cue: roomHookLine(room.turn),
      },
    ];
  });
}

export function localDesignDepthRoomSummaries(): readonly LocalAuthorBeastRoomSummary[] {
  return designSummaryRows().map(toSummary);
}

const ADDITIONAL_PRACTICE_DEPTH_ITEM_IDS: readonly string[] = [
  'imp-47-maximum-length-of-ribbon-cut',
  'prep-prefix-sum-continuous-subarray-sum',
  'prep-prefix-sum-array-manipulation',
  'prep-streams-io-merge-k-sorted-streams-in-one',
  'prep-streams-io-find-median-in-stream',
];

function practiceSummaryRows(): DepthRoomSummaryRow[] {
  return [
    ...Object.entries(remainingDepthRooms),
    ...ADDITIONAL_PRACTICE_DEPTH_ITEM_IDS.map((itemId) => [itemId, depthRooms[itemId]!] as const),
  ].flatMap(([itemId, room]) => {
    if (!room.plateApproved || itemId === 'lru-cache-core') return [];
    return [
      {
        itemId,
        canonicalName: room.canonicalName ?? getPluginMeta(itemId)?.title ?? itemId,
        imagePath: room.imagePath,
        collection: 'practice' as const,
        domain: room.domain ?? 'Practice',
        cue: roomHookLine(room.turn),
      },
    ];
  });
}

export function localPracticeDepthRoomSummaries(): readonly LocalAuthorBeastRoomSummary[] {
  return practiceSummaryRows().map(toSummary);
}

/**
 * The published depth rooms' cards, in walk order, with no turn or cue: the
 * input of `build:depth-room-summaries`. A production bundle carries only these
 * rows; this module, with every room's code, facts and probes, stays in the
 * local authoring build.
 */
export function publishedDepthRoomSummarySources(): readonly DepthRoomSummarySource[] {
  return [
    ...authorBeastSummaryRows(false),
    ...designSummaryRows(),
    ...courseSummaryRows(false),
    ...practiceSummaryRows(),
  ].map(({ itemId, canonicalName, imagePath, collection, domain }) => ({
    itemId,
    ...(canonicalName !== undefined ? { canonicalName } : {}),
    imagePath,
    collection,
    ...(domain !== undefined ? { domain } : {}),
  }));
}

export function localAuthorBeastDepthRoom(itemId: string, label: string): ProblemMemoryRoom | null {
  if (import.meta.env.MODE === 'test') return null;
  const match = depthRoomFor(itemId);
  if (!match) return null;
  const { sourceId, room } = match;
  if (isArraysDepthItem(sourceId) && !import.meta.env.DEV && !isPublishedArraysDepthRoom(room))
    return null;
  const asset = depthRoomImageAsset(room, isArraysDepthItem(sourceId));
  // Shown under the painting, so a learner-facing name — never the internal
  // collection the room was authored in.
  let variant = 'Problem Depth';
  if (ARRAYS_DEPTH_ITEM_IDS.includes(sourceId as (typeof ARRAYS_DEPTH_ITEM_IDS)[number])) {
    const wing = SORTING_ALGORITHM_DEPTH_ITEM_IDS.has(sourceId) ? 'Sorting' : 'Arrays';
    variant =
      import.meta.env.DEV && sourceId in ARRAYS_SECOND_SOLUTION_SEEDS
        ? `1st Solution · ${wing} Depth`
        : `${wing} Depth`;
  } else if (sourceId in dynamicProgrammingDepthRooms) variant = 'Dynamic Programming Depth';
  else if (sourceId.startsWith('prep-design-') || sourceId === 'lru-cache-core')
    variant = 'Design Depth';
  else if (sourceId in remainingDepthRooms || ADDITIONAL_PRACTICE_DEPTH_ITEM_IDS.includes(sourceId))
    variant = 'Practice Depth';
  return {
    id: room.roomId,
    kind: 'problem',
    sceneId: 'problem',
    // The catalog title (the door passes it as `label`): one name per problem
    // on the header, the tab and the painting.
    name: label || room.canonicalName || itemId,
    variant,
    blurb: roomHookLine(room.turn),
    imageLogicalPath: asset.logicalPath,
    imageAssetKey: asset.assetKey,
    imageWidth: room.imageWidth ?? asset.imageWidth ?? 1672,
    imageHeight: room.imageHeight ?? asset.imageHeight ?? 941,
    imageUrl: asset.imageUrl,
    gifUrl: null,
    videoUrl: null,
  };
}

export function withAuthorBeastDepthScene(
  scene: MemoryRoomSceneSpec,
  itemId: string,
  roomId?: string,
): MemoryRoomSceneSpec {
  const sceneBook = withSceneBookMemoryRoom(scene, itemId, roomId);
  if (sceneBook !== scene) return sceneBook;
  const threeSumSecond = withThreeSumSecondSolutionScene(scene, itemId, roomId);
  if (threeSumSecond !== scene) return threeSumSecond;
  const familySecond = roomId ? localTwoSumFamilySecondSolutionDepthRoom(itemId) : null;
  const secondCandidate = roomId ? localArraysSecondSolutionDepthRoom(itemId) : null;
  const second =
    secondCandidate && (import.meta.env.DEV || isPublishedArraysDepthRoom(secondCandidate))
      ? secondCandidate
      : null;
  const match =
    familySecond && familySecond.roomId === roomId
      ? { sourceId: itemId, room: familySecond }
      : second && second.roomId === roomId
        ? { sourceId: itemId, room: second }
        : depthRoomFor(itemId);
  if (!match) return scene;
  const { room, sourceId } = match;
  const arraysCandidate = isArraysDepthItem(sourceId);
  const plateVerified =
    room === familySecond ||
    (arraysCandidate ? isPublishedArraysDepthRoom(room) : room.plateApproved);
  return {
    ...scene,
    ...(room.imageWidth != null ? { imageWidth: room.imageWidth } : {}),
    ...(room.imageHeight != null ? { imageHeight: room.imageHeight } : {}),
    grammar: 'v3.1',
    cueCodeLanguage: room.codeLanguage ?? 'go',
    verification: 'authored',
    status: plateVerified ? 'verified' : 'needs-review',
    plateAlignment: plateVerified ? 'aligned' : 'unknown',
    turn: roomHookLine(room.turn),
    characters: [
      {
        id: room.performer,
        role: 'anchor',
        mode: room.mode,
        action: room.action,
      },
      ...(room.supportingCharacters ?? []),
    ],
    facts: room.facts,
    hotspots: room.hotspots,
    probe: {
      ...room.probe,
      identity: `${scene.title || room.canonicalName} — ${room.mode}; ${room.probe.room}`,
    },
  };
}
