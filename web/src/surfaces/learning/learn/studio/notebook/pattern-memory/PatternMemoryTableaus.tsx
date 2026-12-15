import type { ReactNode } from 'react';

type TableauProps = {
  arrowId: string;
  glowId: string;
  sceneId: string;
};

export function Tableau({ arrowId, glowId, sceneId }: TableauProps): ReactNode {
  const arrow = `url(#${arrowId})`;
  const glow = `url(#${glowId})`;

  switch (sceneId) {
    case 'pattern-two-pointers':
      return (
        <g data-tableau="two-pointers-hands-key">
          <ellipse cx="600" cy="565" rx="265" ry="38" fill="#07101d" opacity="0.72" />
          <path
            d="M176 436C285 414 368 406 465 427L500 482C399 483 308 507 210 531Z"
            fill="#18344c"
            stroke="#5c89a9"
            strokeWidth="4"
          />
          <path
            d="M1024 436C915 414 832 406 735 427L700 482C801 483 892 507 990 531Z"
            fill="#3d223e"
            stroke="#a86f9e"
            strokeWidth="4"
          />
          <g className="pms-art__motion pms-art__motion--left-hand">
            <path
              d="M450 429c32-31 65-40 91-24l43 28-22 49-61-2-37-21Z"
              fill="#d99f79"
              stroke="#f2c4a4"
              strokeLinejoin="round"
              strokeWidth="5"
            />
            <path d="M491 420l53 30M477 438l56 29" fill="none" stroke="#9e684f" strokeWidth="4" />
          </g>
          <g className="pms-art__motion pms-art__motion--right-hand">
            <path
              d="M750 429c-32-31-65-40-91-24l-43 28 22 49 61-2 37-21Z"
              fill="#c98668"
              stroke="#efb594"
              strokeLinejoin="round"
              strokeWidth="5"
            />
            <path d="M709 420l-53 30M723 438l-56 29" fill="none" stroke="#8f5747" strokeWidth="4" />
          </g>
          <g filter={glow}>
            <circle cx="600" cy="430" r="42" fill="#ffd66b" opacity="0.18" />
            <path
              d="M572 421a27 27 0 1 1 45 20l67 67-19 19-14-14-13 13-16-16 13-13-19-19-18 5a27 27 0 0 1-26-62Z"
              fill="#f8c64e"
              stroke="#fff0a6"
              strokeLinejoin="round"
              strokeWidth="6"
            />
            <circle cx="590" cy="423" r="10" fill="#5e4512" />
          </g>
          <path
            d="M304 347C375 348 434 365 502 405"
            fill="none"
            markerEnd={arrow}
            stroke="#63d8ff"
            strokeWidth="5"
          />
          <path
            d="M896 347C825 348 766 365 698 405"
            fill="none"
            markerEnd={arrow}
            stroke="#ff8fce"
            strokeWidth="5"
          />
          <circle cx="292" cy="347" r="12" fill="#63d8ff" />
          <circle cx="908" cy="347" r="12" fill="#ff8fce" />
        </g>
      );

    case 'pattern-sliding-window':
      return (
        <g data-tableau="sliding-window-moving-books">
          <path d="M216 553H987" stroke="#b88942" strokeWidth="18" />
          <path d="M230 543V292M973 543V292" stroke="#704d2b" strokeWidth="16" />
          <path d="M202 292H1001" stroke="#d3a35c" strokeWidth="14" />
          <g fill="#253d66" stroke="#7592c4" strokeWidth="3">
            <path d="M265 532V361h69v171Z" />
            <path d="M345 532V329h62v203Z" fill="#67415f" stroke="#b6789f" />
            <path d="M420 532V380h76v152Z" fill="#315e56" stroke="#63a696" />
            <path d="M509 532V344h68v188Z" fill="#744530" stroke="#cb8157" />
            <path d="M590 532V316h73v216Z" fill="#3e4e72" stroke="#8297cf" />
            <path d="M676 532V371h75v161Z" fill="#6b5732" stroke="#caa354" />
            <path d="M764 532V338h70v194Z" fill="#513d68" stroke="#9b79bd" />
            <path d="M847 532V389h82v143Z" fill="#315f68" stroke="#65aebc" />
          </g>
          <g fill="#f4d58b" opacity="0.7">
            <rect x="278" y="391" width="42" height="6" rx="3" />
            <rect x="356" y="361" width="40" height="6" rx="3" />
            <rect x="434" y="410" width="46" height="6" rx="3" />
            <rect x="521" y="379" width="44" height="6" rx="3" />
            <rect x="604" y="353" width="45" height="6" rx="3" />
            <rect x="690" y="404" width="46" height="6" rx="3" />
            <rect x="777" y="372" width="44" height="6" rx="3" />
            <rect x="864" y="419" width="47" height="6" rx="3" />
          </g>
          <g opacity="0.25">
            <rect x="315" y="282" width="318" height="278" rx="20" fill="#62dcff" />
            <rect x="331" y="299" width="286" height="244" rx="12" fill="#081526" />
          </g>
          <g className="pms-art__motion pms-art__motion--window" filter={glow}>
            <rect x="493" y="270" width="330" height="304" rx="24" fill="#64e5ff" opacity="0.14" />
            <rect
              x="511"
              y="288"
              width="294"
              height="268"
              rx="14"
              fill="#071423"
              stroke="#8cecff"
              strokeWidth="11"
            />
            <path d="M511 372H805M608 288V556" stroke="#59bfd7" strokeWidth="7" opacity="0.8" />
            <circle cx="786" cy="423" r="8" fill="#ffe18a" />
          </g>
          <path
            d="M358 244H728"
            fill="none"
            markerEnd={arrow}
            stroke="#8cecff"
            strokeDasharray="12 10"
            strokeWidth="5"
          />
        </g>
      );

    case 'pattern-prefix-sum':
      return (
        <g data-tableau="prefix-sum-cumulative-jars">
          <path d="M224 558H978" stroke="#7f5934" strokeWidth="24" />
          <path d="M257 569H945" stroke="#3f2b20" strokeWidth="9" />
          {[
            { x: 260, coins: 1, level: 480 },
            { x: 425, coins: 3, level: 442 },
            { x: 590, coins: 6, level: 394 },
            { x: 755, coins: 10, level: 332 },
          ].map(({ x, coins, level }, jarIndex) => (
            <g key={x}>
              <path
                d={`M${x + 18} 321h94v35c30 17 35 51 35 95v80c0 17-13 30-30 30H${x + 13}c-17 0-30-13-30-30v-80c0-44 5-78 35-95Z`}
                fill="#72c7da"
                fillOpacity="0.12"
                stroke="#9eddec"
                strokeWidth="5"
              />
              <rect
                x={x + 11}
                y="307"
                width="108"
                height="27"
                rx="8"
                fill="#af7d3e"
                stroke="#e6b96f"
                strokeWidth="4"
              />
              {Array.from({ length: coins }, (_, coinIndex) => {
                const col = coinIndex % 3;
                const row = Math.floor(coinIndex / 3);
                return (
                  <g
                    key={coinIndex}
                    className={
                      coinIndex === coins - 1 ? 'pms-art__motion pms-art__motion--coin' : undefined
                    }
                  >
                    <ellipse
                      cx={x + 38 + col * 37}
                      cy={level + row * 26}
                      rx="17"
                      ry="8"
                      fill="#f7c84e"
                      stroke="#ffe99b"
                      strokeWidth="3"
                    />
                    <path
                      d={`M${x + 27 + col * 37} ${level + row * 26}h22`}
                      stroke="#a87518"
                      strokeWidth="2"
                    />
                  </g>
                );
              })}
              <circle cx={x + 65} cy="391" r="27" fill="#0c1d2d" stroke="#dab55a" strokeWidth="3" />
              <text
                x={x + 65}
                y="401"
                fill="#ffe58d"
                fontSize="28"
                fontWeight="800"
                textAnchor="middle"
              >
                {coins}
              </text>
              {jarIndex < 3 ? (
                <path
                  d={`M${x + 137} 281Q${x + 166} 252 ${x + 193} 281`}
                  fill="none"
                  markerEnd={arrow}
                  stroke="#f6cc63"
                  strokeWidth="4"
                />
              ) : null}
            </g>
          ))}
        </g>
      );

    case 'pattern-hash-map':
      return (
        <g data-tableau="hash-map-mailbox-wall">
          <path
            d="M224 269Q600 199 976 269V558H224Z"
            fill="#18263a"
            stroke="#51677f"
            strokeWidth="6"
          />
          <path d="M252 289H948V548H252Z" fill="#101c2c" stroke="#a17848" strokeWidth="5" />
          {[
            { x: 276, y: 314, n: '07', c: '#4d7694' },
            { x: 444, y: 314, n: '18', c: '#805678' },
            { x: 612, y: 314, n: '31', c: '#4d7c69' },
            { x: 780, y: 314, n: '42', c: '#8b6742' },
            { x: 276, y: 435, n: '56', c: '#7b4d48' },
            { x: 444, y: 435, n: '63', c: '#49698a' },
            { x: 612, y: 435, n: '74', c: '#6b568b' },
            { x: 780, y: 435, n: '89', c: '#5f7650' },
          ].map((box) => (
            <g key={box.n}>
              <rect
                x={box.x}
                y={box.y}
                width="144"
                height="93"
                rx="9"
                fill={box.c}
                stroke="#d9b36e"
                strokeWidth="4"
              />
              <path d={`M${box.x + 13} ${box.y + 50}h118`} stroke="#253346" strokeWidth="6" />
              <circle cx={box.x + 119} cy={box.y + 68} r="7" fill="#f1cb6e" />
              <rect x={box.x + 55} y={box.y + 12} width="40" height="24" rx="5" fill="#0d1726" />
              <text
                x={box.x + 75}
                y={box.y + 31}
                fill="#f8dc93"
                fontSize="18"
                fontWeight="800"
                textAnchor="middle"
              >
                {box.n}
              </text>
            </g>
          ))}
          <g className="pms-art__motion pms-art__motion--mail" filter={glow}>
            <path d="M500 199h178v103H500Z" fill="#f1e6c9" stroke="#ffd869" strokeWidth="6" />
            <path d="m504 205 85 63 85-63" fill="none" stroke="#9d7547" strokeWidth="5" />
            <circle cx="589" cy="242" r="18" fill="#c84e5a" />
            <path
              d="m581 242 7 7 13-17"
              fill="none"
              stroke="#ffe5c4"
              strokeLinecap="round"
              strokeWidth="4"
            />
          </g>
          <path
            d="M588 306Q623 376 685 417"
            fill="none"
            markerEnd={arrow}
            stroke="#ffd967"
            strokeDasharray="9 8"
            strokeWidth="5"
          />
        </g>
      );

    case 'pattern-sorting':
      return (
        <g data-tableau="sorting-laundry-piles">
          <path d="M193 562H1007" stroke="#815832" strokeWidth="19" />
          <g opacity="0.9">
            <path
              d="M233 523q13-85 73-62 19-73 84-24 55-37 90 34 45 6 52 52Z"
              fill="#72516d"
              stroke="#bd83b0"
              strokeWidth="5"
            />
            <path
              d="m277 475 46 31 39-52 43 59 54-53 30 62"
              fill="none"
              stroke="#e9a880"
              strokeWidth="8"
            />
            <path d="M240 511q81-27 174 11" fill="none" stroke="#79b9c4" strokeWidth="9" />
          </g>
          <path
            d="M545 329V550M953 329V550M532 337H967"
            stroke="#a87942"
            strokeLinecap="round"
            strokeWidth="12"
          />
          <g>
            <path
              d="M589 349v40l-34 17 34 26 34-26-34-17"
              fill="#4b83a4"
              stroke="#8ed0ee"
              strokeLinejoin="round"
              strokeWidth="4"
            />
            <path
              d="M678 349v40l-34 17 34 26 34-26-34-17"
              fill="#55885f"
              stroke="#91d09a"
              strokeLinejoin="round"
              strokeWidth="4"
            />
            <path
              d="M767 349v40l-34 17 34 26 34-26-34-17"
              fill="#8d6941"
              stroke="#e1ad68"
              strokeLinejoin="round"
              strokeWidth="4"
            />
            <path
              d="M856 349v40l-34 17 34 26 34-26-34-17"
              fill="#8a4f63"
              stroke="#e68ca7"
              strokeLinejoin="round"
              strokeWidth="4"
            />
          </g>
          <g className="pms-art__motion pms-art__motion--laundry">
            <path
              d="M461 401Q515 352 562 390"
              fill="none"
              markerEnd={arrow}
              stroke="#f4c86a"
              strokeDasharray="10 8"
              strokeWidth="5"
            />
            <path d="M455 389l34-18 25 33-35 18Z" fill="#e39b63" stroke="#ffc795" strokeWidth="4" />
          </g>
          <g fill="#0c1827" stroke="#c18b4a" strokeWidth="5">
            <path d="M552 467h75l-8 84h-59Z" />
            <path d="M641 467h75l-8 84h-59Z" />
            <path d="M730 467h75l-8 84h-59Z" />
            <path d="M819 467h75l-8 84h-59Z" />
          </g>
        </g>
      );

    case 'pattern-binary-search':
      return (
        <g data-tableau="binary-search-halved-bookcase">
          <path d="M262 247H938V564H262Z" fill="#482f25" stroke="#c08b4d" strokeWidth="13" />
          <path d="M277 263H923V548H277Z" fill="#111d2b" />
          <path d="M277 399H923M600 263V548" stroke="#9c6b39" strokeWidth="11" />
          <g opacity="0.24">
            <rect x="282" y="268" width="309" height="276" fill="#02050a" />
            <path d="M286 276 585 537M585 276 286 537" stroke="#7c91a1" strokeWidth="3" />
          </g>
          {[
            [309, 288, 42, 102, '#325e7a'],
            [359, 302, 48, 88, '#765066'],
            [415, 280, 40, 110, '#56704c'],
            [463, 310, 51, 80, '#88633d'],
            [522, 294, 47, 96, '#4a6189'],
            [627, 285, 48, 105, '#456b65'],
            [683, 306, 44, 84, '#7e4d55'],
            [735, 275, 50, 115, '#66517f'],
            [793, 299, 45, 91, '#8a7044'],
            [846, 282, 46, 108, '#486e83'],
          ].map(([x, y, w, h, fill]) => (
            <rect
              key={String(x)}
              x={x}
              y={y}
              width={w}
              height={h}
              rx="4"
              fill={String(fill)}
              stroke="#b9a17d"
              strokeWidth="3"
            />
          ))}
          <g className="pms-art__motion pms-art__motion--search" filter={glow}>
            <circle
              cx="743"
              cy="461"
              r="72"
              fill="#59d7ff"
              opacity="0.13"
              stroke="#7de4ff"
              strokeWidth="8"
            />
            <path d="m793 512 65 59" stroke="#c6f5ff" strokeLinecap="round" strokeWidth="17" />
            <circle cx="743" cy="461" r="52" fill="#06121f" fillOpacity="0.45" />
            <path
              d="M724 459h39M744 439v42"
              stroke="#ffe071"
              strokeLinecap="round"
              strokeWidth="6"
            />
          </g>
          <path d="M600 226v340" stroke="#ffd864" strokeDasharray="10 8" strokeWidth="5" />
          <path d="m580 246 20-22 20 22" fill="none" stroke="#ffd864" strokeWidth="5" />
        </g>
      );

    case 'pattern-monotonic-stack':
      return (
        <g data-tableau="monotonic-stack-popping-crates">
          <path d="M311 557H890" stroke="#735033" strokeWidth="22" />
          <g filter="none">
            <path d="M364 475h159v79H364Z" fill="#5b3a27" stroke="#c38b54" strokeWidth="6" />
            <path d="m376 487 135 55m0-55-135 55" stroke="#8f613c" strokeWidth="5" />
            <text x="444" y="529" fill="#efd18c" fontSize="34" fontWeight="800" textAnchor="middle">
              2
            </text>
            <path d="M394 386h159v79H394Z" fill="#66432a" stroke="#d19a58" strokeWidth="6" />
            <path d="m406 398 135 55m0-55-135 55" stroke="#96683e" strokeWidth="5" />
            <text x="474" y="440" fill="#efd18c" fontSize="34" fontWeight="800" textAnchor="middle">
              4
            </text>
            <path d="M424 297h159v79H424Z" fill="#745031" stroke="#dfaa66" strokeWidth="6" />
            <path d="m436 309 135 55m0-55-135 55" stroke="#a47648" strokeWidth="5" />
            <text x="504" y="351" fill="#ffe09b" fontSize="34" fontWeight="800" textAnchor="middle">
              7
            </text>
          </g>
          <g
            className="pms-art__motion pms-art__motion--crate-pop"
            filter={glow}
            transform="rotate(9 665 315)"
          >
            <path d="M594 274h159v79H594Z" fill="#8a5832" stroke="#ffd06f" strokeWidth="7" />
            <path d="m606 286 135 55m0-55-135 55" stroke="#ba7d47" strokeWidth="5" />
            <text x="674" y="328" fill="#fff0b1" fontSize="34" fontWeight="800" textAnchor="middle">
              3
            </text>
          </g>
          <path
            d="M669 374q-2 49-63 71"
            fill="none"
            markerEnd={arrow}
            stroke="#ff7188"
            strokeDasharray="10 8"
            strokeWidth="6"
          />
          <path
            d="M655 257q31-55 91-62M661 244q44-22 85-12"
            fill="none"
            stroke="#ffe17f"
            strokeLinecap="round"
            strokeWidth="5"
          />
          <path d="M797 501h81v53h-81Z" fill="#422d27" stroke="#bc7568" strokeWidth="5" />
          <path d="m807 510 60 35m0-35-60 35" stroke="#8f514d" strokeWidth="4" />
        </g>
      );

    case 'pattern-intervals':
      return (
        <g data-tableau="intervals-merging-ribbons">
          <path d="M218 546H982" stroke="#7d5630" strokeWidth="22" />
          <g opacity="0.92">
            <path
              d="M246 313C358 287 433 350 535 322V381C431 407 356 346 246 372Z"
              fill="#4d9bb8"
              stroke="#8edcf3"
              strokeWidth="5"
            />
            <path
              d="M378 385C498 353 573 419 694 379V438C572 476 500 413 378 444Z"
              fill="#b35f86"
              stroke="#f093bb"
              strokeWidth="5"
            />
            <path
              d="M584 305C694 279 781 345 934 309V368C784 407 694 342 584 364Z"
              fill="#d19548"
              stroke="#ffd07a"
              strokeWidth="5"
            />
          </g>
          <g className="pms-art__motion pms-art__motion--ribbon-merge" filter={glow}>
            <path
              d="M261 477C421 439 535 512 650 474s192-12 286 5v68c-106-24-177-38-291-2-125 40-229-36-384 0Z"
              fill="#e4b84f"
              stroke="#ffe488"
              strokeWidth="7"
            />
            <path
              d="M286 510c150-30 250 38 365 2s191-8 263 4"
              fill="none"
              stroke="#fff0a4"
              strokeWidth="5"
            />
          </g>
          <path
            d="M486 270Q546 243 604 282M505 259l-19 11 16 15"
            fill="none"
            stroke="#77e0f4"
            strokeWidth="5"
          />
          <path
            d="M681 461q-38 30-82 19"
            fill="none"
            markerEnd={arrow}
            stroke="#ffd965"
            strokeWidth="5"
          />
          <circle cx="245" cy="342" r="11" fill="#d8f8ff" />
          <circle cx="934" cy="338" r="11" fill="#fff0b3" />
        </g>
      );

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
