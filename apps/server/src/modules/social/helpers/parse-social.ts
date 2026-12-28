import { WsException } from '@nestjs/websockets';
import {
  GUILD_NAME,
  GUILD_ROLES,
  LETTER_KINDS,
  MAX_GUILD_NOTICE,
  MAX_LETTER_TEXT,
  MAX_LETTER_TITLE,
  type TGuildRole,
  type TNewLetter,
  type TProposal,
  type TRankingQuery,
  type TSoulBonus,
} from '@taan/game';

import {
  invalid,
  parsePlayerName,
  parseUserId,
  toChoice,
  toNumber,
  toRecord,
  toText,
} from '@/modules/match/helpers/parse-message';

/** Each parser takes whatever a client sent and returns only the fields it knows. */

/** As large as a column of the database can be. */
const MAX_INTEGER = 2 ** 31 - 1;

const toInteger = (value: unknown, field: string, min: number): number => {
  if (!Number.isInteger(value)) throw invalid(field);
  return toNumber(value, field, min, MAX_INTEGER);
};

/** Without the characters that turn around the text after them, and other invisible ones but the end of a line. */
const clean = (value: unknown): unknown =>
  typeof value === 'string'
    ? value.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n]|[\u202A-\u202E\u2066-\u2069]/gu, '')
    : value;
const toLine = (value: unknown): unknown =>
  typeof value === 'string' ? String(clean(value)).replaceAll('\n', ' ') : value;

export function parseRankingQuery(body: unknown): TRankingQuery {
  const { page, name, rank } = toRecord(body);
  if (name !== undefined) return { name: parsePlayerName(name) };
  if (rank !== undefined) return { rank: toInteger(rank, 'rank', 1) };
  return { page: toInteger(page, 'page', 0) };
}

export function parseLetter(body: unknown): TNewLetter {
  const { to, kind, title, text } = toRecord(body);
  return {
    to: parsePlayerName(to),
    kind: toChoice(kind, 'kind', LETTER_KINDS),
    title: toText(toLine(title), 'title', MAX_LETTER_TITLE),
    text: toText(clean(text), 'text', MAX_LETTER_TEXT),
  };
}

export const parseLetterId = (body: unknown): number => toInteger(body, 'id', 1);

export function parseBonus(body: unknown): TSoulBonus {
  const { exp, gold } = toRecord(body);
  return { exp: exp === true, gold: gold === true };
}

export function parseGuildName(body: unknown): string {
  const name = typeof body === 'string' ? body.trim().normalize() : '';
  if (!GUILD_NAME.test(name)) throw new WsException('Use 2 to 12 letters, digits or underscores');
  return name;
}

/** An empty one takes the last one away. */
export function parseNotice(body: unknown): string {
  const notice = toLine(body);
  return notice === '' ? '' : toText(notice, 'notice', MAX_GUILD_NOTICE);
}

export function parseRole(body: unknown): { id: string; role: TGuildRole } {
  const { id, role } = toRecord(body);
  return { id: parseUserId(id), role: toChoice(role, 'role', GUILD_ROLES) };
}

export function parseAnswer(body: unknown): {
  kind: TProposal['kind'];
  id: string;
  isAccepted: boolean;
} {
  const { kind, id, isAccepted } = toRecord(body);
  return {
    kind: toChoice(kind, 'kind', ['mate', 'guild']),
    id: parseUserId(id),
    isAccepted: isAccepted === true,
  };
}
