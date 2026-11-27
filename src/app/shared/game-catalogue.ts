import { environment } from '../../environments/environment-api';

export interface TournamentCardHeader {
  image: string;
  className: string;
  name: string;
}

export interface GameDefinition extends TournamentCardHeader {
  /** start.gg videogame ID, sent to QueryEventsByLocation as GameIds. */
  id: number;
  aliases: readonly string[];
  /** File published by Provider; absent when only local artwork is available. */
  feedHeader?: string;
}

/** Presentation metadata shared by finder, leagues and feed previews.
 * Feed options from Provider remain authoritative for enabled subscription choices.
 */
export const GAME_CATALOGUE: readonly GameDefinition[] = [
  {
    feedHeader: '33945.jpg', id: 33945, name: 'Guilty Gear Strive',
    image: '/TournamentCards/Striveheader.jpg', className: 'game-strive',
    aliases: ['Guilty Gear Strive', 'GGST', 'Strive']
  },
  {
    feedHeader: '1386.jpg', id: 1386, name: 'Smash Ultimate',
    image: '/TournamentCards/SmashUltimateheader.jpg', className: 'game-smash',
    aliases: ['Super Smash Bros Ultimate', 'SSBU']
  },
  {
    feedHeader: '43868.jpg', id: 43868, name: 'Street Fighter 6',
    image: '/TournamentCards/SF6header.jpg', className: 'game-sf6',
    aliases: ['SF6', 'Street Fighter VI']
  },
  {
    feedHeader: '49783.png', id: 49783, name: 'Tekken 8',
    image: '/TournamentCards/T8header.png', className: 'game-t8',
    aliases: ['T8', 'Tekken VIII']
  },
  {
    id: 17, name: 'Tekken 7', feedHeader: '17.jpg',
    image: providerGameHeader('17.jpg'), className: 'game-t7',
    aliases: ['T7', 'Tekken VII']
  },
  {
    id: 4985, name: 'Tekken Tag Tournament 2', feedHeader: '4985.png',
    image: providerGameHeader('4985.png'), className: 'game-ttt2',
    aliases: ['Tekken Tag 2', 'TTT2', 'Tag Tournament 2']
  },
  {
    id: 107706, name: 'MARVEL Tōkon: Fighting Souls',
    image: '/TournamentCards/TOKONheader.jpg', className: 'game-tokon',
    aliases: ['Marvel Tokon', 'Tokon', 'Fighting Souls']
  },
  {
    id: 114292, name: 'Avatar Legends: The Fighting Game',
    image: '/TournamentCards/AvatarLegendsheader.jpg', className: 'game-avatar',
    aliases: ['Avatar Legends', 'Avatar The Last Airbender', 'Avatar Last Airbender', 'ATLA', 'AVL']
  },
  {
    feedHeader: '48548.jpg', id: 48548, name: 'Granblue Fantasy Versus: Rising',
    image: '/TournamentCards/GBVSRheader.jpg', className: 'game-gbvsr',
    aliases: ['Granblue Versus Rising', 'GBVSR']
  },
  {
    feedHeader: '610.jpg', id: 610, name: 'Third Strike',
    image: '/TournamentCards/ThirdStrikeheader.png', className: 'game-third-strike',
    aliases: ['3rd Strike', 'SF3TS', 'SFIII3S', '3S']
  },
  {
    feedHeader: '36963.jpg', id: 36963, name: 'The King of Fighters XV',
    image: '/TournamentCards/KOFXVheader.jpg', className: 'game-kof',
    aliases: ['KOF XV', 'KOFXV', 'KOF 15', 'KOF15', 'King of Fighters XV', 'King of Fighters 15']
  },
  {
    feedHeader: '5582.jpg', id: 5582, name: 'Soul Calibur II',
    image: '/TournamentCards/SC2header.png', className: 'game-sc2',
    aliases: ['Soul Calibur 2', 'SoulCalibur II', 'SoulCalibur 2', 'SC2']
  },
  {
    feedHeader: '48599.jpg', id: 48599, name: 'Mortal Kombat 1',
    image: '/TournamentCards/MK1header.jpg', className: 'game-mk1',
    aliases: ['MK1', 'MK 1']
  },
  {
    feedHeader: '287.jpg', id: 287, name: 'Dragon Ball FighterZ',
    image: '/TournamentCards/DBFZheader.jpg', className: 'game-dbfz',
    aliases: ['Dragonball FighterZ', 'DBFZ']
  },
  {
    feedHeader: '1.jpg', id: 1, name: 'Smash Melee',
    image: '/TournamentCards/SmashMeleeheader.png', className: 'game-melee',
    aliases: ['Super Smash Bros Melee', 'SSBM', 'Melee']
  }
];

const gamesById = new Map(GAME_CATALOGUE.map(game => [game.id, game]));

export function gameById(id: number): GameDefinition | undefined { return gamesById.get(id); }
export function gameName(id: number, fallback?: string | null): string {
  return gameById(id)?.name ?? (fallback?.trim() || `Game ${id}`);
}
export function feedGameHeader(id: number): string | null {
  const file = gameById(id)?.feedHeader;
  return file ? providerGameHeader(file) : null;
}
function providerGameHeader(file: string): string {
  const origin = environment.apiUrl.startsWith('https://') ? new URL(environment.apiUrl).origin : '';
  return `${origin}/assets/game-headers/${file}`;
}
