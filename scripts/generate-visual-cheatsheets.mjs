#!/usr/bin/env node
/**
 * Visual Diorama Cheatsheet Generator
 *
 * Generates vector printable cheatsheets for physical desk walls and notebooks.
 * Each cheatsheet encodes the 1:12 memory room floorplan, the non-negotiable
 * algorithmic invariant, character guide cue, and a direct walk link.
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const CHEATSHEET_ROOMS = {
  'two-pointers': {
    name: 'Two Pointers & Inward Staves',
    room: 'Two Pointers Hall',
    character: 'Ness',
    district: 'Lower Invariant Gates',
    invariant: 'left < right; if (nums[l] + nums[r] > target) right-- else left++',
    timeComplexity: 'O(N) time · O(1) space',
    cue: 'Balance Scale in center tilts. Too heavy: right sentinel steps inward. Too light: left sentinel steps right.',
    landmarks: ['Left Stave (l=0)', 'Center Balance Scale', 'Right Stave (r=N-1)'],
  },
  'sliding-window': {
    name: 'Sliding Window & Frame Boundaries',
    room: 'Conservatory of the Expanding Frame',
    character: 'Aria',
    district: 'Lakeside Glassworks',
    invariant: 'Expand right to add elements; contract left while condition is broken or to minimize length',
    timeComplexity: 'O(N) time · O(K) space',
    cue: 'Rectangular brass frame on oiled rails. Right edge stretches until window clouds; left edge pulls forward to clear it.',
    landmarks: ['Left Brass Slider', 'Visible Window Lens', 'Right Expand Lever'],
  },
  'monotonic-stack': {
    name: 'Monotonic Stack & Order Invariants',
    room: 'The Foundry of Ordered Staves',
    character: 'Kael',
    district: 'Iron Foundry Ward',
    invariant: 'Strict decreasing/increasing slope; arrival of element violating slope pops predecessors',
    timeComplexity: 'O(N) time · O(N) space',
    cue: 'Steep iron chute. When a towering rod arrives, all shorter preceding rods are cast into the crucible.',
    landmarks: ['Ingot Intake Hopper', 'Descending Iron Chute', 'Molten Crucible'],
  },
  'prefix-sum': {
    name: 'Prefix Sum & Cumulative Hashing',
    room: 'The Precalculated Archives',
    character: 'Vaughn',
    district: 'Central Ledger District',
    invariant: 'sum(i..j) = prefix[j] - prefix[i-1]; map.has(curr - k) detects target sum in O(1)',
    timeComplexity: 'O(N) time · O(N) space',
    cue: 'Stacked stone tablets. Vaughn measures height difference between two markers instead of recount.',
    landmarks: ['Cumulative Ledger Table', 'Difference Caliper', 'Stone Tablet Wall'],
  },
};

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Renders a high-resolution, print-ready SVG cheatsheet.
 */
