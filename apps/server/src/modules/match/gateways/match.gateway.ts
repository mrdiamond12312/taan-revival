import { Logger, OnModuleDestroy } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import {
  CAPTAIN_TIME,
  getLevel,
  getRoomCapacity,
  hasCaptains,
  packEvents,
  type TFriends,
  type TLiveMatch,
  type TLobbyPlayer,
  type TPlayerInfo,
  type TReply,
  type TRoom,
  type TRoomInfo,
  type TRoomSummary,
} from '@taan/game';
import { merge } from 'rxjs';

import { replyTo } from '@/common/helpers/reply-to';
import { SOCKET_OPTIONS } from '@/common/socket-options';
import type { TServer, TSocket } from '@/common/types/socket';
import { readSessionToken } from '@/modules/auth/helpers/session-cookie';
import { AuthService } from '@/modules/auth/services/auth.service';
import { FriendService } from '@/modules/friend/services/friend.service';
import {
  parseAction,
  parseCard,
  parseChat,
  parseCreateRoom,
  parseJoinRoom,
  parsePercent,
  parsePlayerName,
  parseUpdateRoom,
  parseUserId,
  parseWhisper,
} from '@/modules/match/helpers/parse-message';
import { MatchService } from '@/modules/match/services/match.service';
import { ResultCardService } from '@/modules/match/services/result-card.service';
import { MapService } from '@/modules/room/services/map.service';
import { RoomService } from '@/modules/room/services/room.service';
import { SocialGateway } from '@/modules/social/gateways/social.gateway';
import { ChatLimitService } from '@/modules/social/services/chat-limit.service';
import { GuildService } from '@/modules/social/services/guild.service';
import { RankingService } from '@/modules/social/services/ranking.service';
import { SoulMateService } from '@/modules/social/services/soul-mate.service';
import { hasCharacter, type TPlayer } from '@/modules/user/domains/dtos/response/user.dto';
import { UserService } from '@/modules/user/services/user.service';
import { WardrobeService } from '@/modules/wardrobe/services/wardrobe.service';
import { ApiConfigService } from '@/shared/services/api-config.service';

const LOBBY = 'lobby';

const toLobbyPlayer = ({ id, name, sex, exp }: TPlayer): TLobbyPlayer => ({
  id,
  name,
  sex,
  level: getLevel(exp),
});

const toSummary = (room: TRoom): TRoomSummary => {
  const { id, name, mode, mapId, isPlaying, players } = room;
  const names = players.map((player) => player.name);
  return { id, name, mode, mapId, isPlaying, players: names, capacity: getRoomCapacity(room) };
};

const toInfo = (room: TRoom): TRoomInfo => {
  const { id, name, mode, mapId, difficulty, turnTime, hostId, isPlaying, closedSlots } = room;
  const players = room.players.map((player) => ({
    id: player.id,
    name: player.name,
    team: player.team,
    slot: player.slot,
    isReady: player.isReady,
    sex: player.sex,
    level: player.level,
    botLevel: player.botLevel,
  }));
  return {
    id,
    name,
    mode,
    mapId,
    difficulty,
    turnTime,
    hostId,
    isPlaying,
    closedSlots,
    players,
  };
};

/** How long a player who lost the connection during a match keeps their place. */
export const ABSENCE_LIMIT = 60_000;
/** The same before a match, where the others wait for them: enough to load the page again. */
export const ROOM_ABSENCE_LIMIT = 10_000;

@WebSocketGateway(SOCKET_OPTIONS)
export class MatchGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy
{
  @WebSocketServer()
  private readonly server!: TServer;

