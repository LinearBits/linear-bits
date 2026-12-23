import { Balloon, Coin, Critter, Door, House, Suitcase } from './dpScenePrimitives';

function ClimbingStairs({ twist }: { twist: boolean }) {
  return (
    <>
      <path d="M198 245h82v-36h82v-36h82v-36h82v-36h82" className="dp-character-scene__stair" />
      <Critter animal="rabbit" x={twist ? 426 : 349} y={twist ? 113 : 152} scale={0.9} arms="up" />
      <Critter
        animal="frog"
        x={twist ? 508 : 433}
        y={twist ? 77 : 116}
        scale={0.94}
        flip
        arms="up"
      />
      <Critter
        animal="goat"
        x={twist ? 510 : 617}
        y={twist ? 43 : 31}
        scale={0.92}
        flip
        arms="front"
      />
      {twist ? (
        <path
          d="M365 170C422 103 474 66 504 51m-2 0 13 6-4 14"
          className="dp-character-scene__action"
        />
      ) : (
        <path
          d="M304 178c42-12 69-37 93-70m29 0c40-18 72-44 100-79"
          className="dp-character-scene__action"
        />
      )}
    </>
  );
}

function DecodeWays({ twist }: { twist: boolean }) {
  return (
    <>
      <Door x={318} y={111} />
      <Door x={546} y={98} double />
      <Door x={755} y={111} locked />
      <Critter
        animal="raccoon"
        x={twist ? 567 : 236}
        y={twist ? 95 : 137}
        scale={1.02}
        arms="front"
      />
      <path
        d={
          twist
            ? 'M315 160C403 101 485 107 543 137m-9 0 15 2-9 12'
            : 'M281 173c58-28 87-29 121-16m119 0c56-26 89-20 120 5'
        }
        className="dp-character-scene__action"
      />
      {!twist ? <path d="M727 64l58 58m0-58-58 58" className="dp-character-scene__line" /> : null}
    </>
  );
}

function WordBreak({ twist }: { twist: boolean }) {
  return (
    <>
      <path d="M184 219h638" className="dp-character-scene__line" />
      {[0, 1, 2, 3].map((index) => (
        <circle
          key={index}
          cx={278 + index * 132}
          cy={200}
          r="34"
          className="dp-character-scene__ink"
        />
      ))}
      <Critter
        animal="otter"
        x={twist ? 535 : 285}
        y={twist ? 104 : 127}
        scale={1.06}
        arms="front"
      />
      {twist ? (
        <path d="M316 185h128l20-21 22 21h109" className="dp-character-scene__ink" />
      ) : (
        <path d="M320 184h258l-13-29h45l-13 29h170" className="dp-character-scene__ink" />
      )}
      <path
        d={twist ? 'M367 157c48-55 105-61 148-33m-8 0 13 7-8 11' : 'M328 155c85-67 173-70 254-26'}
        className="dp-character-scene__action"
      />
      {!twist ? <path d="M556 156l29 29m0-29-29 29" className="dp-character-scene__line" /> : null}
    </>
  );
}

function Knapsack({ twist }: { twist: boolean }) {
  return (
    <>
      {[0, 1, 2, 3].map((index) => (
        <rect
          key={index}
          x={318 + index * 91}
          y="84"
          width="68"
          height="126"
          rx="10"
          className="dp-character-scene__ink"
        />
      ))}
      <Critter
        animal="kangaroo"
        x={twist ? 670 : 325}
        y={twist ? 88 : 122}
        scale={1.02}
        flip={twist}
        arms="front"
      />
      <Suitcase x={twist ? 579 : 433} y={twist ? 137 : 154} scale={0.88} crossed={!twist} />
      <path
        d={twist ? 'M724 172C676 228 573 228 490 191m8 1-16-3 7-14' : 'M372 171c63-45 123-44 184-4'}
        className="dp-character-scene__action"
      />
      {twist ? <path d="M523 130l44 44m0-44-44 44" className="dp-character-scene__line" /> : null}
    </>
  );
}

