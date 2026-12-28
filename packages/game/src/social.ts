import type { TSex } from './characters';
import type { MEDALS } from './rewards';

/*
 * Ranking, letters, soul mates and guilds. The numbers are from the texts of the original's client
 * (`data02.0m`) and from the community's public server; what is a guess says so.
 */

/** As many as the original's list has room for. */
export const RANKING_ROWS = 10;
/** `change` is how many places someone went up. The experience is that of the last update. */
export type TRankingRow = { id: string; name: string; rank: number; change: number; exp: number };
/** Pages count from 0. */
export type TRankingPage = {
  rows: TRankingRow[];
  page: number;
  pageCount: number;
  /** Null for whoever made their character after the last update. */
  ownRank: number | null;
  /** Who was searched for. */
  foundId?: string;
};
/** One of them. */
export type TRankingQuery = { page: number } | { name: string } | { rank: number };

/** Won so far. */
export type TMedalCounts = Record<(typeof MEDALS)[number], number>;

export const LETTER_KINDS = ['normal', 'love', 'battle'] as const;
export type TLetterKind = (typeof LETTER_KINDS)[number];
/** In gold. */
export const POSTAGE: Record<TLetterKind, number> = { normal: 100, love: 200, battle: 200 };
export const MAX_LETTER_TITLE = 20;
export const MAX_LETTER_TEXT = 256;
/** The oldest are not shown, as in the original. How many it shows is a guess. */
export const MAX_LETTERS = 100;
export type TLetter = {
  id: number;
  from: string;
  kind: TLetterKind;
  title: string;
  text: string;
  /** ISO 8601. */
  sentAt: string;
  isRead: boolean;
};
export type TNewLetter = Pick<TLetter, 'kind' | 'title' | 'text'> & { to: string };

/** Love letters are only for the other sex, as announced by the server the user plays on. */
export const canWriteTo = (kind: TLetterKind, from: TSex, to: TSex): boolean =>
  kind !== 'love' || from !== to;

export const MAX_SOUL_MATES = 2;
/** For each mate who saw the end in the same team, to both and to the pair. */
export const SOUL_POINTS = { win: 100, loss: 50 };

/** Which of the two someone uses their points for. */
export type TSoulBonus = { exp: boolean; gold: boolean };
/** In percent of what the match itself pays. */
export const SOUL_BONUS = { exp: 20, gold: 200 };
/** By the size of the team, from one. */
const SOUL_PRICES = [60, 100, 140, 180];
/** In points, for one match. That both cost twice as much is a guess. */
export const getSoulPrice = (teamSize: number, { exp, gold }: TSoulBonus): number =>
  (SOUL_PRICES[Math.min(teamSize, SOUL_PRICES.length) - 1] ?? 0) * (Number(exp) + Number(gold));

/** What it takes to found a guild. */
export const GUILD_LEVEL = 11;
export const GUILD_PRICE = 2000;
/** A guess, both. */
export const MAX_GUILD_MEMBERS = 50;
export const GUILD_POINTS = { win: 2, loss: 1 };
/** Milliseconds before someone who left a guild may join one. */
export const GUILD_ABSENCE = 3 * 24 * 60 * 60 * 1000;
export const MAX_GUILD_NOTICE = 100;
/** Letters of any script are left out for the same reason as in `CHARACTER_NAME`. */
export const GUILD_NAME = /^[\p{Script=Latin}0-9_]{2,12}$/u;
/** From the highest. */
export const GUILD_ROLES = ['master', 'vice', 'member'] as const;
export type TGuildRole = (typeof GUILD_ROLES)[number];

/** Whether someone may send another one away. */
export const canExpel = (own: TGuildRole, other: TGuildRole): boolean =>
  own !== 'member' && GUILD_ROLES.indexOf(own) < GUILD_ROLES.indexOf(other);
