#!/usr/bin/env node
/**
 * Draws the art for outbound email (backend/shared/mail) and rasterizes it.
 *
 * Every piece is authored here as SVG and written beside its raster under
 * public/assets/email/<version>/. The mail HTML references only the rasters:
 * Gmail, Outlook and most webmail strip inline <svg> and refuse SVG <img>
 * sources, so an SVG-only hero renders as an empty box for most recipients.
 * The SVGs ship too, as the reviewable source of each raster.
 *
 * v3 uses abstract learning and career illustrations with a progress-line band.
 * Optional guide avatars remain available to callers that request them.
 *
 * The versioned directory is served immutable with a cross-origin resource
 * policy (staticServing.mjs isEmailArt). Never redraw a file in place: bump
 * VERSION here and EmailArtVersion in backend/shared/mail/art.go together, so
 * mail already sitting in inboxes keeps the art it was sent with.
 *
 * The art carries no text: it is decoration, the copy lives in the HTML where
 * it can be read with images off, translated and searched.
 *
 * Run: npm run build:email-art
 */
import sharp from 'sharp';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = 'v5';
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = join(root, 'public', 'assets', 'email', VERSION);
const assetsDir = join(root, 'public', 'assets');
const castDir = join(assetsDir, 'city-cast');

// Brand palette — docs/brand/README.md, plus the og-image gold.
const C = {
  tile: '#061615',
  tile2: '#0b2522',
  deep: '#123b36',
  rail: '#1f5f57',
  ink: '#e5fff9',
  teal: '#4fd3c4',
  cyan: '#58d1c3',
  green: '#3ad07f',
  gold: '#f8d679',
  coral: '#ff9b85',
};

// Heroes render at 600x200 CSS pixels (heroWidth/heroHeight in
// backend/shared/mail/art.go), drawn at 2x.
const HERO_W = 1200;
const HERO_H = 400;
// Inline miniature diorama & illustration plates render at 520x292 CSS (16:9), drawn at 2x.
const SCENE_W = 1040;
const SCENE_H = 585;
// The skyline band closing every card: 600x64 CSS.
const BAND_W = 1200;
const BAND_H = 128;
// Signature avatars render at 56x56; nav icons at 20x20; capability tiles at
// 32x32. All drawn at 2x.
const AVATAR = 112;
const NAV = 40;
const ICON = 96;
// Image weight does not count toward Gmail's 102 KB clip, but every hero
// downloads on open over mobile data.
const MAX_HERO_BYTES = 160 * 1024;
const MAX_SCENE_BYTES = 160 * 1024;

/**
 * Portrait crops inside the 512px city-cast stills: a square above the baked
 * name plate, centred on the face. Same stills the guide picker shows.
 */
const CAST = {
  buffer: { x: 96, y: 14, s: 320 },
  bitty: { x: 96, y: 14, s: 320 },
  leo: { x: 96, y: 14, s: 320 },
  dex: { x: 76, y: 0, s: 360 },
  tya: { x: 96, y: 14, s: 320 },
  gigabyte: { x: 111, y: 100, s: 290 },
  bruno: { x: 96, y: 14, s: 320 },
  link: { x: 96, y: 14, s: 320 },
  h: { x: 96, y: 14, s: 320 },
  quest: { x: 96, y: 14, s: 320 },
  ness: { x: 96, y: 14, s: 320 },
};

const portraitCache = new Map();
/** The cropped portrait as a PNG data URI, for rasterizing. */
async function portraitData(id) {
  if (!portraitCache.has(id)) {
    const { x, y, s } = CAST[id];
    const png = await sharp(join(castDir, `${id}-512.webp`))
      .extract({ left: x, top: y, width: s, height: s })
      .resize(320, 320)
      .png()
      .toBuffer();
    portraitCache.set(id, `data:image/png;base64,${png.toString('base64')}`);
  }
  return portraitCache.get(id);
}

/**
 * A circular portrait. `href` is the reviewable source path in the shipped
 * SVG and a data URI when rasterizing; the crop is the same either way
 * because it happens in the nested viewBox, not in the file.
 */
function portrait(id, cx, cy, r, href, clipId) {
  const { x, y, s } = CAST[id];
  const raster = href.startsWith('data:');
  const inner = raster
    ? `<image href="${href}" x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" preserveAspectRatio="xMidYMid slice"/>`
    : `<svg x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" viewBox="${x} ${y} ${s} ${s}"><image href="${href}" width="512" height="512"/></svg>`;
  return `<clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
  <g clip-path="url(#${clipId})">${inner}</g>`;
}

async function portraitHref(id, raster) {
  return raster ? portraitData(id) : `../../city-cast/${id}-512.webp`;
}

/** The Sampled Line mark at 64 units, identical to public/brand-mark.svg. */
function markGroup(transform = '') {
  return `<g transform="${transform}">
    <rect width="64" height="64" rx="14" fill="${C.tile2}"/>
    <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="13.25" fill="none" stroke="${C.ink}" stroke-opacity="0.16" stroke-width="1.5"/>
    <line x1="8" y1="56" x2="56" y2="8" stroke="${C.ink}" stroke-width="6" stroke-linecap="round"/>
    <rect x="10" y="42" width="12" height="12" rx="1.5" fill="${C.teal}"/>
    <rect x="26" y="26" width="12" height="12" rx="1.5" fill="${C.green}"/>
    <rect x="42" y="10" width="12" height="12" rx="1.5" fill="${C.teal}"/>
  </g>`;
}

/** A rounded "bit" square, the building block of every motif. */
const bit = (x, y, s, fill, extra = '') =>
  `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${Math.round(s * 0.14)}" fill="${fill}" ${extra}/>`;

/**
 * The shared hero board: tile gradient, faint grid, two glows, a dim skyline
 * along the bottom and a run of bits climbing the 45° line on the right — the
 * mark's idea at banner scale.
 */