function CoinChange({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter animal="penguin" x={315} y={121} scale={1.1} arms="front" />
      {[0, 1, 2, 3].map((index) => (
        <Coin key={index} x={440 + index * 88} y={twist ? 164 - index * 28 : 182} r={17} />
      ))}
      <path d="M414 211h333" className="dp-character-scene__line" />
      {twist ? (
        <>
          <path
            d="M732 76c22-28 53 2 28 24-25 22 8 48 30 19"
            className="dp-character-scene__line"
          />
          <path d="M748 100c-16 12-17 36 2 46" className="dp-character-scene__line" />
        </>
      ) : (
        <path
          d="M390 176c37-50 89-61 128-41m-7 0 14 7-8 13"
          className="dp-character-scene__action"
        />
      )}
      <path d="M294 199c26-30 55-43 94-44" className="dp-character-scene__line" />
    </>
  );
}

function HouseRobber({ twist }: { twist: boolean }) {
  return (
    <>
      <House x={258} y={122} awake={twist} />
      <House x={458} y={122} awake={!twist} />
      <House x={658} y={122} awake={twist} />
      <Critter
        animal="raccoon"
        x={twist ? 708 : 458}
        y={twist ? 119 : 114}
        scale={0.95}
        flip={twist}
        arms="front"
      />
      {twist ? (
        <path
          d="M343 189c72-55 148-55 225 0m7 0c61-54 126-54 186 0"
          className="dp-character-scene__action"
        />
      ) : (
        <path
          d="M499 102c33-46 71-46 104 0m-7 0 13 8-9 10"
          className="dp-character-scene__action"
        />
      )}
      {!twist ? <path d="M420 105l65 65m0-65-65 65" className="dp-character-scene__line" /> : null}
    </>
  );
}

function Partition({ twist }: { twist: boolean }) {
  return (
    <>
      <path d={`M300 189h398${twist ? '' : 'l-23 22H323Z'}`} className="dp-character-scene__ink" />
      <path d="M499 188v44m-31 0h62" className="dp-character-scene__line" />
      <Critter animal="beaver" x={348} y={102} scale={0.95} arms="front" />
      <Critter animal="beaver" x={650} y={102} scale={0.95} flip arms="front" />
      <Suitcase x={twist ? 369 : 331} y={twist ? 160 : 146} scale={0.72} />
      <Suitcase x={twist ? 590 : 650} y={twist ? 160 : 136} scale={0.72} />
      {twist ? (
        <path d="M498 67c25 18 28 47 2 63-25-16-23-45-2-63Z" className="dp-character-scene__ink" />
      ) : (
        <path d="M489 74l22 22m0-22-22 22" className="dp-character-scene__line" />
      )}
    </>
  );
}

function UniquePaths({ twist }: { twist: boolean }) {
  return (
    <>
      {[0, 1, 2].flatMap((row) =>
        [0, 1, 2].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={406 + col * 65}
            y={74 + row * 58}
            width="52"
            height="46"
            rx="8"
            className="dp-character-scene__ink"
          />
        )),
      )}
      <Critter animal="bee" x={twist ? 487 : 438} y={twist ? 32 : 45} scale={0.8} arms="front" />
      <Critter animal="bee" x={twist ? 371 : 347} y={twist ? 118 : 153} scale={0.8} arms="front" />
      <path d="M493 113v44m-42-22h43" className="dp-character-scene__action" />
      <path
        d={
          twist
            ? 'M517 135c28 15 31 52 4 66-27-14-29-49-4-66Z'
            : 'M516 147c18 12 18 38 0 49-18-11-18-37 0-49Z'
        }
        className="dp-character-scene__ink"
      />
      <path d="M516 162v33m-16-16h32" className="dp-character-scene__line" />
    </>
  );
}

function MinimumPathSum({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter
        animal="snail"
        x={twist ? 604 : 316}
        y={twist ? 134 : 142}
        scale={0.94}
        arms="front"
      />
      <path d="M248 210H768" className="dp-character-scene__line" />
      {[0, 1, 2, 3].map((index) => (
        <path
          key={index}
          d={`M${399 + index * 93} 210c-18-30 20-46 39-21 15 20-4 42-39 21Z`}
          className="dp-character-scene__ink"
        />
      ))}
      <path
        d={
          twist
            ? 'M356 176C424 109 514 109 590 161m-7 0 14 4-8 13'
            : 'M354 179c57-55 110-55 160-4m19-3c52-40 105-39 161 3'
        }
        className="dp-character-scene__action"
      />
      {twist ? (
        <path d="M514 103l24-36 24 36" className="dp-character-scene__ink" />
      ) : (
        <path d="M507 82l48 48m0-48-48 48" className="dp-character-scene__line" />
      )}
    </>
  );
}

