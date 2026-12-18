import { Scene } from '../ScribbleStepLayout';
import { Arrow, Box, Check, Face, Hand, Hatch, Ring, Wash } from '../ScribbleDoodles';
import { roughRoundRect } from '../scribbleInk';
import { Badge, IconDoodle } from './IconDoodles';
import { Footer, Headline, textWidth, type FrameProps } from './SpecSceneChrome';
import type { CardsScene, GrowthScene, StoryScene } from './scribbleSpec';

/* ---- story ---- */

export function StorySceneView({
  scene,
  tone,
  label,
}: { scene: StoryScene } & Omit<FrameProps, 'frame' | 'intro'>) {
  const n = scene.props.length;
  const scale = n <= 2 ? 1.25 : n === 3 ? 1.1 : n === 4 ? 0.95 : 0.82;
  const px = 100 * scale;
  const slot = 584 / n;
  const centre = (i: number) => 28 + slot * (i + 0.5);
  const top = 190 - px / 2 - 8;
  return (
    <Scene label={label}>
      <Headline text={scene.headline} tone={tone} />
      {scene.props.map((prop, i) => {
        const cx = centre(i);
        const t = 0.2 + i * 0.35;
        return (
          <g key={`${prop.icon}-${i}`}>
            <IconDoodle
              icon={prop.icon}
              x={cx - px / 2}
              y={top}
              scale={scale}
              tone={prop.tone}
              delay={t}
            />
            {prop.badge ? (
              <Badge
                x={cx + px / 2 - 8}
                y={top + 6}
                text={prop.badge}
                tone={prop.tone}
                delay={t + 0.8}
              />
            ) : null}
            <Hand
              x={cx}
              y={top + px + 26}
              size={18}
              anchor="middle"
              tone={prop.tone}
              delay={t + 0.7}
            >
              {prop.label}
            </Hand>
            {prop.sub ? (
              <Hand
                x={cx}
                y={top + px + 50}
                size={15}
                anchor="middle"
                tone="faint"
                delay={t + 0.85}
              >
                {prop.sub}
              </Hand>
            ) : null}
          </g>
        );
      })}
      {scene.arrows?.map((arrow, i) => {
        const forward = arrow.to > arrow.from;
        const x1 = centre(arrow.from) + (forward ? px / 2 : -px / 2) * 0.8;
        const x2 = centre(arrow.to) - (forward ? px / 2 : -px / 2) * 0.8;
        const span = Math.abs(arrow.to - arrow.from);
        const lift = 24 + span * 14;
        const y = top + 4;
        const t = 0.6 + n * 0.35 + i * 0.25;
        return (
          <g key={`arrow-${i}`}>
            <Arrow
              x1={x1}
              y1={y}
              x2={x2}
              y2={y}
              lift={lift}
              tone={arrow.tone ?? 'faint'}
              dashed={arrow.dashed ?? false}
              delay={t}
            />
            {arrow.label ? (
              <Hand
                x={(x1 + x2) / 2}
                y={y - lift / 2 - 8}
                size={14}
                anchor="middle"
                tone={arrow.tone ?? 'faint'}
                delay={t + 0.3}
              >
                {arrow.label}
              </Hand>
            ) : null}
          </g>
        );
      })}
      <Footer text={scene.footer} delay={0.8 + n * 0.4} />
    </Scene>
  );
}

/* ---- cards ---- */

