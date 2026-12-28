import { Injectable } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import {
  canExpel,
  getLevel,
  GUILD_ABSENCE,
  GUILD_LEVEL,
  GUILD_POINTS,
  GUILD_ROLES,
  MAX_GUILD_MEMBERS,
  type TGuild,
  type TGuildRole,
  type TMatchState,
} from '@taan/game';
import { Subject } from 'rxjs';

import type { GuildMemberEntity } from '@/modules/social/domains/entities/guild-member.entity';
import { Proposals } from '@/modules/social/helpers/proposals';
import { GuildRepository } from '@/modules/social/repositories/guild.repository';
import type { TPlayer } from '@/modules/user/domains/dtos/response/user.dto';
import { UserService } from '@/modules/user/services/user.service';

type TMember = { player: TPlayer; role: TGuildRole };

/** A refusal is a `WsException` whose message the player sees. */
@Injectable()
export class GuildService {
  /** Whenever someone joins a guild or is no longer in one. */
  readonly changes = new Subject<{ userId: string; guild: string | undefined }>();

  private readonly proposals = new Proposals<number>();

  constructor(
    private readonly guildRepository: GuildRepository,
    private readonly userService: UserService,
  ) {}

  async find(userId: string): Promise<(Omit<TGuild, 'members'> & { members: TMember[] }) | null> {
    const own = await this.guildRepository.findMember(userId);
    const guild = own && (await this.guildRepository.findGuild(own.guildId));
    if (!guild) return null;
    const { name, notice, points } = guild;
    const [rank, rows] = await Promise.all([
      this.guildRepository.findRank(points),
      this.guildRepository.listMembers(guild.id),
    ]);
    // By name already.
    const players = await this.userService.findPlayers(rows.map((row) => row.userId));
    const members = GUILD_ROLES.flatMap((role) =>
      players
        .filter(({ id }) => rows.some((row) => row.userId === id && row.role === role))
        .map((player) => ({ player, role })),
    );
    return { name, notice, points, rank, members };
  }

  async findName(userId: string): Promise<string | undefined> {
    const own = await this.guildRepository.findMember(userId);
    return (own && (await this.guildRepository.findGuild(own.guildId)))?.name;
  }

  /** Everyone in the guild of this player, who may have none. */
  async findMemberIds(userId: string): Promise<string[]> {
    const own = await this.guildRepository.findMember(userId);
    return own ? this.listIds(own.guildId) : [];
  }

  async create({ id, exp }: TPlayer, name: string): Promise<void> {
    if (getLevel(exp) < GUILD_LEVEL) throw new WsException('Your level is too low');
    await this.checkAbsence(id);
    const outcome = await this.guildRepository.create(id, name);
    if (outcome === 'member') throw new WsException('You are in a guild already');
    if (outcome === 'taken') throw new WsException('Another guild has this name');
    if (outcome === 'poor') throw new WsException('Not enough gold');
    this.changes.next({ userId: id, guild: name });
  }

  /** Returns the name of the guild. */
  async invite(userId: string, invitedId: string): Promise<string> {
    const { guildId } = await this.getOfficer(userId);
    if (invitedId === userId) throw new WsException('This is you');
    if (await this.guildRepository.findMember(invitedId)) {
      throw new WsException('This player is in a guild already');
    }
    if ((await this.guildRepository.listMembers(guildId)).length >= MAX_GUILD_MEMBERS) {
      throw new WsException('The guild is full');
    }
    this.proposals.add(userId, invitedId, guildId);
    return (await this.guildRepository.findGuild(guildId))?.name ?? '';
  }

  async answer(userId: string, askedBy: string, isAccepted: boolean): Promise<void> {
    const proposal = this.proposals.take(askedBy, userId);
    if (!proposal) throw new WsException('This was too long ago');
    if (!isAccepted) return;
    await this.checkAbsence(userId);
    const outcome = await this.guildRepository.join(userId, proposal.subject);
    if (outcome === 'member') throw new WsException('You are in a guild already');
    if (outcome === 'full') throw new WsException('The guild is full');
    if (outcome === 'gone') throw new WsException('This guild no longer exists');
    this.changes.next({ userId, guild: await this.findName(userId) });
  }

  /** Sends someone away, or leaves. Returns whom this concerns. */
  async remove(userId: string, removedId: string): Promise<string[]> {
    const own = await this.getMember(userId);
    const ids = await this.listIds(own.guildId);
    if (removedId === userId) {
      if (!(await this.guildRepository.leave(userId, own.guildId))) {
        throw new WsException('Make someone else the master first');
      }
    } else {
      const other = await this.guildRepository.findMember(removedId);
      if (other?.guildId !== own.guildId || !canExpel(own.role, other.role)) {
        throw new WsException('You may not do this');
      }
      if (!(await this.guildRepository.expel(other))) {
        throw new WsException('Something just changed, try again');
      }
    }
    this.changes.next({ userId: removedId, guild: undefined });
    return ids;
  }

  async setRole(userId: string, memberId: string, role: TGuildRole): Promise<void> {
    const { guildId } = await this.getMember(userId);
    if (
      memberId === userId ||
      !(await this.guildRepository.setRole(userId, guildId, memberId, role))
    ) {
      throw new WsException('You may not do this');
    }
  }

  async setNotice(userId: string, notice: string): Promise<void> {
    const { guildId } = await this.getOfficer(userId);
    await this.guildRepository.setNotice(guildId, notice);
  }

  /** After a match between teams. Returns everyone in the guilds that got points. */
  async reward({ mission, winner, characters }: TMatchState): Promise<string[]> {
    if (mission) return [];
    const guildIds = new Set<number>();
    for (const team of [1, 2] as const) {
      const ids = characters.filter((o) => o.team === team && o.ghost !== null).map(({ id }) => id);
      const points = winner === team ? GUILD_POINTS.win : GUILD_POINTS.loss;
      for (const id of await this.guildRepository.addPoints(ids, points)) guildIds.add(id);
    }
    return (await Promise.all([...guildIds].map((id) => this.listIds(id)))).flat();
  }

  private async listIds(guildId: number): Promise<string[]> {
    return (await this.guildRepository.listMembers(guildId)).map(({ userId }) => userId);
  }

  private async getMember(userId: string): Promise<GuildMemberEntity> {
    const own = await this.guildRepository.findMember(userId);
    if (!own) throw new WsException('You are not in a guild');
    return own;
  }

  private async getOfficer(userId: string): Promise<GuildMemberEntity> {
    const own = await this.getMember(userId);
    if (own.role === 'member') throw new WsException('You may not do this');
    return own;
  }

  private async checkAbsence(userId: string): Promise<void> {
    const leftAt = await this.guildRepository.findLeftAt(userId);
    if (leftAt && Date.now() - leftAt.getTime() < GUILD_ABSENCE) {
      throw new WsException('Whoever leaves a guild may not join one for 3 days');
    }
  }
}