function MaximalSquare({ twist }: { twist: boolean }) {
  const blocks = twist
    ? [
        [420, 113],
        [477, 113],
        [420, 170],
        [477, 170],
      ]
    : [
        [420, 170],
        [477, 170],
        [477, 113],
      ];
  return (
    <>
      {blocks.map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width="50"
          height="50"
          rx="7"
          className="dp-character-scene__ink"
        />
      ))}
      <Critter animal="rabbit" x={361} y={112} scale={0.86} arms="front" />
      <Critter animal="rabbit" x={542} y={104} scale={0.86} flip arms="front" />
      <Critter animal="rabbit" x={544} y={181} scale={0.74} flip arms="up" />
      {twist ? (
        <path d="M413 91c48-46 98-44 147 1" className="dp-character-scene__action" />
      ) : (
        <path
          d="M385 148c22-39 42-51 70-54m70 3c28 7 44 23 55 47"
          className="dp-character-scene__action"
        />
      )}
    </>
  );
}

function Lcs({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter animal="fox" x={334} y={118} scale={1.05} arms="front" />
      <Critter animal="octopus" x={673} y={121} scale={1.03} flip arms="wide" />
      <path
        d="M383 116C454 43 546 43 624 116M383 150C457 223 552 222 624 150"
        className="dp-character-scene__line"
      />
      <path
        d={
          twist
            ? 'M410 121C456 97 500 96 541 124m-2 0 17-12m-17 12 16 12'
            : 'M410 149C454 123 498 123 541 149m2 0 17-12m-17 12 16 12'
        }
        className="dp-character-scene__action"
      />
      <circle
        cx={twist ? 546 : 500}
        cy={twist ? 124 : 149}
        r="17"
        className="dp-character-scene__ink"
      />
    </>
  );
}

function EditDistance({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter animal="chameleon" x={300} y={121} scale={1.02} arms="front" />
      <Critter animal="fox" x={483} y={124} scale={0.94} cape={false} />
      <Critter animal="rabbit" x={682} y={124} scale={0.94} cape={false} flip />
      {twist ? (
        <>
          <path
            d="M390 102c20-32 46-32 68 0m95 0c20-32 46-32 68 0"
            className="dp-character-scene__action"
          />
          <path d="M479 196l30-30m-30 0 30 30" className="dp-character-scene__line" />
          <path d="M649 183l22-34 22 34" className="dp-character-scene__ink" />
        </>
      ) : (
        <>
          <path d="M385 147h59m92 0h62" className="dp-character-scene__line" />
          <circle cx="506" cy="147" r="22" className="dp-character-scene__ink" />
        </>
      )}
      <path d="M246 207h515" className="dp-character-scene__line" />
    </>
  );
}

function Palindromes({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter animal="owl" x={335} y={122} scale={1.05} arms="front" />
      <Critter animal="owl" x={668} y={122} scale={1.05} flip arms="front" />
      <path
        d="M397 86C461 39 542 39 607 86M397 180C461 227 542 227 607 180"
        className="dp-character-scene__line"
      />
      {twist ? (
        <>
          <Critter animal="owl" x={478} y={148} scale={0.44} cape={false} />
          <Critter animal="owl" x={522} y={148} scale={0.44} flip cape={false} />
          <path d="M407 129c61-37 129-37 190 0" className="dp-character-scene__action" />
        </>
      ) : (
        <path d="M418 129c28-24 61-31 82-31s54 7 82 31" className="dp-character-scene__action" />
      )}
    </>
  );
}

function BurstBalloons({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter animal="octopus" x={500} y={159} scale={1.04} arms="up" />
      <Balloon x={348} y={88} popped={twist} />
      <Balloon x={500} y={61} />
      <Balloon x={652} y={88} popped={twist} />
      {twist ? (
        <>
          <path d="M468 31l32-30 32 30-32 28Z" className="dp-character-scene__ink" />
          <path
            d="M387 146c38 30 70 39 110 39s73-9 116-39"
            className="dp-character-scene__action"
          />
        </>
      ) : (
        <path
          d="M380 129c38-45 91-58 147-31m-4 0 15 5-9 12"
          className="dp-character-scene__action"
        />
      )}
    </>
  );
}

