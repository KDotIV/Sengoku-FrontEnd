import type { AddressEventResult } from '../../services/event-location.service';
import { GAME_CATALOGUE, GameDefinition, TournamentCardHeader, gameById } from '../../shared/game-catalogue';

const DEFAULT_HEADER: TournamentCardHeader = {
  image: '', className: 'game-default', name: 'Tournament'
};

function normalizeGameText(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const GAME_MATCHERS = GAME_CATALOGUE.map(game => ({
  game,
  aliases: [game.name, ...game.aliases].map(alias => ` ${normalizeGameText(alias)} `)
}));

function matchGames(values: (string | undefined)[]): GameDefinition[] {
  const text = ` ${normalizeGameText(values.filter(Boolean).join(' '))} `;
  return GAME_MATCHERS.filter(({ aliases }) => aliases.some(alias => text.includes(alias)))
    .map(({ game }) => game);
}

export function getTournamentCardHeader(
  event: AddressEventResult, selectedGames: readonly number[] = []
): TournamentCardHeader {
  const gameId = Number(event.gameId);
  const knownGame = gameById(gameId);
  if (knownGame) {
    return knownGame;
  }

  // Explicit game metadata wins over titles/descriptions advertising other brackets.
  const gameNames = [event.gameName, event.videoGameName, event.videogameName];
  const namedGames = matchGames(gameNames);
  if (namedGames.length === 1) {
    return namedGames[0];
  }
  if (gameId > 0 || gameNames.some(name => name?.trim())) {
    return DEFAULT_HEADER;
  }

  const mentionedGames = matchGames([event.eventName, event.eventDescription, event.urlSlug]);
  if (mentionedGames.length > 0) {
    return mentionedGames.length === 1 ? mentionedGames[0] : DEFAULT_HEADER;
  }

  // Older API responses omit the game. A single search filter is unambiguous.
  return selectedGames.length === 1
    ? gameById(selectedGames[0]) ?? DEFAULT_HEADER
    : DEFAULT_HEADER;
}
