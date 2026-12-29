import { randomInt, randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import {
  BOT_TRAITS,
  FIRST_WEAPON,
  getTeamSlots,
  getFreeSlots,
  getLevel,
  getRoomCapacity,
  RANDOM_WEAPON,
  TAbility,
  TBotGear,
  TBotTrait,
  TRoom,
  TRoomCreation,
  TRoomPlayer,
  TRoomUpdate,
  TTeam,
  TURN_DURATION,
} from '@taan/game';

import type { TPlayer } from '@/modules/user/domains/dtos/response/user.dto';

/** What bots are called tells what they are like. */
const BOT_NAMES: Record<TBotTrait, string> = {
  brute: 'Hổ báo',
  hunter: 'Thợ săn',
  avenger: 'Thù dai',
  collector: 'Nhặt quà',
  careful: 'Cẩn thận',
  joker: 'Quậy',
  pissed: 'Khó chịu 🐄',
  direct: 'Thẳng tính',
  cocky: 'Ngông',
};

const nameBot = (trait: TBotTrait, others: readonly TRoomPlayer[]): string => {
  const names = new Set(others.map(({ name }) => name));
  let number = 1;
  let name = BOT_NAMES[trait];
  while (names.has(name)) name = `${BOT_NAMES[trait]} ${++number}`;
  return name;
};

const countTeam = (room: TRoom, team: TTeam): number =>
  room.players.filter((player) => player.team === team).length;

/** The rooms, in memory. A refusal is a `WsException` whose message the player sees. */
/** What someone wears, and what that does in a match. */
type TLook = Required<Pick<TRoomPlayer, 'outfit' | 'dyes' | 'abilities'>> &
  Pick<TRoomPlayer, 'guild'>;

@Injectable()
export class RoomService {
  private readonly rooms = new Map<string, TRoom>();
  private readonly roomByUser = new Map<string, TRoom>();
  /** Everyone's last choice, for the next room. */
  private readonly weaponByUser = new Map<string, string>();

  list(): TRoom[] {
    return [...this.rooms.values()];
  }

  get(roomId: string): TRoom {
    const room = this.rooms.get(roomId);
    if (!room) throw new WsException('This room no longer exists');
    return room;
  }

  findByUser(userId: string): TRoom | undefined {
    return this.roomByUser.get(userId);
  }

  getByUser(userId: string): TRoom {
    const room = this.findByUser(userId);
    if (!room) throw new WsException('You are not in a room');
    return room;
  }

  create(user: TPlayer, { name, mapId, mode }: TRoomCreation, look: TLook): TRoom {
    const room: TRoom = {
      id: randomUUID(),
      name,
      mode,
      mapId,
      difficulty: 'easy',
      turnTime: TURN_DURATION,
      hostId: user.id,
      isPlaying: false,
      players: [],
      closedSlots: [],
    };
    this.seat(user, room, look);
    this.rooms.set(room.id, room);
    return room;
  }

  join(user: TPlayer, roomId: string, look: TLook): TRoom {
    const room = this.get(roomId);
    if (room.isPlaying) throw new WsException('This room is playing');
    if (room.players.length >= getRoomCapacity(room)) throw new WsException('This room is full');
    this.seat(user, room, look);
    return room;
  }

  /** Undefined for someone without a room. */
  dress(userId: string, look: Partial<TLook>): TRoom | undefined {
    const room = this.findByUser(userId);
    const player = room?.players.find(({ id }) => id === userId);
    if (player) Object.assign(player, look);
    return room;
  }

  dressBots(room: TRoom, getAbilities: (bot: TBotGear) => TAbility[]): void {
    for (const player of room.players) {
      const { id, botLevel: level, hasSet = false, hasRing = false } = player;
      if (level) player.abilities = getAbilities({ id, level, hasSet, hasRing });
    }
  }

  /** The host's place goes to whoever has been there longest; a room without people is gone. */
  leave(userId: string): TRoom {
    const room = this.getByUser(userId);
    room.players = room.players.filter(({ id }) => id !== userId);
    this.roomByUser.delete(userId);

    const oldest = room.players.find(({ botLevel }) => !botLevel);
    if (!oldest) this.rooms.delete(room.id);
    else if (room.hostId === userId) room.hostId = oldest.id;
    return room;
  }

  update(userId: string, update: TRoomUpdate): TRoom {
    const { team, isReady, weaponId, mapId, mode, difficulty, addBot, kick, toggleSlot, setBot } =
      update;
    const { isVolunteer, turnTime } = update;
    const room = this.getByUser(userId);
    if (room.isPlaying) throw new WsException('The match has started');

    if (
      (mapId ?? mode ?? difficulty ?? turnTime ?? addBot ?? kick ?? toggleSlot ?? setBot) !==
        undefined &&
      room.hostId !== userId
    ) {
      throw new WsException('Only the host can change the room');
    }
    const isMission = room.mode === 'mission';
    if (mode && (mode === 'mission') !== isMission) {
      throw new WsException('Make another room for that mode');
    }

    if (isVolunteer !== undefined) {
      if (!room.volunteers) throw new WsException('Nobody is choosing captains now');
      const others = room.volunteers.filter((id) => id !== userId);
      room.volunteers = isVolunteer ? [...others, userId] : others;
    }
    if (addBot !== undefined) this.addBot(room, addBot);
    const bot = room.players.find(({ id, botLevel }) => botLevel && id === setBot?.id);
    if (bot && setBot?.level) bot.botLevel = setBot.level;
    if (bot && setBot?.trait && setBot.trait !== bot.botTrait) {
      bot.botTrait = setBot.trait;
      bot.name = nameBot(setBot.trait, room.players);
    }
    if (bot && setBot?.weaponId) bot.weaponId = setBot.weaponId;
    if (bot && setBot?.hasSet !== undefined) bot.hasSet = setBot.hasSet;
    if (bot && setBot?.hasRing !== undefined) bot.hasRing = setBot.hasRing;
    if (toggleSlot !== undefined) this.toggleSlot(room, toggleSlot);
    if (kick && kick !== userId) {
      room.players = room.players.filter(({ id }) => id !== kick);
      // Someone who left in the meantime may be in another room by now.
      if (this.findByUser(kick) === room) this.roomByUser.delete(kick);
    }

    const player = room.players.find(({ id }) => id === userId);
    if (!player) throw new Error(`${userId} has no place in room ${room.id}`);
    if (team && team !== player.team) {
      if (isMission) throw new WsException('Everyone is on the same team');
      const [slot] = getFreeSlots(room, team);
      if (slot === undefined) throw new WsException('This team is full');
      Object.assign(player, { team, slot });
    }
    if (isReady !== undefined) player.isReady = isReady;
    if (weaponId) {
      player.weaponId = weaponId;
      this.weaponByUser.set(userId, weaponId);
    }
    if (mapId) room.mapId = mapId;
    if (mode) {
      room.mode = mode;
      room.volunteers = undefined;
    }
    if (difficulty) room.difficulty = difficulty;
    if (turnTime) room.turnTime = turnTime;
    return room;
  }

  /** The room this user may start a match in now. */
  getStartable(userId: string): TRoom {
    const room = this.getByUser(userId);
    if (room.hostId !== userId) throw new WsException('Only the host can start');
    if (room.isPlaying) throw new WsException('The match has started');
    if (room.players.some(({ id, isReady }) => id !== userId && !isReady)) {
      throw new WsException('Not everyone is ready');
    }
    if (room.mode !== 'mission' && (!countTeam(room, 1) || !countTeam(room, 2))) {
      throw new WsException('Both teams need a player');
    }
    return room;
  }

  /** From now on, everyone may ask to be the captain of their team. */
  chooseCaptains(room: TRoom): void {
    if (room.volunteers) throw new WsException('The captains are being chosen');
    room.volunteers = [];
  }

  startPlaying(room: TRoom): void {
    room.isPlaying = true;
    room.volunteers = undefined;
  }

  /** Everyone has to get ready again. */
  stopPlaying(roomId: string): TRoom | undefined {
    const room = this.rooms.get(roomId);
    if (room) {
      room.isPlaying = false;
      room.players = room.players.map((player) => ({
        ...player,
        isReady: Boolean(player.botLevel),
      }));
    }
    return room;
  }

  /** The room, if they are in one where their level now is another. */
  setExp(userId: string, exp: number): TRoom | undefined {
    const room = this.findByUser(userId);
    const player = room?.players.find(({ id }) => id === userId);
    if (!player) return undefined;
    player.exp = exp;
    const level = getLevel(exp);
    if (player.level === level) return undefined;
    player.level = level;
    return room;
  }

  private toggleSlot(room: TRoom, slot: number): void {
    if (room.closedSlots.includes(slot)) {
      room.closedSlots = room.closedSlots.filter((closed) => closed !== slot);
      return;
    }
    this.checkFree(room, slot);
    room.closedSlots = [...room.closedSlots, slot];
  }

  private checkFree(room: TRoom, slot: number): void {
    if (!([1, 2] as const).some((team) => getFreeSlots(room, team).includes(slot))) {
      throw new WsException('Someone has this place');
    }
  }

  private addBot(room: TRoom, slot: number): void {
    if (room.mode === 'mission') throw new WsException('Bots do not play missions');
    this.checkFree(room, slot);
    const used = new Set(room.players.map(({ botTrait }) => botTrait));
    // Another one than the others are, while there are any left.
    const unused = BOT_TRAITS.filter((trait) => !used.has(trait));
    const choices = unused.length > 0 ? unused : BOT_TRAITS;
    const botTrait = choices[randomInt(choices.length)] ?? 'joker';
    room.players.push({
      id: randomUUID(),
      name: nameBot(botTrait, room.players),
      team: getTeamSlots(1).includes(slot) ? 1 : 2,
      slot,
      isReady: true,
      weaponId: RANDOM_WEAPON,
      botLevel: 'normal',
      botTrait,
      hasSet: true,
      hasRing: true,
    });
  }

  private seat({ id, name, sex, exp }: TPlayer, room: TRoom, look: TLook): void {
    if (this.roomByUser.has(id)) throw new WsException('You are already in a room');
    const [free1] = getFreeSlots(room, 1);
    const [free2] = getFreeSlots(room, 2);
    const isFirstSmaller = countTeam(room, 1) <= countTeam(room, 2);
    const team = free1 !== undefined && (isFirstSmaller || free2 === undefined) ? 1 : 2;
    const slot = team === 1 ? free1 : free2;
    if (slot === undefined) throw new WsException('This room is full');
    const player: TRoomPlayer = {
      id,
      name,
      sex,
      level: getLevel(exp),
      exp,
      team,
      slot,
      isReady: false,
      weaponId: this.weaponByUser.get(id) ?? FIRST_WEAPON,
      ...look,
    };
    room.players.push(player);
    this.roomByUser.set(id, room);
  }
}