export function renderCheatsheetSvg(key) {
  const data = CHEATSHEET_ROOMS[key];
  if (!data) throw new Error(`Unknown room key: ${key}`);
  const x = escapeXml;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#09090b" />
      <stop offset="100%" stop-color="#18181b" />
    </linearGradient>
    <linearGradient id="cyanGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#38bdf8" />
      <stop offset="100%" stop-color="#818cf8" />
    </linearGradient>
  </defs>

  <rect width="1200" height="800" fill="url(#bgGrad)" rx="16" />
  <rect x="24" y="24" width="1152" height="752" fill="none" stroke="#27272a" stroke-width="2" rx="12" />

  <!-- Header Banner -->
  <text x="60" y="80" fill="#38bdf8" font-family="system-ui, sans-serif" font-size="14" font-weight="700" letter-spacing="2">LINEARBITS · SPATIAL ALGORITHM MEMORY PALACE</text>
  <text x="60" y="130" fill="#ffffff" font-family="system-ui, sans-serif" font-size="36" font-weight="800">${x(data.name)}</text>
  <text x="60" y="165" fill="#a1a1aa" font-family="system-ui, sans-serif" font-size="18">Room: ${x(data.room)} · Guide: ${x(data.character)} (${x(data.district)})</text>

  <!-- Left Column: 1:12 Diorama Floorplan Diagram -->
  <g transform="translate(60, 210)">
    <rect width="520" height="380" fill="#111116" stroke="#38bdf8" stroke-width="1.5" rx="8" />
    <text x="20" y="36" fill="#38bdf8" font-family="system-ui, sans-serif" font-size="14" font-weight="700">1:12 DIORAMA ROOM FLOORPLAN</text>

    <!-- Room Blueprint Lines -->
    <rect x="40" y="70" width="440" height="270" fill="none" stroke="#27272a" stroke-width="1" stroke-dasharray="4,4" />
    
    <!-- Landmark Nodes -->
    <circle cx="100" cy="205" r="28" fill="#18181b" stroke="#38bdf8" stroke-width="2" />
    <text x="100" y="210" fill="#38bdf8" font-family="monospace" font-size="12" font-weight="bold" text-anchor="middle">L</text>
    <text x="100" y="255" fill="#a1a1aa" font-family="system-ui, sans-serif" font-size="11" text-anchor="middle">${x(data.landmarks[0])}</text>

    <circle cx="260" cy="140" r="34" fill="#18181b" stroke="#818cf8" stroke-width="2" />
    <text x="260" y="145" fill="#818cf8" font-family="monospace" font-size="12" font-weight="bold" text-anchor="middle">⚖</text>
    <text x="260" y="195" fill="#a1a1aa" font-family="system-ui, sans-serif" font-size="11" text-anchor="middle">${x(data.landmarks[1])}</text>

    <circle cx="420" cy="205" r="28" fill="#18181b" stroke="#38bdf8" stroke-width="2" />
    <text x="420" y="210" fill="#38bdf8" font-family="monospace" font-size="12" font-weight="bold" text-anchor="middle">R</text>
    <text x="420" y="255" fill="#a1a1aa" font-family="system-ui, sans-serif" font-size="11" text-anchor="middle">${x(data.landmarks[2])}</text>
  </g>

  <!-- Right Column: Mathematical Invariants & Cue -->
  <g transform="translate(620, 210)">
    <!-- Complexity Pill -->
    <rect width="200" height="32" fill="#18181b" stroke="#34d399" stroke-width="1" rx="16" />
    <text x="100" y="21" fill="#34d399" font-family="monospace" font-size="13" font-weight="bold" text-anchor="middle">${x(data.timeComplexity)}</text>

    <!-- Invariant Box -->
    <text x="0" y="70" fill="#38bdf8" font-family="system-ui, sans-serif" font-size="14" font-weight="700">CORE NON-NEGOTIABLE INVARIANT</text>
    <rect y="85" width="520" height="90" fill="#0c0d12" stroke="#27272a" stroke-width="1" rx="6" />
    <text x="20" y="135" fill="#34d399" font-family="monospace" font-size="13">${x(data.invariant)}</text>

    <!-- Spatial Cue -->
    <text x="0" y="215" fill="#38bdf8" font-family="system-ui, sans-serif" font-size="14" font-weight="700">SPATIAL MEMORY LOCI ANCHOR</text>
    <rect y="230" width="520" height="150" fill="#111116" stroke="#27272a" stroke-width="1" rx="6" />
    <text x="20" y="265" fill="#e4e4e7" font-family="system-ui, sans-serif" font-size="14" width="480">
      <tspan x="20" dy="0">${x(data.cue.slice(0, 60))}</tspan>
      <tspan x="20" dy="24">${x(data.cue.slice(60, 120))}</tspan>
      <tspan x="20" dy="24">${x(data.cue.slice(120))}</tspan>
    </text>
  </g>

  <!-- Footer Banner -->
  <g transform="translate(60, 630)">
    <rect width="1080" height="100" fill="#141419" stroke="#27272a" stroke-width="1" rx="8" />
    <text x="30" y="45" fill="#ffffff" font-family="system-ui, sans-serif" font-size="16" font-weight="700">Walk this 3D Room notes-away before your live interview:</text>
    <text x="30" y="75" fill="#38bdf8" font-family="monospace" font-size="15">https://linearbits.com/start?problem=${x(key)}&amp;ref=cheatsheet</text>
    
    <text x="1050" y="60" fill="#a1a1aa" font-family="system-ui, sans-serif" font-size="13" text-anchor="end">Printable Desk Sheet · LinearBits 100% Interview Guarantee</text>
  </g>
</svg>`;
}

/**
 * Generates all SVG cheatsheets into target folder.
 */
export function generateAllCheatsheets(outputDir) {
  mkdirSync(outputDir, { recursive: true });
  const generated = [];

  for (const key of Object.keys(CHEATSHEET_ROOMS)) {
    const svg = renderCheatsheetSvg(key);
    const dest = join(outputDir, `cheatsheet-${key}.svg`);
    writeFileSync(dest, svg, 'utf-8');
    generated.push(dest);
  }

  return generated;
}

// CLI entry point
if (process.argv[1]?.endsWith('generate-visual-cheatsheets.mjs')) {
  const targetDir = process.argv[2] || 'output/cheatsheets';
  const files = generateAllCheatsheets(targetDir);
  console.log(`Generated ${files.length} visual diorama cheatsheets in ${targetDir}`);
}
