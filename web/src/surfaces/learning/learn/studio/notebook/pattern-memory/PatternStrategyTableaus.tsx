import type { ReactNode } from 'react';

export function renderStrategyTableau({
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
    case 'pattern-2-coloring':
      return (
        <g data-tableau="two-coloring-paint-buckets">
          <g stroke="#8798a5" strokeWidth="5">
            <path d="M459 324 600 284 737 345M459 324 512 461M600 284 606 461M512 461 606 461M606 461 739 517M512 461 395 519" />
          </g>
          <g stroke="#eaf5fa" strokeWidth="5">
            <circle cx="459" cy="324" r="30" fill="#47a9d3" />
            <circle cx="600" cy="284" r="30" fill="#ef7489" />
            <circle cx="737" cy="345" r="30" fill="#47a9d3" />
            <circle cx="512" cy="461" r="30" fill="#ef7489" />
            <circle cx="606" cy="461" r="30" fill="#47a9d3" />
            <circle cx="739" cy="517" r="30" fill="#ef7489" />
            <circle cx="395" cy="519" r="30" fill="#47a9d3" />
          </g>
          <g>
            <path d="M250 469h144l-16 93H266Z" fill="#287da5" stroke="#83d5f5" strokeWidth="6" />
            <path d="M263 468q58-58 118 0" fill="none" stroke="#83d5f5" strokeWidth="7" />
            <path d="M806 469h144l-16 93H822Z" fill="#b84962" stroke="#ff9caf" strokeWidth="6" />
            <path d="M819 468q58-58 118 0" fill="none" stroke="#ff9caf" strokeWidth="7" />
          </g>
          <g className="pms-art__motion pms-art__motion--paint" filter={glow}>
            <path
              d="M341 420q52-93 106-89"
              fill="none"
              markerEnd={arrow}
              stroke="#69d3fb"
              strokeDasharray="9 8"
              strokeWidth="6"
            />
            <path
              d="M867 422q-47-74-105-73"
              fill="none"
              markerEnd={arrow}
              stroke="#ff8da4"
              strokeDasharray="9 8"
              strokeWidth="6"
            />
          </g>
        </g>
      );

    case 'pattern-topological-sort':
      return (
        <g data-tableau="topological-prerequisite-bicycle">
          <path d="M277 557H923" stroke="#60452f" strokeWidth="20" />
          <g opacity="0.35" stroke="#7792a7" strokeDasharray="9 8" strokeWidth="5">
            <circle cx="391" cy="457" r="93" fill="none" />
            <circle cx="809" cy="457" r="93" fill="none" />
            <path d="m391 457 167-15 105-116 146 131M558 442l90 15-82-132" fill="none" />
          </g>
          <g className="pms-art__motion pms-art__motion--bike-build">
            <circle cx="391" cy="457" r="90" fill="#0b1724" stroke="#c7dce7" strokeWidth="9" />
            <circle cx="809" cy="457" r="90" fill="#0b1724" stroke="#c7dce7" strokeWidth="9" />
            <path
              d="m391 457 167-15 105-116 146 131M558 442l90 15-82-132-175 132m175-132 97 1"
              fill="none"
              stroke="#e1a84f"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="14"
            />
            <path
              d="M637 310h83m-157 14-36-20"
              stroke="#d8ecf5"
              strokeLinecap="round"
              strokeWidth="10"
            />
            <circle cx="558" cy="442" r="28" fill="#27384a" stroke="#f6d26f" strokeWidth="7" />
          </g>
          <g fill="#20364a" stroke="#77bed7" strokeWidth="4">
            <rect x="262" y="227" width="121" height="62" rx="14" />
            <rect x="454" y="227" width="121" height="62" rx="14" />
            <rect x="646" y="227" width="121" height="62" rx="14" />
            <rect x="838" y="227" width="100" height="62" rx="14" />
          </g>
          <path d="M383 258h57" markerEnd={arrow} stroke="#ffd463" strokeWidth="5" />
          <path d="M575 258h57" markerEnd={arrow} stroke="#ffd463" strokeWidth="5" />
          <path d="M767 258h57" markerEnd={arrow} stroke="#ffd463" strokeWidth="5" />
          <g fill="#d9edf4">
            <circle cx="323" cy="258" r="16" />
            <path d="M497 248h35v20h-35Z" />
            <path d="M688 243h38l-19 31Z" />
            <path d="M867 242h42v31h-42Z" />
          </g>
        </g>
      );

    case 'pattern-union-find':
      return (
        <g data-tableau="union-find-cords-and-knots">
          <path d="M244 522q104-141 211 0Z" fill="#294f4c" stroke="#6da696" strokeWidth="7" />
          <path d="M745 522q104-141 211 0Z" fill="#4a3c59" stroke="#a17fba" strokeWidth="7" />
          <path d="M433 523q169-199 335 0Z" fill="#253c50" stroke="#6392af" strokeWidth="7" />
          <g fill="#d9b46b" stroke="#ffe7a1" strokeWidth="4">
            <circle cx="325" cy="443" r="15" />
            <circle cx="392" cy="475" r="15" />
            <circle cx="520" cy="420" r="15" />
            <circle cx="599" cy="485" r="15" />
            <circle cx="681" cy="421" r="15" />
            <circle cx="810" cy="467" r="15" />
            <circle cx="888" cy="440" r="15" />
          </g>
          <path
            d="M325 443q48-92 128-124M392 475q-6-104 61-156M520 420q-29-62-67-101M599 485q-42-102-146-166M681 421q-96-95-228-102M810 467q-112-108-357-148M888 440q-165-136-435-121"
            fill="none"
            stroke="#db5f74"
            strokeWidth="7"
          />
          <g className="pms-art__motion pms-art__motion--union-knot" filter={glow}>
            <path
              d="M423 320c23-37 54-38 75-2-21 38-52 39-75 2Zm17-1c13 17 26 17 40 0-14-18-27-18-40 0Z"
              fill="#ffd05c"
              stroke="#fff0a2"
              strokeWidth="5"
            />
            <path d="M453 291V242" stroke="#ffd05c" strokeWidth="7" />
            <circle cx="453" cy="230" r="18" fill="#f2ba45" stroke="#fff0a2" strokeWidth="5" />
          </g>
          <path d="M247 550H953" stroke="#7f5a37" strokeWidth="18" />
        </g>
      );

    case 'pattern-mst':
      return (
        <g data-tableau="mst-sheds-minimal-cables">
          <path d="M219 544Q389 492 562 539t419 2" fill="none" stroke="#335747" strokeWidth="61" />
          <g fill="#704a31" stroke="#d1a063" strokeWidth="5">
            <path d="M263 427h112v101H263Z" />
            <path d="m247 427 72-62 73 62Z" fill="#8b5540" />
            <path d="M480 306h112v101H480Z" />
            <path d="m464 306 72-62 73 62Z" fill="#4e6b78" />
            <path d="M668 438h112v101H668Z" />
            <path d="m652 438 72-62 73 62Z" fill="#71537f" />
            <path d="M851 333h112v101H851Z" />
            <path d="m835 333 72-62 73 62Z" fill="#5b704e" />
          </g>
          <g fill="#10202d" stroke="#f0c876" strokeWidth="4">
            <rect x="301" y="472" width="36" height="56" />
            <rect x="518" y="351" width="36" height="56" />
            <rect x="706" y="483" width="36" height="56" />
            <rect x="889" y="378" width="36" height="56" />
          </g>
          <g className="pms-art__motion pms-art__motion--mst-cable" filter={glow}>
            <path
              d="M319 394 536 272 724 405 907 299"
              fill="none"
              stroke="#ffe067"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="8"
            />
            <circle cx="319" cy="394" r="10" fill="#fff2aa" />
            <circle cx="536" cy="272" r="10" fill="#fff2aa" />
            <circle cx="724" cy="405" r="10" fill="#fff2aa" />
            <circle cx="907" cy="299" r="10" fill="#fff2aa" />
          </g>
          <g opacity="0.18" stroke="#90a4b2" strokeDasharray="9 10" strokeWidth="4">
            <path d="M319 394 724 405M536 272 907 299M319 394 907 299" />
          </g>
        </g>
      );

    case 'pattern-dijkstra':
      return (
        <g data-tableau="dijkstra-distance-signposts">
          <path d="M600 563V260" stroke="#7b5635" strokeWidth="22" />
          <path
            d="M601 357Q451 410 338 531M601 357q153 48 260 174M601 357q-12 88 5 193"
            fill="none"
            stroke="#2c4150"
            strokeWidth="58"
          />
          <path
            d="M601 357Q451 410 338 531"
            fill="none"
            stroke="#f1ca5c"
            strokeDasharray="16 11"
            strokeLinecap="round"
            strokeWidth="8"
            filter={glow}
          />
          <g fill="#5c4029" stroke="#d0a15e" strokeWidth="5">
            <path d="M587 277H398l-35 33 35 33h189Z" />
            <path d="M613 365h192l35 33-35 33H613Z" />
            <path d="M587 450H430l-31 30 31 30h157Z" />
          </g>
          <text x="477" y="322" fill="#ffe18b" fontSize="27" fontWeight="900" textAnchor="middle">
            4
          </text>
          <text x="721" y="410" fill="#d9b978" fontSize="27" fontWeight="900" textAnchor="middle">
            9
          </text>
          <text x="495" y="492" fill="#e8cc8c" fontSize="27" fontWeight="900" textAnchor="middle">
            6
          </text>
          <g className="pms-art__motion pms-art__motion--shortest-route">
            <circle
              cx="338"
              cy="531"
              r="23"
              fill="#ffd95d"
              stroke="#fff1a5"
              strokeWidth="6"
              filter={glow}
            />
            <path
              d="M352 503q30-61 78-75"
              fill="none"
              markerEnd={arrow}
              stroke="#ffdb62"
              strokeWidth="5"
            />
          </g>
          <circle cx="861" cy="531" r="18" fill="#657b8c" />
          <circle cx="606" cy="550" r="18" fill="#657b8c" />
        </g>
      );

    case 'pattern-greedy':
      return (
        <g data-tableau="greedy-fruit-choice">
          <path d="M256 548h688" stroke="#785230" strokeWidth="22" />
          <path d="M294 421h219l-27 127H321Z" fill="#4c3628" stroke="#c18c54" strokeWidth="7" />
          <path d="M687 421h219l-27 127H714Z" fill="#4c3628" stroke="#c18c54" strokeWidth="7" />
          <path
            d="M310 421q93-109 187 0M703 421q93-109 187 0"
            fill="none"
            stroke="#d4a66b"
            strokeWidth="8"
          />
          <g>
            <circle cx="349" cy="418" r="42" fill="#d35a58" stroke="#ffaaa2" strokeWidth="5" />
            <circle cx="414" cy="391" r="34" fill="#dd8a48" stroke="#ffc084" strokeWidth="5" />
            <circle cx="469" cy="430" r="29" fill="#a165bd" stroke="#dba7ee" strokeWidth="5" />
            <circle cx="739" cy="418" r="27" fill="#d35a58" stroke="#ffaaa2" strokeWidth="5" />
            <circle cx="793" cy="397" r="28" fill="#dd8a48" stroke="#ffc084" strokeWidth="5" />
            <circle cx="849" cy="427" r="26" fill="#a165bd" stroke="#dba7ee" strokeWidth="5" />
          </g>
          <path
            d="M340 374q14-36 44-42M408 352q-7-35 17-50M735 380q5-31 29-41M790 354q-1-27 20-44"
            fill="none"
            stroke="#69a76a"
            strokeLinecap="round"
            strokeWidth="8"
          />
          <g className="pms-art__motion pms-art__motion--greedy-hand" filter={glow}>
            <path
              d="M470 217c44 15 80 47 95 89l17 48-58 20-28-69-51-47Z"
              fill="#d89d79"
              stroke="#f5c7a7"
              strokeWidth="6"
            />
            <path
              d="M496 303q-23 24-48 50m72-34q-21 24-43 50"
              fill="none"
              stroke="#9f6a51"
              strokeLinecap="round"
              strokeWidth="5"
            />
            <circle
              cx="414"
              cy="391"
              r="45"
              fill="none"
              stroke="#ffe270"
              strokeDasharray="9 8"
              strokeWidth="6"
            />
          </g>
          <path
            d="M553 340q-55 5-96 35"
            fill="none"
            markerEnd={arrow}
            stroke="#ffe06d"
            strokeWidth="5"
          />
        </g>
      );

    case 'pattern-backtracking':
      return (
        <g data-tableau="backtracking-string-maze">
          <path d="M262 244H938V556H262Z" fill="#0c1725" stroke="#9e7848" strokeWidth="9" />
          <path
            d="M292 278h119v58h-61v52h128v-110h91v169h-72v79h130v-116h84v-78h-75v-54h123v115h72v133h95"
            fill="none"
            stroke="#30475a"
            strokeLinecap="square"
            strokeLinejoin="round"
            strokeWidth="39"
          />
          <path
            d="M292 278h119v58h-61v52h128v-110h91v169h-72v79h130"
            fill="none"
            stroke="#d94f69"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="8"
          />
          <g opacity="0.45" stroke="#ee7184" strokeWidth="6">
            <path d="M563 447h73v-88" fill="none" strokeDasharray="9 8" />
            <path d="m619 347 17 12-17 12M618 435l18 12-18 12" fill="none" />
          </g>
          <g className="pms-art__motion pms-art__motion--maze-thread" filter={glow}>
            <circle cx="627" cy="526" r="17" fill="#ffd45f" stroke="#fff1a5" strokeWidth="5" />
            <path d="m637 515 31-31" markerEnd={arrow} stroke="#ffd45f" strokeWidth="5" />
          </g>
          <g fill="#c95064">
            <circle cx="292" cy="278" r="12" />
            <circle cx="350" cy="388" r="11" />
            <circle cx="478" cy="278" r="11" />
            <circle cx="497" cy="526" r="11" />
          </g>
          <path d="M748 328h88M792 284v88" stroke="#7d4451" strokeLinecap="round" strokeWidth="8" />
        </g>
      );

    case 'pattern-dp':
      return (
        <g data-tableau="dynamic-programming-drawers-pieces">
          <path d="M248 270H747V556H248Z" fill="#493228" stroke="#c08c52" strokeWidth="10" />
          <path d="M270 292H725V534H270Z" fill="#171f29" />
          {[
            [286, 308, '#4e7388'],
            [431, 308, '#79526d'],
            [576, 308, '#55735b'],
            [286, 416, '#755d3f'],
            [431, 416, '#465f83'],
            [576, 416, '#754c4e'],
          ].map(([x, y, fill], index) => (
            <g key={`${x}-${y}`}>
              <rect
                x={x}
                y={y}
                width="132"
                height="93"
                rx="8"
                fill={String(fill)}
                stroke="#aa987a"
                strokeWidth="4"
              />
              <rect
                x={Number(x) + 44}
                y={Number(y) + 14}
                width="44"
                height="15"
                rx="7"
                fill="#d2ae66"
              />
              <path
                d="M42 57h18c-1-13 17-13 16 0h18v18H76c1 13-17 13-16 0H42Z"
                fill={['#f0ba4f', '#77b6d0', '#d3738a', '#72ad81', '#a37bca', '#e18a57'][index]}
                transform={`translate(${Number(x)} ${Number(y)})`}
              />
            </g>
          ))}
          <path d="M797 419h156v137H797Z" fill="#152434" stroke="#7c93a5" strokeWidth="6" />
          <path d="M820 443h54v39h54v52H820Z" fill="#263c50" stroke="#587188" strokeWidth="4" />
          <g className="pms-art__motion pms-art__motion--memo-piece" filter={glow}>
            <path
              d="M741 365h40c-1-25 31-25 30 0h40v40h-40c1 25-31 25-30 0h-40Z"
              fill="#ffd05a"
              stroke="#fff0a4"
              strokeWidth="5"
            />
            <path
              d="M760 405q60 29 87 60"
              fill="none"
              markerEnd={arrow}
              stroke="#ffd05a"
              strokeDasharray="9 8"
              strokeWidth="5"
            />
          </g>
          <path d="M247 556H954" stroke="#77502f" strokeWidth="18" />
        </g>
      );

    case 'pattern-divide-and-conquer':
      return (
        <g data-tableau="divide-conquer-sliced-cake">
          <ellipse
            cx="600"
            cy="527"
            rx="329"
            ry="62"
            fill="#162536"
            stroke="#88633d"
            strokeWidth="8"
          />
          <ellipse
            cx="600"
            cy="497"
            rx="287"
            ry="74"
            fill="#e4bb81"
            stroke="#ffe0a6"
            strokeWidth="6"
          />
          <path
            d="M313 426q287-125 574 0v72q-287 118-574 0Z"
            fill="#9a5560"
            stroke="#f19aa5"
            strokeWidth="6"
          />
          <ellipse
            cx="600"
            cy="426"
            rx="287"
            ry="89"
            fill="#edc68d"
            stroke="#ffe1a8"
            strokeWidth="6"
          />
          <path d="M600 337v178M313 426h574" stroke="#6e3d44" strokeWidth="8" />
          <path
            d="M600 337 463 484M600 337l137 147"
            stroke="#fff0be"
            strokeWidth="5"
            opacity="0.72"
          />
          <g fill="#df6b75" stroke="#ffd0c5" strokeWidth="4">
            <circle cx="487" cy="389" r="18" />
            <circle cx="713" cy="389" r="18" />
            <circle cx="510" cy="461" r="18" />
            <circle cx="690" cy="461" r="18" />
          </g>
          <g
            className="pms-art__motion pms-art__motion--cake-slice"
            filter={glow}
            transform="translate(68 -28)"
          >
            <path d="M600 337 737 484H600Z" fill="#f2d39e" stroke="#fff0bb" strokeWidth="6" />
            <path d="M600 401h78l59 83H600Z" fill="#a85b63" opacity="0.8" />
            <circle cx="659" cy="402" r="17" fill="#ef7780" stroke="#ffd0c5" strokeWidth="4" />
          </g>
          <path
            d="M753 316q81-47 132 2"
            fill="none"
            markerEnd={arrow}
            stroke="#ffdb68"
            strokeDasharray="10 8"
            strokeWidth="6"
          />
          <path d="M319 575H881" stroke="#7e5935" strokeWidth="14" />
        </g>
      );

    default:
      return null;
  }
}
