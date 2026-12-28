import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import {
  getLevel,
  type TFriend,
  type TGuild,
  type TLetter,
  type TMatchState,
  type TRankingPage,
  type TReply,
  type TSoulMates,
} from '@taan/game';

import { replyTo } from '@/common/helpers/reply-to';
import { SOCKET_OPTIONS } from '@/common/socket-options';
import type { TServer, TSocket } from '@/common/types/socket';
import { parseChat, parsePlayerName, parseUserId } from '@/modules/match/helpers/parse-message';
import { RoomService } from '@/modules/room/services/room.service';
import {
  parseAnswer,
  parseBonus,
  parseGuildName,
  parseLetter,
  parseLetterId,
  parseNotice,
  parseRankingQuery,
  parseRole,
} from '@/modules/social/helpers/parse-social';
import { ChatLimitService } from '@/modules/social/services/chat-limit.service';
import { GuildService } from '@/modules/social/services/guild.service';
import { MailService } from '@/modules/social/services/mail.service';
import { RankingService } from '@/modules/social/services/ranking.service';
import { SoulMateService } from '@/modules/social/services/soul-mate.service';
import type { TPlayer } from '@/modules/user/domains/dtos/response/user.dto';

/** Ranking, letters, soul mates and guilds. `MatchGateway` lets in who connects, to the same server. */
@WebSocketGateway(SOCKET_OPTIONS)
export class SocialGateway {
  @WebSocketServer()
  private readonly server!: TServer;

  private readonly logger = new Logger(SocialGateway.name);

  constructor(
    private readonly chatLimit: ChatLimitService,
    private readonly guildService: GuildService,
    private readonly mailService: MailService,
    private readonly rankingService: RankingService,
    private readonly roomService: RoomService,
    private readonly soulMateService: SoulMateService,
  ) {}

  @SubscribeMessage('ranking:page')
  getRanking(
    @ConnectedSocket() socket: TSocket,
    @MessageBody() body: unknown,
  ): Promise<TReply<TRankingPage>> {
    return this.reply(() =>
      this.rankingService.getPage(socket.data.user.id, parseRankingQuery(body)),
    );
  }

  @SubscribeMessage('mail:list')
  listLetters(@ConnectedSocket() socket: TSocket): Promise<TReply<TLetter[]>> {
    return this.reply(() => this.mailService.list(socket.data.user.id));
  }

