import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_LOCALE } from '../types';
import { getArcadeStrings } from './index';

describe('arcade messages', () => {
  it('defaults to English locale', () => {
    expect(DEFAULT_GAME_LOCALE).toBe('en');
  });

  it('returns Arabic strings for ar locale', () => {
    const t = getArcadeStrings('ar');
    expect(t.header.games).toBe('الألعاب');
    expect(t.lobby.title).toBeTruthy();
    expect(t.picker.title).toBeTruthy();
    expect(t.shareRoom.roomCode).toBeTruthy();
  });

  it('returns English strings for en locale', () => {
    const t = getArcadeStrings('en');
    expect(t.header.games).toBe('Games');
    expect(t.lobby.title).toBe('Play with friends');
    expect(t.picker.title).toBe('Pick a game');
    expect(t.picker.filterAll).toBe('All');
    expect(t.picker.howToPlay).toBe('How to play:');
    expect(t.shareRoom.roomCode).toBe('Room code');
    expect(t.room.readyUp).toBe('Ready up');
    expect(t.leaderboard.title).toBe('Leaderboards');
  });

  it('agrees counted nouns with the count in English', () => {
    const t = getArcadeStrings('en');
    expect(t.gallery.gamesCount(1)).toBe('1 game');
    expect(t.gallery.gamesCount(0)).toBe('0 games');
    expect(t.gallery.gamesCount(12)).toBe('12 games');
  });

  it('uses the Arabic one, two, few, and many forms', () => {
    const t = getArcadeStrings('ar');
    expect(t.gallery.gamesCount(1)).toBe('لعبة واحدة');
    expect(t.gallery.gamesCount(2)).toBe('لعبتان');
    expect(t.gallery.gamesCount(5)).toBe('5 ألعاب');
    expect(t.gallery.gamesCount(11)).toBe('11 لعبة');
    expect(t.room.needMorePlayers(1)).toBe('يلزم لاعب آخر للبدء');
    expect(t.room.spectatorCount(3)).toBe('3 مشاهدين');
    expect(t.hub.votes(100)).toBe('100 صوت');
  });

  it('localizes load failures and the retry action', () => {
    expect(getArcadeStrings('en').status.retry).toBe('Try again');
    expect(getArcadeStrings('ar').status.retry).not.toBe('Try again');
    expect(getArcadeStrings('ar').leaderboard.loadError).toBeTruthy();
  });

  it('formats waiting reconnect with partner name', () => {
    const t = getArcadeStrings('en');
    expect(t.waitingReconnect('Alex')).toContain('Alex');
    expect(t.waitingReconnect('Alex')).toContain('reconnect');
  });
});

describe('arcade strings the module surfaces still hard-code', () => {
  it('words the shared timer in both languages', () => {
    expect(getArcadeStrings('en').timer.timeUp).toBe("Time's up!");
    expect(getArcadeStrings('ar').timer.shortcut).not.toBe(getArcadeStrings('en').timer.shortcut);
  });

  it('has a localized copy of every new label in both languages', () => {
    for (const locale of ['en', 'ar'] as const) {
      const t = getArcadeStrings(locale);
      for (const value of [
        t.toast.dismiss,
        t.hub.clearSearch,
        t.hub.mapFallback,
        t.room.changeGameConfirmTitle,
        t.room.changeGameConfirmBody,
        t.room.changeGameConfirmCancel,
        t.room.matchCrashed,
        t.room.matchCrashedHint,
        t.profile.adminBadge,
        t.profile.xpUnit,
        t.profile.won,
        t.profile.lost,
        t.puzzle.photo.deleteTitle,
        t.puzzle.photo.deleteConfirm,
        t.puzzle.photo.deleteCancel,
      ]) {
        expect(value.trim()).not.toBe('');
      }
    }
    expect(getArcadeStrings('ar').toast.dismiss).not.toBe(getArcadeStrings('en').toast.dismiss);
  });

  it('words the surface crashes, the no-match hint, and the leaderboard freshness in both languages', () => {
    const en = getArcadeStrings('en');
    expect(en.header.arcadeCrashed).toBe('Could not show the arcade.');
    expect(en.room.surfaceCrashed).toBe('Could not show the room.');
    expect(en.status.crashHint).toBe('The rest of the page still works.');
    expect(en.hub.noResultsHint).toBe('Try fewer filters or a different search.');
    expect(en.leaderboard.refresh).toBe('Refresh');
    expect(en.leaderboard.updated).toBe('Updated');
    const ar = getArcadeStrings('ar');
    expect(ar.header.arcadeCrashed).toBe('تعذّر عرض صالة الألعاب.');
    expect(ar.room.surfaceCrashed).toBe('تعذّر عرض الغرفة.');
    expect(ar.status.crashHint).toBe('بقية الصفحة ما زالت تعمل.');
    for (const value of [ar.hub.noResultsHint, ar.leaderboard.refresh, ar.leaderboard.updated]) {
      expect(value.trim()).not.toBe('');
    }
    expect(ar.leaderboard.refresh).not.toBe(en.leaderboard.refresh);
  });

  it('keeps the English puzzle copy the games show today', () => {
    const { puzzle } = getArcadeStrings('en');
    expect(puzzle.boardSize).toBe('Board size');
    expect(puzzle.mute).toBe('Mute sounds');
    expect(puzzle.unmute).toBe('Unmute sounds');
    expect(puzzle.photo.deleteTitle).toBe('Delete this photo?');
    expect(puzzle.photo.deleteConfirm).toBe('Delete photo');
    expect(puzzle.photo.deleteBody('Beach')).toBe(
      "“Beach” will be removed from this device. This can't be undone.",
    );
    expect(puzzle.photo.added('Beach')).toBe('Added Beach.');
    expect(puzzle.matchScore(2, 1)).toBe('Match score 2 – 1');
    expect(puzzle.allPiecesPlaced(12)).toBe('All 12 pieces moved into place.');
  });

  it('agrees puzzle counts with the number in both languages', () => {
    const en = getArcadeStrings('en').puzzle;
    expect(en.moves(1)).toBe('1 move');
    expect(en.moves(4)).toBe('4 moves');
    expect(en.players(2)).toBe('2 players');
    const ar = getArcadeStrings('ar').puzzle;
    expect(ar.pieces(1)).toBe('قطعة واحدة');
    expect(ar.pieces(2)).toBe('قطعتان');
    expect(ar.pieces(6)).toBe('6 قطع');
    expect(ar.pieces(12)).toBe('12 قطعة');
    expect(ar.pairs(10)).toBe('10 أزواج');
    expect(ar.players(2)).toBe('لاعبان');
  });
});

describe('game common strings', () => {
  it('exports shared keys for en and ar', async () => {
    const { getGameCommonStrings } = await import('../gameCommon');
    expect(getGameCommonStrings('en').playAgain).toBe('Run it back');
    expect(getGameCommonStrings('ar').you).toBe('أنت');
  });

  it('localizes the versus chip and the short seconds count', async () => {
    const { getGameCommonStrings } = await import('../gameCommon');
    expect(getGameCommonStrings('en').versus).toBe('vs');
    expect(getGameCommonStrings('en').shortSeconds(9)).toBe('9s');
    expect(getGameCommonStrings('ar').versus).toBe('ضد');
    expect(getGameCommonStrings('ar').shortSeconds(9)).toBe('9 ث');
  });
});
