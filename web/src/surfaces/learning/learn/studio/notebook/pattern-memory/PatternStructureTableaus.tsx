import type { ReactNode } from 'react';

export function renderStructureTableau({
  sceneId,
  arrowId,
  glowId,
}: {
  sceneId: string;
  arrowId: string;
  glowId: string;
}): ReactNode {
  const arrow = `url(#${arrowId})`;
  const glow = `url(#${glowId})`;
  switch (sceneId) {
    case 'pattern-heap-top-k':
      return (
        <g data-tableau="heap-top-k-gem-podium">
          <g opacity="0.85" stroke="#6f8da4" strokeWidth="4">
            <path d="M296 510 427 293 558 510Z" fill="#173048" />
            <path d="M510 510 641 293 772 510Z" fill="#1b354a" />
            <path d="M718 510 849 293 980 510Z" fill="#162e44" />
          </g>
          {[
            [378, 455, '#68c6e4'],
            [434, 395, '#a77ed9'],
            [472, 468, '#5aa57d'],
            [589, 448, '#d9758f'],
            [648, 373, '#e7b84f'],
            [702, 460, '#6da8e8'],
            [792, 464, '#77b68a'],
            [850, 398, '#d58655'],
            [905, 462, '#9d79ce'],
          ].map(([x, y, fill]) => (
            <path
              key={`${x}-${y}`}
              d={`M${Number(x)} ${Number(y) - 25}l23 17-9 28h-28l-9-28Z`}
              fill={String(fill)}
              stroke="#d5f4ff"
              strokeWidth="3"
            />
          ))}
          <path d="M348 555h504" stroke="#855f38" strokeWidth="19" />
          <path
            d="M453 471h105v84H453ZM558 426h105v129H558ZM663 497h105v58H663Z"
            fill="#6d4a2b"
            stroke="#d9a859"
            strokeWidth="6"
          />
          <text x="506" y="526" fill="#f7d985" fontSize="34" fontWeight="900" textAnchor="middle">
            2
          </text>
          <text x="611" y="481" fill="#fff2a2" fontSize="38" fontWeight="900" textAnchor="middle">
            1
          </text>
          <text x="716" y="541" fill="#efcc7b" fontSize="31" fontWeight="900" textAnchor="middle">
            3
          </text>
          <g className="pms-art__motion pms-art__motion--top-k" filter={glow}>
            <path
              d="M610 278l36 27-14 43h-44l-14-43Z"
              fill="#ffd34f"
              stroke="#fff0a8"
              strokeWidth="6"
            />
            <path d="M598 306h25l-12 23Z" fill="#fff7ce" opacity="0.78" />
          </g>
          <path
            d="M649 367Q632 393 617 414"
            fill="none"
            markerEnd={arrow}
            stroke="#ffdc67"
            strokeDasharray="8 7"
            strokeWidth="5"
          />
        </g>
      );

    case 'pattern-cycle-detection':
      return (
        <g data-tableau="cycle-detection-fast-slow-climbers">
          <path
            d="M326 532C271 424 344 276 497 259c170-19 332 98 345 234 7 77-59 106-137 82-88-27-86-125-23-164 52-33 119 4 117 56"
            fill="none"
            stroke="#263f55"
            strokeLinecap="round"
            strokeWidth="62"
          />
          <path
            d="M326 532C271 424 344 276 497 259c170-19 332 98 345 234 7 77-59 106-137 82-88-27-86-125-23-164 52-33 119 4 117 56"
            fill="none"
            stroke="#d2a65d"
            strokeDasharray="4 22"
            strokeLinecap="round"
            strokeWidth="7"
          />
          <g className="pms-art__motion pms-art__motion--slow-climber">
            <circle cx="363" cy="330" r="20" fill="#78c596" stroke="#cdf6d9" strokeWidth="5" />
            <path
              d="M363 351v53m0-34-30 26m30-18 34 23m-34 3-23 42m23-42 31 38"
              fill="none"
              stroke="#9be0af"
              strokeLinecap="round"
              strokeWidth="10"
            />
            <path d="M325 315q33-32 66-1" fill="none" stroke="#bff0cc" strokeWidth="5" />
          </g>
          <g className="pms-art__motion pms-art__motion--fast-climber" filter={glow}>
            <circle cx="746" cy="421" r="18" fill="#ff8b70" stroke="#ffd1bf" strokeWidth="5" />
            <path
              d="M746 440v49m0-31-34 12m34-14 29-29m-29 55-34 25m34-25 39 16"
              fill="none"
              stroke="#ff9f83"
              strokeLinecap="round"
              strokeWidth="9"
            />
            <path
              d="M697 408h-42M691 427h-57"
              stroke="#ffb08f"
              strokeLinecap="round"
              strokeWidth="5"
            />
          </g>
          <circle cx="799" cy="467" r="17" fill="#ffd75d" />
          <path d="M796 446V383" fill="none" markerEnd={arrow} stroke="#ffd75d" strokeWidth="5" />
        </g>
      );

    case 'pattern-linked-list-reversal':
      return (
        <g data-tableau="linked-list-reversed-necklace">
          <path
            d="M390 298q210-128 420 0v246H390Z"
            fill="#111d2c"
            stroke="#9a7446"
            strokeWidth="9"
          />
          <path d="M464 318q136-89 272 0" fill="none" stroke="#d2ad6b" strokeWidth="12" />
          <g>
            <path
              d="M455 341C457 506 535 544 600 544s143-38 145-203"
              fill="none"
              stroke="#d7b96e"
              strokeWidth="7"
            />
            {[
              [458, 359, '#6ab6ce'],
              [470, 413, '#9f72c1'],
              [495, 463, '#df7a7d'],
              [538, 510, '#5eb58a'],
              [600, 535, '#e9ba4f'],
              [662, 510, '#5e9ed8'],
              [705, 463, '#cb6f9b'],
              [730, 413, '#7ab67c'],
              [742, 359, '#e19157'],
            ].map(([x, y, fill]) => (
              <circle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r="21"
                fill={String(fill)}
                stroke="#eaf8ff"
                strokeWidth="4"
              />
            ))}
          </g>
          <g opacity="0.28">
            <path
              d="M496 356q87-86 176-7"
              fill="none"
              markerEnd={arrow}
              stroke="#6ddfff"
              strokeWidth="5"
            />
          </g>
          <g className="pms-art__motion pms-art__motion--reverse" filter={glow}>
            <path
              d="M715 304Q596 205 483 305"
              fill="none"
              markerEnd={arrow}
              stroke="#ffcf5d"
              strokeWidth="8"
            />
            <path
              d="M490 276q110-78 217 4"
              fill="none"
              stroke="#fff0a4"
              strokeDasharray="8 9"
              strokeWidth="4"
            />
          </g>
          <path d="M572 554h56l-9 22h-38Z" fill="#b58548" />
        </g>
      );

    case 'pattern-trie':
      return (
        <g data-tableau="trie-letter-tree">
          <path
            d="M560 555c28-111-5-181-2-267h84c3 86-30 156-2 267Z"
            fill="#69452d"
            stroke="#b77e49"
            strokeWidth="7"
          />
          <path
            d="M600 396 450 294M600 360 738 264M587 329 533 237M622 424 790 376"
            fill="none"
            stroke="#865a35"
            strokeLinecap="round"
            strokeWidth="28"
          />
          <path
            d="M450 294 362 239M450 294l-85 55M738 264l92-51m-92 51 87 62M533 237l-54-55m311 194 90-38"
            fill="none"
            stroke="#795033"
            strokeLinecap="round"
            strokeWidth="18"
          />
          {[
            [600, 428, ''],
            [450, 294, 'C'],
            [362, 239, 'A'],
            [365, 349, 'O'],
            [479, 182, 'D'],
            [533, 237, 'B'],
            [738, 264, 'T'],
            [830, 213, 'O'],
            [825, 326, 'E'],
            [790, 376, 'R'],
            [880, 338, 'Y'],
          ].map(([x, y, letter], index) => (
            <g
              key={`${x}-${y}`}
              className={index === 8 ? 'pms-art__motion pms-art__motion--leaf' : undefined}
            >
              <circle
                cx={x}
                cy={y}
                r={letter ? 31 : 22}
                fill={letter ? '#25445a' : '#d4a64e'}
                stroke={letter ? '#8bd6e7' : '#ffe18b'}
                strokeWidth="5"
              />
              {letter ? (
                <text
                  x={x}
                  y={Number(y) + 10}
                  fill="#f5f6de"
                  fontSize="29"
                  fontWeight="900"
                  textAnchor="middle"
                >
                  {letter}
                </text>
              ) : null}
            </g>
          ))}
          <path
            d="M600 555H364l-67 26h606l-67-26Z"
            fill="#182536"
            stroke="#7e6040"
            strokeWidth="5"
          />
          <g fill="#4a8c65" opacity="0.75">
            <ellipse cx="342" cy="197" rx="52" ry="27" transform="rotate(22 342 197)" />
            <ellipse cx="858" cy="190" rx="55" ry="29" transform="rotate(-21 858 190)" />
            <ellipse cx="903" cy="345" rx="48" ry="25" transform="rotate(-11 903 345)" />
          </g>
        </g>
      );

    case 'pattern-bit-manipulation':
      return (
        <g data-tableau="bit-manipulation-switchboard">
          <path d="M254 273H946V557H254Z" fill="#182430" stroke="#c29752" strokeWidth="10" />
          <path d="M278 296H922V534H278Z" fill="#0a1421" stroke="#556878" strokeWidth="5" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => {
            const x = 312 + index * 78;
            const on = index === 0 || index === 2 || index === 3 || index === 6;
            return (
              <g
                key={index}
                className={index === 5 ? 'pms-art__motion pms-art__motion--switch' : undefined}
              >
                <rect
                  x={x}
                  y="329"
                  width="55"
                  height="150"
                  rx="24"
                  fill="#17283a"
                  stroke="#667e91"
                  strokeWidth="4"
                />
                <path
                  d={`M${x + 27} 366v79`}
                  stroke="#24394b"
                  strokeLinecap="round"
                  strokeWidth="12"
                />
                <circle
                  cx={x + 27}
                  cy={on ? 374 : 435}
                  r="20"
                  fill={on ? '#ffe060' : '#526273'}
                  stroke={on ? '#fff3aa' : '#93a3af'}
                  strokeWidth="5"
                  filter={on ? glow : undefined}
                />
                <text
                  x={x + 27}
                  y="515"
                  fill={on ? '#ffe16f' : '#74899a'}
                  fontSize="28"
                  fontWeight="900"
                  textAnchor="middle"
                >
                  {on ? '1' : '0'}
                </text>
              </g>
            );
          })}
          <path d="M315 250H885" stroke="#755536" strokeWidth="13" />
          <circle cx="296" cy="250" r="16" fill="#d3a454" />
          <circle cx="904" cy="250" r="16" fill="#d3a454" />
          <path
            d="M732 219q35-35 70 0l-11 20h-48Z"
            fill="#d09a4d"
            stroke="#ffe29a"
            strokeWidth="4"
          />
          <path d="M767 191v34" stroke="#ffe783" strokeWidth="5" />
        </g>
      );

    case 'pattern-bfs':
      return (
        <g data-tableau="bfs-concentric-rings">
          <g transform="translate(600 422) rotate(-8) scale(1 .55)">
            <circle r="230" fill="#081522" stroke="#315a78" strokeWidth="16" />
            <circle r="168" fill="#0c1b2a" stroke="#3b7798" strokeWidth="13" />
            <circle r="108" fill="#102333" stroke="#50a1be" strokeWidth="11" />
            <circle r="48" fill="#173247" stroke="#7edbf1" strokeWidth="9" />
            <g
              fill="none"
              stroke="#80dff4"
              strokeDasharray="5 12"
              strokeLinecap="round"
              strokeWidth="5"
            >
              <circle r="198" />
              <circle r="138" />
              <circle r="78" />
            </g>
          </g>
          <g fill="#6f8faa" stroke="#cae9f5" strokeWidth="4">
            <circle cx="600" cy="422" r="22" fill="#ffd45d" stroke="#fff0a3" filter={glow} />
            <circle cx="537" cy="379" r="17" />
            <circle cx="670" cy="385" r="17" />
            <circle cx="454" cy="421" r="16" />
            <circle cx="547" cy="491" r="16" />
            <circle cx="735" cy="454" r="16" />
            <circle cx="365" cy="368" r="15" />
            <circle cx="423" cy="524" r="15" />
            <circle cx="660" cy="543" r="15" />
            <circle cx="837" cy="417" r="15" />
          </g>
          <g className="pms-art__motion pms-art__motion--bfs-wave" filter={glow}>
            <path
              d="M600 421m-115 0a115 64 0 1 0 230 0 115 64 0 1 0-230 0"
              fill="none"
              stroke="#72dcf4"
              strokeDasharray="18 13"
              strokeWidth="7"
            />
          </g>
          <path d="M600 302v-65" fill="none" markerEnd={arrow} stroke="#ffe16a" strokeWidth="5" />
        </g>
      );

    case 'pattern-dfs':
      return (
        <g data-tableau="dfs-red-thread-depth">
          <path d="M273 250H927V558H273Z" fill="#101b2a" stroke="#8e6940" strokeWidth="9" />
          <g fill="#243649" stroke="#58728a" strokeWidth="4">
            <path d="M296 274h126v73H296Z" />
            <path d="M436 274h126v73H436Z" />
            <path d="M576 274h126v73H576Z" />
            <path d="M716 274h188v73H716Z" />
            <path d="M296 361h188v73H296Z" />
            <path d="M498 361h126v73H498Z" />
            <path d="M638 361h126v73H638Z" />
            <path d="M778 361h126v73H778Z" />
            <path d="M296 448h126v87H296Z" />
            <path d="M436 448h188v87H436Z" />
            <path d="M638 448h126v87H638Z" />
            <path d="M778 448h126v87H778Z" />
          </g>
          <g fill="#80a2ba">
            <circle cx="359" cy="311" r="9" />
            <circle cx="499" cy="311" r="9" />
            <circle cx="639" cy="311" r="9" />
            <circle cx="810" cy="311" r="9" />
            <circle cx="390" cy="398" r="9" />
            <circle cx="561" cy="398" r="9" />
            <circle cx="701" cy="398" r="9" />
            <circle cx="841" cy="398" r="9" />
            <circle cx="359" cy="491" r="9" />
            <circle cx="530" cy="491" r="9" />
            <circle cx="701" cy="491" r="9" />
            <circle cx="841" cy="491" r="9" />
          </g>
          <g className="pms-art__motion pms-art__motion--red-thread" filter={glow}>
            <path
              d="M359 232v79h140v87H359v93h171v42"
              fill="none"
              stroke="#ff556d"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="9"
            />
            <circle cx="359" cy="230" r="17" fill="#ff6b7e" stroke="#ffd0d5" strokeWidth="4" />
            <circle cx="530" cy="532" r="15" fill="#ffd15f" stroke="#fff0a4" strokeWidth="4" />
          </g>
          <path
            d="M787 472h76m-38-38v76"
            stroke="#a84856"
            strokeLinecap="round"
            strokeWidth="6"
            opacity="0.7"
          />
        </g>
      );

    case 'pattern-directed-cycle-detection':
      return (
        <g data-tableau="directed-cycle-three-state-back-edge">
          <g fill="none" markerEnd={arrow} stroke="#7a91a8" strokeLinecap="round" strokeWidth="6">
            <path d="M568 286 463 359" />
            <path d="M632 286 752 357" />
            <path d="M462 416 565 486" />
            <path d="M805 421 855 486" strokeDasharray="11 9" />
          </g>

          <g data-node-state="gray">
            <circle cx="600" cy="257" r="44" fill="#66717f" stroke="#e8f0f5" strokeWidth="7" />
            <circle cx="430" cy="388" r="44" fill="#66717f" stroke="#e8f0f5" strokeWidth="7" />
            <circle cx="600" cy="515" r="44" fill="#66717f" stroke="#e8f0f5" strokeWidth="7" />
          </g>
          <g data-node-state="black">
            <circle cx="790" cy="388" r="44" fill="#070b11" stroke="#7c91a4" strokeWidth="7" />
          </g>
          <g data-node-state="white">
            <circle cx="880" cy="515" r="44" fill="#edf3f5" stroke="#ffffff" strokeWidth="7" />
          </g>

          <g fill="#fff" fontSize="24" fontWeight="900" textAnchor="middle">
            <text x="600" y="265">
              A
            </text>
            <text x="430" y="396">
              B
            </text>
            <text x="600" y="523">
              C
            </text>
            <text x="790" y="396">
              D
            </text>
            <text x="880" y="523" fill="#172231">
              E
            </text>
          </g>

          <g className="pms-art__motion pms-art__motion--back-edge" filter={glow}>
            <path
              d="M566 491C338 501 326 211 559 235"
              data-edge="back-edge"
              fill="none"
              markerEnd={arrow}
              stroke="#ff5575"
              strokeLinecap="round"
              strokeWidth="11"
            />
            <circle cx="367" cy="350" r="21" fill="#ff5575" opacity="0.2" />
            <circle cx="367" cy="350" r="10" fill="#ff7590" stroke="#ffd3dc" strokeWidth="4" />
          </g>

          <g fontSize="18" fontWeight="800">
            <g transform="translate(316 570)">
              <circle r="13" fill="#edf3f5" stroke="#fff" strokeWidth="3" />
              <text x="23" y="6" fill="#dce8ee">
                WHITE · unseen
              </text>
            </g>
            <g transform="translate(540 570)">
              <circle r="13" fill="#66717f" stroke="#e8f0f5" strokeWidth="3" />
              <text x="23" y="6" fill="#dce8ee">
                GRAY · active
              </text>
            </g>
            <g transform="translate(763 570)">
              <circle r="13" fill="#070b11" stroke="#7c91a4" strokeWidth="3" />
              <text x="23" y="6" fill="#dce8ee">
                BLACK · done
              </text>
            </g>
          </g>
        </g>
      );

    default:
      return null;
  }
}
