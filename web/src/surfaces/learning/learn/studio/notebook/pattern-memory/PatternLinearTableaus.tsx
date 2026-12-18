import type { ReactNode } from 'react';

export function renderLinearTableau({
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

    default:
      return null;
  }
}