function heroFrame(accent, body, { climb = 7 } = {}) {
  const bits = [];
  for (let i = 7 - climb; i < 7; i += 1) {
    const x = 900 + i * 40;
    const y = 300 - i * 40;
    const fill = i % 2 === 0 ? C.teal : C.green;
    bits.push(
      `<rect x="${x}" y="${y}" width="20" height="20" rx="3" fill="${fill}" opacity="${(0.12 + i * 0.04).toFixed(3)}"/>`,
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${HERO_W}" height="${HERO_H}" viewBox="0 0 ${HERO_W} ${HERO_H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="${HERO_W}" y2="${HERO_H}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${C.deep}"/>
      <stop offset="0.55" stop-color="${C.tile}"/>
      <stop offset="1" stop-color="${C.tile2}"/>
    </linearGradient>
    <radialGradient id="glowA" cx="600" cy="190" r="340" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.30"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowB" cx="160" cy="20" r="300" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${C.cyan}" stop-opacity="0.18"/>
      <stop offset="1" stop-color="${C.cyan}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="fade" x1="0" y1="250" x2="0" y2="400" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${C.tile}" stop-opacity="0"/>
      <stop offset="1" stop-color="${C.tile}" stop-opacity="0.55"/>
    </linearGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M40 0H0V40" fill="none" stroke="${C.ink}" stroke-opacity="0.05" stroke-width="1.5"/>
    </pattern>
    <filter id="soft" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
      <feGaussianBlur stdDeviation="10" result="b"/>
      <feColorMatrix in="b" type="matrix" values="0 0 0 0 0.31 0 0 0 0 0.83 0 0 0 0 0.77 0 0 0 0.45 0"/>
      <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="${HERO_W}" height="${HERO_H}" fill="url(#bg)"/>
  <rect width="${HERO_W}" height="${HERO_H}" fill="url(#grid)"/>
  <rect width="${HERO_W}" height="${HERO_H}" fill="url(#glowB)"/>
  <rect width="${HERO_W}" height="${HERO_H}" fill="url(#glowA)"/>
  <g opacity="0.7" transform="translate(0 ${HERO_H}) scale(1 0.62) translate(0 ${-HERO_H})"><path d="M0 380 L280 300 L480 330 L760 180 L1200 80" fill="none" stroke="#4fd3c4" stroke-width="3"/></g>
  <rect width="${HERO_W}" height="${HERO_H}" fill="url(#fade)"/>
  <line x1="880" y1="420" x2="1220" y2="80" stroke="${C.ink}" stroke-opacity="0.06" stroke-width="10" stroke-linecap="round"/>
  ${bits.join('\n  ')}
  ${body}
</svg>`;
}

/** A motif centred on the board, glowing. */
const centred = (motif, scale = 0.92) =>
  `<g filter="url(#soft)" transform="translate(600 196) scale(${scale}) translate(-600 -200)">${motif}</g>`;

/**
 * A cast member in a ringed medallion on the left and the motif on the right:
 * the character is the guide, the motif is what the mail is about.
 */
function duo(id, href, accent, motif) {
  const cx = 372;
  const cy = 196;
  return `<circle cx="${cx}" cy="${cy}" r="164" fill="${accent}" opacity="0.10"/>
  <circle cx="${cx}" cy="${cy}" r="146" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="3" stroke-dasharray="4 12"/>
  <circle cx="${cx}" cy="${cy}" r="124" fill="${C.tile2}"/>
  ${portrait(id, cx, cy, 116, href, `face-${id}`)}
  <circle cx="${cx}" cy="${cy}" r="119" fill="none" stroke="${C.ink}" stroke-width="7"/>
  <circle cx="${cx}" cy="${cy}" r="126" fill="none" stroke="${accent}" stroke-width="4"/>
  ${bit(cx + 78, cy - 118, 34, C.green, `stroke="${C.tile}" stroke-width="5"`)}
  ${bit(cx - 128, cy + 96, 20, C.gold)}
  <g filter="url(#soft)" transform="translate(${816} 192) scale(0.86) translate(-600 -200)">${motif}</g>`;
}

// Motifs, each drawn around (600, 200) on the 1200x400 board.
const motifs = {
  // Shield with a keyhole, ringed by orbiting bits.
  security: `<circle cx="600" cy="200" r="132" fill="none" stroke="${C.teal}" stroke-opacity="0.25" stroke-width="3" stroke-dasharray="6 14"/>
      <path d="M600 92 L686 124 V200 C686 256 650 292 600 312 C550 292 514 256 514 200 V124 Z" fill="${C.tile2}" stroke="${C.ink}" stroke-width="8" stroke-linejoin="round"/>
      <path d="M600 116 L664 140 V200 C664 244 638 272 600 290 Z" fill="${C.teal}" opacity="0.22"/>
      <circle cx="600" cy="186" r="22" fill="${C.green}"/>
      <path d="M590 200 H610 L616 246 H584 Z" fill="${C.green}"/>
      ${bit(452, 112, 22, C.teal)}${bit(726, 252, 22, C.teal)}${bit(722, 108, 16, C.gold)}`,
  // Six code slots with a blinking cursor in the fourth.
  code: (() => {
    const slots = [];
    for (let i = 0; i < 6; i += 1) {
      const x = 393 + i * 72;
      slots.push(
        `<rect x="${x}" y="150" width="58" height="100" rx="14" fill="${C.tile2}" stroke="${i === 3 ? C.green : C.ink}" stroke-opacity="${i === 3 ? 1 : 0.35}" stroke-width="4"/>`,
      );
      if (i < 3) slots.push(`<circle cx="${x + 29}" cy="200" r="12" fill="${C.teal}"/>`);
      if (i === 3)
        slots.push(`<rect x="${x + 26}" y="174" width="6" height="52" rx="3" fill="${C.green}"/>`);
    }
    return `${slots.join('')}<rect x="560" y="276" width="80" height="8" rx="4" fill="${C.ink}" opacity="0.25"/>`;
  })(),
  // Bits climbing the 45° line into a lit doorway: the first memory room.
  doorway: `<line x1="430" y1="330" x2="610" y2="150" stroke="${C.ink}" stroke-width="10" stroke-linecap="round"/>
      ${bit(426, 294, 36, C.teal)}${bit(486, 234, 36, C.green)}${bit(546, 174, 36, C.teal)}
      <path d="M650 320 V150 C650 112 680 86 716 86 C752 86 782 112 782 150 V320 Z" fill="${C.tile2}" stroke="${C.ink}" stroke-width="8"/>
      <path d="M672 320 V156 C672 128 692 108 716 108 C740 108 760 128 760 156 V320 Z" fill="${C.gold}" opacity="0.9"/>
      <circle cx="744" cy="232" r="6" fill="${C.tile}"/>
      <path d="M640 324 H800" stroke="${C.ink}" stroke-width="8" stroke-linecap="round"/>
      <path d="M820 112 l8 -18 l8 18 l18 8 l-18 8 l-8 18 l-8 -18 l-18 -8 Z" fill="${C.gold}"/>`,
  // A gift box built from bits, tied with a gold ribbon.
  gift: `<rect x="500" y="170" width="200" height="140" rx="16" fill="${C.tile2}" stroke="${C.ink}" stroke-width="8"/>
      <rect x="484" y="132" width="232" height="52" rx="14" fill="${C.teal}" stroke="${C.ink}" stroke-width="8"/>
      <rect x="586" y="132" width="28" height="178" fill="${C.gold}"/>
      <path d="M600 132 C560 80 520 96 540 124 C552 140 580 136 600 132 Z" fill="none" stroke="${C.gold}" stroke-width="10" stroke-linejoin="round"/>
      <path d="M600 132 C640 80 680 96 660 124 C648 140 620 136 600 132 Z" fill="none" stroke="${C.gold}" stroke-width="10" stroke-linejoin="round"/>
      ${bit(520, 210, 26, C.green)}${bit(654, 250, 26, C.green)}
      ${bit(420, 110, 18, C.gold, 'opacity="0.7"')}${bit(760, 96, 22, C.teal)}${bit(780, 270, 16, C.gold)}`,
  // A card with chip and stripe, and a confirmation badge.
  billing: `<rect x="440" y="110" width="290" height="180" rx="22" fill="${C.tile2}" stroke="${C.ink}" stroke-width="8"/>
      <rect x="440" y="150" width="290" height="30" fill="${C.teal}" opacity="0.55"/>
      <rect x="470" y="206" width="54" height="40" rx="8" fill="${C.gold}"/>
      <rect x="548" y="214" width="120" height="10" rx="5" fill="${C.ink}" opacity="0.4"/>
      <rect x="548" y="234" width="80" height="10" rx="5" fill="${C.ink}" opacity="0.25"/>
      <circle cx="736" cy="276" r="46" fill="${C.green}" stroke="${C.tile}" stroke-width="8"/>
      <path d="M714 276 l16 16 l28 -30" fill="none" stroke="${C.tile}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,
  // A warning triangle over a card: payment needs attention.
  alert: `<rect x="470" y="132" width="260" height="164" rx="22" fill="${C.tile2}" stroke="${C.ink}" stroke-opacity="0.6" stroke-width="8"/>
      <rect x="470" y="168" width="260" height="28" fill="${C.ink}" opacity="0.18"/>
      <rect x="498" y="224" width="50" height="36" rx="8" fill="${C.ink}" opacity="0.3"/>
      <path d="M700 168 L770 290 H630 Z" fill="${C.gold}" stroke="${C.tile}" stroke-width="8" stroke-linejoin="round"/>
      <rect x="694" y="206" width="12" height="44" rx="6" fill="${C.tile}"/>
      <circle cx="700" cy="268" r="7" fill="${C.tile}"/>`,
  // A briefcase inside a radar ring of matches.
  jobs: `<circle cx="600" cy="208" r="150" fill="none" stroke="${C.green}" stroke-opacity="0.18" stroke-width="3"/>
      <circle cx="600" cy="208" r="104" fill="none" stroke="${C.green}" stroke-opacity="0.28" stroke-width="3"/>
      <rect x="520" y="160" width="160" height="116" rx="18" fill="${C.tile2}" stroke="${C.ink}" stroke-width="8"/>
      <path d="M570 160 V140 C570 130 578 122 588 122 H612 C622 122 630 130 630 140 V160" fill="none" stroke="${C.ink}" stroke-width="8"/>
      <rect x="520" y="202" width="160" height="10" fill="${C.teal}" opacity="0.6"/>
      <rect x="588" y="196" width="24" height="22" rx="4" fill="${C.gold}"/>
      ${bit(706, 98, 24, C.green)}${bit(452, 284, 20, C.teal)}${bit(744, 270, 16, C.teal)}`,
  // Three stacked result cards, the top one scored.
  digest: `<rect x="480" y="178" width="270" height="110" rx="18" fill="${C.tile2}" stroke="${C.ink}" stroke-opacity="0.3" stroke-width="6"/>
      <rect x="465" y="150" width="270" height="110" rx="18" fill="${C.tile2}" stroke="${C.ink}" stroke-opacity="0.55" stroke-width="6"/>
      <rect x="450" y="120" width="270" height="110" rx="18" fill="${C.tile2}" stroke="${C.ink}" stroke-width="8"/>
      <rect x="478" y="150" width="140" height="14" rx="7" fill="${C.ink}" opacity="0.8"/>
      <rect x="478" y="178" width="96" height="10" rx="5" fill="${C.ink}" opacity="0.35"/>
      <rect x="640" y="146" width="56" height="28" rx="14" fill="${C.green}"/>
      ${bit(770, 118, 22, C.teal)}${bit(406, 260, 18, C.green)}`,
  // Two speech bubbles in conversation.
  support: `<path d="M456 110 H636 C652 110 664 122 664 138 V214 C664 230 652 242 636 242 H520 L484 274 V242 H456 C440 242 428 230 428 214 V138 C428 122 440 110 456 110 Z" fill="${C.tile2}" stroke="${C.ink}" stroke-width="8" stroke-linejoin="round"/>
      <rect x="460" y="150" width="150" height="12" rx="6" fill="${C.ink}" opacity="0.7"/>
      <rect x="460" y="176" width="110" height="12" rx="6" fill="${C.ink}" opacity="0.35"/>
      <path d="M600 178 H744 C760 178 772 190 772 206 V262 C772 278 760 290 744 290 H732 V318 L700 290 H600 C584 290 572 278 572 262 V206 C572 190 584 178 600 178 Z" fill="${C.teal}" stroke="${C.tile}" stroke-width="8" stroke-linejoin="round"/>
      <circle cx="634" cy="234" r="9" fill="${C.tile}"/><circle cx="672" cy="234" r="9" fill="${C.tile}"/><circle cx="710" cy="234" r="9" fill="${C.tile}"/>`,
  // A month grid with one day lit, and a clock.
  calendar: (() => {
    const cells = [];
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        const lit = r === 1 && c === 2;
        cells.push(
          `<rect x="${478 + c * 40}" y="${170 + r * 36}" width="28" height="24" rx="5" fill="${lit ? C.green : C.ink}" opacity="${lit ? 1 : 0.22}"/>`,
        );
      }
    }
    return `<rect x="456" y="104" width="240" height="210" rx="22" fill="${C.tile2}" stroke="${C.ink}" stroke-width="8"/>
      <rect x="456" y="104" width="240" height="46" rx="22" fill="${C.teal}"/>
      <rect x="456" y="128" width="240" height="22" fill="${C.teal}"/>
      <rect x="506" y="86" width="12" height="40" rx="6" fill="${C.ink}"/><rect x="634" y="86" width="12" height="40" rx="6" fill="${C.ink}"/>
      ${cells.join('')}
      <circle cx="728" cy="282" r="50" fill="${C.tile}" stroke="${C.gold}" stroke-width="8"/>
      <path d="M728 252 V282 L748 296" fill="none" stroke="${C.gold}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`;
  })(),
  // A recall graph: nodes lighting up along a path, the review loop.
  graph: `<path d="M440 280 L530 200 L620 236 L710 138 L780 170" fill="none" stroke="${C.ink}" stroke-opacity="0.5" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M530 200 L560 112 M620 236 L640 312" fill="none" stroke="${C.ink}" stroke-opacity="0.25" stroke-width="5" stroke-linecap="round"/>
      <circle cx="440" cy="280" r="22" fill="${C.teal}"/>
      <circle cx="530" cy="200" r="26" fill="${C.green}"/>
      <circle cx="620" cy="236" r="22" fill="${C.teal}"/>
      <circle cx="710" cy="138" r="30" fill="${C.gold}"/>
      <circle cx="780" cy="170" r="16" fill="${C.ink}" opacity="0.5"/>
      <circle cx="560" cy="112" r="14" fill="${C.ink}" opacity="0.35"/>
      <circle cx="640" cy="312" r="14" fill="${C.ink}" opacity="0.35"/>
      <circle cx="710" cy="138" r="48" fill="none" stroke="${C.gold}" stroke-opacity="0.45" stroke-width="4"/>`,
  // Bars rising along the 45° line, topped by a streak flame.
  progress: (() => {
    const heights = [56, 92, 128, 164, 200];
    const bars = heights.map(
      (h, i) =>
        `<rect x="${456 + i * 62}" y="${316 - h}" width="42" height="${h}" rx="10" fill="${i === 4 ? C.green : C.teal}" opacity="${(0.45 + i * 0.13).toFixed(2)}"/>`,
    );
    return `${bars.join('')}
      <path d="M444 326 H764" stroke="${C.ink}" stroke-width="6" stroke-linecap="round" opacity="0.6"/>
      <path d="M792 70 C808 96 836 112 834 146 C832 170 814 186 792 186 C770 186 752 170 752 148 C752 128 764 116 774 104 C774 120 782 128 790 128 C786 108 784 88 792 70 Z" fill="${C.gold}"/>
      <path d="M794 128 C804 140 814 148 812 162 C810 174 802 180 793 180 C784 180 776 172 777 162 C778 150 788 142 794 128 Z" fill="${C.coral}"/>`;
  })(),
  // Internal report: a small dashboard.
  report: `<rect x="430" y="104" width="340" height="208" rx="20" fill="${C.tile2}" stroke="${C.ink}" stroke-width="8"/>
      <rect x="456" y="130" width="90" height="56" rx="10" fill="${C.teal}" opacity="0.5"/>
      <rect x="556" y="130" width="90" height="56" rx="10" fill="${C.green}" opacity="0.5"/>
      <rect x="656" y="130" width="90" height="56" rx="10" fill="${C.gold}" opacity="0.5"/>
      <path d="M456 280 L520 246 L580 262 L650 214 L744 226" fill="none" stroke="${C.green}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
  // Interactive Interview Canvas / System Design whiteboard with connected architecture nodes and a live cursor.
  whiteboard: `<rect x="396" y="88" width="408" height="228" rx="24" fill="${C.tile2}" stroke="${C.ink}" stroke-width="7"/>
      <rect x="424" y="120" width="96" height="56" rx="12" fill="${C.deep}" stroke="${C.teal}" stroke-width="5"/>
      <rect x="552" y="120" width="96" height="56" rx="12" fill="${C.deep}" stroke="${C.green}" stroke-width="5"/>
      <rect x="680" y="120" width="96" height="56" rx="12" fill="${C.deep}" stroke="${C.gold}" stroke-width="5"/>
      <rect x="488" y="226" width="108" height="56" rx="12" fill="${C.deep}" stroke="${C.ink}" stroke-opacity="0.7" stroke-width="5"/>
      <rect x="636" y="226" width="108" height="56" rx="12" fill="${C.deep}" stroke="${C.teal}" stroke-width="5"/>
      <path d="M520 148 H552 M648 148 H680 M600 176 V202 H542 V226 M600 202 H690 V226" fill="none" stroke="${C.ink}" stroke-opacity="0.75" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="472" cy="148" r="10" fill="${C.teal}"/>
      <circle cx="600" cy="148" r="10" fill="${C.green}"/>
      <circle cx="728" cy="148" r="10" fill="${C.gold}"/>
      <path d="M744 246 L760 294 L772 274 L794 268 Z" fill="${C.green}" stroke="${C.tile}" stroke-width="4" stroke-linejoin="round"/>
      ${bit(354, 114, 20, C.teal)}${bit(828, 108, 22, C.gold)}${bit(820, 270, 18, C.green)}`,
  // Interactive Coding Challenge terminal window with syntax bars and complexity target pill.
  challenge: `<rect x="404" y="92" width="392" height="222" rx="22" fill="${C.tile2}" stroke="${C.ink}" stroke-width="7"/>
      <rect x="404" y="92" width="392" height="44" rx="22" fill="${C.deep}"/>
      <rect x="404" y="116" width="392" height="20" fill="${C.deep}"/>
      <circle cx="436" cy="114" r="7" fill="${C.coral}"/>
      <circle cx="460" cy="114" r="7" fill="${C.gold}"/>
      <circle cx="484" cy="114" r="7" fill="${C.green}"/>
      <rect x="438" y="162" width="110" height="14" rx="7" fill="${C.teal}"/>
      <rect x="562" y="162" width="76" height="14" rx="7" fill="${C.ink}" opacity="0.55"/>
      <rect x="466" y="194" width="154" height="14" rx="7" fill="${C.green}"/>
      <rect x="634" y="194" width="64" height="14" rx="7" fill="${C.gold}"/>
      <rect x="466" y="226" width="120" height="14" rx="7" fill="${C.ink}" opacity="0.45"/>
      <rect x="438" y="258" width="90" height="14" rx="7" fill="${C.teal}" opacity="0.7"/>
      <circle cx="754" cy="272" r="46" fill="${C.green}" stroke="${C.tile}" stroke-width="8"/>
      <path d="M740 254 L774 272 L740 290 Z" fill="${C.tile}"/>
      ${bit(360, 260, 20, C.gold)}${bit(816, 118, 20, C.teal)}`,
  // Memory Room glowing arched portal with stepping bits and spatial landmarks.
  memory: `<circle cx="600" cy="204" r="146" fill="none" stroke="${C.gold}" stroke-opacity="0.22" stroke-width="3" stroke-dasharray="6 14"/>
      <path d="M510 318 V164 C510 112 550 76 600 76 C650 76 690 112 690 164 V318 Z" fill="${C.tile2}" stroke="${C.ink}" stroke-width="8"/>
      <path d="M538 318 V170 C538 134 566 106 600 106 C634 106 662 134 662 170 V318 Z" fill="${C.gold}" opacity="0.88"/>
      <path d="M562 318 L592 214 H608 L638 318 Z" fill="${C.tile}" opacity="0.22"/>
      <path d="M446 318 H754" stroke="${C.ink}" stroke-width="8" stroke-linecap="round"/>
      ${bit(438, 250, 28, C.teal)}${bit(466, 198, 24, C.green)}${bit(724, 232, 26, C.teal)}
      <path d="M742 126 l8 -18 l8 18 l18 8 l-18 8 l-8 18 l-8 -18 l-18 -8 Z" fill="${C.gold}"/>`,
  // Problem Dojo concentric target rings with lightning bolt core.
  dojo: `<circle cx="600" cy="200" r="126" fill="${C.tile2}" stroke="${C.ink}" stroke-width="8"/>
      <circle cx="600" cy="200" r="88" fill="none" stroke="${C.teal}" stroke-width="7"/>
      <circle cx="600" cy="200" r="50" fill="${C.deep}" stroke="${C.green}" stroke-width="7"/>
      <path d="M610 144 L574 206 H602 L590 256 L628 192 H600 Z" fill="${C.gold}" stroke="${C.tile}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M600 54 V84 M600 316 V346 M454 200 H484 M716 200 H746" stroke="${C.ink}" stroke-opacity="0.55" stroke-width="6" stroke-linecap="round"/>
      ${bit(442, 102, 22, C.teal)}${bit(738, 276, 22, C.green)}`,
  // Milestone Celebration trophy cup with rising constellation stars and gold burst.
  milestone: `<circle cx="600" cy="196" r="138" fill="none" stroke="${C.gold}" stroke-opacity="0.26" stroke-width="3" stroke-dasharray="5 12"/>
      <path d="M528 112 H672 V174 C672 222 640 252 600 252 C560 252 528 222 528 174 Z" fill="${C.gold}" stroke="${C.ink}" stroke-width="8" stroke-linejoin="round"/>
      <path d="M528 134 H488 C488 182 504 204 532 204" fill="none" stroke="${C.ink}" stroke-width="8" stroke-linecap="round"/>
      <path d="M672 134 H712 C712 182 696 204 668 204" fill="none" stroke="${C.ink}" stroke-width="8" stroke-linecap="round"/>
      <rect x="586" y="252" width="28" height="38" fill="${C.teal}" stroke="${C.ink}" stroke-width="6"/>
      <rect x="544" y="290" width="112" height="24" rx="10" fill="${C.tile2}" stroke="${C.ink}" stroke-width="7"/>
      <path d="M600 148 l10 20 l22 3 l-16 15 l4 22 l-20 -11 l-20 11 l4 -22 l-16 -15 l22 -3 Z" fill="${C.tile}"/>
      ${bit(446, 102, 20, C.green)}${bit(738, 108, 22, C.teal)}${bit(754, 246, 18, C.gold)}`,
  // Pattern Similarity kinship constellation: one anchor problem unlocking connected twin nodes.
  similarity: `<circle cx="600" cy="200" r="144" fill="none" stroke="${C.teal}" stroke-opacity="0.24" stroke-width="3" stroke-dasharray="6 12"/>
      <path d="M600 200 L470 128 M600 200 L740 124 M600 200 L734 274 M600 200 L468 272" stroke="${C.teal}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="600" cy="200" r="46" fill="${C.gold}" stroke="${C.ink}" stroke-width="7"/>
      <circle cx="600" cy="200" r="16" fill="${C.tile}"/>
      <circle cx="470" cy="128" r="28" fill="${C.tile2}" stroke="${C.green}" stroke-width="6"/>
      <circle cx="740" cy="124" r="28" fill="${C.tile2}" stroke="${C.teal}" stroke-width="6"/>
      <circle cx="734" cy="274" r="28" fill="${C.tile2}" stroke="${C.green}" stroke-width="6"/>
      <circle cx="468" cy="272" r="28" fill="${C.tile2}" stroke="${C.teal}" stroke-width="6"/>
      <circle cx="470" cy="128" r="9" fill="${C.green}"/><circle cx="740" cy="124" r="9" fill="${C.teal}"/>
      <circle cx="734" cy="274" r="9" fill="${C.green}"/><circle cx="468" cy="272" r="9" fill="${C.teal}"/>`,
  // Three-frame step-by-step Visual Replay filmstrip with active highlight and play head.
  animation: `<rect x="380" y="114" width="136" height="172" rx="18" fill="${C.tile2}" stroke="${C.ink}" stroke-opacity="0.45" stroke-width="5"/>
      <rect x="532" y="96" width="144" height="208" rx="20" fill="${C.tile2}" stroke="${C.green}" stroke-width="7"/>
      <rect x="692" y="114" width="136" height="172" rx="18" fill="${C.tile2}" stroke="${C.ink}" stroke-opacity="0.45" stroke-width="5"/>
      <rect x="406" y="218" width="24" height="44" rx="5" fill="${C.teal}" opacity="0.5"/>
      <rect x="438" y="188" width="24" height="74" rx="5" fill="${C.teal}" opacity="0.7"/>
      <rect x="470" y="204" width="24" height="58" rx="5" fill="${C.teal}" opacity="0.5"/>
      <rect x="558" y="220" width="26" height="56" rx="6" fill="${C.teal}"/>
      <rect x="592" y="160" width="26" height="116" rx="6" fill="${C.gold}"/>
      <rect x="626" y="186" width="26" height="90" rx="6" fill="${C.green}"/>
      <rect x="718" y="228" width="24" height="34" rx="5" fill="${C.teal}" opacity="0.5"/>
      <rect x="750" y="198" width="24" height="64" rx="5" fill="${C.green}" opacity="0.75"/>
      <rect x="782" y="170" width="24" height="92" rx="5" fill="${C.gold}" opacity="0.8"/>
      <circle cx="604" cy="128" r="18" fill="${C.green}"/>
      <path d="M598 120 L614 128 L598 136 Z" fill="${C.tile}"/>`,
};

/**
 * One hero per kind of message. Security, codes and money stay
 * character-free on purpose: those mails are read for trust, not warmth.
 * The cast choice follows the city bible (bigOCityCast.ts): each character
 * appears where the structure they own is the point.
 */
const heroes = {
  security: { accent: C.teal, motif: 'security' },
  code: { accent: C.green, motif: 'code' },
  billing: { accent: C.teal, motif: 'billing' },
  alert: { accent: C.gold, motif: 'alert' },
  report: { accent: C.cyan, motif: 'report' },
  welcome: { accent: C.gold, motif: 'doorway' },
  gift: { accent: C.gold, motif: 'gift' },
  jobs: { accent: C.green, motif: 'jobs' },
  digest: { accent: C.teal, motif: 'digest' },
  support: { accent: C.cyan, motif: 'support' },
  calendar: { accent: C.green, motif: 'calendar' },
  learn: { accent: C.teal, motif: 'graph' },
  progress: { accent: C.green, motif: 'progress' },
  whiteboard: { accent: C.green, motif: 'whiteboard' },
  challenge: { accent: C.gold, motif: 'challenge' },
  memory: { accent: C.gold, motif: 'memory' },
  dojo: { accent: C.coral, motif: 'dojo' },
  milestone: { accent: C.gold, motif: 'milestone' },
  similarity: { accent: C.teal, motif: 'similarity', cast: 'dex' },
  animation: { accent: C.green, motif: 'animation', cast: 'leo' },
};

async function drawCharactersHero(raster) {
  const [leoHref, nessHref, brunoHref] = await Promise.all([
    portraitHref('leo', raster),
    portraitHref('ness', raster),
    portraitHref('bruno', raster),
  ]);
  const medallion = (id, href, cx, cy, r, ringColor) => `
    <circle cx="${cx}" cy="${cy}" r="${r + 16}" fill="${ringColor}" opacity="0.12"/>
    <circle cx="${cx}" cy="${cy}" r="${r + 6}" fill="${C.tile2}"/>
    ${portrait(id, cx, cy, r, href, `cast-${id}`)}
    <circle cx="${cx}" cy="${cy}" r="${r + 2}" fill="none" stroke="${C.ink}" stroke-width="5"/>
    <circle cx="${cx}" cy="${cy}" r="${r + 7}" fill="none" stroke="${ringColor}" stroke-width="3.5"/>`;
  return heroFrame(
    C.gold,
    `${medallion('leo', leoHref, 360, 204, 92, C.teal)}
     ${medallion('ness', nessHref, 600, 192, 112, C.gold)}
     ${medallion('bruno', brunoHref, 840, 204, 92, C.green)}
     ${bit(228, 110, 22, C.teal)}${bit(948, 266, 22, C.gold)}`,
    { climb: 4 },
  );
}

/**
 * Framed hero banner cropped from an authentic handcrafted LinearBits miniature
 * diorama still, blended cleanly into the dark brand frame.
 */
async function drawRoomDioramaHero(raster) {
  const rel = 'landing/two-sum-sorted-room-1536.webp';
  let href = `../../${rel}`;
  if (raster) {
    const buf = await sharp(join(assetsDir, rel))
      .resize(HERO_W, HERO_H, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
    href = `data:image/jpeg;base64,${buf.toString('base64')}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${HERO_W}" height="${HERO_H}" viewBox="0 0 ${HERO_W} ${HERO_H}">
  <defs>
    <linearGradient id="v" x1="0" y1="0" x2="0" y2="${HERO_H}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${C.tile}" stop-opacity="0.22"/>
      <stop offset="0.6" stop-color="${C.tile}" stop-opacity="0.06"/>
      <stop offset="1" stop-color="${C.tile}" stop-opacity="0.62"/>
    </linearGradient>
  </defs>
  <rect width="${HERO_W}" height="${HERO_H}" fill="${C.tile}"/>
  <image href="${href}" x="0" y="0" width="${HERO_W}" height="${HERO_H}" preserveAspectRatio="xMidYMid slice"/>
  <rect width="${HERO_W}" height="${HERO_H}" fill="url(#v)"/>
</svg>`;
}

/**
 * Inline 16:9 handcrafted illustration & diorama scene plates embedded inside
 * Memory Room, Pattern Similarity, Character Guide, and Visual Animation emails.
 */
const scenes = {
  'two-sum-room': { file: 'landing/two-sum-sorted-room-1536.webp', bg: C.tile, fit: 'cover' },
  'linked-list-cycle': {
    file: 'two-pointer-memory-class/linked-list-cycle.webp',
    bg: C.tile,
    fit: 'cover',
  },
  'trap-rain-water': {
    file: 'two-pointer-memory-class/prep-arrays-trap-rain-water.webp',
    bg: C.tile,
    fit: 'cover',
  },
  'lca-tree': { file: 'scene-book/binary-lca-two-reports-meet.webp', bg: C.tile, fit: 'cover' },
  'sliding-window': {
    file: 'onboarding/goal-curious-sliding-window.webp',
    bg: '#f7faf9',
    fit: 'contain',
  },
  'morris-inorder': {
    file: 'memory-language/guide/morris-inorder-v1.webp',
    bg: C.tile,
    fit: 'cover',
  },
  'complexity-logn': {
    file: 'complexity-stairs/professor-quest-o-log-n-leaps.webp',
    bg: '#f4f2ee',
    fit: 'cover',
  },
  'bfs-gigabyte': { file: 'landing/hero-bfs-gigabyte.jpg', bg: C.tile, fit: 'cover' },
};

async function buildScenePlate(key, cfg) {
  const srcPath = join(assetsDir, cfg.file);
  const outJpg = join(outDir, `scene-${key}.jpg`);
  const outSvg = join(outDir, `scene-${key}.svg`);
  const img = sharp(srcPath).resize(SCENE_W, SCENE_H, {
    fit: cfg.fit,
    background: cfg.bg,
    position: 'centre',
  });
  await img.flatten({ background: cfg.bg }).jpeg({ quality: 82, mozjpeg: true }).toFile(outJpg);
  const { size } = statSync(outJpg);
  if (size > MAX_SCENE_BYTES) {
    throw new Error(
      `scene-${key}.jpg is ${(size / 1024).toFixed(0)} KiB; limit is ${MAX_SCENE_BYTES / 1024} KiB`,
    );
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SCENE_W}" height="${SCENE_H}" viewBox="0 0 ${SCENE_W} ${SCENE_H}">
  <rect width="${SCENE_W}" height="${SCENE_H}" fill="${cfg.bg}"/>
  <image href="../../${cfg.file}" width="${SCENE_W}" height="${SCENE_H}" preserveAspectRatio="${cfg.fit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice'}"/>
</svg>\n`;
  writeFileSync(outSvg, svg);
  return size;
}

async function drawHero(key, raster) {
  const h = heroes[key];
  if (!h.cast) return heroFrame(h.accent, centred(motifs[h.motif]));
  const href = await portraitHref(h.cast, raster);
  return heroFrame(h.accent, duo(h.cast, href, h.accent, motifs[h.motif]), { climb: 4 });
}

// The default hero: the mark, large, haloed — no character, no motif.
async function drawUpdateHero() {
  return heroFrame(
    C.teal,
    centred(
      `<circle cx="600" cy="200" r="120" fill="none" stroke="${C.teal}" stroke-opacity="0.22" stroke-width="3"/>
      ${markGroup('translate(520 120) scale(2.5)')}`,
      0.9,
    ),
  );
}

/** The skyline band that closes every customer card. */
function band() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${BAND_W}" height="${BAND_H}" viewBox="0 0 ${BAND_W} ${BAND_H}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="${BAND_H}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${C.tile2}"/>
      <stop offset="1" stop-color="${C.tile}"/>
    </linearGradient>
    <radialGradient id="moon" cx="1080" cy="18" r="160" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${C.gold}" stop-opacity="0.16"/>
      <stop offset="1" stop-color="${C.gold}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${BAND_W}" height="${BAND_H}" fill="url(#sky)"/>
  <rect width="${BAND_W}" height="${BAND_H}" fill="url(#moon)"/>
  <g transform="translate(0 ${BAND_H - 6}) scale(1 0.62) translate(0 ${-BAND_H})"><path d="M100 90 H370 L430 45 H760 L820 20 H1100" fill="none" stroke="#4fd3c4" stroke-width="4"/><circle cx="430" cy="45" r="9" fill="#3ad07f"/><circle cx="820" cy="20" r="9" fill="#f8d679"/></g>
  <rect x="0" y="${BAND_H - 6}" width="${BAND_W}" height="6" fill="${C.tile}"/>
  <rect x="0" y="${BAND_H - 6}" width="400" height="2" fill="${C.teal}" opacity="0.5"/>
  <rect x="400" y="${BAND_H - 6}" width="400" height="2" fill="${C.green}" opacity="0.5"/>
  <rect x="800" y="${BAND_H - 6}" width="400" height="2" fill="${C.teal}" opacity="0.5"/>
</svg>`;
}

/** A signature avatar: the portrait in the medallion ring, transparent outside. */
async function avatar(id, raster) {
  const href = await portraitHref(id, raster);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${AVATAR}" height="${AVATAR}" viewBox="0 0 112 112">
  <circle cx="56" cy="56" r="56" fill="${C.teal}"/>
  <circle cx="56" cy="56" r="52" fill="${C.tile2}"/>
  ${portrait(id, 56, 56, 50, href, `face-${id}`)}
</svg>`;
}