  private readonly logger = new Logger(MatchGateway.name);
  /** The one live socket of each connected user. */
  private readonly sockets = new Map<string, TSocket>();
  private readonly absences = new Map<string, NodeJS.Timeout>();
  /** What the lobby last heard of each room, by its id, to tell it only what is new. */
  private readonly listed = new Map<string, string>();
  /** Until the captains of a room are chosen, by its id. */
  private readonly choices = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly authService: AuthService,
    private readonly config: ApiConfigService,
    private readonly mapService: MapService,
    private readonly roomService: RoomService,
    private readonly matchService: MatchService,
    private readonly resultCards: ResultCardService,
    private readonly wardrobeService: WardrobeService,
    private readonly friendService: FriendService,
    private readonly userService: UserService,
    private readonly chatLimit: ChatLimitService,
    private readonly guildService: GuildService,
    private readonly rankingService: RankingService,
    private readonly soulMateService: SoulMateService,
    private readonly social: SocialGateway,
  ) {}

  afterInit(server: TServer): void {
    server.use((socket, next) => {
      this.authenticate(socket).then(
        () => {
          next();
        },
        () => {
          next(new Error('Unauthorized'));
        },
      );
    });
    this.wardrobeService.changes.subscribe(({ userId, look }) => {
      const room = this.roomService.dress(userId, look);
      if (room) this.announce(room);
    });
    this.wardrobeService.gifts.subscribe(({ userId, ...gift }) => {
      this.sockets.get(userId)?.emit('gift:received', gift);
    });
    this.guildService.changes.subscribe(({ userId, guild }) => {
      const room = this.roomService.dress(userId, { guild });
      if (room) this.announce(room);
    });
    this.matchService.finished.subscribe((state) => {
      this.social.settle(state).catch((error: unknown) => {
        this.logger.error('Soul mates and guilds got no points', error);
      });
    });
    this.matchService.loadings.subscribe(({ roomId, ...progress }) => {
      this.server.to(roomId).emit('match:progress', progress);
    });
    this.matchService.clocks.subscribe(({ roomId, ...clock }) => {
      this.server.to(roomId).emit('match:clock', clock);
    });
    this.resultCards.updates.subscribe(({ roomId, ...cards }) => {
      this.server.to(roomId).emit('match:cards', cards);
    });
    merge(this.matchService.payments, this.resultCards.payments).subscribe((paid) => {
      for (const { id, exp, gold } of paid) {
        const socket = this.sockets.get(id);
        // It outlives the match, and the next room takes the experience from it.
        if (socket) Object.assign(socket.data.user, { exp, gold });
        socket?.emit('profile:changed', { exp, gold });
        const room = this.roomService.setExp(id, exp);
        if (room) this.announce(room);
      }
    });
    this.matchService.updates.subscribe(({ roomId, isOver, to, except, events, ...rest }) => {
      const body = { ...rest, events: packEvents(events) };
      const one = this.sockets.get(to ?? except ?? '');
      if (to) one?.emit('match:events', body);
      else
        this.server
          .to(roomId)
          .except(one?.id ?? [])
          .emit('match:events', body);
      const room = isOver && !to && this.roomService.stopPlaying(roomId);
      if (room) this.announce(room);
    });
  }

  handleConnection(socket: TSocket): void {
    const { id } = socket.data.user;
    const older = this.sockets.get(id);
    this.sockets.set(id, socket);
    older?.disconnect(true);

    clearTimeout(this.absences.get(id));
    this.absences.delete(id);
    const room = this.roomService.findByUser(id);
    if (room) void socket.join(room.id);
    else this.enterLobby(socket);
    socket.emit('lobby:players', this.listLobby());
  }

  handleDisconnect(socket: TSocket): void {
    const { id } = socket.data.user;
    if (this.sockets.get(id) !== socket) return;
    this.sockets.delete(id);

    const room = this.roomService.findByUser(id);
    if (!room) {
      this.server.emit('lobby:left', id);
      return;
    }
    // So that a match never starts with someone who is away.
    if (!room.isPlaying) this.announce(this.roomService.update(id, { isReady: false }));
    this.absences.set(
      id,
      setTimeout(
        () => {
          this.absences.delete(id);
          this.removeFromRoom(id);
        },
        room.isPlaying ? ABSENCE_LIMIT : ROOM_ABSENCE_LIMIT,
      ),
    );
  }

  onModuleDestroy(): void {
    for (const timer of [...this.absences.values(), ...this.choices.values()]) clearTimeout(timer);
  }

  @SubscribeMessage('room:list')
  listRooms(): Promise<TReply<TRoomSummary[]>> {
    return this.reply(() => this.roomService.list().map(toSummary));
  }

  @SubscribeMessage('room:info')
  getRoomInfo(@MessageBody() body: unknown): Promise<TReply<TRoomInfo>> {
    return this.reply(() => toInfo(this.roomService.get(parseJoinRoom(body).roomId)));
  }

  @SubscribeMessage('room:create')
  createRoom(
    @ConnectedSocket() socket: TSocket,
    @MessageBody() body: unknown,
  ): Promise<TReply<TRoom>> {
    return this.reply(async () => {
      const creation = parseCreateRoom(body);
      await this.mapService.getPlayable(creation.mapId, creation.mode);
      const look = await this.getLook(socket.data.user.id);
      // Nobody would ever remove a room made for a socket that left in the meantime.
      if (!socket.connected) throw new WsException('Disconnected');
      return this.enter(socket, this.roomService.create(socket.data.user, creation, look));
    });
  }

  @SubscribeMessage('room:join')
  joinRoom(
    @ConnectedSocket() socket: TSocket,
    @MessageBody() body: unknown,
  ): Promise<TReply<TRoom>> {
    return this.reply(async () => {
      const { roomId } = parseJoinRoom(body);
      const look = await this.getLook(socket.data.user.id);
      if (!socket.connected) throw new WsException('Disconnected');
      return this.enter(socket, this.roomService.join(socket.data.user, roomId, look));
    });
  }

  @SubscribeMessage('room:leave')
  leaveRoom(@ConnectedSocket() socket: TSocket): Promise<TReply> {
    return this.reply(() => {
      const { id } = socket.data.user;
      void socket.leave(this.roomService.getByUser(id).id);
      this.enterLobby(socket);
      this.removeFromRoom(id);
      return null;
    });
  }

  @SubscribeMessage('room:update')
  updateRoom(
    @ConnectedSocket() socket: TSocket,
    @MessageBody() body: unknown,
  ): Promise<TReply<TRoom>> {
    return this.reply(async () => {
      const update = parseUpdateRoom(body);
      const { id } = socket.data.user;
      if (update.mapId) {
        await this.mapService.getPlayable(update.mapId, this.roomService.getByUser(id).mode);
      }
      const dressBot =
        (update.addBot ?? update.setBot) === undefined
          ? undefined
          : await this.wardrobeService.getBotDresser();
      const kicked = this.roomService.getByUser(id).players.find((p) => p.id === update.kick);
      const room = this.roomService.update(id, update);
      if (dressBot) this.roomService.dressBots(room, dressBot);
      if (kicked && !room.players.includes(kicked)) this.sendToLobby(kicked.id);
      this.announce(room);
      return room;
    });
  }

  @SubscribeMessage('room:start')
  startMatch(@ConnectedSocket() socket: TSocket): Promise<TReply> {
    return this.reply(async () => {
      const { id } = socket.data.user;
      const room = this.roomService.getStartable(id);
      if (hasCaptains(room.mode)) this.chooseCaptains(room, id);
      else await this.launch(room, id);
      return null;
    });
  }

  @SubscribeMessage('match:progress')
  setLoaded(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(() => {
      const { id } = socket.data.user;
      this.matchService.setLoaded(this.roomService.getByUser(id).id, id, parsePercent(body));
      return null;
    });
  }

  @SubscribeMessage('match:loaded')
  finishLoading(@ConnectedSocket() socket: TSocket): Promise<TReply> {
    return this.reply(() => {
      const { id } = socket.data.user;
      this.matchService.finishLoading(this.roomService.getByUser(id).id, id);
      return null;
    });
  }

  @SubscribeMessage('match:action')
  act(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(() => {
      const { id } = socket.data.user;
      this.matchService.act(this.roomService.getByUser(id).id, id, parseAction(body));
      return null;
    });
  }

  @SubscribeMessage('match:card')
  pickCard(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const { id } = socket.data.user;
      await this.resultCards.pick(this.roomService.getByUser(id).id, id, parseCard(body));
      return null;
    });
  }

  @SubscribeMessage('match:charge')
  charge(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(() => {
      const { id } = socket.data.user;
      this.matchService.charge(this.roomService.getByUser(id).id, id, body === true);
      return null;
    });
  }

  @SubscribeMessage('chat:send')
  chat(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(() => {
      const text = parseChat(body);
      const { id, name } = socket.data.user;
      this.chatLimit.check(id);
      const roomId = this.roomService.findByUser(id)?.id ?? null;
      this.server.to(roomId ?? LOBBY).emit('chat:message', { roomId, name, text });
      return null;
    });
  }

  @SubscribeMessage('chat:whisper')
  whisper(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(() => {
      const { to, text } = parseWhisper(body);
      const { id, name } = socket.data.user;
      const target = [...this.sockets.values()].find(({ data }) => data.user.name === to);
      if (!target) throw new WsException('This player is not in the game now');
      if (target === socket) throw new WsException('This is you');
      this.chatLimit.check(id);
      for (const reached of [target, socket]) {
        reached.emit('chat:message', { roomId: null, name, text, to });
      }
      return null;
    });
  }

  @SubscribeMessage('friend:list')
  listFriends(@ConnectedSocket() socket: TSocket): Promise<TReply<TFriends>> {
    return this.reply(async () => {
      const { friends, requests } = await this.friendService.list(socket.data.user.id);
      return {
        friends: friends.map((user) => ({
          ...toLobbyPlayer(user),
          place: this.social.findPlace(user.id),
        })),
        requests: requests.map(toLobbyPlayer),
      };
    });
  }

  @SubscribeMessage('friend:add')
  addFriend(
    @ConnectedSocket() socket: TSocket,
    @MessageBody() body: unknown,
  ): Promise<TReply<'asked' | 'accepted'>> {
    return this.reply(async () => {
      const name = parsePlayerName(body);
      const { id } = socket.data.user;
      this.chatLimit.check(id);
      const { friendId, outcome } = await this.friendService.add(id, name);
      this.announceFriends(id, friendId);
      return outcome;
    });
  }

  @SubscribeMessage('friend:remove')
  removeFriend(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const friendId = parseUserId(body);
      const { id } = socket.data.user;
      await this.friendService.remove(id, friendId);
      this.announceFriends(id, friendId);
      return null;
    });
  }

  @SubscribeMessage('player:info')
  getPlayerInfo(@MessageBody() body: unknown): Promise<TReply<TPlayerInfo>> {
    return this.reply(async () => {
      const id = parseUserId(body);
      const [user] = await this.userService.findPlayers([id]);
      if (!user) throw new WsException('Nobody has this name');
      const [{ worn, dyes, jewelry }, medals, guild, rank] = await Promise.all([
        this.wardrobeService.getWardrobe(id),
        this.userService.findMedals(id),
        this.guildService.findName(id),
        this.rankingService.findRank(id),
      ]);
      const { name, sex, exp } = user;
      return {
        id,
        name,
        sex,
        exp,
        outfit: worn,
        dyes,
        jewelry: jewelry.filter(({ isWorn }) => isWorn),
        place: this.social.findPlace(id),
        medals,
        guild: guild ?? null,
        rank,
      };
    });
  }

  @SubscribeMessage('room:invite')
  invite(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(() => {
      const target = this.sockets.get(parseUserId(body));
      const { id, name } = socket.data.user;
      const room = this.roomService.getByUser(id);
      if (room.isPlaying) throw new WsException('The match has started');
      if (room.players.length >= getRoomCapacity(room)) throw new WsException('This room is full');
      // The original's rule.
      if (!target?.rooms.has(LOBBY)) throw new WsException('This player is not in the lobby now');
      this.chatLimit.check(id);
      target.emit('room:invited', { roomId: room.id, roomName: room.name, from: name });
      return null;
    });
  }

  @SubscribeMessage('session:resume')
  resume(
    @ConnectedSocket() socket: TSocket,
  ): Promise<TReply<{ room: TRoom | null; match: TLiveMatch | null }>> {
    return this.reply(() => {
      const room = this.roomService.findByUser(socket.data.user.id) ?? null;
      return { room, match: (room && this.matchService.find(room.id)) ?? null };
    });
  }

  private async getLook(userId: string) {
    const [look, guild] = await Promise.all([
      this.wardrobeService.getLook(userId),
      this.guildService.findName(userId),
    ]);
    return { ...look, guild };
  }

  private announceFriends(...userIds: string[]): void {
    for (const id of userIds) this.sockets.get(id)?.emit('friend:changed');
  }

  private async authenticate(socket: TSocket): Promise<void> {
    const { origin, cookie } = socket.handshake.headers;
    // A browser leaves Origin out only when the page is on this very site.
    if (origin !== undefined && !this.config.allowedOrigins.includes(origin)) {
      throw new Error('Origin not allowed');
    }
    const user = await this.authService.getProfile(readSessionToken(cookie));
    if (!hasCharacter(user)) throw new Error('No character yet');
    socket.data.user = user;
  }

  private async launch(room: TRoom, hostId: string): Promise<void> {
    const scene = await this.mapService.getPlayable(room.mapId, room.mode);
    const terrain = await this.mapService.getTerrain(scene);
    // The ids of bots are no user's.
    const userIds = room.players.filter(({ botLevel }) => !botLevel).map(({ id }) => id);
    const [friendships, soulBonuses] = await Promise.all([
      this.friendService.findPairs(userIds),
      this.soulMateService.findBonuses(room),
    ]);
    // Anyone may have left, or started it, while all this was read.
    if (this.roomService.getStartable(hostId) !== room) throw new WsException('The room changed');
    // Readiness tells of everyone but the host.
    if (!this.sockets.has(hostId)) throw new WsException('The host is away');

    const match = this.matchService.start(room, scene, terrain, friendships, soulBonuses);
    this.roomService.startPlaying(room);
    this.announce(room);
    this.server.to(room.id).emit('match:started', match);
  }

  /** Starts the match once everyone had the time to ask, if it still can. */
  private chooseCaptains(room: TRoom, hostId: string): void {
    this.roomService.chooseCaptains(room);
    this.announce(room);
    clearTimeout(this.choices.get(room.id));
    const timer = setTimeout(() => {
      this.choices.delete(room.id);
      if (!room.volunteers) return;
      this.launch(room, hostId).catch((error: unknown) => {
        if (!(error instanceof WsException)) this.logger.error(error);
        room.volunteers = undefined;
        this.announce(room);
      });
    }, CAPTAIN_TIME);
    this.choices.set(room.id, timer);
  }

  private enter(socket: TSocket, room: TRoom): TRoom {
    void socket.leave(LOBBY);
    void socket.join(room.id);
    this.server.emit('lobby:left', socket.data.user.id);
    this.announce(room);
    return room;
  }

  private sendToLobby(userId: string): void {
    clearTimeout(this.absences.get(userId));
    this.absences.delete(userId);
    const socket = this.sockets.get(userId);
    if (!socket) return;
    for (const joined of socket.rooms) if (joined !== socket.id) void socket.leave(joined);
    socket.emit('room:kicked');
    this.enterLobby(socket);
  }

  private removeFromRoom(userId: string): void {
    const room = this.roomService.getByUser(userId);
    if (room.isPlaying) this.matchService.remove(room.id, userId);
    this.resultCards.leave(room.id, userId);
    this.announce(this.roomService.leave(userId));
    if (room.players.every(({ botLevel }) => botLevel)) this.matchService.abandon(room.id);
  }

  /** In a room nobody hears of the others, so all of them are sent. */
  private enterLobby(socket: TSocket): void {
    void socket.join(LOBBY);
    this.server.emit('lobby:joined', toLobbyPlayer(socket.data.user));
    socket.emit('room:list', this.roomService.list().map(toSummary));
  }

  private listLobby(): TLobbyPlayer[] {
    return [...this.sockets.values()]
      .filter(({ rooms }) => rooms.has(LOBBY))
      .map(({ data }) => toLobbyPlayer(data.user));
  }

  private announce(room: TRoom): void {
    this.server.to(room.id).emit('room:changed', room);

    const { id } = room;
    const summary = this.roomService.list().includes(room) ? toSummary(room) : undefined;
    const text = JSON.stringify(summary);
    if (this.listed.get(id) === text) return;
    if (summary) this.listed.set(id, text);
    else this.listed.delete(id);
    this.server.to(LOBBY).emit('room:listed', { id, room: summary });
  }

  private reply<T>(handle: () => T | Promise<T>): Promise<TReply<T>> {
    return replyTo(this.logger, handle);
  }
}
