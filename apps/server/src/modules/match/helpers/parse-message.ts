import { WsException } from '@nestjs/websockets';
import {
  BOT_LEVELS,
  BOT_TRAITS,
  DIFFICULTIES,
  MAX_ITEM_SLOTS,
  MAX_CHAT_LENGTH,
  MODES,
  RESULT_CARDS,
  ROOM_CAPACITY,
  TURN_TIMES,
  type TMatchAction,
  type TRoomCreation,
  type TRoomUpdate,
  WEAPON_CHOICES,
} from '@taan/game';
import { isUUID } from 'class-validator';

/** Each parser takes whatever a client sent and returns only the fields it knows. */

const MAX_NAME_LENGTH = 30;
const MAX_ID_LENGTH = 64;

export const invalid = (field: string): WsException => new WsException(`Invalid ${field}`);

export function toRecord(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null) throw invalid('message');
  return body as Record<string, unknown>;
}

export function toText(value: unknown, field: string, maxLength: number): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > maxLength) throw invalid(field);
  return text;
}

export function toNumber(value: unknown, field: string, min: number, max: number): number {
  // Written so that NaN fails too.
  if (typeof value !== 'number' || !(value >= min && value <= max)) throw invalid(field);
  return value;
}

export function toChoice<T extends string | number>(
  value: unknown,
  field: string,
  choices: readonly T[],
): T {
  const choice = choices.find((known) => known === value);
  if (!choice) throw invalid(field);
  return choice;
}

export function parseCreateRoom(body: unknown): TRoomCreation {
  const { name, mapId, mode } = toRecord(body);
  return {
    name: toText(name, 'name', MAX_NAME_LENGTH),
    mapId: toText(mapId, 'mapId', MAX_ID_LENGTH),
    mode: toChoice(mode, 'mode', MODES),
  };
}

/** On one line, without the characters that turn around the text after them. */
export function parseChat(body: unknown): string {
  const line =
    typeof body === 'string'
      ? body.replace(/[\s\p{Cc}\u202A-\u202E\u2066-\u2069]+/gu, ' ')
      : undefined;
  return toText(line, 'message', MAX_CHAT_LENGTH);
}

export function parseWhisper(body: unknown): { to: string; text: string } {
  const { to, text } = toRecord(body);
  return { to: parsePlayerName(to), text: parseChat(text) };
}

export const parsePlayerName = (body: unknown): string => toText(body, 'name', MAX_NAME_LENGTH);

export function parseUserId(body: unknown): string {
  if (!isUUID(body)) throw invalid('id');
  return body as string;
}

export function parseJoinRoom(body: unknown): { roomId: string } {
  return { roomId: toText(toRecord(body).roomId, 'roomId', MAX_ID_LENGTH) };
}

const toSlot = (value: unknown, field: string): number =>
  toNumber(value, field, 0, ROOM_CAPACITY - 1);

function toBotChange(body: Record<string, unknown>): TRoomUpdate['setBot'] {
  const { id, level, trait, weaponId, hasSet, hasRing } = body;
  if (hasSet !== undefined && typeof hasSet !== 'boolean') throw invalid('hasSet');
  if (hasRing !== undefined && typeof hasRing !== 'boolean') throw invalid('hasRing');
  return {
    id: toText(id, 'id', MAX_ID_LENGTH),
    hasSet,
    hasRing,
    level: level === undefined ? undefined : toChoice(level, 'level', BOT_LEVELS),
    trait: trait === undefined ? undefined : toChoice(trait, 'trait', BOT_TRAITS),
    weaponId: weaponId === undefined ? undefined : toChoice(weaponId, 'weaponId', WEAPON_CHOICES),
  };
}

export function parseUpdateRoom(body: unknown): TRoomUpdate {
  const { team, isReady, weaponId, mapId, mode, difficulty, addBot, kick, toggleSlot, setBot } =
    toRecord(body);
  const { isVolunteer, turnTime } = toRecord(body);
  if (team !== undefined && team !== 1 && team !== 2) throw invalid('team');
  if (isReady !== undefined && typeof isReady !== 'boolean') throw invalid('isReady');
  if (isVolunteer !== undefined && typeof isVolunteer !== 'boolean') throw invalid('isVolunteer');
  return {
    team,
    isReady,
    isVolunteer,
    weaponId: weaponId === undefined ? undefined : toChoice(weaponId, 'weaponId', WEAPON_CHOICES),
    mapId: mapId === undefined ? undefined : toText(mapId, 'mapId', MAX_ID_LENGTH),
    mode: mode === undefined ? undefined : toChoice(mode, 'mode', MODES),
    difficulty:
      difficulty === undefined ? undefined : toChoice(difficulty, 'difficulty', DIFFICULTIES),
    turnTime: turnTime === undefined ? undefined : toChoice(turnTime, 'turnTime', TURN_TIMES),
    addBot: addBot === undefined ? undefined : toSlot(addBot, 'addBot'),
    setBot: setBot === undefined ? undefined : toBotChange(toRecord(setBot)),
    toggleSlot: toggleSlot === undefined ? undefined : toSlot(toggleSlot, 'toggleSlot'),
    kick: kick === undefined ? undefined : toText(kick, 'kick', MAX_ID_LENGTH),
  };
}

/** One of the cards after a match. */
export const parsePercent = (body: unknown): number => {
  if (!Number.isInteger(body)) throw invalid('percent');
  return toNumber(body, 'percent', 0, 100);
};

export const parseCard = (body: unknown): number => {
  if (!Number.isInteger(body)) throw invalid('card');
  return toNumber(body, 'card', 0, RESULT_CARDS - 1);
};

export function parseAction(body: unknown): TMatchAction {
  const { type, direction, distance, facing, angle, power, slot, x, y } = toRecord(body);
  switch (type) {
    case 'move':
      if (direction !== -1 && direction !== 1) throw invalid('direction');
      return { type, direction, distance: toNumber(distance, 'distance', 0, 10_000) };
    case 'shoot':
      if (facing !== -1 && facing !== 1) throw invalid('facing');
      return {
        type,
        facing,
        // The rules know how far the weapon and the ground allow.
        angle: toNumber(angle, 'angle', -180, 360),
        power: toNumber(power, 'power', 0, 1),
      };
    case 'use':
    case 'drop':
      return { type, slot: toNumber(slot, 'slot', 0, MAX_ITEM_SLOTS - 1) };
    case 'haunt':
      // The rules know how large the map is.
      return { type, x: toNumber(x, 'x', 0, 100_000), y: toNumber(y, 'y', 0, 100_000) };
    case 'pass':
    case 'special':
      return { type };
    default:
      throw invalid('type');
  }
}