export function CardsSceneView({
  scene,
  tone,
  label,
}: { scene: CardsScene } & Omit<FrameProps, 'frame' | 'intro'>) {
  const n = scene.cards.length;
  const gap = 24;
  const w = (584 - gap * (n - 1)) / n;
  const anyWins = scene.cards.some((card) => card.wins);
  return (
    <Scene label={label}>
      <Headline text={scene.headline} tone={tone} />
      {scene.cards.map((card, i) => {
        const x = 28 + i * (w + gap);
        const y = 84;
        const t = 0.2 + i * 0.6;
        const faded = anyWins && !card.wins;
        // The icon sits beside the first two lines when they leave room for it,
        // otherwise lower down, in the gap above the big value.
        const longest = Math.max(0, ...card.lines.slice(0, 2).map((line) => textWidth(line, 15)));
        const iconHigh = 16 + longest + 8 <= w - 66;
        return (
          <g key={`${card.title}-${i}`} className={faded ? 'sx-card--lost' : undefined}>
            <Wash d={roughRoundRect(x, y, w, 236, 16)} tone="card" delay={t} />
            <Box
              x={x}
              y={y}
              w={w}
              h={236}
              radius={16}
              width={card.wins ? 3 : 2}
              tone={card.wins ? card.tone : 'ink'}
              delay={t}
            />
            <Hatch
              x={x + 6}
              y={y + 6}
              w={w - 12}
              h={44}
              tone={card.tone}
              gap={7}
              opacity={0.22}
              delay={t + 0.2}
            />
            <Hand x={x + 16} y={y + 36} size={20} tone={card.tone} delay={t + 0.2}>
              {card.title}
            </Hand>
            {card.icon ? (
              <IconDoodle
                icon={card.icon}
                x={iconHigh ? x + w - 66 : x + w - 54}
                y={iconHigh ? y + 56 : y + 140}
                scale={iconHigh ? 0.52 : 0.4}
                tone={card.tone}
                delay={t + 0.3}
              />
            ) : null}
            {card.lines.map((line, k) => (
              <Hand key={k} x={x + 16} y={y + 80 + k * 28} size={15} delay={t + 0.35 + k * 0.1}>
                {line}
              </Hand>
            ))}
            {card.value ? (
              <Hand x={x + 16} y={y + 210} size={30} tone={card.tone} delay={t + 0.6}>
                {card.value}
              </Hand>
            ) : null}
            {card.wins ? (
              <>
                <Check x={x + w - 40} y={y + 206} s={26} tone={card.tone} delay={t + 0.9} />
                {card.value ? (
                  <Ring
                    cx={x + 16 + textWidth(card.value, 30) / 2}
                    cy={y + 200}
                    rx={textWidth(card.value, 30) / 2 + 16}
                    ry={24}
                    tone={card.tone}
                    width={2.4}
                    delay={t + 1}
                  />
                ) : null}
              </>
            ) : null}
          </g>
        );
      })}
      <Footer text={scene.footer} delay={0.6 + n * 0.7} />
    </Scene>
  );
}

/* ---- growth ---- */

export function GrowthSceneView({
  scene,
  tone,
  label,
}: { scene: GrowthScene } & Omit<FrameProps, 'frame' | 'intro'>) {
  const left = scene.icon ? 190 : 70;
  const rows = scene.rows.length;
  return (
    <Scene label={label}>
      <Headline text={scene.headline} tone={tone} />
      {scene.icon ? (
        <IconDoodle icon={scene.icon} x={30} y={130} scale={1.3} tone={tone} delay={0.2} />
      ) : null}
      {scene.rows.map((row, i) => {
        const size = 17 + i * (12 / Math.max(1, rows - 1));
        const last = i === rows - 1;
        const t = 0.6 + i * 0.45;
        return (
          <Hand
            key={`${row.left}-${i}`}
            x={left}
            y={104 + i * 58}
            size={size}
            tone={last ? 'pink' : 'ink'}
            delay={t}
          >
            <tspan style={{ fill: 'var(--sx-faint-text)' }}>{row.left} → </tspan>
            {row.right}
          </Hand>
        );
      })}
      <Face cx={594} cy={370} r={24} mood={scene.mood ?? 'dizzy'} delay={0.8 + rows * 0.45} />
      <Footer text={scene.footer} delay={1 + rows * 0.45} />
    </Scene>
  );
}

/* ---- array ---- */