/** The team signature avatar: the mark on a teal ring, matching the cast. */
const teamAvatar =
  () => `<svg xmlns="http://www.w3.org/2000/svg" width="${AVATAR}" height="${AVATAR}" viewBox="0 0 112 112">
  <circle cx="56" cy="56" r="56" fill="${C.teal}"/>
  <circle cx="56" cy="56" r="52" fill="${C.tile2}"/>
  ${markGroup('translate(28 28) scale(0.875)')}
</svg>`;

/** Icon tile: rounded square in the brand tile with a line-art glyph. */
function iconFrame(accent, glyph) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON}" height="${ICON}" viewBox="0 0 48 48">
  <defs><linearGradient id="t" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${C.deep}"/><stop offset="1" stop-color="${C.tile}"/></linearGradient></defs>
  <rect width="48" height="48" rx="12" fill="url(#t)"/>
  <rect x="0.5" y="0.5" width="47" height="47" rx="11.5" fill="none" stroke="${accent}" stroke-opacity="0.55"/>
  <g fill="none" stroke="${C.ink}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>
</svg>`;
}

const glyphs = {
  rooms: `<path d="M16 36 V20 a8 8 0 0 1 16 0 V36"/><path d="M12 36 H36"/><path d="M19 36 V21 a5 5 0 0 1 10 0 V36" fill="${C.gold}" stroke="none"/><circle cx="26.5" cy="29" r="1.2" fill="${C.tile}" stroke="none"/>`,
  replay: `<path d="M12 34 V26 M18 34 V20 M24 34 V28 M30 34 V16" stroke="${C.teal}"/><path d="M31 25 L39 30 L31 35 Z" fill="${C.green}" stroke="${C.green}"/>`,
  sandbox: `<path d="M18 16 L10 24 L18 32"/><path d="M30 16 L38 24 L30 32"/><path d="M27 13 L21 35" stroke="${C.green}"/>`,
  review: `<path d="M34 18 a12 12 0 1 0 2.5 9"/><path d="M35 11 V18 H28"/><circle cx="24" cy="24" r="3.2" fill="${C.green}" stroke="none"/>`,
  debug: `<path d="M18 15 H36 M18 24 H32 M18 33 H36" stroke-opacity="0.55"/><path d="M10 21 L14 24 L10 27" stroke="${C.gold}"/><path d="M18 24 H32" stroke="${C.gold}"/>`,
  city: `<path d="M10 36 H38"/><path d="M13 36 V24 H19 V36 M21 36 V14 H27 V36 M29 36 V20 H35 V36"/><rect x="23" y="17" width="2" height="2" fill="${C.gold}" stroke="none"/><rect x="31" y="23" width="2" height="2" fill="${C.teal}" stroke="none"/>`,
  interview: `<rect x="10" y="12" width="28" height="22" rx="3"/><path d="M18 38 H30 M24 34 V38"/><circle cx="17" cy="22" r="2.5" fill="${C.teal}" stroke="none"/><circle cx="31" cy="20" r="2.5" fill="${C.green}" stroke="none"/><circle cx="25" cy="28" r="2.5" fill="${C.gold}" stroke="none"/><path d="M17 22 L25 28 L31 20" stroke-width="1.6" stroke-opacity="0.6"/>`,
  dojo: `<circle cx="24" cy="24" r="12"/><circle cx="24" cy="24" r="5" stroke="${C.gold}"/><path d="M24 8 V14 M24 34 V40 M8 24 H14 M34 24 H40" stroke-opacity="0.6"/>`,
  jobs: `<rect x="11" y="18" width="26" height="18" rx="3"/><path d="M19 18 V15 a2 2 0 0 1 2 -2 H27 a2 2 0 0 1 2 2 V18"/><path d="M11 26 H37" stroke="${C.teal}"/><rect x="22" y="24" width="4" height="4" fill="${C.gold}" stroke="none"/>`,
  help: `<circle cx="24" cy="24" r="13"/><path d="M19.5 20 a4.5 4.5 0 1 1 6.5 4 c-1.4 .8 -2 1.6 -2 3" stroke="${C.teal}"/><circle cx="24" cy="31.5" r="1.5" fill="${C.gold}" stroke="none"/>`,
};

const icons = {
  'cap-rooms': [C.gold, glyphs.rooms],
  'cap-replay': [C.teal, glyphs.replay],
  'cap-sandbox': [C.green, glyphs.sandbox],
  'cap-review': [C.cyan, glyphs.review],
  'cap-debug': [C.gold, glyphs.debug],
  'cap-city': [C.teal, glyphs.city],
  'cap-interview': [C.green, glyphs.interview],
  'cap-dojo': [C.gold, glyphs.dojo],
  // The footer's app dock: where each link lands in the product.
  'nav-learn': [C.teal, glyphs.review],
  'nav-city': [C.gold, glyphs.city],
  'nav-practice': [C.green, glyphs.sandbox],
  'nav-jobs': [C.green, glyphs.jobs],
  'nav-help': [C.cyan, glyphs.help],
};

/** The brand mark alone, for the email header. */
const mark = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64">${markGroup()}</svg>`;

