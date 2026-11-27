import { feedGameHeader, GAME_CATALOGUE, gameById, gameName } from './game-catalogue';

describe('Shared game catalogue', () => {
  it('uses unique Start.gg IDs across classic and newer games', () => {
    expect(new Set(GAME_CATALOGUE.map(g => g.id)).size).toBe(GAME_CATALOGUE.length);
    for (const id of [17, 4985, 107706, 114292]) expect(gameById(id)?.id).toBe(id);
  });
  it('keeps names and artwork consistent while allowing unknown backend games', () => {
    expect(gameName(17, 'TEKKEN7')).toBe('Tekken 7');
    expect(gameName(4985)).toBe('Tekken Tag Tournament 2');
    expect(gameName(107706)).toContain('Tōkon');
    expect(gameName(999, 'Future game')).toBe('Future game');
    expect(gameName(999)).toBe('Game 999');
    expect(feedGameHeader(17)).toBe('/assets/game-headers/17.jpg');
    expect(feedGameHeader(4985)).toBe('/assets/game-headers/4985.png');
    expect(gameById(17)?.image).toBe(feedGameHeader(17)!);
    expect(feedGameHeader(999)).toBeNull();
    expect(feedGameHeader(107706)).toBeNull(); // Provider does not publish this header yet.
  });
});