  @SubscribeMessage('mail:send')
  sendLetter(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const letter = parseLetter(body);
      const { user } = socket.data;
      this.chatLimit.check(user.id);
      const receiverId = await this.mailService.send(user, letter);
      this.find(receiverId)?.emit('mail:received', { from: user.name });
      return null;
    });
  }

  @SubscribeMessage('mail:read')
  readLetter(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      await this.mailService.markRead(socket.data.user.id, parseLetterId(body));
      return null;
    });
  }

  @SubscribeMessage('mail:delete')
  deleteLetter(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      await this.mailService.delete(socket.data.user.id, parseLetterId(body));
      return null;
    });
  }

  @SubscribeMessage('mate:list')
  listMates(@ConnectedSocket() socket: TSocket): Promise<TReply<TSoulMates>> {
    return this.reply(async () => {
      const { mates, ...own } = await this.soulMateService.list(socket.data.user.id);
      return {
        ...own,
        mates: mates.map(({ player, since, total, week }) => ({
          ...this.toFriend(player),
          since: since.toISOString(),
          total,
          week,
        })),
      };
    });
  }

  @SubscribeMessage('mate:invite')
  inviteMate(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const { id, name } = socket.data.user;
      const target = this.getByName(parsePlayerName(body));
      this.chatLimit.check(id);
      await this.soulMateService.invite(id, target.data.user.id);
      target.emit('proposal:received', { kind: 'mate', id, from: name });
      return null;
    });
  }

  @SubscribeMessage('mate:remove')
  removeMate(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const mateId = parseUserId(body);
      const { id } = socket.data.user;
      await this.soulMateService.remove(id, mateId);
      this.announce('mate:changed', [id, mateId]);
      return null;
    });
  }

  @SubscribeMessage('mate:bonus')
  setBonus(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const { id } = socket.data.user;
      await this.soulMateService.setBonus(id, parseBonus(body));
      this.announce('mate:changed', [id]);
      return null;
    });
  }

  @SubscribeMessage('guild:get')
  getGuild(@ConnectedSocket() socket: TSocket): Promise<TReply<TGuild | null>> {
    return this.reply(async () => {
      const guild = await this.guildService.find(socket.data.user.id);
      return (
        guild && {
          ...guild,
          members: guild.members.map(({ player, role }) => ({ ...this.toFriend(player), role })),
        }
      );
    });
  }

  @SubscribeMessage('guild:create')
  createGuild(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const { user } = socket.data;
      await this.guildService.create(user, parseGuildName(body));
      this.announce('guild:changed', [user.id]);
      return null;
    });
  }

  @SubscribeMessage('guild:invite')
  inviteMember(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const { id, name } = socket.data.user;
      const target = this.getByName(parsePlayerName(body));
      this.chatLimit.check(id);
      const guild = await this.guildService.invite(id, target.data.user.id);
      target.emit('proposal:received', { kind: 'guild', id, from: name, guild });
      return null;
    });
  }

  @SubscribeMessage('guild:notice')
  setNotice(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const { id } = socket.data.user;
      await this.guildService.setNotice(id, parseNotice(body));
      await this.announceGuild(id);
      return null;
    });
  }

  @SubscribeMessage('guild:role')
  setRole(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const { id } = socket.data.user;
      const { id: memberId, role } = parseRole(body);
      await this.guildService.setRole(id, memberId, role);
      await this.announceGuild(id);
      return null;
    });
  }

  @SubscribeMessage('guild:remove')
  removeMember(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const ids = await this.guildService.remove(socket.data.user.id, parseUserId(body));
      this.announce('guild:changed', ids);
      return null;
    });
  }

  @SubscribeMessage('chat:guild')
  chat(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const text = parseChat(body);
      const { id, name } = socket.data.user;
      this.chatLimit.check(id);
      const ids = await this.guildService.findMemberIds(id);
      if (ids.length === 0) throw new WsException('You are not in a guild');
      for (const member of ids) {
        this.find(member)?.emit('chat:message', { roomId: null, name, text, isGuild: true });
      }
      return null;
    });
  }

  @SubscribeMessage('proposal:answer')
  answer(@ConnectedSocket() socket: TSocket, @MessageBody() body: unknown): Promise<TReply> {
    return this.reply(async () => {
      const { kind, id: askedBy, isAccepted } = parseAnswer(body);
      const { id, name } = socket.data.user;
      const service = kind === 'mate' ? this.soulMateService : this.guildService;
      await service.answer(id, askedBy, isAccepted);
      if (!isAccepted) this.find(askedBy)?.emit('proposal:refused', { name });
      else if (kind === 'mate') this.announce('mate:changed', [id, askedBy]);
      else await this.announceGuild(id);
      return null;
    });
  }

  /** What a match changed for soul mates and guilds. */
  async settle(state: TMatchState): Promise<void> {
    this.announce('mate:changed', await this.soulMateService.settle(state));
    this.announce('guild:changed', await this.guildService.reward(state));
  }

  private find(userId: string): TSocket | undefined {
    return [...this.server.sockets.sockets.values()].find(({ data }) => data.user.id === userId);
  }

  private getByName(name: string): TSocket {
    const wanted = name.toLowerCase();
    const target = [...this.server.sockets.sockets.values()].find(
      ({ data }) => data.user.name.toLowerCase() === wanted,
    );
    if (!target) throw new WsException('This player is not in the game now');
    return target;
  }

  private toFriend({ id, name, sex, exp }: TPlayer): TFriend {
    return { id, name, sex, level: getLevel(exp), place: this.findPlace(id) };
  }

  findPlace(userId: string): TFriend['place'] {
    if (!this.find(userId)) return 'offline';
    const room = this.roomService.findByUser(userId);
    if (!room) return 'lobby';
    return room.isPlaying ? 'match' : 'room';
  }

  private announce(event: 'mate:changed' | 'guild:changed', userIds: string[]): void {
    for (const id of userIds) this.find(id)?.emit(event);
  }

  private async announceGuild(memberId: string): Promise<void> {
    this.announce('guild:changed', await this.guildService.findMemberIds(memberId));
  }

  private reply<T>(handle: () => T | Promise<T>): Promise<TReply<T>> {
    return replyTo(this.logger, handle);
  }
}
