import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useChainGame } from '../ChainGameProvider';

export function IntroCard() {
  const game = useChainGame();
  const { level } = game;

  return (
    <DojoGameIntro
      game={game}
      detail={
        level.mode === 'reverse'
          ? 'Four beats per node: save, wire, prev, curr.'
          : "Floyd's rounds: slow hops one, then fast hops two."
      }
    />
  );
}