function Lis({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter
        animal="giraffe"
        x={twist ? 379 : 341}
        y={twist ? 133 : 150}
        scale={0.72}
        cape={false}
      />
      <Critter
        animal="giraffe"
        x={twist ? 508 : 500}
        y={twist ? 91 : 114}
        scale={1.02}
        cape={false}
      />
      <Critter
        animal="giraffe"
        x={twist ? 660 : 679}
        y={twist ? 37 : 69}
        scale={1.3}
        cape={false}
      />
      <Critter
        animal="rhino"
        x={twist ? 812 : 259}
        y={twist ? 142 : 143}
        scale={0.8}
        flip={!twist}
        cape={false}
      />
      <path d="M249 224h555" className="dp-character-scene__line" />
      {twist ? (
        <path
          d="M398 168c35-33 66-52 96-66m46 0c36-29 68-47 103-67"
          className="dp-character-scene__action"
        />
      ) : (
        <path d="M290 181c116-75 240-80 369-40" className="dp-character-scene__action" />
      )}
      <circle cx={twist ? 828 : 204} cy="72" r="24" className="dp-character-scene__ink" />
      <path d={`M${twist ? 828 : 204} 58v16l11 8`} className="dp-character-scene__line" />
    </>
  );
}

function StockCooldown({ twist }: { twist: boolean }) {
  return (
    <>
      {[0, 1, 2].map((index) => (
        <rect
          key={index}
          x={307 + index * 132}
          y="70"
          width="106"
          height="143"
          rx="13"
          className="dp-character-scene__ink"
        />
      ))}
      <Critter
        animal="ferret"
        x={twist ? 569 : 357}
        y={twist ? 119 : 119}
        scale={0.9}
        arms="front"
      />
      <path
        d={
          twist
            ? 'M399 140c49 42 96 42 151 0m18 0c49 42 95 42 149 0'
            : 'M397 140c50-42 98-42 151 0m17 0c50-42 99-42 151 0'
        }
        className="dp-character-scene__action"
      />
      {twist ? (
        <>
          <path d="M607 100l27-27 27 27-27 29Z" className="dp-character-scene__ink" />
          <path d="M619 102h30m-15-15v30" className="dp-character-scene__line" />
        </>
      ) : (
        <path d="M473 84c21-30 45-30 66 0" className="dp-character-scene__line" />
      )}
    </>
  );
}

function PersonalScene({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter animal="fox" x={twist ? 434 : 356} y={twist ? 115 : 122} scale={1.05} arms="front" />
      <Critter
        animal="rabbit"
        x={twist ? 572 : 649}
        y={twist ? 115 : 122}
        scale={1.05}
        flip
        arms="front"
      />
      <path
        d={twist ? 'M451 136c37-53 76-53 117 0m-7 0 16 4-10 13' : 'M401 169c56-51 138-51 197 0'}
        className="dp-character-scene__action"
      />
      <path d="M455 205l45-35 45 35-45 34Z" className="dp-character-scene__ink" />
      <path d="M481 205h38m-19-19v38" className="dp-character-scene__line" />
    </>
  );
}

export function DpSceneArtwork({ id, twist }: { id: string | null; twist: boolean }) {
  if (id === 'climbing-stairs') return <ClimbingStairs twist={twist} />;
  if (id === 'decode-ways') return <DecodeWays twist={twist} />;
  if (id === 'word-break') return <WordBreak twist={twist} />;
  if (id === 'zero-one-knapsack') return <Knapsack twist={twist} />;
  if (id === 'coin-change') return <CoinChange twist={twist} />;
  if (id === 'house-robber') return <HouseRobber twist={twist} />;
  if (id === 'partition-equal-subset-sum') return <Partition twist={twist} />;
  if (id === 'unique-paths') return <UniquePaths twist={twist} />;
  if (id === 'minimum-path-sum') return <MinimumPathSum twist={twist} />;
  if (id === 'maximal-square') return <MaximalSquare twist={twist} />;
  if (id === 'longest-common-subsequence') return <Lcs twist={twist} />;
  if (id === 'edit-distance') return <EditDistance twist={twist} />;
  if (id === 'count-palindromic-substrings') return <Palindromes twist={twist} />;
  if (id === 'burst-balloons') return <BurstBalloons twist={twist} />;
  if (id === 'longest-increasing-subsequence') return <Lis twist={twist} />;
  if (id === 'stock-with-cooldown') return <StockCooldown twist={twist} />;
  return <PersonalScene twist={twist} />;
}