async function rasterize(
  name,
  sourceSvg,
  rasterSvg,
  width,
  height,
  { maxBytes, jpeg = false } = {},
) {
  writeFileSync(join(outDir, `${name}.svg`), `${sourceSvg.trim()}\n`);
  const ext = jpeg ? 'jpg' : 'png';
  const out = join(outDir, `${name}.${ext}`);
  const img = sharp(Buffer.from(rasterSvg), { density: 144 }).resize(width, height, {
    fit: 'fill',
  });
  if (jpeg) {
    await img
      .flatten({ background: C.tile })
      .jpeg({ quality: 84, mozjpeg: true, chromaSubsampling: '4:4:4' })
      .toFile(out);
  } else {
    await img.png({ compressionLevel: 9, effort: 10, palette: width > 200 }).toFile(out);
  }
  const { size } = statSync(out);
  if (maxBytes && size > maxBytes) {
    throw new Error(
      `${name}.${ext} is ${(size / 1024).toFixed(0)} KiB; limit is ${maxBytes / 1024} KiB`,
    );
  }
  return size;
}

mkdirSync(outDir, { recursive: true });
let total = 0;
for (const key of Object.keys(heroes)) {
  total += await rasterize(
    `hero-${key}`,
    await drawHero(key, false),
    await drawHero(key, true),
    HERO_W,
    HERO_H,
    {
      maxBytes: MAX_HERO_BYTES,
      jpeg: true,
    },
  );
}
const update = await drawUpdateHero();
total += await rasterize('hero-update', update, update, HERO_W, HERO_H, {
  maxBytes: MAX_HERO_BYTES,
  jpeg: true,
});
total += await rasterize(
  'hero-characters',
  await drawCharactersHero(false),
  await drawCharactersHero(true),
  HERO_W,
  HERO_H,
  { maxBytes: MAX_HERO_BYTES, jpeg: true },
);
total += await rasterize(
  'hero-room',
  await drawRoomDioramaHero(false),
  await drawRoomDioramaHero(true),
  HERO_W,
  HERO_H,
  { maxBytes: MAX_HERO_BYTES, jpeg: true },
);
for (const [key, cfg] of Object.entries(scenes)) {
  total += await buildScenePlate(key, cfg);
}
const avatars = [
  'buffer',
  'bitty',
  'leo',
  'link',
  'tya',
  'gigabyte',
  'bruno',
  'dex',
  'quest',
  'ness',
  'h',
];
for (const id of avatars) {
  total += await rasterize(
    `avatar-${id}`,
    await avatar(id, false),
    await avatar(id, true),
    AVATAR,
    AVATAR,
    { maxBytes: 40 * 1024 },
  );
}
total += await rasterize('avatar-team', teamAvatar(), teamAvatar(), AVATAR, AVATAR, {
  maxBytes: 16 * 1024,
});
total += await rasterize('band-city', band(), band(), BAND_W, BAND_H, { maxBytes: 60 * 1024 });
for (const [key, [accent, glyph]] of Object.entries(icons)) {
  const size = key.startsWith('nav-') ? NAV : ICON;
  const svg = iconFrame(accent, glyph);
  total += await rasterize(key, svg, svg, size, size, { maxBytes: 24 * 1024 });
}
total += await rasterize('mark', mark(), mark(), 128, 128, { maxBytes: 16 * 1024 });
console.log(
  `email art ${VERSION}: ${Object.keys(heroes).length + 3} heroes, ${Object.keys(scenes).length} scenes, ${avatars.length + 1} avatars, band, ${Object.keys(icons).length} icons, mark (${(total / 1024).toFixed(0)} KiB)`,
);
